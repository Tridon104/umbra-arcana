import { CARDS, CARD_IDS, type CardId } from './cards.ts';
import {
  RULES, SMOKE, YOU, believe, blow, call, canBlow, canCall, canPlay, canPlaceIn, canSet, endTurn, laneLit, newGame, play, setCard,
  type Event, type Side, type State,
} from './game.ts';
import { doubts, plan } from './smoke.ts';
import { foeOf, type Foe } from './foes.ts';
import { setGloom, sound } from './audio.ts';
import { save, settings } from './settings.ts';
import { an, backHTML, cardHTML, element, sign, unitHTML } from './ui.ts';

export interface Result { winner: Side | null; health: [number, number]; turns: number; gotAway: number; caught: number; lies: number; calls: number; blew: boolean; honestWin: boolean }

type Action = { t: 'end' } | { t: 'blow' } | { t: 'call'; lane: number } | { t: 'set'; uid: number; lane: number } | { t: 'play'; uid: number; lane: number; claim: CardId | null };

interface Piece {
  uid: number;
  side: Side;
  id: CardId;
  el: HTMLElement;
  body: HTMLElement;
  lane: number | null;
  claim: CardId | null;
  set: boolean;
  hp: number;
  x: number; y: number; a: number; s: number;
}

const LANE_X = [716, 960, 1204];
const ROW_Y = [606, 402];
const HAND_Y = 918;
const HAND_W = 168;
const UNIT_W = 176;
const TOP_OF_CANDLE = 462;

/** Thrown inside a match when the player leaves, so every pending wait stops. */
const LEFT = Symbol('left the table');

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];


const hudHTML = (foe: Foe, top: number) => `
  <img class="fill" src="art/table.webp" alt="">
  <div class="layer smoke-hand"></div>
  <div class="mister"><img class="body" src="art/${foe.id}-idle.webp" alt="${foe.name}"></div>
  <div class="dark"><i></i></div>
  <div class="mister lit"><img class="face" src="art/${foe.id}-idle.webp" alt="">${foe.id === 'smoke' ? '<img class="hat-flame" src="art/hat-flame.webp" alt="">' : `<i class="tell" style="left:${foe.tell.box[0] * K}px;top:${foe.tell.box[1] * K}px;width:${foe.tell.box[2] * K}px;height:${foe.tell.box[3] * K}px"></i>`}</div>
  <div class="match-light"></div>
  <div class="lanes">${LANE_X.map((x, i) => `<button class="lane" data-lane="${i}" style="left:${x - 100}px" aria-label="Lane ${i + 1}"><i></i><i></i></button>`).join('')}</div>
  <div class="layer table"></div>
  <img class="girl" src="art/girl.webp" alt="">
  <div class="layer hand"></div>
  <div class="badge smoke-health" aria-label="${foe.name}'s health"></div>
  <div class="matches smoke-matches"></div>
  <div class="badge your-health" aria-label="Your health"></div>
  <div class="matches your-matches"></div>
  <div class="says" hidden></div>
  <div class="panel" aria-live="polite"></div>
  <div class="candle">
    <img class="saucer" src="art/saucer.webp" alt="">
    <div class="wax"><img src="art/candle.webp" alt=""></div>
    <img class="flame" src="art/hat-flame.webp" alt="">
    ${top > RULES.sidesDark ? `<div class="mark" style="bottom:${waxHeight(RULES.sidesDark, top) + 88}px">sides go dark</div>` : ''}
    <div class="left"><b></b><span>wax left</span></div>
  </div>
  <button class="blow" data-do="blow" hidden><span>Blow</span><small>candle -${RULES.blow}</small></button>
  <button class="end" data-do="end"><span>End<br>turn</span></button>
  <nav class="corner"><button data-do="rules">Rules</button><button data-do="leave">Leave</button></nav>
  <div class="caption" hidden></div>`;

/** The sprite is drawn 400 wide from a 1280 picture. */
const K = 400 / 1280;

function waxHeight(wax: number, top: number) {
  return wax <= 0 ? 16 : 30 + (Math.min(wax, top) / top) * (TOP_OF_CANDLE - 30);
}

export class Match {
  private s: State;
  private root: HTMLElement;
  private pieces = new Map<number, Piece>();
  private view: { health: [number, number]; matches: [number, number]; wax: number };
  private act: ((a: Action) => void) | null = null;
  private answer: ((strike: boolean) => void) | null = null;
  private selected: number | null = null;
  private hovered: number | null = null;
  /** Lane of a face-down card you are thinking of striking a match at. */
  private accused: number | null = null;
  private drag: { uid: number; x: number; y: number; moved: boolean } | null = null;
  private target: number | null = null;
  private cardsUp = false;
  private gone = false;
  private stoppers = new Set<() => void>();
  private gotAway = 0;
  private talkTimer = 0;
  private off = new AbortController();

  private scale: () => number;
  private foe: Foe;
  private lies = 0;
  private calls = 0;
  private blew = false;

  constructor(root: HTMLElement, scale: () => number, first: Side, foe: Foe = foeOf('smoke')) {
    this.root = root;
    this.scale = scale;
    this.foe = foe;
    this.s = newGame(Math.random, first, foe.wax, [RULES.health, foe.health]);
    this.view = { health: [...this.s.health], matches: [...this.s.matches], wax: this.s.wax };
    root.innerHTML = hudHTML(foe, foe.wax);
    root.dataset.foe = foe.id;
    this.listen();
  }

