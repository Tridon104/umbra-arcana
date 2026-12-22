import { anomalyOf, scoreRow, scoringColumns } from './rules/anomalies.ts';
import { choosePlan, lineFor, PROFILES, tellFor } from './rules/bot.ts';
import { CARDS, needOf, type Face } from './rules/cards.ts';
import { RULES } from './rules/config.ts';
import {
  aimsFor, cloneMatch, createMatch, isLit, moveLegal, placementError, planError, replay, resolveRound, seats,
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
import { lessonNote, lessonPages, practiceMatch, practiceRival } from './lesson.ts';
import { faceCardHTML, unitHTML } from './ui.ts';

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

const COL_X = [466, 666, 866, 1066, 1266];
const FOE_Y = 190;
const YOU_Y = 504;
const UNIT = 150;
const HAND_W = 154;
type Frame = { state: MatchState; event: GameEvent };

const rendered = new WeakMap<Element, string>();
function updateHTML(el: Element, html: string) {
  if (rendered.get(el) === html) return;
  el.innerHTML = html;
  rendered.set(el, html);
}

/** Preserve keyed cards so hover, placement and movement animations do not restart on every update. */
function reconcile(el: Element, html: string, key: string) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const old = new Map(Array.from(el.children).map(node => [node.getAttribute(key), node]));
  for (const next of Array.from(tpl.content.children)) {
    const id = next.getAttribute(key);
    const current = old.get(id);
    if (!current) { el.append(next); continue; }
    old.delete(id);
    for (const attr of Array.from(next.attributes)) if (current.getAttribute(attr.name) !== attr.value) current.setAttribute(attr.name, attr.value);
    if (current.innerHTML !== next.innerHTML) current.innerHTML = next.innerHTML;
  }
  for (const node of old.values()) node.remove();
}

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
  private showTactics = false;
  private live: { state: MatchState; plan: Plan; selected: number | null; targeting: Face | null; passing: boolean; showTactics: boolean; message: string } | null = null;
  private lessonIndex = 0;
  private afterLessonRound: MatchState | null = null;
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
    if (!settings.learnedTable) this.beginLesson();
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
      <img class="fill arena-art" src="art/arena.webp" alt="">
      <div class="arena-vignette" aria-hidden="true"></div>
      <div class="shade" aria-hidden="true"><div class="light-pool"></div></div>
      <header class="hud">
        <p class="goal"></p>
        <h1 class="anomaly-name"></h1>
        <p class="anomaly-rule"></p>
      </header>
      <aside class="score-card">
        <p class="score-label">First to ${RULES.starsToWin} stars</p>
        <div class="stars-now" aria-label="Stars"></div>
        <div class="live-score"><span class="score-preview-label">If rival stays</span><b><i class="you-score">0</i> : <i class="foe-score">0</i></b></div>
        <button class="tactics-toggle" data-tactics aria-expanded="false">See possible moves ▾</button>
        <div class="tactics" hidden>
          <p class="initiative"></p><p class="score-why"></p><section class="forecast" aria-label="Possible candle positions"></section>
        </div>
      </aside>
      <div class="mister"><img class="body" src="art/${this.foe.id}-idle.webp" alt="${this.foe.name}"></div>
      <div class="rival-name">${this.foe.name}</div>
      <div class="rival-hand" aria-label="Rival hand"></div>
      <p class="tell-line" hidden></p>
      <div class="row-title rival-row">Rival</div><div class="row-title player-row">Your row</div>
      <div class="cols">${[0, 1, 2, 3, 4].map(c => `<span class="zone" data-zone="${c}" style="left:${COL_X[c]}px"></span><button class="cell foe-cell" data-side="1" data-col="${c}" style="left:${COL_X[c]}px;top:${FOE_Y}px" aria-label="Rival column ${c + 1}"></button><button class="cell you-cell" data-side="0" data-col="${c}" style="left:${COL_X[c]}px;top:${YOU_Y}px" aria-label="Your column ${c + 1}. Play here."></button>`).join('')}</div>
      <div class="board-cards"></div>
      <div class="table-candle"><img class="saucer" src="art/saucer.webp" alt=""><img class="wax" src="art/candle.webp" alt=""><img class="flame" src="art/hat-flame.webp" alt=""></div>
      <img class="girl" src="art/girl.webp" alt="Your companion">
      <div class="your-hand" aria-label="Your cards"></div>
      <aside class="inspect" hidden></aside>
      <div class="coach-bar" aria-live="polite">
        <p class="coach"></p><p class="step sr"></p>
        <div class="look-choice" hidden><button data-keep="1">Keep on top</button><button data-keep="0">Send to bottom</button></div>
      </div>
      <aside class="turn-controls">
        <div class="candle"><div class="left"><b></b><span>wax left</span></div><div class="wax-meter"></div></div>
        <div class="move-panel">
          <h2>Candle</h2>
          <div class="moves"><button data-move="-1" aria-label="Move left">←</button><button data-move="0" aria-label="Stay">Stay</button><button data-move="1" aria-label="Move right">→</button></div>
          <p class="preview"></p>
        </div>
        <button class="end" data-confirm disabled><span>Reveal</span></button>
        <div class="round-actions"><button data-pass>Pass</button><button data-cancel>Undo</button></div>
      </aside>
      <p class="says-line" aria-live="polite"></p>
      <div class="flash" hidden></div>
      <ol class="event-log" hidden></ol>
      <nav class="corner"><button data-guide>Learn</button><button data-do="rules">Rules</button><button data-do="leave">Leave</button></nav>
      <nav class="history-nav"><button data-log>Log</button><button data-replay>Replay</button></nav>
      <aside class="lesson" role="region" aria-label="Practice round" aria-live="polite" hidden></aside>`;
  }

  /** Play on a disposable board. The actual duel, including partially aimed
   * cards, stays untouched while the lesson runs. */
  beginLesson() {
    if (this.busy || this.live || this.gone) return;
    this.live = {
      state: this.state, plan: this.plan, selected: this.selected, targeting: this.targeting,
      passing: this.passing, showTactics: this.showTactics,
      message: this.root.querySelector('.says-line')!.textContent ?? '',
    };
    this.root.querySelector<HTMLElement>('.event-log')!.hidden = true;
    this.state = practiceMatch();
    this.clearPlan();
    this.showTactics = false;
    this.lessonIndex = 0;
    this.paint();
  }

  private clearPlan() {
    this.plan = emptyPlan();
    this.selected = this.targeting = null;
    this.passing = false;
  }

  private endLesson() {
    if (!this.live || this.busy) return;
    const { message, ...duel } = this.live;
    Object.assign(this, duel);
    this.live = null;
    this.roundAnomaly = null;
    this.afterLessonRound = null;
    this.say(message);
    save({ knowsRules: true, learnedTable: true });
    this.paint();
    this.root.querySelector<HTMLElement>('[data-guide]')!.focus({ preventScroll: true });
  }

  private advanceLesson(hit: Element) {
    if (!this.live || this.busy) return;
    const page = lessonPages[this.lessonIndex];
    if (hit.closest('[data-guide-close]')) { this.endLesson(); return; }
    if (!hit.closest(page.action ? page.focus : '[data-guide-next]')) return;
    if (page.action === 'reveal') { void this.playLesson(); return; }
    const next = lessonPages[++this.lessonIndex];
    if (!next) { this.endLesson(); return; }
    if (page.action === 'card') this.pickCard(this.state.hands[0][0].uid);
    else if (page.action === 'space') this.pickCell(0, 0);
    else if (page.action === 'move') this.pickMove(-1);
    else {
      if (next.id === 'next' && this.afterLessonRound) this.state = this.afterLessonRound;
      sound('click');
      this.paint();
    }
  }

  private async playLesson() {
    this.busy = true;
    this.roundAnomaly = this.state.anomaly;
    const frames: Frame[] = [];
    resolveRound(this.state, [this.plan, practiceRival(this.state)], (state, event) => {
      frames.push({ state: cloneMatch(state), event });
    });
    await this.playEvents(frames);
    if (this.gone) return;
    // Keep the first goal on screen while the player reads the score.
    this.afterLessonRound = this.state;
    this.state = frames.findLast(frame => frame.state.round === 1)!.state;
    this.busy = false;
    this.roundAnomaly = null;
    this.clearPlan();
    this.lessonIndex++;
    this.paint();
  }

  private paintLesson() {
    const note = this.root.querySelector<HTMLElement>('.lesson')!;
    const page = this.live ? lessonPages[this.lessonIndex] : null;
    this.root.querySelector('.lesson-focus')?.classList.remove('lesson-focus');
    note.hidden = !page || this.busy;
    if (page) this.root.dataset.lesson = page.id;
    else delete this.root.dataset.lesson;
    if (!note.hidden && page) {
      updateHTML(note, lessonNote(page));
      this.root.querySelector(page.focus)?.classList.add('lesson-focus');
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(page ? 'button' : 'button[inert]')) {
      button.inert = !!page && !button.closest('.lesson') && !button.classList.contains('lesson-focus');
    }
    if (!note.hidden && page) {
      const target = page.action ? this.root.querySelector<HTMLElement>(page.focus) : note.querySelector<HTMLElement>('[data-guide-next]');
      target?.focus({ preventScroll: true });
    }
  }

  private bind() {
    const signal = this.off.signal;
    this.root.addEventListener('click', e => {
      const hit = e.target as HTMLElement;
      if (this.live) { e.stopPropagation(); this.advanceLesson(hit); return; }
      if (this.busy || this.state.phase !== 'plan') return;
      if (hit.closest('[data-guide]')) { this.beginLesson(); return; }
      if (hit.closest('[data-tactics]')) {
        this.showTactics = !this.showTactics;
        this.paint();
        return;
      }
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
      if (this.gone || this.busy || this.live || this.root.inert) return;
      if (e.key === 'e' || e.key === 'E') void this.commit();
    }, { signal });
  }

  cancelChoice() {
    if (this.live) { this.endLesson(); return true; }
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
    this.paint();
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
    const frames: Frame[] = [];
    resolveRound(this.state, [mine, theirs], (state, event) => frames.push({ state: cloneMatch(state), event }));
    await this.playEvents(frames);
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

  private async playEvents(frames: Frame[]) {
    const final = this.state;
    for (const { state, event } of frames) {
      if (this.gone) break;
      // The next round's draws and goal appear only after this round is scored.
      if (event.type === 'ANOMALY' || (event.type === 'DRAW' && state.round !== frames[0].state.round)) continue;
      this.state = state;
      this.paint();
      const line = eventText(event);
      if (line) this.say(line);
      if (event.type === 'PLAYED') sound('place');
      if (event.type === 'STAR') {
        if (event.side !== null) sound('caught');
        this.showFlash(event.side === 0 ? '★  You win the star!' : event.side === 1 ? '★  Rival wins the star' : 'No star · tied round');
      }
      if (event.type === 'LAST_LIGHT') this.showFlash('Last light');
      if (event.type === 'CANDLE') sound('down');
      if (event.type === 'SCORE') this.showFlash(`${event.scores[0]}  ·  ${event.scores[1]}`);
      await pause(event.type === 'SCORE' || event.type === 'STAR' || event.type === 'LAST_LIGHT' ? 560 : event.type === 'PLAYED' || event.type === 'CANDLE' || event.type === 'EFFECT' || event.type === 'FIZZLE' ? 250 : 60);
    }
    this.state = final;
    this.flash = '';
    const result = final.lastRound.find(e => e.type === 'STAR');
    const score = final.lastRound.find(e => e.type === 'SCORE');
    if (result?.type === 'STAR' && score?.type === 'SCORE') this.say(`${result.side === 0 ? 'You earned a star!' : result.side === 1 ? 'The rival earned a star.' : 'Tied round. No star.'} ${score.scores[0]}–${score.scores[1]}. ${score.why[0]} vs ${score.why[1]}.`);
  }

  private showFlash(text: string) {
    this.flash = text;
    const el = this.root.querySelector<HTMLElement>('.flash');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  private async replayLast() {
    if (this.busy || this.state.plans.length < 2) return;
    this.busy = true;
    const plans = this.state.plans.slice(-2);
    const prior = this.state.plans.slice(0, -2);
    const shown = replay(this.state.seed, prior, this.decks);
    this.roundAnomaly = shown.anomaly;
    const frames: Frame[] = [];
    resolveRound(shown, [plans[0], plans[1]], (state, event) => frames.push({ state: cloneMatch(state), event }));
    const live = this.state;
    this.state = shown;
    await this.playEvents(frames);
    this.state = live;
    this.roundAnomaly = null;
    this.busy = false;
    this.paint();
  }

  private say(text: string) {
    const el = this.root.querySelector<HTMLElement>('.says-line')!;
    el.textContent = text;
  }

  private scoring(side: Side) {
    const candle = this.shownCandle();
    const score = this.busy ? this.state.lastRound.find(e => e.type === 'SCORE') : undefined;
    const row = this.state.rows[side].map(c => ({ col: c.col, id: c.id, lit: isLit(candle, c.col) !== !!score?.inverted }));
    // A preview must include the planned creature for pairs and replacements.
    const card = this.state.hands[0].find(c => c.uid === this.plan.uid);
    const col = this.plan.col;
    if (side === 0 && !this.busy && col !== null && card && CARDS[card.id].kind === 'creature') {
      const index = row.findIndex(c => c.col === col);
      if (index >= 0) row.splice(index, 1);
      row.push({ col, id: card.id, lit: isLit(candle, col) });
    }
    return scoringColumns(this.roundAnomaly ?? this.state.anomaly, row);
  }

  private shownCandle() {
    if (this.busy || this.state.phase !== 'plan') return this.state.candle;
    return Math.min(4, Math.max(2, this.state.candle + this.plan.move));
  }

  private paint() {
    const state = this.state;
    const anomalyId = this.roundAnomaly ?? state.anomaly;
    const anomaly = anomalyOf(anomalyId);
    this.root.querySelector('.goal')!.textContent = `${this.live ? 'Practice' : state.lastLight ? 'Last light' : 'Round ' + state.round}  ·  ${state.first === 0 ? 'You act first' : 'Rival acts first'}`;
    this.root.querySelector('.anomaly-name')!.textContent = anomaly.name;
    this.root.querySelector('.anomaly-rule')!.textContent = anomaly.rule;
    const cases = forecast(state, 0, this.plan);
    const assumed = cases.find(c => c.rivalMove === 0)!;
    const resolved = this.busy || (this.live && this.afterLessonRound && this.state !== this.afterLessonRound) ? state.lastRound.find(e => e.type === 'SCORE') : undefined;
    const scores = resolved?.scores ?? assumed.scores;
    const you = scoreRow(anomalyId, seats(state, 0));
    const foe = scoreRow(anomalyId, seats(state, 1));
    this.root.querySelector('.score-preview-label')!.textContent = resolved ? 'Round score' : this.busy ? 'Table score' : 'If rival stays';
    this.root.querySelector('.you-score')!.textContent = String(scores[0]);
    this.root.querySelector('.foe-score')!.textContent = String(scores[1]);
    this.root.querySelector('.score-why')!.textContent = resolved
      ? `You: ${resolved.why[0]}. Rival: ${resolved.why[1]}.`
      : this.busy ? `You: ${you.why}. Rival: ${foe.why}.` : 'Board preview if the rival stays. Effects not included.';
    const tactics = this.root.querySelector<HTMLElement>('[data-tactics]')!;
    tactics.textContent = this.showTactics ? 'Hide moves ▴' : 'See possible moves ▾';
    tactics.setAttribute('aria-expanded', String(this.showTactics));
    this.root.querySelector<HTMLElement>('.tactics')!.hidden = !this.showTactics;
    const forecastEl = this.root.querySelector<HTMLElement>('.forecast')!;
    forecastEl.hidden = !this.showTactics || this.busy || state.phase !== 'plan';
    forecastEl.innerHTML = forecastEl.hidden ? '' : '<h2>Rival candle choice</h2><div class="forecast-cases">' + cases.map(c =>
      `<div><span>${c.rivalMove === -1 ? 'Left' : c.rivalMove === 1 ? 'Right' : 'Stay'}</span><b>${c.scores[0]} : ${c.scores[1]}</b><small>Col. ${c.candle}${c.face ? ' · ' + c.face : ''}</small></div>`).join('') + '</div><p>Before rival card and effects</p>';
    updateHTML(this.root.querySelector('.stars-now')!, [0, 1].map(side => `<span><em>${side === 0 ? 'You' : this.foe.name}</em><i>${Array.from({ length: RULES.starsToWin }, (_, i) => `<b class="star${i < state.stars[side as Side] ? ' on' : ''}"></b>`).join('')}</i></span>`).join(''));
    this.root.querySelector('.initiative')!.textContent = state.lastLight ? 'Last light. One more chance to break the tie.' : (state.first === 0 ? S.youFirst : S.theyFirst);
    const preview = this.shownCandle();
    this.root.querySelector('.preview')!.textContent = this.busy ? '' : `${this.plan.move === 0 ? '1 wax for the round' : '1 round + 1 move = 2 wax'}`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(btn => {
      const move = Number(btn.dataset.move) as Move;
      btn.disabled = !moveLegal(state.candle, move) || this.busy || this.targeting !== null;
      btn.setAttribute('aria-pressed', String(this.plan.move === move));
      btn.classList.toggle('on', this.plan.move === move);
    });
    this.root.querySelectorAll<HTMLElement>('[data-zone]').forEach(el => {
      const col = Number(el.dataset.zone);
      const lit = isLit(preview, col);
      el.innerHTML = `<span>${lit ? '☀︎' : '☾'}</span> ${col + 1} · ${lit ? 'Light' : 'Shadow'}`;
      el.classList.toggle('lit', lit);
    });
    const center = COL_X[preview - 1] + 88;
    this.root.style.setProperty('--candle-x', `${center}px`);
    const tableCandle = this.root.querySelector<HTMLElement>('.table-candle')!;
    tableCandle.style.left = `${center - 55}px`;
    tableCandle.style.setProperty('--wax-height', `${12 + (state.wax / RULES.waxStart) * 36}px`);
    tableCandle.classList.toggle('out', state.wax <= 0);
    const waxBox = this.root.querySelector<HTMLElement>('.candle')!;
    waxBox.classList.toggle('low', state.wax <= 3);
    waxBox.querySelector('.left b')!.textContent = String(state.wax);
    updateHTML(waxBox.querySelector('.wax-meter')!, Array.from({ length: RULES.waxStart }, (_, i) => `<i class="${i < state.wax ? 'on' : ''}"></i>`).join(''));
    setGloom(1 - state.wax / RULES.waxStart);

    const scoring = [this.scoring(0), this.scoring(1)];
    const board = this.root.querySelector('.board-cards')!;
    reconcile(board, ([0, 1] as Side[]).flatMap(side => state.rows[side].map(c => {
      const y = side === 0 ? YOU_Y : FOE_Y;
      const glow = scoring[side].has(c.col) && !(side === 0 && c.uid === this.plan.replaceUid) ? ' scores' : '';
      return `<div data-piece="${c.uid}" class="piece${glow}" style="left:${COL_X[c.col] + 10}px;top:${y + 8}px">${unitHTML(c.id, this.busy ? c.face : null, UNIT)}${c.guardUntil ? '<i class="guard">Guard</i>' : ''}${c.lockUntil ? '<i class="guard">Lock</i>' : ''}</div>`;
    })).join('') + state.seals.map(s => `<i data-piece="seal-${s.owner}-${s.col}" class="seal" style="left:${COL_X[s.col] + 42}px;top:${(s.owner === 0 ? YOU_Y : FOE_Y) + 48}px">Seal</i>`).join('') + this.ghostHTML(preview, scoring[0]), 'data-piece');

    const hand = this.root.querySelector('.your-hand')!;
    const count = state.hands[0].length;
    const gap = count > 5 ? 13 : 24;
    const start = 954 - (count * (HAND_W + gap) - gap) / 2;
    reconcile(hand, state.hands[0].map((card, i) => `<button class="hand-card${card.uid === this.selected ? ' chosen' : ''}" data-uid="${card.uid}" aria-label="Select ${CARDS[card.id].name}" aria-pressed="${card.uid === this.selected}" style="left:${start + i * (HAND_W + gap)}px;top:${835 + Math.abs(i - (count - 1) / 2) * 5}px;--angle:${(i - (count - 1) / 2) * 2.4}deg">${faceCardHTML(card.id, HAND_W)}</button>`).join(''), "data-uid");
    this.root.querySelector('.rival-hand')!.innerHTML = state.hands[1].map((_, i) => `<div style="left:${(1685 - (state.hands[1].length * 45 + 3) / 2) + i * 45}px;top:352px"><img class="rival-back" src="art/star-back.webp" alt=""></div>`).join('');

    const inspect = this.root.querySelector<HTMLElement>('.inspect')!;
    const held = state.hands[0].find(c => c.uid === (this.plan.uid ?? this.selected));
    if (held && !this.busy) {
      const face = this.plan.col !== null ? (isLit(preview, this.plan.col) ? 'light' : 'shadow') : null;
      const card = CARDS[held.id];
      inspect.hidden = false;
      inspect.innerHTML = `<span class="inspect-kind">${card.kind === 'action' ? 'Action · one-use' : 'Creature · stays on table'}</span><h2>${card.name}</h2><div class="effect light ${face === 'light' ? 'on' : ''}"><b>☀︎ Light</b><p>${card.light}</p></div><div class="effect shadow ${face === 'shadow' ? 'on' : ''}"><b>☾ Shadow</b><p>${card.shadow}</p></div><p class="face-now">${face ? `If the rival stays, ${face} activates.` : 'Pick a space on your row.'}</p>`;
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
      cell.classList.toggle('picked', !this.busy && this.plan.col === col && side === 0);
      cell.classList.toggle('lit', isLit(preview, col));
      cell.classList.toggle('occupied', !!state.rows[side as Side].find(c => c.col === col));
      const goal = open && this.plan.col === null && held && CARDS[held.id].kind === 'creature' && forecast(state, 0, { ...this.plan, col, pass: false, replaceUid: state.rows[0].length >= RULES.columns ? occupant?.uid ?? null : null }).find(c => c.rivalMove === 0)!.scores[0] > assumed.scores[0];
      cell.classList.toggle('goal-slot', !!goal && !this.live);
      cell.setAttribute('aria-label', `${side === 0 ? 'Your' : 'Rival'} column ${col + 1}, ${isLit(preview, col) ? 'light' : 'shadow'}${goal ? ', scores toward the goal' : ''}`);
    });
    this.root.classList.toggle('need-card', this.selected === null && !this.busy && !this.passing);
    this.root.classList.toggle('resolving', this.busy);
    this.root.querySelector<HTMLButtonElement>('[data-guide]')!.disabled = this.busy;
    this.root.querySelector<HTMLButtonElement>('[data-do="rules"]')!.disabled = this.busy;
    this.root.classList.toggle('need-column', this.selected !== null && this.plan.col === null && !this.targeting);

    const confirm = this.root.querySelector<HTMLButtonElement>('[data-confirm]')!;
    this.root.querySelector<HTMLButtonElement>('[data-replay]')!.disabled = state.plans.length < 2 || this.busy;
    confirm.disabled = !this.ready() || this.busy;
    confirm.classList.toggle('ready', !confirm.disabled);
    this.root.querySelector('.move-panel')!.classList.toggle('active', !confirm.disabled);
    this.root.querySelector<HTMLButtonElement>('[data-pass]')!.disabled = this.busy || this.passing;
    this.root.querySelector<HTMLButtonElement>('[data-cancel]')!.disabled = this.busy || (this.selected === null && !this.passing && this.plan.move === 0);
    updateHTML(this.root.querySelector('.event-log')!, state.log.map(e => `<li>${eventText(e)}</li>`).join(''));
    const flash = this.root.querySelector<HTMLElement>('.flash')!;
    flash.hidden = !this.flash;
    flash.textContent = this.flash;
    this.coachText();
    this.paintLesson();
  }

  private ghostHTML(preview: number, scoring: Set<number>) {
    if (this.busy || this.plan.uid === null || this.plan.col === null) return '';
    const card = this.state.hands[0].find(c => c.uid === this.plan.uid);
    if (!card) return '';
    if (CARDS[card.id].kind === 'action') return `<div data-piece="ghost" class="piece ghost spell-preview" style="left:${COL_X[this.plan.col] + 10}px;top:${YOU_Y + 8}px">${faceCardHTML(card.id, 130)}</div>`;
    if (this.state.rows[0].some(c => c.col === this.plan.col) && this.plan.replaceUid === null) return '';
    const face = isLit(preview, this.plan.col) ? 'light' : 'shadow';
    return `<div data-piece="ghost" class="piece ghost${scoring.has(this.plan.col) ? ' scores' : ''}" style="left:${COL_X[this.plan.col] + 10}px;top:${YOU_Y + 8}px">${unitHTML(card.id, face, UNIT)}</div>`;
  }

  private coachText() {
    const el = this.root.querySelector('.coach')!;
    const step = this.root.querySelector('.step')!;
    const phase = this.busy ? 'resolving' : this.targeting || (this.selected !== null && this.plan.col === null) ? 'column' : this.ready() ? 'reveal' : 'card';
    step.textContent = phase;
    if (this.live && !this.busy) {
      const page = lessonPages[this.lessonIndex];
      const tips: Record<string, string> = {
        goal: 'Practice hand · Your duel will wait.',
        hand: 'Choose Bog Eye from your hand.',
        place: 'Place Bog Eye in column 1.',
        move: 'Column 1 is dark. Move the candle left.',
        reveal: 'Bog Eye is in the light. Reveal both plans.',
        score: '★  You won the star, 1–0.',
        wax: '11 wax  −  1 round  −  1 move  =  9 wax',
        next: 'Old Diver is in shadow. Now he scores!',
      };
      el.textContent = tips[page.id];
      return;
    }
    const held = this.state.hands[0].find(c => c.uid === this.plan.uid);
    if (this.busy) { el.textContent = 'Both plans are in. Watch the candle.'; return; }
    if (this.targeting && held) {
      const need = needOf(held.id, this.targeting);
      const shift = this.plan[this.targeting].uid !== undefined;
      const top = this.state.decks[0][0];
      const aim = {
        'own-adjacent': 'Choose a neighbour to protect.',
        'enemy-zone': 'Choose a rival to swap with.',
        'rival-free': 'Seal a free space on the top row.',
        'enemy-shift': shift ? 'Choose where to push it.' : 'Pick a rival to push.',
        'step-lit': 'Choose a lit space to step into.',
        'ally-shift': shift ? 'Choose where to move it.' : 'Choose an ally to move.',
        'seal': 'Choose a seal to break.',
        'own-creature': 'Choose an ally to discard.',
        'look': top ? `Top card · ${CARDS[top.id].name}` : 'The deck is empty. Either choice skips the effect.',
        'shadow-cell': 'Choose a space in shadow.',
        'own-swap': 'Choose an ally to swap with.',
        'own-seal': 'Break a seal on your row.',
        'none': '', 'tie-step': '',
      }[need];
      el.textContent = need === 'look' ? aim : `${this.targeting === 'light' ? 'Light' : 'Shadow'} plan · ${aim}`;
    } else if (this.passing || !this.state.hands[0].length) el.textContent = 'Passing · Choose the candle position and reveal.';
    else if (!held) el.textContent = 'Choose a card from your hand.';
    else if (this.plan.col === null) {
      if (CARDS[held.id].kind === 'action') el.textContent = 'Choose a column to cast your action.';
      else if (this.state.rows[0].length === RULES.columns) el.textContent = 'Row full · Choose a creature to replace.';
      else if (!this.root.querySelector('.you-cell.open')) el.textContent = 'No space · Pick an action or pass.';
      else el.textContent = this.root.querySelector('.goal-slot') ? 'Choose a space.  ✦  could score this round.' : 'Choose a space on the bottom row.';
    } else {
      const face = isLit(this.shownCandle(), this.plan.col) ? 'Light' : 'Shadow';
      el.textContent = `${CARDS[held.id].name} · ${face} if the rival stays. Move or reveal.`;
    }
  }
}
