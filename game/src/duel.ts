import { anomalyOf, scoreRow, scoringColumns } from './rules/anomalies.ts';
import { choosePlan, lineFor, PROFILES, tellFor } from './rules/bot.ts';
import { CARDS, needOf, type Face } from './rules/cards.ts';
import { RULES } from './rules/config.ts';
import {
  aimsFor, createMatch, isLit, moveLegal, placementError, planError, replay, resolveRound, seats,
  type GameEvent, type MatchState, type Move, type Plan, type Side,
} from './rules/engine.ts';
import { forecast } from './rules/forecast.ts';
import { targetCells } from './rules/targeting.ts';
import { decksFor } from './rules/rivals.ts';
import { emptyPlan } from './rules/types.ts';
import type { Foe } from './foes.ts';
import { setGloom, sound } from './audio.ts';
import { save, settings } from './settings.ts';
import { S } from './strings.ts';
import { backHTML, faceCardHTML, unitHTML } from './ui.ts';

export interface DuelResult {
  outcome: 'win' | 'loss' | 'draw';
  stars: [number, number];
  rounds: number;
  seed: number;
  voluntary: number;
  cheese: boolean;
  vialStar: boolean;
  wrongPlace: boolean;
  lastDrop: boolean;
  tookStar: boolean;
  playedLight: boolean;
  playedShadow: boolean;
  starAnomalies: string[];
  sealed: boolean;
  inverted: boolean;
  bogCheese: boolean;
  counterflame: boolean;
  events: GameEvent[];
  plans: Plan[];
}

const COL_X = [548, 728, 908, 1088, 1268];
const FOE_Y = 248;
const YOU_Y = 528;
const UNIT = 132;
const HAND_W = 138;

const pause = (ms: number) => new Promise(done => setTimeout(done, settings.skipAnim || settings.reducedMotion ? 0 : ms));

function eventText(event: GameEvent) {
  if (event.type === 'ANOMALY') return `${anomalyOf(event.id).name}. ${anomalyOf(event.id).rule}`;
  if (event.type === 'DRAW') return event.id ? `${event.side === 0 ? 'You' : 'Rival'} drew a card.` : `${event.side === 0 ? 'You' : 'Rival'} did not draw.`;
  if (event.type === 'CANDLE') return `Candle ${event.from} to ${event.to}.`;
  if (event.type === 'PLAYED') return `${event.side === 0 ? 'You' : 'Rival'} played ${CARDS[event.id].name} in column ${event.col + 1}, ${event.face}.`;
  if (event.type === 'REPLACED') return `${CARDS[event.id].name} was replaced.`;
  if (event.type === 'EFFECT' && event.side === 1 && event.id === 'crow' && event.face === 'light') return 'The rival inspects their next card.';
  if (event.type === 'EFFECT' || event.type === 'FIZZLE') return event.text;
  if (event.type === 'MOVED') return `${CARDS[event.id].name} moved from ${event.from + 1} to ${event.to + 1}.`;
  if (event.type === 'SEEN') return event.side === 0 ? `You saw ${CARDS[event.id].name}.` : 'The rival looked at a card.';
  if (event.type === 'SCORE') return `Score ${event.scores[0]} to ${event.scores[1]}. You: ${event.why[0]}. Rival: ${event.why[1]}.${event.inverted ? ' Light was inverted.' : ''}`;
  if (event.type === 'STAR') return event.side === null ? S.noStar : event.side === 0 ? 'You take the star.' : 'The rival takes the star.';
  if (event.type === 'WAX') return `Wax ${event.wax}. ${event.reason}.`;
  if (event.type === 'LAST_LIGHT') return `Last light. The stars are tied, so the candle burns ${event.wax} more notches.`;
  if (event.type === 'END') return event.outcome === 'win' ? S.win : event.outcome === 'loss' ? S.loss : S.draw;
  if (event.type === 'REVEAL') return 'Both sides reveal.';
  return '';
}