  leave() {
    this.gone = true;
    this.off.abort();
    clearTimeout(this.talkTimer);
    for (const stop of this.stoppers) stop();
  }

  /** Plays the whole match. Resolves with null if the player walks away. */
  async run(): Promise<Result | null> {
    try {
      this.hud();
      this.panel('');
      this.say(this.line('open'), 3600);
      if (!settings.knowsRules) {
        await this.caption('Get his health to 0', 'Pick a card. It says what it does. Drop it on a lane, or set it face down. End your turn and your cards hit.');
        save({ knowsRules: true });
      }
      for (let i = 0; i < RULES.hand; i++) for (const side of [YOU, SMOKE] as Side[]) {
        const held = this.s.hands[side][i];
        this.deal(side, held.uid, held.id);
        sound('draw');
        await this.wait(110);
      }
      await this.wait(700);
      while (!this.s.over) await (this.s.turn === YOU ? this.yourTurn() : this.smokeTurn());
      this.status();
      await this.wait(1500);
      const { winner } = this.s.over;
      if (winner === YOU) this.say(this.line('lose'), 0); else if (winner === SMOKE) this.say(this.line('win'), 0);
      return { winner, health: [Math.max(0, this.s.health[0]), Math.max(0, this.s.health[1])], turns: this.s.turnCount, gotAway: this.gotAway, caught: this.s.caught[SMOKE], lies: this.lies, calls: this.calls, blew: this.blew, honestWin: winner === YOU && this.lies === 0 };
    } catch (e) {
      if (e === LEFT) return null;
      throw e;
    } finally {
      this.off.abort();
    }
  }

  // Turns

  private async yourTurn() {
    while (this.s.turn === YOU && !this.s.over) {
      const a = await this.hold<Action>(done => { this.act = done; this.status(); this.layoutHand(); });
      this.act = null;
      this.select(null);
      this.status();
      if (a.t === 'end') await this.show(endTurn(this.s));
      else if (a.t === 'blow') { this.blew = true; await this.puff(YOU); }
      else if (a.t === 'call') await this.strike(YOU, a.lane);
      else if (a.t === 'set') await this.show(setCard(this.s, YOU, a.uid, a.lane));
      else await this.playYours(a);
    }
  }

  private async playYours(a: Extract<Action, { t: 'play' }>) {
    const held = this.s.hands[YOU].find(c => c.uid === a.uid)!;
    await this.show(play(this.s, YOU, a.uid, a.lane, a.claim));
    if (!this.s.pending) return;
    await this.wait(750 + Math.random() * 500);
    if (canCall(this.s, SMOKE, a.lane) && doubts(this.s, SMOKE, a.lane, this.foe.temper, Math.random)) {
      this.say(this.line('calling'));
      await this.wait(500);
      await this.strike(SMOKE, a.lane);
      return;
    }
    if (a.claim !== held.id) { this.gotAway++; this.lies++; }
    if (Math.random() < 0.6) this.say(this.line('passes'), 1800);
    await this.show(believe(this.s));
  }

  private async smokeTurn() {
    this.status();
    await this.wait(700);
    // Behind in the light, he would rather play in the dark.
    if (canBlow(this.s, SMOKE) && this.s.wax > RULES.sidesDark && this.s.health[SMOKE] - this.s.health[YOU] < -3) {
      this.say(this.line('blow'), 2200);
      await this.wait(500);
      await this.puff(SMOKE);
      await this.wait(600);
    }
    for (let lane = 0; lane < 3 && !this.s.over; lane++) {
      if (!canCall(this.s, SMOKE, lane) || !doubts(this.s, SMOKE, lane, this.foe.temper, Math.random)) continue;
      this.say(this.line('calling'));
      await this.wait(600);
      await this.strike(SMOKE, lane);
      await this.wait(500);
    }
    while (!this.s.over) {
      const p = plan(this.s, SMOKE, this.foe.temper, Math.random);
      if (!p) break;
      await this.wait(500 + Math.random() * 500);
      const real = this.s.hands[SMOKE].find(c => c.uid === p.uid)!.id;
      if (p.set) {
        this.say('I will wait.', 1600);
        await this.show(setCard(this.s, SMOKE, p.uid, p.lane));
        continue;
      }
      const before = p.claim && (this.s.known[SMOKE].includes(p.claim) || this.s.lanes[SMOKE].some(u => u?.claim === p.claim));
      const events = play(this.s, SMOKE, p.uid, p.lane, p.claim);
      if (p.claim) {
        const name = CARDS[p.claim].name;
        const again = this.foe.lines.again;
        this.say(before && again.length ? pick(again) : pick(this.foe.declare(name)), 0);
        // His tell. Mostly right, never certain.
        if (Math.random() < (p.claim === real ? 0.2 : 0.7)) this.nervous();
      }
      await this.show(events);
      if (!this.s.pending) continue;
      if (canCall(this.s, YOU, p.lane)) {
        const strike = await this.hold<boolean>(done => { this.answer = done; this.ask(p.lane, p.claim!); });
        this.answer = null;
        this.calm();
        this.hush();
        this.status();
        if (strike) { await this.strike(YOU, p.lane); continue; }
      } else await this.wait(1500);
      this.calm();
      this.hush();
      await this.show(believe(this.s));
    }
    if (this.s.over) return;
    await this.wait(400);
    await this.show(endTurn(this.s));
  }

