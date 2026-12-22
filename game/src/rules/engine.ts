import { ANOMALIES, scoreRow, type Seat } from './anomalies.ts';
import { CARDS, STARTER, needOf, type CardId, type Face, type Need } from './cards.ts';
import { RULES } from './config.ts';
import { rngFrom, shuffle } from './rng.ts';
import type { Aim, CardInst, Creature, GameEvent, MatchState, Move, Outcome, Plan, Side } from './types.ts';

export type { MatchState, Plan, Side, Move, GameEvent, Outcome } from './types.ts';
export { emptyPlan } from './types.ts';

const other = (side: Side): Side => (side === 0 ? 1 : 0);

export function isLit(candle: number, col: number) {
  return Math.abs(col + 1 - candle) <= 1;
}

export function clampCandle(candle: number) {
  return Math.min(RULES.candleMax, Math.max(RULES.candleMin, candle));
}

export function moveLegal(candle: number, move: Move) {
  if (move === 0) return true;
  const next = candle + move;
  return next >= RULES.candleMin && next <= RULES.candleMax;
}

function rand(state: MatchState) {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rng ^ (state.rng >>> 15), 1 | state.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const observers = new WeakMap<MatchState, (state: MatchState, event: GameEvent) => void>();

function note(state: MatchState, event: GameEvent) {
  state.log.push(event);
  state.lastRound.push(event);
  observers.get(state)?.(state, event);
}

function takeDeck(ids: CardId[], startUid: number) {
  let uid = startUid;
  const cards = ids.map(id => ({ uid: uid++, id }));
  return { cards, next: uid };
}

export function createMatch(seed: number, decks: [CardId[], CardId[]] = [STARTER, STARTER]): MatchState {
  const rand0 = rngFrom(seed);
  const a = takeDeck(shuffle(decks[0], rand0), 1);
  const b = takeDeck(shuffle(decks[1], rand0), a.next);
  const anomalies = shuffle(ANOMALIES.map(x => x.id), rand0);
  const state: MatchState = {
    seed,
    rng: (seed ^ 0x9e3779b9) | 0,
    round: 1,
    phase: 'plan',
    candle: RULES.candleStart,
    wax: RULES.waxStart,
    stars: [0, 0],
    first: 0,
    rows: [[], []],
    hands: [a.cards.splice(0, RULES.handStart), b.cards.splice(0, RULES.handStart)],
    decks: [a.cards, b.cards],
    discards: [[], []],
    seals: [],
    anomaly: anomalies[0],
    anomalyDeck: anomalies.slice(1),
    anomalyUsed: [anomalies[0]],
    invert: 0,
    nextUid: b.next,
    log: [],
    plans: [],
    outcome: null,
    seen: [[], []],
    lastRound: [],
    movedByRival: [],
    lastLight: false,
  };
  note(state, { type: 'ANOMALY', id: state.anomaly, round: 1 });
  return state;
}

export function creatureAt(state: MatchState, side: Side, col: number) {
  return state.rows[side].find(c => c.col === col) ?? null;
}

export function sealed(state: MatchState, side: Side, col: number) {
  return state.seals.some(s => s.owner === side && s.col === col && s.until >= state.round);
}

function rowFull(state: MatchState, side: Side) {
  return state.rows[side].length >= RULES.columns;
}

function draw(state: MatchState, side: Side) {
  if (state.hands[side].length >= RULES.handMax) {
    note(state, { type: 'DRAW', side, id: null });
    return;
  }
  const card = state.decks[side].shift();
  if (!card) {
    note(state, { type: 'DRAW', side, id: null });
    return;
  }
  state.hands[side].push(card);
  note(state, { type: 'DRAW', side, id: card.id });
}

function nextAnomaly(state: MatchState) {
  if (!state.anomalyDeck.length) {
    const rand0 = rngFrom(state.seed + state.round * 17);
    state.anomalyDeck = shuffle(ANOMALIES.map(a => a.id), rand0);
    if (state.anomalyDeck[0] === state.anomaly) state.anomalyDeck.push(state.anomalyDeck.shift()!);
  }
  state.anomaly = state.anomalyDeck.shift()!;
  state.anomalyUsed.push(state.anomaly);
  note(state, { type: 'ANOMALY', id: state.anomaly, round: state.round });
}

export function litNow(state: MatchState, col: number, inverted = false) {
  const lit = isLit(state.candle, col);
  return inverted ? !lit : lit;
}

export function seats(state: MatchState, side: Side, inverted = state.invert % 2 === 1): Seat[] {
  return state.rows[side].map(c => ({ col: c.col, id: c.id, lit: litNow(state, c.col, inverted) }));
}

export function liveScore(state: MatchState, side: Side) {
  return scoreRow(state.anomaly, seats(state, side));
}

function faceFor(state: MatchState, col: number): Face {
  return isLit(state.candle, col) ? 'light' : 'shadow';
}

function findCreature(state: MatchState, uid: number) {
  return state.rows[0].find(c => c.uid === uid) ?? state.rows[1].find(c => c.uid === uid) ?? null;
}

function blocked(creature: Creature, round: number, forced: boolean) {
  if (creature.lockUntil >= round) return 'locked';
  if (forced && creature.guardUntil >= round) return 'guarded';
  return null;
}

function consumeGuard(creature: Creature, round: number) {
  if (creature.guardUntil >= round) creature.guardUntil = 0;
}

function canLand(state: MatchState, side: Side, col: number, ignoreUid?: number) {
  if (col < 0 || col >= RULES.columns) return false;
  if (sealed(state, side, col)) return false;
  const there = creatureAt(state, side, col);
  return !there || there.uid === ignoreUid;
}

/** Legal aims for one face, given the board as it stands. */
export function aimsFor(state: MatchState, side: Side, need: Need, selfCol: number | null): Aim[] {
  const mine = state.rows[side];
  const theirs = state.rows[other(side)];
  if (need === 'none' || need === 'tie-step') return [{}];
  if (need === 'look') return [{ keep: true }, { keep: false }];
  if (need === 'own-adjacent') {
    if (selfCol === null) return [];
    return mine.filter(c => Math.abs(c.col - selfCol) === 1).map(c => ({ uid: c.uid }));
  }
  if (need === 'enemy-zone') {
    if (selfCol === null) return [];
    return theirs.filter(foe => {
      if (foe.col === selfCol || ![2, 3, 4].some(candle => isLit(candle, selfCol) === isLit(candle, foe.col))) return false;
      return canLand(state, side, foe.col, undefined) && canLand(state, other(side), selfCol, foe.uid);
    }).map(c => ({ uid: c.uid }));
  }
  if (need === 'rival-free') {
    return [0, 1, 2, 3, 4].filter(col => !creatureAt(state, other(side), col) && !sealed(state, other(side), col)).map(col => ({ col }));
  }
  if (need === 'enemy-shift') {
    const aims: Aim[] = [];
    for (const foe of theirs) {
      for (const dir of [-1, 1] as const) {
        if (canLand(state, other(side), foe.col + dir) && !blocked(foe, state.round, true)) aims.push({ uid: foe.uid, dir });
      }
    }
    return aims;
  }
  if (need === 'step-lit') {
    if (selfCol === null) return [];
    return ([-1, 1] as const).filter(dir => {
      const col = selfCol + dir;
      return canLand(state, side, col) && [2, 3, 4].some(candle => isLit(candle, col));
    }).map(dir => ({ dir }));
  }
  if (need === 'ally-shift') {
    if (selfCol === null) return [];
    const aims: Aim[] = [];
    for (const ally of mine.filter(c => Math.abs(c.col - selfCol) === 1)) {
      for (const dir of [-1, 1] as const) {
        if (canLand(state, side, ally.col + dir, ally.uid) && !blocked(ally, state.round, true)) aims.push({ uid: ally.uid, dir });
      }
    }
    return aims;
  }
  if (need === 'seal') return state.seals.filter(s => s.until >= state.round).map(s => ({ col: s.col, uid: s.owner }));
  if (need === 'own-creature') return mine.map(c => ({ uid: c.uid }));
  if (need === 'shadow-cell') {
    return [0, 1, 2, 3, 4].filter(col => col !== selfCol && canLand(state, side, col) && [2, 3, 4].some(candle => !isLit(candle, col))).map(col => ({ col }));
  }
  if (need === 'own-swap') {
    return mine.filter(c => c.col !== selfCol && !blocked(c, state.round, true)).map(c => ({ uid: c.uid }));
  }
  if (need === 'own-seal') return state.seals.filter(s => s.owner === side && s.until >= state.round).map(s => ({ col: s.col }));
  return [];
}

function aimKey(aim: Aim) {
  return `${aim.uid ?? ''}:${aim.col ?? ''}:${aim.dir ?? ''}:${aim.keep ?? ''}`;
}

export function aimAllowed(options: Aim[], aim: Aim, need: Need) {
  if (need === 'none' || need === 'tie-step') return true;
  if (!options.length) return true;
  return options.some(o => aimKey(o) === aimKey(aim) || (need === 'look' && o.keep === aim.keep) || (need === 'seal' && o.col === aim.col && o.uid === aim.uid));
}

/** Shared placement rule for the engine, bots, and clickable board. */
export function placementError(state: MatchState, side: Side, id: CardId, col: number, replaceUid: number | null): string | null {
  if (!Number.isInteger(col) || col < 0 || col >= RULES.columns) return 'That column is not on the table.';
  if (CARDS[id].kind === 'action') return null;
  const occupant = creatureAt(state, side, col);
  if (rowFull(state, side)) {
    if (!occupant || replaceUid !== occupant.uid) return 'Your row is full. Replace one of your creatures.';
  } else if (occupant) return 'That cell is taken.';
  else if (sealed(state, side, col)) return 'That cell is sealed.';
  return null;
}

/** All possible shared candle positions without looking at the rival hand. */
export function candleOutcomes(state: MatchState, move: Move): { move: Move; candle: number }[] {
  return ([-1, 0, 1] as Move[]).filter(m => moveLegal(state.candle, m))
    .map(m => ({ move: m, candle: clampCandle(state.candle + move + m) }));
}

export function planError(state: MatchState, side: Side, plan: Plan): string | null {
  if (state.phase !== 'plan') return 'The round is already closed.';
  if (!moveLegal(state.candle, plan.move)) return 'The candle cannot move that way.';
  if (plan.pass) return null;
  if (plan.uid === null || plan.col === null) return 'Choose a card and a column.';
  const held = state.hands[side].find(c => c.uid === plan.uid);
  if (!held) return 'That card is not in your hand.';
  const error = placementError(state, side, held.id, plan.col, plan.replaceUid);
  if (error) return error;
  const selfCol = plan.col;
  for (const face of ['light', 'shadow'] as const) {
    const need = needOf(held.id, face);
    const options = aimsFor(state, side, need, selfCol);
    const aim = face === 'light' ? plan.light : plan.shadow;
    if (options.length && !aimAllowed(options, aim, need) && need !== 'none' && need !== 'tie-step') {
      return `Choose a target for the ${face} side.`;
    }
  }
  return null;
}

export function legalPlans(state: MatchState, side: Side): Plan[] {
  const plans: Plan[] = [];
  const moves = ([-1, 0, 1] as Move[]).filter(m => moveLegal(state.candle, m));
  const push = (base: Omit<Plan, 'move' | 'light' | 'shadow'>, id: CardId | null, col: number | null) => {
    const lightNeeds = id ? aimsFor(state, side, CARDS[id].lightNeed, col) : [{}];
    const shadowNeeds = id ? aimsFor(state, side, CARDS[id].shadowNeed, col) : [{}];
    const lights = lightNeeds.length ? lightNeeds : [{}];
    const shadows = shadowNeeds.length ? shadowNeeds : [{}];
    for (const move of moves) for (const light of lights) for (const shadow of shadows) {
      plans.push({ ...base, move, light, shadow });
    }
  };
  for (const move of moves) plans.push({ pass: true, uid: null, col: null, replaceUid: null, move, light: {}, shadow: {} });
  for (const card of state.hands[side]) {
    const def = CARDS[card.id];
    for (let col = 0; col < RULES.columns; col++) {
      if (def.kind === 'action') {
        push({ pass: false, uid: card.uid, col, replaceUid: null }, card.id, col);
        continue;
      }
      const occupant = creatureAt(state, side, col);
      if (rowFull(state, side) && occupant) push({ pass: false, uid: card.uid, col, replaceUid: occupant.uid }, card.id, col);
      else if (!occupant && !sealed(state, side, col) && !rowFull(state, side)) push({ pass: false, uid: card.uid, col, replaceUid: null }, card.id, col);
    }
  }
  return plans.filter(p => !planError(state, side, p));
}

function pay(state: MatchState, amount: number, reason: string) {
  if (amount <= 0) return;
  state.wax = Math.max(0, state.wax - amount);
  note(state, { type: 'WAX', wax: state.wax, reason });
}

function place(state: MatchState, side: Side, plan: Plan) {
  if (plan.pass || plan.uid === null || plan.col === null) return null;
  const index = state.hands[side].findIndex(c => c.uid === plan.uid);
  if (index < 0) return null;
  const [card] = state.hands[side].splice(index, 1);
  const def = CARDS[card.id];
  if (def.kind === 'creature') {
    const occupant = creatureAt(state, side, plan.col);
    if (occupant) {
      state.rows[side] = state.rows[side].filter(c => c.uid !== occupant.uid);
      state.discards[side].push({ uid: occupant.uid, id: occupant.id });
      note(state, { type: 'REPLACED', side, id: occupant.id, col: occupant.col });
    }
    const face = faceFor(state, plan.col);
    const creature: Creature = { uid: card.uid, id: card.id, owner: side, col: plan.col, face, guardUntil: 0, lockUntil: 0 };
    state.rows[side].push(creature);
    note(state, { type: 'PLAYED', side, uid: card.uid, id: card.id, col: plan.col, face });
    return { card, face, creature };
  }
  const face = faceFor(state, plan.col);
  note(state, { type: 'PLAYED', side, uid: card.uid, id: card.id, col: plan.col, face });
  return { card, face, creature: null };
}

function fizzle(state: MatchState, side: Side, id: CardId, text: string) {
  note(state, { type: 'FIZZLE', side, id, text });
}

function effect(state: MatchState, side: Side, id: CardId, face: Face, text: string) {
  note(state, { type: 'EFFECT', side, id, face, text });
}

function shift(state: MatchState, creature: Creature, dest: number, forced: boolean, by: Side) {
  const why = blocked(creature, state.round, forced);
  if (why === 'locked') return false;
  if (why === 'guarded') {
    consumeGuard(creature, state.round);
    return false;
  }
  if (!canLand(state, creature.owner, dest, creature.uid)) return false;
  const from = creature.col;
  creature.col = dest;
  if (forced && by !== creature.owner) state.movedByRival.push(creature.uid);
  note(state, { type: 'MOVED', uid: creature.uid, id: creature.id, from, to: dest, forced });
  return true;
}

function resolveFace(state: MatchState, side: Side, card: CardInst, face: Face, plan: Plan, self: Creature | null) {
  const aim = face === 'light' ? plan.light : plan.shadow;
  const id = card.id;
  const foe = other(side);

  if (id === 'bogeye' && face === 'light') {
    const hand = state.hands[foe];
    if (!hand.length) return fizzle(state, side, id, 'The rival hand is empty.');
    const shown = hand[Math.floor(rand(state) * hand.length)];
    state.seen[side].push(shown.id);
    note(state, { type: 'SEEN', side, id: shown.id });
    return effect(state, side, id, face, `Bog Eye sees ${CARDS[shown.id].name}.`);
  }
  if (id === 'bogeye' && face === 'shadow') {
    const before = state.hands[side].length;
    draw(state, side);
    return effect(state, side, id, face, state.hands[side].length > before ? 'Bog Eye draws a card.' : 'Bog Eye cannot draw.');
  }
  if ((id === 'cheddar' || id === 'moth') && face === 'light') {
    const ally = aim.uid ? findCreature(state, aim.uid) : null;
    if (!self || !ally || ally.owner !== side || Math.abs(ally.col - self.col) !== 1) return fizzle(state, side, id, 'No adjacent ally to protect.');
    ally.guardUntil = state.round + 1;
    return effect(state, side, id, face, `${CARDS[ally.id].name} is protected.`);
  }
  if (id === 'cheddar' && face === 'shadow') {
    const rival = aim.uid ? findCreature(state, aim.uid) : null;
    if (!self || !rival || rival.owner !== foe) return fizzle(state, side, id, 'No rival to swap with.');
    if (isLit(state.candle, self.col) !== isLit(state.candle, rival.col)) return fizzle(state, side, id, 'They are not in the same zone.');
    if (!canLand(state, side, rival.col) || !canLand(state, foe, self.col, rival.uid)) return fizzle(state, side, id, 'A landing cell is not free.');
    if (blocked(self, state.round, true) || blocked(rival, state.round, true)) {
      if (blocked(self, state.round, true) === 'guarded') consumeGuard(self, state.round);
      if (blocked(rival, state.round, true) === 'guarded') consumeGuard(rival, state.round);
      return fizzle(state, side, id, 'A protection or a lock stops the swap.');
    }
    const fromSelf = self.col;
    const fromRival = rival.col;
    self.col = fromRival;
    rival.col = fromSelf;
    state.movedByRival.push(rival.uid);
    note(state, { type: 'MOVED', uid: self.uid, id: self.id, from: fromSelf, to: self.col, forced: false });
    note(state, { type: 'MOVED', uid: rival.uid, id: rival.id, from: fromRival, to: rival.col, forced: true });
    return effect(state, side, id, face, 'Cheddar Fiend swaps columns.');
  }
  if (id === 'toad' && face === 'light') {
    if (aim.col === undefined || creatureAt(state, foe, aim.col) || sealed(state, foe, aim.col)) return fizzle(state, side, id, 'That rival cell cannot be sealed.');
    state.seals.push({ owner: foe, col: aim.col, until: state.round + 1 });
    return effect(state, side, id, face, `Column ${aim.col + 1} is sealed.`);
  }
  if (id === 'toad' && face === 'shadow') {
    const rival = aim.uid ? findCreature(state, aim.uid) : null;
    if (!rival || rival.owner !== foe || !aim.dir) return fizzle(state, side, id, 'No rival to shift.');
    if (!shift(state, rival, rival.col + aim.dir, true, side)) return fizzle(state, side, id, 'The shift does not land.');
    return effect(state, side, id, face, `${CARDS[rival.id].name} is shifted.`);
  }
  if (id === 'imp' && face === 'light') {
    pay(state, 1, 'Ember Imp');
    return effect(state, side, id, face, 'Ember Imp burns 1 extra wax.');
  }
  if (id === 'imp' && face === 'shadow') {
    if (!self) return fizzle(state, side, id, 'Ember Imp is gone.');
    const spots = [0, 1, 2, 3, 4].filter(col => col !== self.col && canLand(state, side, col) && isLit(state.candle, col));
    if (!spots.length) return fizzle(state, side, id, 'No free lit cell.');
    const dist = Math.min(...spots.map(col => Math.abs(col - self.col)));
    const nearest = spots.filter(col => Math.abs(col - self.col) === dist).sort((a, b) => a - b);
    let dest = nearest[0];
    if (nearest.length > 1 && aim.dir) {
      const chosen = self.col + aim.dir;
      if (nearest.includes(chosen)) dest = chosen;
    }
    if (!shift(state, self, dest, false, side)) return fizzle(state, side, id, 'Ember Imp cannot step.');
    return effect(state, side, id, face, `Ember Imp steps to column ${dest + 1}.`);
  }
  if (id === 'diver' && face === 'light') {
    if (!self) return fizzle(state, side, id, 'Old Diver is gone.');
    self.guardUntil = state.round + 1;
    return effect(state, side, id, face, 'Old Diver holds his ground.');
  }
  if (id === 'diver' && face === 'shadow') {
    if (state.hands[side].length >= RULES.handMax) return fizzle(state, side, id, 'The hand is full.');
    const cardBack = state.discards[side].pop();
    if (!cardBack) return fizzle(state, side, id, 'The discard is empty.');
    state.hands[side].push(cardBack);
    return effect(state, side, id, face, `${CARDS[cardBack.id].name} returns from the discard.`);
  }
  if (id === 'jelly' && face === 'light') {
    if (!self || !aim.dir) return fizzle(state, side, id, 'No lit step chosen.');
    const dest = self.col + aim.dir;
    if (!isLit(state.candle, dest) || !shift(state, self, dest, false, side)) return fizzle(state, side, id, 'Voltjelly cannot take that step.');
    return effect(state, side, id, face, `Voltjelly steps to column ${dest + 1}.`);
  }
  if (id === 'jelly' && face === 'shadow') {
    const ally = aim.uid ? findCreature(state, aim.uid) : null;
    if (!self || !ally || ally.owner !== side || Math.abs(ally.col - self.col) !== 1 || !aim.dir) return fizzle(state, side, id, 'No adjacent ally to shift.');
    if (!shift(state, ally, ally.col + aim.dir, true, side)) return fizzle(state, side, id, 'The ally cannot move there.');
    return effect(state, side, id, face, `${CARDS[ally.id].name} is shifted.`);
  }
  if (id === 'vial' && face === 'light') {
    const index = state.seals.findIndex(s => s.until >= state.round && s.col === aim.col && (aim.uid === undefined || s.owner === aim.uid));
    if (index < 0) return fizzle(state, side, id, 'No seal to remove.');
    state.seals.splice(index, 1);
    return effect(state, side, id, face, 'The seal breaks.');
  }
  if (id === 'vial' && face === 'shadow') {
    const ally = aim.uid ? findCreature(state, aim.uid) : null;
    if (!ally || ally.owner !== side) return fizzle(state, side, id, 'No ally to remove.');
    state.rows[side] = state.rows[side].filter(c => c.uid !== ally.uid);
    state.discards[side].push({ uid: ally.uid, id: ally.id });
    const before = state.hands[side].length;
    draw(state, side);
    return effect(state, side, id, face, `${CARDS[ally.id].name} is removed.${state.hands[side].length > before ? ' A card is drawn.' : ''}`);
  }
  if (id === 'smoke' && face === 'light') {
    if (plan.move === 0) return fizzle(state, side, id, 'No direction was planned.');
    const next = clampCandle(state.candle + plan.move);
    if (next === state.candle) return fizzle(state, side, id, 'The candle is already at the edge.');
    const from = state.candle;
    state.candle = next;
    note(state, { type: 'CANDLE', from, to: next, moves: [plan.move, 0], paid: [0, 0] });
    return effect(state, side, id, face, `Mister Smoke moves the candle to column ${next}.`);
  }
  if (id === 'smoke' && face === 'shadow') {
    state.invert += 1;
    return effect(state, side, id, face, 'Light and shadow trade places for the score.');
  }
  if (id === 'moth' && face === 'shadow') {
    if (state.wax >= RULES.waxStart) return fizzle(state, side, id, 'The candle is already full.');
    state.wax += 1;
    note(state, { type: 'WAX', wax: state.wax, reason: 'Wax Moth' });
    return effect(state, side, id, face, 'Wax Moth gives back 1 wax.');
  }
  if (id === 'crow' && face === 'light') {
    const top = state.decks[side][0];
    if (!top) return fizzle(state, side, id, 'The deck is empty.');
    if (aim.keep === false) {
      state.decks[side].shift();
      state.decks[side].push(top);
      return effect(state, side, id, face, `${CARDS[top.id].name} goes to the bottom.`);
    }
    return effect(state, side, id, face, `${CARDS[top.id].name} stays on top.`);
  }
  if (id === 'crow' && face === 'shadow') {
    if (!self || aim.col === undefined) return fizzle(state, side, id, 'No shadow cell chosen.');
    if (isLit(state.candle, aim.col) || !shift(state, self, aim.col, false, side)) return fizzle(state, side, id, 'Paper Crow cannot take that cell.');
    return effect(state, side, id, face, `Paper Crow steps to column ${aim.col + 1}.`);
  }
  if (id === 'sleepwalker' && face === 'light') {
    if (!self) return fizzle(state, side, id, 'Sleepwalker is gone.');
    self.lockUntil = state.round + 1;
    return effect(state, side, id, face, 'Sleepwalker will not be moved.');
  }
  if (id === 'sleepwalker' && face === 'shadow') {
    const ally = aim.uid ? findCreature(state, aim.uid) : null;
    if (!self || !ally || ally.owner !== side || ally.uid === self.uid) return fizzle(state, side, id, 'No ally to swap with.');
    if (blocked(self, state.round, true) || blocked(ally, state.round, true)) return fizzle(state, side, id, 'A lock or a protection stops the swap.');
    const fromSelf = self.col;
    const fromAlly = ally.col;
    self.col = fromAlly;
    ally.col = fromSelf;
    note(state, { type: 'MOVED', uid: self.uid, id: self.id, from: fromSelf, to: self.col, forced: false });
    note(state, { type: 'MOVED', uid: ally.uid, id: ally.id, from: fromAlly, to: ally.col, forced: true });
    return effect(state, side, id, face, 'Sleepwalker swaps places.');
  }
  if (id === 'clock' && face === 'light') {
    const index = state.seals.findIndex(s => s.owner === side && s.col === aim.col && s.until >= state.round);
    if (index < 0) return fizzle(state, side, id, 'No seal in your row.');
    state.seals.splice(index, 1);
    const before = state.hands[side].length;
    draw(state, side);
    return effect(state, side, id, face, `The seal breaks.${state.hands[side].length > before ? ' A card is drawn.' : ''}`);
  }
  if (id === 'clock' && face === 'shadow') {
    if (state.hands[side].length >= RULES.handMax) return fizzle(state, side, id, 'The hand is full.');
    const index = [...state.discards[side]].map((c, i) => ({ c, i })).reverse().find(x => x.c.id !== 'clock')?.i;
    if (index === undefined) return fizzle(state, side, id, 'Nothing in the discard can return.');
    const [back] = state.discards[side].splice(index, 1);
    state.hands[side].push(back);
    return effect(state, side, id, face, `${CARDS[back.id].name} returns.`);
  }
  fizzle(state, side, id, 'Nothing happens.');
}

function finishCheck(state: MatchState): Outcome | null {
  if (state.stars[0] >= RULES.starsToWin) return 'win';
  if (state.stars[1] >= RULES.starsToWin) return 'loss';
  if (state.wax > 0) return null;
  if (state.stars[0] > state.stars[1]) return 'win';
  if (state.stars[1] > state.stars[0]) return 'loss';
  if (!state.lastLight) {
    state.lastLight = true;
    state.wax = RULES.lastLightWax;
    note(state, { type: 'LAST_LIGHT', wax: state.wax });
    return null;
  }
  return 'draw';
}

export function resolveRound(state: MatchState, plans: [Plan, Plan], observe?: (state: MatchState, event: GameEvent) => void) {
  if (observe) observers.set(state, observe);
  try { return resolveRoundInternal(state, plans); }
  finally { if (observe) observers.delete(state); }
}

function resolveRoundInternal(state: MatchState, plans: [Plan, Plan]) {
  const errors = [planError(state, 0, plans[0]), planError(state, 1, plans[1])];
  if (errors[0] || errors[1]) throw new Error(errors[0] ?? errors[1] ?? 'Illegal plan');
  state.lastRound = [];
  state.movedByRival = [];
  state.invert = 0;
  state.plans.push(plans[0], plans[1]);
  note(state, { type: 'REVEAL', plans });

  const paid: [number, number] = [plans[0].move === 0 ? 0 : 1, plans[1].move === 0 ? 0 : 1];
  pay(state, paid[0] + paid[1], 'Candle moves');
  const from = state.candle;
  state.candle = clampCandle(state.candle + plans[0].move + plans[1].move);
  note(state, { type: 'CANDLE', from, to: state.candle, moves: [plans[0].move, plans[1].move], paid });

  const placed = [place(state, 0, plans[0]), place(state, 1, plans[1])] as const;
  const order: Side[] = state.first === 0 ? [0, 1] : [1, 0];
  for (const side of order) {
    const item = placed[side];
    if (!item) continue;
    if (item.creature && !findCreature(state, item.creature.uid)) {
      fizzle(state, side, item.card.id, `${CARDS[item.card.id].name} left the table before acting.`);
    } else {
      resolveFace(state, side, item.card, item.face, plans[side], item.creature);
    }
    if (CARDS[item.card.id].kind === 'action') state.discards[side].push(item.card);
  }

  const inverted = state.invert % 2 === 1;
  const left = scoreRow(state.anomaly, seats(state, 0, inverted));
  const right = scoreRow(state.anomaly, seats(state, 1, inverted));
  note(state, { type: 'SCORE', anomaly: state.anomaly, scores: [left.score, right.score], why: [left.why, right.why], inverted });
  let star: Side | null = null;
  if (left.score !== right.score && (left.score > 0 || right.score > 0)) star = left.score > right.score ? 0 : 1;
  if (star !== null) state.stars[star] += 1;
  note(state, { type: 'STAR', side: star });
  state.invert = 0;

  if (state.stars[0] < RULES.starsToWin && state.stars[1] < RULES.starsToWin) pay(state, 1, 'End of round');
  else pay(state, 1, 'End of round');

  state.seals = state.seals.filter(s => s.until > state.round);
  for (const side of [0, 1] as Side[]) {
    for (const creature of state.rows[side]) {
      if (creature.guardUntil <= state.round) creature.guardUntil = 0;
      if (creature.lockUntil <= state.round) creature.lockUntil = 0;
    }
  }

  const outcome = finishCheck(state);
  if (outcome) {
    state.phase = 'over';
    state.outcome = outcome;
    note(state, { type: 'END', outcome, stars: [...state.stars] });
    return state;
  }

  state.round += 1;
  state.first = state.first === 0 ? 1 : 0;
  draw(state, 0);
  draw(state, 1);
  nextAnomaly(state);
  return state;
}

/** Rebuild a match from the seed and the committed plans. */
export function replay(seed: number, plans: Plan[], decks?: [CardId[], CardId[]]) {
  const state = createMatch(seed, decks);
  for (let i = 0; i + 1 < plans.length; i += 2) {
    if (state.phase === 'over') break;
    resolveRound(state, [plans[i], plans[i + 1]]);
  }
  return state;
}

export function cloneMatch(state: MatchState): MatchState {
  return structuredClone(state);
}