export class Match {
  private root: HTMLElement;
  private foe: Foe;
  private state: MatchState;
  private decks: ReturnType<typeof decksFor>;
  private plan: Plan = emptyPlan();
  private selected: number | null = null;
  private targeting: Face | null = null;
  private busy = false;
  private gone = false;
  private voluntary = 0;
  private cheese = false;
  private vial = false;
  private vialStar = false;
  private wrongPlace = false;
  private tookStar = false;
  private playedLight = false;
  private playedShadow = false;
  private starAnomalies: string[] = [];
  private sealed = false;
  private inverted = false;
  private bogCheese = false;
  private counterflame = false;
  private coach = 0;
  private passing = false;
  private flash = '';
  private roundAnomaly: MatchState['anomaly'] | null = null;
  private off = new AbortController();
  private resolveEnd: ((result: DuelResult | null) => void) | null = null;

  constructor(root: HTMLElement, foe: Foe, seed: number) {
    this.root = root;
    this.foe = foe;
    this.decks = decksFor(foe.id, settings.deck);
    this.state = createMatch(seed, this.decks);
    root.innerHTML = this.shell();
    root.classList.toggle('readable', settings.readable);
    root.classList.toggle('reduce-motion', settings.reducedMotion || settings.skipAnim);
    this.bind();
    this.paint();
    this.say(lineFor(foe.id, 'open', seed));
  }

  leave() {
    this.gone = true;
    this.off.abort();
    this.resolveEnd?.(null);
    this.resolveEnd = null;
  }

  run() {
    return new Promise<DuelResult | null>(done => { this.resolveEnd = done; });
  }

  private shell() {
    return `
      <img class="fill" src="art/table.webp" alt="">
      <div class="shade" aria-hidden="true">${[0, 1, 2, 3, 4].map(c => `<i data-col="${c}" style="left:${COL_X[c] - 10}px"></i>`).join('')}</div>
      <header class="hud">
        <p class="goal">First to 3 stars</p>
        <h1 class="anomaly-name"></h1>
        <p class="anomaly-rule"></p>
        <div class="stars-now" aria-label="Stars"></div>
        <p class="initiative"></p>
        <div class="live-score"><span>You <b class="you-score">0</b></span><span>${this.foe.name} <b class="foe-score">0</b></span></div>
        <p class="score-why"></p>
        <section class="forecast" aria-label="Possible candle positions"></section>
      </header>
      <div class="mister"><img class="body" src="art/${this.foe.id}-idle.webp" alt="${this.foe.name}"></div>
      <div class="rival-hand" aria-label="Rival hand"></div>
      <p class="tell-line" hidden></p>
      <div class="cols">${[0, 1, 2, 3, 4].map(c => `<span class="zone" data-zone="${c}" style="left:${COL_X[c]}px"></span><button class="cell foe-cell" data-side="1" data-col="${c}" style="left:${COL_X[c]}px;top:${FOE_Y}px" aria-label="Rival column ${c + 1}"></button><button class="cell you-cell" data-side="0" data-col="${c}" style="left:${COL_X[c]}px;top:${YOU_Y}px" aria-label="Your column ${c + 1}. Click to play here."></button>`).join('')}</div>
      <div class="board-cards"></div>
      <div class="table-candle"><img class="saucer" src="art/saucer.webp" alt=""><img class="wax" src="art/candle.webp" alt=""><img class="flame" src="art/hat-flame.webp" alt=""></div>
      <img class="girl" src="art/girl.webp" alt="">
      <div class="your-hand"></div>
      <aside class="inspect" hidden></aside>
      <div class="coach-bar">
        <p class="step"></p>
        <p class="coach"></p>
        <div class="moves">
          <button data-move="-1">${S.left}</button>
          <button data-move="0">${S.stay}</button>
          <button data-move="1">${S.right}</button>
        </div>
        <div class="look-choice" hidden>
          <button data-keep="1">Keep on top</button>
          <button data-keep="0">Send to bottom</button>
        </div>
        <p class="preview"></p>
        <p class="says-line"></p>
        <div class="round-actions">
          <button class="text" data-pass>Pass</button>
          <button class="text" data-cancel>Undo</button>
          <button class="text" data-log>${S.log}</button>
          <button class="text" data-replay>Replay</button>
        </div>
      </div>
      <div class="candle">
        <img class="saucer" src="art/saucer.webp" alt="">
        <div class="wax"><img src="art/candle.webp" alt=""></div>
        <img class="flame" src="art/hat-flame.webp" alt="">
        <div class="left"><b></b><span>wax left</span></div>
      </div>
      <button class="end" data-confirm disabled><span>Reveal</span></button>
      <div class="flash" hidden></div>
      <ol class="event-log" hidden></ol>
      <nav class="corner"><button data-do="rules">Rules</button><button data-do="leave">Leave</button></nav>`;
  }