  private async strike(by: Side, lane: number) {
    const foe: Side = by === YOU ? SMOKE : YOU;
    const piece = [...this.pieces.values()].find(p => p.side === foe && p.lane === lane && p.claim && (!this.s.pending || p.uid === this.s.pending.card.uid));
    const events = call(this.s, by, lane);
    if (by === YOU) this.calls++;
    this.view.matches[by] = this.s.matches[by];
    this.hud();
    sound('strike');
    const at = piece ?? { x: LANE_X[lane], y: ROW_Y[foe] };
    const light = this.$('.match-light');
    light.style.transform = `translate(${at.x}px,${at.y}px)`;
    light.classList.add('on');
    const stick = element('<div class="stick"><img class="flame" src="art/hat-flame.webp" alt=""><img src="art/matchstick.webp" alt=""></div>');
    this.root.append(stick);
    const from = by === YOU ? 900 : 60;
    stick.animate([
      { transform: `translate(${at.x + 60}px,${from}px) rotate(-40deg)`, opacity: 0 },
      { transform: `translate(${at.x + 74}px,${at.y + 20}px) rotate(-16deg)`, opacity: 1 },
    ], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
    await this.wait(720);
    await this.show(events);
    light.classList.remove('on');
    stick.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).onfinish = () => stick.remove();
  }

  // Showing what the engine did

  private async show(events: Event[]) {
    for (const e of events) await this.showOne(e);
    this.sync();
  }

  private async showOne(e: Event) {
    switch (e.t) {
      case 'draw': {
        const held = this.s.hands[e.side].find(c => c.uid === e.uid)!;
        this.deal(e.side, e.uid, held.id);
        sound('draw');
        return this.wait(320);
      }
      case 'place': {
        const p = this.toTable(e.uid, e.lane, null);
        await this.wait(230);
        this.paint(p);
        this.land(p);
        return this.wait(260);
      }
      case 'set': {
        const p = this.toTable(e.uid, e.lane, null);
        p.set = true;
        this.paint(p);
        sound('down');
        this.bounce(p);
        this.panel(`<h1>Face down</h1><p>It waits. It flips when that lane is hit.</p>`);
        return this.wait(520);
      }
      case 'flip': {
        const p = this.pieces.get(e.uid);
        if (!p) return;
        p.set = false;
        p.claim = null;
        await this.flip(p, unitHTML(e.real, p.hp, UNIT_W));
        sound('caught');
        this.panel(`<h1>${CARDS[e.real].name}</h1><p>${CARDS[e.real].rule}</p>`);
        return this.wait(480);
      }
      case 'effect': {
        this.panel(`<h1>${CARDS[this.pieces.get(e.uid)?.id ?? 'bogeye'].name}</h1><p>${e.text}</p>`);
        return this.wait(420);
      }
      case 'heal': {
        this.view.health[e.side] += e.amount;
        this.hud();
        return this.wait(280);
      }
      case 'declare': {
        const p = this.toTable(e.uid, e.lane, e.claim);
        this.paint(p);
        await this.wait(240);
        sound('down');
        this.bounce(p);
        return this.wait(260);
      }
      case 'spell': {
        let p = this.pieces.get(e.uid);
        if (!p) return;
        if (p.lane === null) { p = this.toTable(e.uid, e.lane, null); this.paint(p); await this.wait(420); }
        sound('spell');
        const foe: Side = e.side === YOU ? SMOKE : YOU;
        p.y = e.target === null ? (foe === SMOKE ? 250 : 760) : ROW_Y[foe];
        p.s = 0.7;
        this.move(p, 220);
        await this.wait(200);
        this.damage(e.target, foe, e.damage);
        this.drop(p);
        return this.wait(520);
      }
      case 'hit': {
        const p = this.pieces.get(e.uid);
        const foe: Side = e.side === YOU ? SMOKE : YOU;
        const reach = (e.side === YOU ? -1 : 1) * (e.target === null ? 150 : 84);
        p?.body.animate([
          { transform: 'none' },
          { transform: `translateY(${-reach * 0.22}px) scale(1.05)`, offset: 0.35 },
          { transform: `translateY(${reach}px)`, offset: 0.6, easing: 'ease-out' },
          { transform: 'none' },
        ], { duration: 460, easing: 'ease-in' });
        if (p) p.el.style.zIndex = '20';
        await this.wait(265);
        this.damage(e.target, foe, e.damage);
        await this.wait(330);
        if (p) p.el.style.zIndex = '';
        return;
      }
      case 'die': {
        const p = this.pieces.get(e.uid);
        if (!p) return;
        if (e.claim && e.claim !== e.real) {
          await this.flip(p, unitHTML(e.real, 0, UNIT_W));
          await this.wait(420);
        }
        sound('die');
        this.drop(p);
        return this.wait(280);
      }
      case 'caught': {
        const p = this.pieces.get(e.uid);
        if (!p) return;
        await this.flip(p, unitHTML(e.real, CARDS[e.real].hp, UNIT_W));
        sound(e.side === SMOKE ? 'caught' : 'wrong');
        if (e.side === SMOKE) { this.face('caught'); this.say(this.line('caught'), 2600); }
        else this.say(this.line('gotYou'), 2600);
        this.panel(`<h1>${e.side === SMOKE ? 'Caught' : 'Caught you'}</h1><p>It was ${an(CARDS[e.real].name)}, not ${an(CARDS[e.claim].name)}. The card burns.</p>`);
        await this.wait(650);
        await this.burn(p);
        await this.wait(500);
        this.face('idle');
        return;
      }
      case 'honest': {
        const p = this.pieces.get(e.uid);
        if (!p) return;
        p.claim = null;
        await this.flip(p, unitHTML(e.real, p.hp, UNIT_W));
        const caller: Side = e.side === YOU ? SMOKE : YOU;
        sound(caller === YOU ? 'wrong' : 'caught');
        this.say(this.line(caller === YOU ? 'honest' : 'wrongYou'), 2600);
        this.panel(`<h1>${caller === YOU ? 'It was true' : 'He was wrong'}</h1><p>${CARDS[e.real].name} hits ${caller === YOU ? 'you' : 'him'} for ${e.damage}.</p>`);
        await this.wait(450);
        this.damage(null, caller, e.damage);
        return this.wait(900);
      }
      case 'blow':
        return this.wait(200);
      case 'wax':
        this.view.wax -= e.amount;
        this.hud();
        return this.wait(260);
      case 'dark':
        sound('dark');
        this.light();
        for (const p of this.pieces.values()) if (p.lane !== null) this.shade(p);
        if (this.foe.id === 'smoke') this.say(e.what === 'all' ? 'Now we can talk.' : 'Ah. Much better.', 2800);
        return this.caption(e.what === 'all' ? 'Lights out' : 'The sides go dark', e.what === 'all' ? 'One last turn each' : 'Cards there go face down. Say what you like.');
      case 'turn':
        this.status();
        return this.wait(180);
      case 'finale':
        this.panel('');
        this.cardsUp = true;
        this.light();
        for (const p of this.pieces.values()) this.shade(p);
        await this.caption('Cards up', 'Liars burn. The rest hit once more.');
        // The engine only reports the liars, so the honest cards turn over here.
        for (const p of this.pieces.values()) if (p.claim === p.id) {
          p.claim = null;
          await this.flip(p, unitHTML(p.id, p.hp, UNIT_W));
          await this.wait(160);
        }
        return;
      case 'over':
        return;
    }
  }