  private bind() {
    const signal = this.off.signal;
    this.root.addEventListener('click', e => {
      if (this.busy || this.state.phase !== 'plan') return;
      const hit = e.target as HTMLElement;
      const keep = hit.closest<HTMLElement>('[data-keep]');
      if (keep) { this.pickLook(keep.dataset.keep === '1'); return; }
      const card = hit.closest<HTMLElement>('[data-uid]');
      if (card?.dataset.uid) { this.pickCard(Number(card.dataset.uid)); return; }
      const cell = hit.closest<HTMLElement>('.cell');
      if (cell) { this.pickCell(Number(cell.dataset.side) as Side, Number(cell.dataset.col)); return; }
      const move = hit.closest<HTMLElement>('[data-move]');
      if (move) { this.pickMove(Number(move.dataset.move) as Move); return; }
      if (hit.closest('[data-pass]')) { this.plan = { ...emptyPlan(), move: this.plan.move }; this.selected = null; this.targeting = null; this.passing = true; this.paint(); return; }
      if (hit.closest('[data-cancel]')) { this.plan = emptyPlan(); this.selected = null; this.targeting = null; this.passing = false; this.paint(); return; }
      if (hit.closest('[data-confirm]')) void this.commit();
      if (hit.closest('[data-log]')) this.root.querySelector('.event-log')!.toggleAttribute('hidden');
      if (hit.closest('[data-replay]')) void this.replayLast();
    }, { signal });
    addEventListener('keydown', e => {
      if (this.gone || this.busy) return;
      if (e.key === 'e' || e.key === 'E') void this.commit();
    }, { signal });
  }

  cancelChoice() {
    if (this.gone || this.busy) return true;
    if (this.selected === null && !this.passing && !this.targeting && this.plan.uid === null && this.plan.move === 0) return false;
    this.plan = emptyPlan();
    this.selected = null;
    this.targeting = null;
    this.passing = false;
    this.paint();
    return true;
  }

  private pickCard(uid: number) {
    this.selected = uid;
    this.passing = false;
    this.plan = { ...emptyPlan(), uid, pass: false, move: this.plan.move };
    this.targeting = null;
    sound('click');
    this.coach = Math.max(this.coach, 1);
    this.paint();
  }

  private pickCell(side: Side, col: number) {
    if (this.targeting && this.selected !== null) {
      this.takeAim(side, col);
      return;
    }
    if (this.selected === null) return;
    const card = this.state.hands[0].find(c => c.uid === this.selected);
    if (!card || side !== 0) return;
    const occupant = this.state.rows[0].find(c => c.col === col);
    const replaceUid = this.state.rows[0].length >= RULES.columns && occupant ? occupant.uid : null;
    const error = placementError(this.state, 0, card.id, col, replaceUid);
    if (error) { this.say(error); return; }
    this.plan.col = col;
    this.plan.pass = false;
    this.plan.replaceUid = replaceUid;
    this.plan.light = {};
    this.plan.shadow = {};
    this.beginTargets();
    this.coach = Math.max(this.coach, 2);
    this.paint();
  }

  private pickLook(keep: boolean) {
    if (!this.targeting) return;
    const aim = this.targeting === 'light' ? this.plan.light : this.plan.shadow;
    aim.keep = keep;
    this.advanceTarget();
    this.paint();
  }

  private beginTargets() {
    const card = this.state.hands[0].find(c => c.uid === this.plan.uid);
    if (!card || this.plan.col === null) return;
    for (const face of ['light', 'shadow'] as Face[]) {
      if (this.armFace(face)) return;
    }
    this.targeting = null;
  }

  private armFace(face: Face) {
    const card = this.state.hands[0].find(c => c.uid === this.plan.uid);
    if (!card || this.plan.col === null) return false;
    const need = needOf(card.id, face);
    const options = aimsFor(this.state, 0, need, this.plan.col);
    if (need === 'look') { this.targeting = face; return true; }
    if (need === 'tie-step' || need === 'none' || !options.length) return false;
    if (options.length === 1) {
      this.plan[face] = { ...options[0] };
      return false;
    }
    this.targeting = face;
    return true;
  }

  private targets() {
    const card = this.state.hands[0].find(c => c.uid === this.plan.uid);
    if (!card || !this.targeting || this.plan.col === null) return [];
    return targetCells(this.state, 0, needOf(card.id, this.targeting), this.plan.col, this.plan[this.targeting]);
  }

  private takeAim(side: Side, col: number) {
    if (!this.targeting) return;
    const target = this.targets().find(t => t.side === side && t.col === col);
    if (!target) { this.say('Choose one of the highlighted targets.'); return; }
    this.plan[this.targeting] = { ...target.aim };
    if (!target.partial) this.advanceTarget();
    this.paint();
  }

  private advanceTarget() {
    const next = this.targeting === 'light' ? 'shadow' : null;
    this.targeting = null;
    if (next) this.armFace(next);
  }

  private pickMove(move: Move) {
    if (!moveLegal(this.state.candle, move)) return;
    this.plan.move = move;
    this.coach = Math.max(this.coach, 3);
    sound('click');
    this.paint();
  }

  private ready() {
    if (this.targeting || (!this.passing && this.selected === null && this.state.hands[0].length > 0)) return false;
    if (!this.plan.pass && (this.plan.uid === null || this.plan.col === null) && this.state.hands[0].length) return false;
    if (this.state.hands[0].length === 0) this.plan.pass = true;
    return !planError(this.state, 0, this.plan.pass ? { ...this.plan, pass: true, uid: null, col: null } : this.plan);
  }