  private damage(target: number | null, foe: Side, amount: number) {
    const p = target === null ? undefined : this.pieces.get(target);
    let x: number, y: number;
    if (p) {
      p.hp -= amount;
      const hp = p.body.querySelector('.hp b');
      if (hp) { hp.textContent = String(Math.max(0, p.hp)); hp.parentElement!.classList.add('hurt'); }
      p.el.animate([{ translate: '0' }, { translate: '-9px 3px' }, { translate: '8px -2px' }, { translate: '-4px 0' }, { translate: '0' }], 240);
      [x, y] = [p.x, p.y - 30];
      sound('hit');
    } else {
      this.view.health[foe] -= amount;
      this.hud();
      const badge = this.$(foe === YOU ? '.your-health' : '.smoke-health');
      badge.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28) rotate(-5deg)' }, { transform: 'scale(1)' }], 300);
      if (foe === YOU) this.root.animate([{ translate: '0' }, { translate: '-10px 6px' }, { translate: '8px -5px' }, { translate: '-4px 2px' }, { translate: '0' }], 300);
      else this.$('.mister:not(.lit)').animate([{ translate: '0' }, { translate: '0 -14px' }, { translate: '0' }], 260);
      [x, y] = foe === YOU ? [330, 860] : [1120, 210];
      sound('hurt');
    }
    const n = element(`<b class="number" style="left:${x}px;top:${y}px">-${amount}</b>`);
    this.root.append(n);
    n.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
      { transform: 'translate(-50%,-70%) scale(1.15)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-90%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-130%) scale(1)', opacity: 0 },
    ], { duration: 950 }).onfinish = () => n.remove();
  }

  // Cards on screen

  private deal(side: Side, uid: number, id: CardId) {
    const el = element(`<div class="piece" data-uid="${uid}"><div class="body"></div></div>`);
    const p: Piece = { uid, side, id, el, body: el.firstElementChild as HTMLElement, lane: null, claim: null, set: false, hp: CARDS[id].hp, x: side === YOU ? 1500 : 960, y: side === YOU ? 1260 : -160, a: 20, s: 1 };
    this.pieces.set(uid, p);
    this.$(side === YOU ? '.hand' : '.smoke-hand').append(el);
    if (side === YOU) {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `${CARDS[id].name}, costs ${CARDS[id].cost}`);
    }
    this.paint(p);
    this.move(p, 0);
    void el.offsetWidth;
    this.layoutHand();
  }

  private toTable(uid: number, lane: number, claim: CardId | null) {
    const p = this.pieces.get(uid)!;
    p.lane = lane;
    p.claim = claim;
    p.hp = CARDS[claim ?? p.id].hp;
    p.el.removeAttribute('tabindex');
    p.el.classList.add('down');
    p.x = LANE_X[lane];
    // A spell needs no lane of its own, so it hovers between the two rows.
    p.y = CARDS[claim ?? p.id].spell ? (ROW_Y[0] + ROW_Y[1]) / 2 : ROW_Y[p.side];
    p.a = (uid % 5) - 2;
    p.s = 1;
    const at = p.el.style.transform;
    this.$('.table').append(p.el);
    p.el.style.transition = 'none';
    p.el.style.transform = at;
    void p.el.offsetWidth;
    this.move(p, 230);
    this.layoutHand();
    return p;
  }

  private paint(p: Piece) {
    if (p.lane === null) p.body.innerHTML = p.side === YOU ? cardHTML(p.id, HAND_W) : backHTML(128);
    else if (p.set) p.body.innerHTML = backHTML(UNIT_W);
    else if (p.claim) p.body.innerHTML = backHTML(UNIT_W, { id: p.claim, hp: p.hp, truth: p.side === SMOKE ? undefined : p.claim === p.id ? 'and it is' : `really ${CARDS[p.id].name}` });
    else p.body.innerHTML = unitHTML(p.id, p.hp, UNIT_W);
    this.shade(p);
  }

  private shade(p: Piece) {
    p.el.classList.toggle('dim', p.lane !== null && !this.cardsUp && !laneLit(this.s, p.lane));
  }

  private move(p: Piece, ms = 260) {
    p.el.style.transition = ms ? `transform ${ms}ms cubic-bezier(.2,.8,.3,1)` : 'none';
    p.el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) rotate(${p.a}deg) scale(${p.s})`;
  }

  private layoutHand() {
    const yours = this.s.hands[YOU].flatMap(c => this.pieces.get(c.uid) ?? []).filter(p => p.lane === null);
    const gap = Math.min(158, 1000 / Math.max(1, yours.length));
    yours.forEach((p, i) => {
      const k = i - (yours.length - 1) / 2;
      const up = p.uid === this.selected || p.uid === this.hovered;
      p.el.style.zIndex = String(up ? 50 : i);
      p.el.classList.toggle('chosen', p.uid === this.selected);
      p.el.classList.toggle('idle', !!this.act && !this.playable(p.uid));
      if (this.drag?.uid === p.uid && this.drag.moved) return;
      p.x = 960 + k * gap;
      p.y = up ? 790 : HAND_Y + k * k * 5;
      p.a = up ? 0 : k * 2.6;
      p.s = up ? 1.36 : 1;
      this.move(p, 200);
    });
    const his = this.s.hands[SMOKE].flatMap(c => this.pieces.get(c.uid) ?? []).filter(p => p.lane === null);
    his.forEach((p, i) => {
      const left = i % 2 === 0;
      const step = Math.floor(i / 2);
      p.x = left ? 716 - step * 104 : 1310 + step * 104;
      p.y = 88 - step * 10;
      p.a = (left ? -5 : 5) * (1 + step * 0.5);
      p.s = 1;
      this.move(p, 260);
    });
  }

  private land(p: Piece) { sound('place'); this.bounce(p); }

  private bounce(p: Piece) {
    p.body.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(.96)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
  }

  private async flip(p: Piece, html: string) {
    sound('down');
    p.el.classList.remove('dim');
    await this.anim(p.body, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0) translateY(-14px)' }], 130, 'ease-in');
    p.body.innerHTML = html;
    await this.anim(p.body, [{ transform: 'scaleX(0) translateY(-14px)' }, { transform: 'scaleX(1)' }], 150, 'ease-out');
  }

  private drop(p: Piece) {
    this.pieces.delete(p.uid);
    p.el.style.pointerEvents = 'none';
    p.body.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(46px) rotate(${p.uid % 2 ? 9 : -9}deg) scale(.72)`, opacity: 0 }], { duration: 330, easing: 'ease-in', fill: 'forwards' }).onfinish = () => p.el.remove();
  }

  /** Eats the card away with a hard orange edge. */
  private async burn(p: Piece) {
    sound('burn');
    this.pieces.delete(p.uid);
    const [keep, ember] = ['burn-keep', 'burn-ember'].map(id => document.getElementById(id)!);
    document.getElementById('burn-noise')!.setAttribute('seed', String(p.uid));
    const level = (el: Element, t: number) => el.setAttribute('values', `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  16 0 0 0 ${(-16 * t).toFixed(3)}`);
    p.body.style.filter = 'url(#burn)';
    const start = performance.now();
    await new Promise<void>(done => {
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / 900);
        const t = 0.16 + k * 0.66;
        level(keep, t);
        level(ember, t - 0.055);
        if (k < 1 && !this.gone) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    p.el.remove();
    if (this.gone) throw LEFT;
  }

  /** The engine is always right: put the screen back in line with it. */
  private sync() {
    this.view = { health: [...this.s.health], matches: [...this.s.matches], wax: this.s.wax };
    const alive = new Set<number>();
    for (const side of [YOU, SMOKE] as Side[]) {
      for (const c of this.s.hands[side]) alive.add(c.uid);
      this.s.lanes[side].forEach(u => {
        if (!u) return;
        alive.add(u.uid);
        const p = this.pieces.get(u.uid);
        if (!p) return;
        if (p.claim !== u.claim || p.hp !== u.hp || p.set !== u.set) { p.claim = u.claim; p.hp = u.hp; p.set = u.set; this.paint(p); }
      });
    }
    if (this.s.pending) alive.add(this.s.pending.card.uid);
    for (const p of [...this.pieces.values()]) if (!alive.has(p.uid)) this.drop(p);
    this.hud();
    this.layoutHand();
  }

  // Around the table

  private hud() {
    const { health, matches, wax } = this.view;
    this.$('.your-health').textContent = String(Math.max(0, health[0]));
    this.$('.smoke-health').textContent = String(Math.max(0, health[1]));
    for (const [sel, n] of [['.your-matches', matches[0]], ['.smoke-matches', matches[1]]] as const) {
      const el = this.$(sel);
      if (el.children.length !== n) el.innerHTML = Array.from({ length: n }, (_, i) => `<img src="art/matchstick.webp" alt="" style="rotate:${[5, -4, 7][i]}deg">`).join('');
      el.setAttribute('aria-label', `${n} matches left`);
    }
    this.$('.candle .left b').textContent = String(wax);
    const candle = this.$('.candle');
    candle.style.setProperty('--h', `${waxHeight(wax, this.foe.wax)}px`);
    candle.classList.toggle('out', wax === 0);
    candle.classList.toggle('low', wax > 0 && wax <= 6);
    setGloom(wax === 0 ? 1 : 1 - wax / RULES.wax);
    this.light();
  }

  private light() {
    this.root.dataset.light = this.cardsUp || this.view.wax > RULES.sidesDark ? 'all' : this.view.wax > 0 ? 'middle' : 'none';
  }

  private status() {
    const s = this.s;
    if (s.over) { this.panel(''); return; }
    const [you, him] = s.burned;
    const tally = `<div class="tally"><span>You burned<b>${you}</b></span><span>He burned<b>${him}</b></span></div>`;
    const last = s.lastTurns !== null;
    this.$('.end').toggleAttribute('disabled', !this.act);
    this.root.classList.toggle('yours', !!this.act);
    if (s.turn === SMOKE) { this.panel(`<h1>${last ? 'His last turn' : 'His turn'}</h1>${tally}`); return; }
    const can = canPlay(s, YOU);
    const any = can && s.hands[YOU].some(c => this.playable(c.uid));
    this.$('.end').classList.toggle('ready', !!this.act && !any);
    const held = this.selected === null ? undefined : s.hands[YOU].find(c => c.uid === this.selected);
    const text = !can ? 'You have burned more wax than he has. End your turn, and your cards hit.'
      : !any ? 'Nothing left to play. End your turn, and your cards hit.'
        : held ? `Drop ${CARDS[held.id].name} on a lane. A lit lane can also take it face down.`
          : 'Pick a card. Each card says what it does. Then end your turn: your cards hit straight ahead.';
    const blowNow = canBlow(s, YOU) && !!this.act;
    const b = this.$('.blow');
    b.hidden = !blowNow;
    const dark = s.lanes[SMOKE].some(u => u?.claim) && s.matches[YOU] > 0 ? '<p class="hint">His face-down card: click it if you think he is lying.</p>' : '';
    const setBtn = held && [0, 1, 2].some(lane => canSet(s, YOU, lane)) && !!this.act
      ? sign('Set face down', 'teal', 'set', 'position:relative;width:320px;height:78px;margin-top:18px', 36, -1)
      : '';
    const rule = held ? `<p class="rule-now">${CARDS[held.id].rule}</p>` : '';
    this.panel(`<h1>${last ? 'Your last turn' : 'Your turn'}</h1><p class="goal">Get his health to 0. If the candle dies first, more health wins.</p><p>${text}</p>${rule}${setBtn}${tally}${dark}`);
  }

  private panel(html: string) { this.$('.panel').innerHTML = html; }

  private ask(lane: number, claim: CardId, already = false) {
    const c = CARDS[claim];
    const seen = this.s.known[SMOKE].filter(id => id === claim).length;
    const others = this.s.lanes[SMOKE].filter((u, i) => u?.claim === claim && i !== lane).length;
    const clue = [`His deck holds ${c.copies === 1 ? 'one' : c.copies === 2 ? 'two' : 'three'}.`, seen ? `You have seen ${seen}.` : 'You have seen none yet.', others ? `He says ${others === 1 ? 'one more is' : `${others} more are`} face down.` : ''].join(' ');
    this.panel(`${already ? `<h2>${c.name}?</h2>` : ''}
      ${sign('Liar!', 'orange', 'liar', 'position:relative;width:350px;height:118px', 78, -1.5)}
      ${sign(already ? 'Never mind' : 'Let it pass', 'grey', 'pass', 'position:relative;width:350px;height:82px;margin-top:28px', 44, 0.6)}
      <p class="hint">${clue}<br>If you are wrong, it hits you for ${c.atk}.</p>`);
  }

  private line(kind: keyof Foe['lines']) { return pick(this.foe.lines[kind].length ? this.foe.lines[kind] : ['...']); }

  /** Someone blows: the flame bends, the candle drops. */
  private async puff(by: Side) {
    sound('dark');
    const flame = this.$('.candle .flame');
    flame.classList.add('blown');
    this.$('.mister:not(.lit)').animate([{ translate: '0' }, { translate: by === SMOKE ? '0 10px' : '0' }, { translate: '0' }], 400);
    await this.show(blow(this.s, by));
    await this.wait(500);
    flame.classList.remove('blown');
  }

  private say(text: string, ms = 2200) {
    const el = this.$('.says');
    clearTimeout(this.talkTimer);
    el.textContent = text;
    el.hidden = false;
    el.animate([{ transform: 'scale(.86) rotate(-2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
    if (ms) this.talkTimer = window.setTimeout(() => this.hush(), ms);
  }

  private hush() { this.$('.says').hidden = true; }
  private nervous() { (this.root.querySelector('.hat-flame') ?? this.$('.tell')).classList.add('nervous'); }
  private calm() { (this.root.querySelector('.hat-flame') ?? this.$('.tell')).classList.remove('nervous'); }

  private face(mood: 'idle' | 'caught') {
    for (const img of this.root.querySelectorAll<HTMLImageElement>('.mister .body, .mister .face')) img.src = `art/${this.foe.id}-${mood}.webp`;
  }

  private async caption(title: string, text: string) {
    const el = this.$('.caption');
    el.innerHTML = `<h1>${title}</h1><p>${text}</p>`;
    el.hidden = false;
    await this.anim(el, [{ opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'none' }], 180, 'ease-out');
    await this.wait(1500);
    await this.anim(el, [{ opacity: 1 }, { opacity: 0 }], 200, 'ease-in');
    el.hidden = true;
  }

  // Input

  private playable(uid: number) {
    return [0, 1, 2].some(lane => this.fits(uid, lane));
  }

  private fits(uid: number, lane: number) {
    const held = this.s.hands[YOU].find(c => c.uid === uid);
    if (!held) return false;
    return laneLit(this.s, lane) ? canPlaceIn(this.s, YOU, lane, held.id) : CARD_IDS.some(id => canPlaceIn(this.s, YOU, lane, id));
  }

  private select(uid: number | null) {
    this.selected = uid;
    this.markLanes(uid);
    this.layoutHand();
    if (this.act) this.status();
  }

  private markLanes(uid: number | null) {
    if (uid === null) this.root.classList.remove('setting');
    this.root.classList.toggle('aiming', uid !== null);
    this.root.querySelectorAll<HTMLButtonElement>('.lane').forEach((el, lane) => {
      const setting = this.root.classList.contains('setting');
      el.disabled = uid === null || (setting ? !canSet(this.s, YOU, lane) : !this.fits(uid, lane));
      const held = this.s.hands[YOU].find(c => c.uid === uid);
      el.classList.toggle('spell', !!held && laneLit(this.s, lane) && !!CARDS[held.id].spell);
      el.classList.toggle('over', lane === this.target);
    });
  }

  private armSet() {
    if (this.selected === null || !this.act) return;
    this.root.classList.add('setting');
    sound('click');
    this.panel(`<h1>Set it</h1><p>Pick a lit lane. The card stays face down and flips when he hits that lane.</p>`);
    this.markLanes(this.selected);
  }

  private trySet(uid: number, lane: number) {
    this.root.classList.remove('setting');
    if (!this.act || !canSet(this.s, YOU, lane)) { this.select(null); this.status(); return; }
    this.act({ t: 'set', uid, lane });
  }

  private tryPlay(uid: number, lane: number) {
    if (!this.act || !this.fits(uid, lane)) { this.select(null); return; }
    if (laneLit(this.s, lane)) this.act({ t: 'play', uid, lane, claim: null });
    else this.chooseClaim(uid, lane);
  }

  private chooseClaim(uid: number, lane: number) {
    this.select(uid);
    const real = this.s.hands[YOU].find(c => c.uid === uid)!.id;
    const known = this.s.known[YOU];
    const options = CARD_IDS.map(id => {
      const ok = canPlaceIn(this.s, YOU, lane, id);
      const seen = known.filter(k => k === id).length;
      const note = id === real ? 'the truth' : seen ? `he has seen ${seen} of ${CARDS[id].copies}` : `${CARDS[id].copies} in your deck`;
      return `<button class="option${id === real ? ' true' : ''}" data-claim="${id}" ${ok ? '' : 'disabled'} aria-label="Say it is ${an(CARDS[id].name)}">${cardHTML(id, 188)}<span>${note}</span></button>`;
    }).join('');
    const el = element(`<div class="claims" role="dialog" aria-label="Say what it is"><h1>What do you tell him?</h1><p>It goes face down and fights as whatever you say. It burns ${RULES.darkCost} wax either way.</p><div class="options">${options}</div><button class="text" data-do="cancel">Take it back</button></div>`);
    this.root.append(el);
    sound('click');
    el.addEventListener('click', e => {
      const claim = (e.target as Element).closest<HTMLElement>('[data-claim]')?.dataset.claim as CardId | undefined;
      const cancel = e.target === el || (e.target as Element).closest('[data-do=cancel]');
      if (!claim && !cancel) return;
      e.stopPropagation();
      el.remove();
      if (claim && this.act) this.act({ t: 'play', uid, lane, claim });
      else this.select(null);
    });
  }

  private point(e: PointerEvent) {
    const box = this.root.getBoundingClientRect();
    return { x: (e.clientX - box.left) / this.scale(), y: (e.clientY - box.top) / this.scale() };
  }

  private listen() {
    const opts = { signal: this.off.signal };
    const pieceOf = (t: EventTarget | null) => {
      const uid = (t as Element | null)?.closest?.<HTMLElement>('.piece')?.dataset.uid;
      return uid ? this.pieces.get(Number(uid)) : undefined;
    };
    const hand = this.$('.hand');

    hand.addEventListener('pointerover', e => {
      const p = pieceOf(e.target);
      if (p && !this.drag && this.hovered !== p.uid) { this.hovered = p.uid; this.layoutHand(); }
    }, opts);
    hand.addEventListener('pointerout', e => {
      if (!this.drag && !pieceOf(e.relatedTarget)) { this.hovered = null; this.layoutHand(); }
    }, opts);
    hand.addEventListener('focusin', e => { this.hovered = (e.target as Element).matches(':focus-visible') ? pieceOf(e.target)?.uid ?? null : this.hovered; this.layoutHand(); }, opts);
    hand.addEventListener('focusout', () => { this.hovered = null; this.layoutHand(); }, opts);
    hand.addEventListener('pointerdown', e => {
      const p = pieceOf(e.target);
      if (!p || !this.act || e.button) return;
      if (!this.playable(p.uid)) { sound('closed'); return; }
      this.drag = { uid: p.uid, ...this.point(e), moved: false };
    }, opts);
    window.addEventListener('pointermove', e => {
      const d = this.drag;
      const p = d && this.pieces.get(d.uid);
      if (!d || !p) return;
      const at = this.point(e);
      if (!d.moved && Math.hypot(at.x - d.x, at.y - d.y) < 12) return;
      if (!d.moved) { d.moved = true; this.selected = d.uid; this.root.classList.add('dragging'); }
      const lane = at.y < 760 && at.y > 180 ? LANE_X.findIndex(x => Math.abs(x - at.x) < 122) : -1;
      this.target = lane >= 0 && this.fits(d.uid, lane) ? lane : null;
      this.markLanes(d.uid);
      Object.assign(p, { x: at.x, y: at.y, a: 0, s: this.target === null ? 1.12 : 0.94 });
      this.move(p, 60);
    }, opts);
    const release = (e: PointerEvent) => {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      this.hovered = null;
      this.root.classList.remove('dragging');
      const lane = this.target;
      this.target = null;
      if (!d.moved) { sound('click'); this.select(this.selected === d.uid ? null : d.uid); }
      else if (lane !== null && e.type === 'pointerup') this.tryPlay(d.uid, lane);
      else this.select(null);
    };
    window.addEventListener('pointerup', release, opts);
    window.addEventListener('pointercancel', release, opts);

    this.root.addEventListener('click', e => {
      const t = e.target as Element;
      const lane = t.closest<HTMLElement>('.lane')?.dataset.lane;
      if (lane && this.selected !== null) {
        if (this.root.classList.contains('setting')) this.trySet(this.selected, Number(lane));
        else this.tryPlay(this.selected, Number(lane));
        return;
      }
      const action = t.closest<HTMLElement>('[data-do]')?.dataset.do;
      if (action === 'end') this.end();
      if (action === 'blow' && this.act && canBlow(this.s, YOU)) this.act({ t: 'blow' });
      if (action === 'set' && this.selected !== null) this.armSet();
      if (action === 'liar' || action === 'pass') this.reply(action === 'liar');
      const p = pieceOf(t);
      if (p && p.side === SMOKE && p.lane !== null && this.act && canCall(this.s, YOU, p.lane)) this.accuse(p.lane);
    }, opts);

    window.addEventListener('keydown', e => {
      const claims = this.root.querySelector('.claims');
      if (e.key === 'Escape') {
        if (claims) { claims.remove(); this.select(null); e.stopImmediatePropagation(); }
        else if (this.selected !== null || this.accused !== null) { this.accused = null; this.select(null); this.status(); e.stopImmediatePropagation(); }
        return;
      }
      if (claims || e.repeat || document.querySelector('.over-all')) return;
      if (e.key.toLowerCase() === 'e') this.end();
      if ((e.key === 'Enter' || e.key === ' ') && (e.target as Element).matches?.('.hand .piece')) {
        const p = pieceOf(e.target)!;
        e.preventDefault();
        if (this.act && this.playable(p.uid)) this.select(this.selected === p.uid ? null : p.uid);
      }
    }, { ...opts, capture: true });
  }

  private accuse(lane: number) {
    this.accused = lane;
    this.select(null);
    sound('click');
    this.ask(lane, this.s.lanes[SMOKE][lane]!.claim!, true);
  }

  private reply(strike: boolean) {
    if (this.answer) { if (!strike) sound('click'); this.answer(strike); return; }
    const lane = this.accused;
    this.accused = null;
    if (lane === null || !this.act) return;
    if (strike) this.act({ t: 'call', lane });
    else { sound('click'); this.status(); }
  }

  private end() {
    if (!this.act) return;
    sound('click');
    this.accused = null;
    this.act({ t: 'end' });
  }

  // Waiting

  private $(sel: string) { return this.root.querySelector<HTMLElement>(sel)!; }

  private hold<T>(start: (done: (v: T) => void) => void) {
    return new Promise<T>((resolve, reject) => {
      const stop = () => reject(LEFT);
      this.stoppers.add(stop);
      start(v => { this.stoppers.delete(stop); resolve(v); });
    });
  }

  private wait(ms: number) {
    if (this.gone) return Promise.reject(LEFT);
    return this.hold<void>(done => { setTimeout(done, ms); });
  }

  private async anim(el: HTMLElement, frames: Keyframe[], duration: number, easing: string) {
    el.animate(frames, { duration, easing, fill: 'none' });
    await this.wait(duration - 12);
  }
}