  private async commit() {
    if (this.busy || this.state.phase !== 'plan' || !this.ready()) return;
    this.busy = true;
    this.roundAnomaly = this.state.anomaly;
    const mine = this.plan.pass || this.state.hands[0].length === 0
      ? { ...emptyPlan(), move: this.plan.move }
      : { ...this.plan, pass: false };
    if (mine.move !== 0) this.voluntary += 1;
    const theirs = choosePlan(this.state, 1, PROFILES[this.foe.id], this.state.round);
    const tell = this.root.querySelector<HTMLElement>('.tell-line')!;
    tell.hidden = false;
    tell.textContent = tellFor(theirs, this.foe.id);
    this.say(tell.textContent);
    await pause(700);
    if (this.gone) return;
    const before = this.state.rows[0].map(c => ({ uid: c.uid, lit: isLit(this.state.candle, c.col) }));
    resolveRound(this.state, [mine, theirs]);
    await this.playEvents(this.state.lastRound);
    const played = this.state.lastRound.find(e => e.type === 'PLAYED' && e.side === 0);
    if (played && played.type === 'PLAYED') {
      if (played.face === 'light') this.playedLight = true;
      if (played.face === 'shadow') this.playedShadow = true;
    }
    if (this.state.rows[0].filter(c => c.id === 'cheddar').length >= 3 && this.state.lastRound.some(e => e.type === 'STAR' && e.side === 0)) this.cheese = true;
    this.vial = this.state.lastRound.some(e => e.type === "EFFECT" && e.side === 0 && e.id === "vial" && e.text.includes("removed"));
    if (this.vial && this.state.lastRound.some(e => e.type === 'STAR' && e.side === 0)) this.vialStar = true;
    if (this.state.lastRound.some(e => e.type === 'EFFECT' && e.side === 0 && (e.id === 'vial' || e.id === 'clock') && e.text.includes('seal breaks'))) this.sealed = true;
    if (this.state.lastRound.some(e => e.type === 'EFFECT' && e.side === 0 && e.id === 'smoke' && e.face === 'shadow')) this.inverted = true;
    const star = this.state.lastRound.find(e => e.type === 'STAR');
    if (star && star.type === 'STAR' && star.side === 0) {
      this.tookStar = true;
      if (mine.move !== 0 && mine.move + theirs.move === 0) this.counterflame = true;
      const score = this.state.lastRound.find(e => e.type === 'SCORE');
      if (score && score.type === 'SCORE') this.starAnomalies.push(score.anomaly);
      const pushed = before.filter(b => b.lit && this.state.movedByRival.includes(b.uid));
      if (pushed.some(b => {
        const now = this.state.rows[0].find(c => c.uid === b.uid);
        return now && !isLit(this.state.candle, now.col);
      })) this.wrongPlace = true;
    }
    const bog = this.state.rows[0].find(c => c.id === 'bogeye' && !isLit(this.state.candle, c.col));
    const cheese = this.state.rows[0].find(c => c.id === 'cheddar' && !isLit(this.state.candle, c.col));
    if (bog && cheese && Math.abs(bog.col - cheese.col) === 1) this.bogCheese = true;
    this.plan = emptyPlan();
    this.selected = null;
    this.passing = false;
    this.root.querySelector<HTMLElement>('.tell-line')!.hidden = true;
    this.busy = false;
    this.roundAnomaly = null;
    if (this.gone) return;
    if (this.state.outcome) {
      const lastDrop = this.state.wax === 0 && this.state.outcome === 'win';
      this.finish({
        outcome: this.state.outcome,
        stars: this.state.stars,
        rounds: this.state.plans.length / 2,
        seed: this.state.seed,
        voluntary: this.voluntary,
        cheese: this.cheese,
        vialStar: this.vialStar,
        wrongPlace: this.wrongPlace,
        lastDrop,
        tookStar: this.tookStar,
        playedLight: this.playedLight,
        playedShadow: this.playedShadow,
        starAnomalies: this.starAnomalies,
        sealed: this.sealed,
        inverted: this.inverted,
        bogCheese: this.bogCheese,
        counterflame: this.counterflame,
        events: this.state.log,
        plans: this.state.plans,
      });
      return;
    }
    this.paint();
  }

  private finish(result: DuelResult) {
    if (!settings.tutorialDone) save({ tutorialDone: true });
    this.resolveEnd?.(result);
    this.resolveEnd = null;
  }

  private async playEvents(events: GameEvent[]) {
    for (const event of events) {
      if (this.gone) return;
      this.paint();
      const line = eventText(event);
      if (line && event.type !== 'ANOMALY') this.say(line);
      if (event.type === 'PLAYED') sound('place');
      if (event.type === 'STAR' && event.side !== null) {
        sound('caught');
        this.showFlash(event.side === 0 ? 'Star taken' : 'Rival star');
      }
      if (event.type === 'LAST_LIGHT') this.showFlash('Last light');
      if (event.type === 'CANDLE') sound('down');
      if (event.type === 'SCORE') this.showFlash(`${event.scores[0]} – ${event.scores[1]}`);
      await pause(event.type === 'SCORE' || event.type === 'STAR' || event.type === 'LAST_LIGHT' ? 560 : event.type === 'PLAYED' || event.type === 'CANDLE' || event.type === 'EFFECT' || event.type === 'FIZZLE' ? 250 : 60);
    }
    this.flash = '';
  }

  private showFlash(text: string) {
    this.flash = text;
    const el = this.root.querySelector<HTMLElement>('.flash');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
  }

  private async replayLast() {
    if (this.busy || this.state.plans.length < 2) return;
    this.busy = true;
    const plans = this.state.plans.slice(-2);
    const prior = this.state.plans.slice(0, -2);
    const shown = replay(this.state.seed, prior, this.decks);
    this.roundAnomaly = shown.anomaly;
    resolveRound(shown, [plans[0], plans[1]]);
    const live = this.state;
    this.state = shown;
    await this.playEvents(shown.lastRound);
    this.state = live;
    this.roundAnomaly = null;
    this.busy = false;
    this.paint();
  }

  private say(text: string) {
    const el = this.root.querySelector<HTMLElement>('.says-line')!;
    el.textContent = text;
  }

  private scoring(side: Side, col: number) {
    const candle = this.shownCandle();
    const row = this.state.rows[side].map(c => ({ col: c.col, id: c.id, lit: isLit(candle, c.col) }));
    return scoringColumns(this.roundAnomaly ?? this.state.anomaly, row).has(col);
  }

  private shownCandle() {
    if (this.busy || this.state.phase !== 'plan') return this.state.candle;
    return Math.min(4, Math.max(2, this.state.candle + this.plan.move));
  }

  private paint() {
    const state = this.state;
    const anomalyId = this.roundAnomaly ?? state.anomaly;
    const anomaly = anomalyOf(anomalyId);
    this.root.querySelector('.goal')!.textContent = `Round ${state.round} · First to ${RULES.starsToWin} stars`;
    this.root.querySelector('.anomaly-name')!.textContent = anomaly.name;
    this.root.querySelector('.anomaly-rule')!.textContent = anomaly.rule;
    const cases = forecast(state, 0, this.plan);
    const assumed = cases.find(c => c.rivalMove === 0)!;
    const resolved = this.busy ? state.lastRound.find(e => e.type === 'SCORE') : undefined;
    const scores = resolved?.scores ?? assumed.scores;
    const you = scoreRow(anomalyId, seats(state, 0));
    const foe = scoreRow(anomalyId, seats(state, 1));
    this.root.querySelector('.you-score')!.textContent = String(scores[0]);
    this.root.querySelector('.foe-score')!.textContent = String(scores[1]);
    this.root.querySelector('.score-why')!.textContent = resolved
      ? `You: ${resolved.why[0]}. Rival: ${resolved.why[1]}.`
      : this.busy ? `You: ${you.why}. Rival: ${foe.why}.` : 'Board preview if the rival stays. Effects not included.';
    const forecastEl = this.root.querySelector<HTMLElement>('.forecast')!;
    forecastEl.hidden = this.busy || state.phase !== 'plan';
    forecastEl.innerHTML = forecastEl.hidden ? '' : '<h2>Rival candle choice</h2><div class="forecast-cases">' + cases.map(c =>
      `<div><span>${c.rivalMove === -1 ? 'Left' : c.rivalMove === 1 ? 'Right' : 'Stay'}</span><b>${c.scores[0]} : ${c.scores[1]}</b><small>Col. ${c.candle}${c.face ? ' · ' + c.face : ''}</small></div>`).join('') + '</div><p>Before rival card and effects</p>';
    this.root.querySelector('.stars-now')!.innerHTML = [0, 1].map(side => `<span>${side === 0 ? 'You' : this.foe.name} ${Array.from({ length: RULES.starsToWin }, (_, i) => `<b class="star${i < state.stars[side as Side] ? ' on' : ''}"></b>`).join('')}</span>`).join('');
    this.root.querySelector('.initiative')!.textContent = state.lastLight ? 'Last light. One more chance to break the tie.' : (state.first === 0 ? S.youFirst : S.theyFirst);
    const preview = this.shownCandle();
    this.root.querySelector('.preview')!.textContent = this.busy ? '' : `If they stay: column ${preview}. Your move + round cost: ${1 + Number(this.plan.move !== 0)} wax. `;
    this.root.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(btn => {
      const move = Number(btn.dataset.move) as Move;
      btn.disabled = !moveLegal(state.candle, move) || this.busy;
      btn.classList.toggle('on', this.plan.move === move);
    });
    this.root.querySelectorAll<HTMLElement>('.shade i').forEach((el, col) => {
      el.classList.toggle('lit', isLit(preview, col));
      el.classList.toggle('preview-lit', isLit(preview, col));
    });
    this.root.querySelectorAll<HTMLElement>('[data-zone]').forEach(el => {
      const col = Number(el.dataset.zone);
      el.textContent = `${col + 1} · ${isLit(preview, col) ? S.light : S.shadow}`;
      el.classList.toggle('lit', isLit(preview, col));
    });
    const tableCandle = this.root.querySelector<HTMLElement>('.table-candle')!;
    tableCandle.style.left = `${COL_X[preview - 1] + 36}px`;
    const waxBox = this.root.querySelector<HTMLElement>('.candle')!;
    const waxH = state.wax <= 0 ? 18 : 36 + (state.wax / RULES.waxStart) * 280;
    waxBox.style.setProperty('--h', `${waxH}px`);
    waxBox.classList.toggle('low', state.wax <= 3);
    waxBox.classList.toggle('out', state.wax <= 0);
    waxBox.querySelector('.left b')!.textContent = String(state.wax);
    setGloom(1 - state.wax / RULES.waxStart);

    const board = this.root.querySelector('.board-cards')!;
    board.innerHTML = ([0, 1] as Side[]).flatMap(side => state.rows[side].map(c => {
      const y = side === 0 ? YOU_Y : FOE_Y;
      const glow = this.scoring(side, c.col) ? ' scores' : '';
      return `<div class="piece${glow}" style="left:${COL_X[c.col] + 18}px;top:${y + 6}px">${unitHTML(c.id, c.face, UNIT)}${c.guardUntil ? '<i class="guard">Guard</i>' : ''}${c.lockUntil ? '<i class="guard">Lock</i>' : ''}</div>`;
    })).join('') + state.seals.map(s => `<i class="seal" style="left:${COL_X[s.col] + 42}px;top:${(s.owner === 0 ? YOU_Y : FOE_Y) + 48}px">Seal</i>`).join('') + this.ghostHTML(preview);

    const hand = this.root.querySelector('.your-hand')!;
    const count = state.hands[0].length;
    const start = 980 - (count * (HAND_W + 10)) / 2;
    hand.innerHTML = state.hands[0].map((card, i) => `<button class="hand-card${card.uid === this.selected ? ' chosen' : ''}" data-uid="${card.uid}" style="left:${start + i * (HAND_W + 10)}px;top:868px">${faceCardHTML(card.id, HAND_W)}</button>`).join('');
    this.root.querySelector('.rival-hand')!.innerHTML = state.hands[1].map((_, i) => `<div style="left:${620 + i * 64}px;top:28px">${backHTML(52)}</div>`).join('');

    const inspect = this.root.querySelector<HTMLElement>('.inspect')!;
    const held = state.hands[0].find(c => c.uid === (this.plan.uid ?? this.selected));
    if (held) {
      const face = this.plan.col !== null ? (isLit(preview, this.plan.col) ? 'light' : 'shadow') : null;
      const card = CARDS[held.id];
      inspect.hidden = false;
      inspect.innerHTML = `<b>${card.name}</b><p class="flavor">${card.flavor}</p><p class="${face === 'light' ? 'on' : ''}"><b>Light.</b> ${card.light}</p><p class="${face === 'shadow' ? 'on' : ''}"><b>Shadow.</b> ${card.shadow}</p>${face ? `<p class="face-now">This column is ${face} if they stay.</p>` : '<p class="face-now">Pick a column to see which face wakes.</p>'}`;
    } else inspect.hidden = true;

    const look = this.root.querySelector<HTMLElement>('.look-choice')!;
    look.hidden = !(this.targeting && held && needOf(held.id, this.targeting) === 'look');

    const targets = this.targets();
    this.root.querySelectorAll<HTMLButtonElement>('.cell').forEach(cell => {
      const side = Number(cell.dataset.side);
      const col = Number(cell.dataset.col);
      const occupant = state.rows[0].find(c => c.col === col);
      const open = !this.busy && side === 0 && !!held && !this.targeting && !placementError(state, 0, held.id, col, state.rows[0].length >= RULES.columns ? occupant?.uid ?? null : null);
      const aim = !this.busy && targets.some(t => t.side === side && t.col === col);
      cell.disabled = !(open || aim);
      cell.classList.toggle('open', open);
      cell.classList.toggle('aim', aim);
      cell.classList.toggle('picked', this.plan.col === col && side === 0);
      cell.classList.toggle('lit', isLit(preview, col));
    });
    this.root.classList.toggle('need-card', this.selected === null && !this.busy);
    this.root.classList.toggle('need-column', this.selected !== null && this.plan.col === null && !this.targeting);

    const confirm = this.root.querySelector<HTMLButtonElement>('[data-confirm]')!;
    this.root.querySelector<HTMLButtonElement>('[data-replay]')!.disabled = state.plans.length < 2 || this.busy;
    confirm.disabled = !this.ready() || this.busy;
    confirm.classList.toggle('ready', !confirm.disabled);
    this.root.querySelector('.event-log')!.innerHTML = state.log.map(e => `<li>${eventText(e)}</li>`).join('');
    const flash = this.root.querySelector<HTMLElement>('.flash')!;
    flash.hidden = !this.flash;
    flash.textContent = this.flash;
    this.coachText();
  }

  private ghostHTML(preview: number) {
    if (this.busy || this.plan.uid === null || this.plan.col === null) return '';
    const card = this.state.hands[0].find(c => c.uid === this.plan.uid);
    if (!card || CARDS[card.id].kind !== 'creature') return '';
    if (this.state.rows[0].some(c => c.col === this.plan.col) && this.plan.replaceUid === null) return '';
    const face = isLit(preview, this.plan.col) ? 'light' : 'shadow';
    return `<div class="piece ghost" style="left:${COL_X[this.plan.col] + 18}px;top:${YOU_Y + 6}px">${unitHTML(card.id, face, UNIT)}</div>`;
  }

  private coachText() {
    const el = this.root.querySelector('.coach')!;
    const step = this.root.querySelector('.step')!;
    if (this.busy) { step.textContent = 'Resolving'; el.textContent = 'Watch the candle. Lit columns use Light. Dark columns use Shadow.'; return; }
    if (this.targeting) {
      const held = this.state.hands[0].find(c => c.uid === this.plan.uid);
      const need = held ? needOf(held.id, this.targeting) : 'none';
      step.textContent = `Target · ${this.targeting}`;
      el.textContent = need === 'look' ? 'Look at the top card. Keep it, or send it under the deck.' : `Click a glowing target for the ${this.targeting} side.`;
      return;
    }
    if (this.passing) { step.textContent = 'Candle'; el.textContent = 'No card this round. Choose the candle, then Reveal.'; return; }
    if (this.selected === null) { step.textContent = '1 · Card'; el.textContent = this.state.hands[0].length ? 'Choose a card to inspect its two faces.' : 'Your hand is empty. Choose the candle and Reveal.'; return; }
    if (this.plan.col === null) { step.textContent = '2 · Column'; el.textContent = 'Choose a highlighted column. Light and Shadow depend on the candle.'; return; }
    if (this.ready()) { step.textContent = 'Ready'; el.textContent = 'Adjust the candle, then Reveal both plans.'; return; }
    step.textContent = '3 · Candle';
    el.textContent = 'Choose Left, Stay, or Right. The candle decides which face wakes.';
  }
}
