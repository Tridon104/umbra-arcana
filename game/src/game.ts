import { CARDS, DECK, SPELL_DAMAGE, type CardId } from './cards.ts';

export type Side = 0 | 1;
export const YOU: Side = 0;
export const SMOKE: Side = 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export const RULES = { wax: 30, sidesDark: 18, health: 25, matches: 3, hand: 4, darkCost: 2, blow: 6 };

/** `claim` is null for a face-up card. A face-down card fights as whatever its owner says it is. A set card waits face down and flips when that lane is hit. */
export interface Unit { uid: number; real: CardId; claim: CardId | null; hp: number; set: boolean }
export interface Held { uid: number; id: CardId }
export interface Pending { side: Side; lane: number; card: Held; claim: CardId; unit: Unit | null }

export interface State {
  wax: number;
  burned: [number, number];
  health: [number, number];
  matches: [number, number];
  hands: [Held[], Held[]];
  decks: [Held[], Held[]];
  lanes: [(Unit | null)[], (Unit | null)[]];
  /** Cards each side has shown for certain, on or off the table. */
  known: [CardId[], CardId[]];
  caught: [number, number];
  proven: [number, number];
  turn: Side;
  turnCount: number;
  /** A card just declared in the dark, waiting to be believed or not. */
  pending: Pending | null;
  /** Each side may blow on the candle once a match. */
  blows: [number, number];
  /** Turns left once the candle is out. */
  lastTurns: number | null;
  over: { winner: Side | null; reason: 'health' | 'candle' } | null;
}

export type Event =
  | { t: 'draw'; side: Side; uid: number }
  | { t: 'place'; side: Side; lane: number; uid: number }
  | { t: 'set'; side: Side; lane: number; uid: number }
  | { t: 'flip'; side: Side; lane: number; uid: number; real: CardId }
  | { t: 'effect'; side: Side; uid: number; text: string }
  | { t: 'heal'; side: Side; amount: number }
  | { t: 'declare'; side: Side; lane: number; uid: number; claim: CardId }
  | { t: 'spell'; side: Side; lane: number; uid: number; target: number | null; damage: number }
  | { t: 'hit'; side: Side; lane: number; uid: number; target: number | null; damage: number }
  | { t: 'die'; side: Side; lane: number; uid: number; real: CardId; claim: CardId | null }
  | { t: 'caught'; side: Side; lane: number; uid: number; real: CardId; claim: CardId; unit: boolean }
  | { t: 'honest'; side: Side; lane: number; uid: number; real: CardId; damage: number }
  | { t: 'wax'; amount: number }
  | { t: 'blow'; side: Side }
  | { t: 'dark'; what: 'sides' | 'all' }
  | { t: 'turn'; side: Side }
  | { t: 'finale' }
  | { t: 'over'; winner: Side | null };

export type Random = () => number;

const shuffle = <T>(list: T[], rnd: Random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const shown = (u: Unit): CardId => u.claim ?? u.real;
export const laneLit = (s: State, lane: number) => s.wax > RULES.sidesDark || (s.wax > 0 && lane === 1);

/** In the dark every card burns the same, so the price never gives a lie away. */
export const costIn = (s: State, lane: number, id: CardId) => (laneLit(s, lane) ? CARDS[id].cost : RULES.darkCost);

export function newGame(rnd: Random = Math.random, first: Side = YOU, wax = RULES.wax, health: [number, number] = [RULES.health, RULES.health]): State {
  let uid = 1;
  const deck = () => shuffle(DECK, rnd).map(id => ({ uid: uid++, id }));
  const decks: State['decks'] = [deck(), deck()];
  return {
    wax, burned: [0, 0], health: [...health], matches: [RULES.matches, RULES.matches],
    hands: [decks[0].splice(0, RULES.hand), decks[1].splice(0, RULES.hand)], decks,
    lanes: [[null, null, null], [null, null, null]], known: [[], []], caught: [0, 0], proven: [0, 0], blows: [1, 1],
    turn: first, turnCount: 1, pending: null, lastTurns: null, over: null,
  };
}

/** You may keep playing until you have burned more wax than the other side. */
export const canPlay = (s: State, side: Side) =>
  !s.over && !s.pending && s.turn === side && s.burned[side] <= s.burned[other(side)];

export function canPlaceIn(s: State, side: Side, lane: number, as: CardId) {
  return canPlay(s, side) && (!!CARDS[as].spell || !s.lanes[side][lane]);
}

/** A lit lane can hold a card face down. It does nothing until the other side hits that lane. */
export function canSet(s: State, side: Side, lane: number) {
  return canPlay(s, side) && laneLit(s, lane) && !s.lanes[side][lane];
}

/** Blow on the candle: it loses wax, and the dark comes early for both of you. */
export function canBlow(s: State, side: Side) {
  return !s.over && !s.pending && s.turn === side && s.blows[side] > 0 && s.wax > 0;
}

export function blow(s: State, side: Side): Event[] {
  if (!canBlow(s, side)) throw new Error('cannot blow');
  s.blows[side]--;
  const out: Event[] = [{ t: 'blow', side }];
  burn(s, RULES.blow, out);
  return out;
}

function burn(s: State, amount: number, out: Event[]) {
  const before = s.wax;
  s.wax = Math.max(0, s.wax - amount);
  if (before === s.wax) return;
  out.push({ t: 'wax', amount: before - s.wax });
  if (before > RULES.sidesDark && s.wax <= RULES.sidesDark && s.wax > 0) out.push({ t: 'dark', what: 'sides' });
  if (s.wax === 0) out.push({ t: 'dark', what: 'all' });
}

function finish(s: State, out: Event[], reason: 'health' | 'candle') {
  if (s.over) return;
  const [a, b] = s.health;
  const winner = a === b ? null : a > b ? 0 : 1;
  s.over = { winner, reason };
  out.push({ t: 'over', winner });
}

function checkDeath(s: State, out: Event[]) {
  if (s.health[0] <= 0 || s.health[1] <= 0) finish(s, out, 'health');
}

function strike(s: State, by: Side, lane: number, damage: number, out: Event[], make: (target: number | null) => Event) {
  const foe = other(by);
  flipSet(s, foe, lane, out);
  const target = s.lanes[foe][lane];
  out.push(make(target?.uid ?? null));
  if (!target) { s.health[foe] -= damage; return; }
  target.hp -= damage;
}

function sweepDead(s: State, out: Event[]) {
  for (const side of [0, 1] as Side[]) s.lanes[side].forEach((u, lane) => {
    if (!u || u.hp > 0) return;
    s.lanes[side][lane] = null;
    if (u.claim) s.known[side].push(u.real);
    out.push({ t: 'die', side, lane, uid: u.uid, real: u.real, claim: u.claim });
  });
}

export function play(s: State, side: Side, uid: number, lane: number, claim: CardId | null): Event[] {
  const out: Event[] = [];
  const i = s.hands[side].findIndex(c => c.uid === uid);
  const held = s.hands[side][i];
  const lit = laneLit(s, lane);
  const cost = held && costIn(s, lane, held.id);
  const as = lit ? held?.id : claim;
  if (!held || !as || !canPlaceIn(s, side, lane, as)) throw new Error('illegal play');
  s.hands[side].splice(i, 1);
  const unit: Unit | null = CARDS[as].spell ? null : { uid, real: held.id, claim: lit ? null : as, hp: CARDS[as].hp, set: false };
  if (unit) s.lanes[side][lane] = unit;
  if (lit) {
    s.known[side].push(held.id);
    if (unit) out.push({ t: 'place', side, lane, uid });
  } else {
    s.pending = { side, lane, card: held, claim: as, unit };
    out.push({ t: 'declare', side, lane, uid, claim: as });
  }
  s.burned[side] += cost;
  burn(s, cost, out);
  if (lit && !unit) castSpell(s, side, lane, uid, out);
  else if (lit && unit) land(s, side, lane, unit, out);
  return out;
}

/** Put a card face down in the light. It waits, and flips when the other side hits this lane. */
export function setCard(s: State, side: Side, uid: number, lane: number): Event[] {
  const out: Event[] = [];
  const i = s.hands[side].findIndex(c => c.uid === uid);
  const held = s.hands[side][i];
  if (!held || !canSet(s, side, lane)) throw new Error('illegal set');
  s.hands[side].splice(i, 1);
  const unit: Unit = { uid, real: held.id, claim: null, hp: CARDS[held.id].hp, set: true };
  s.lanes[side][lane] = unit;
  out.push({ t: 'set', side, lane, uid });
  const cost = CARDS[held.id].cost;
  s.burned[side] += cost;
  burn(s, cost, out);
  return out;
}

function draw(s: State, side: Side, out: Event[]) {
  const card = s.decks[side].shift();
  if (!card) return;
  s.hands[side].push(card);
  out.push({ t: 'draw', side, uid: card.uid });
}

function hurtAhead(s: State, side: Side, lane: number, uid: number, damage: number, out: Event[]) {
  const foe = other(side);
  flipSet(s, foe, lane, out);
  const target = s.lanes[foe][lane];
  if (!target) { s.health[foe] -= damage; out.push({ t: 'hit', side, lane, uid, target: null, damage }); }
  else { target.hp -= damage; out.push({ t: 'hit', side, lane, uid, target: target.uid, damage }); }
  sweepDead(s, out);
  checkDeath(s, out);
}

/** What a card does the moment it is face up. */
function land(s: State, side: Side, lane: number, unit: Unit, out: Event[]) {
  const id = unit.real;
  out.push({ t: 'effect', side, uid: unit.uid, text: CARDS[id].rule });
  if (id === 'bogeye') draw(s, side, out);
  else if (id === 'imp') hurtAhead(s, side, lane, unit.uid, 1, out);
  else if (id === 'toad') hurtAhead(s, side, lane, unit.uid, 2, out);
  else if (id === 'cheddar') { s.health[side] += 2; out.push({ t: 'heal', side, amount: 2 }); }
  else if (id === 'diver') unit.hp += 2;
  else if (id === 'smoke') burn(s, 3, out);
}

function flipSet(s: State, side: Side, lane: number, out: Event[]) {
  const unit = s.lanes[side][lane];
  if (!unit?.set) return;
  unit.set = false;
  s.known[side].push(unit.real);
  out.push({ t: 'flip', side, lane, uid: unit.uid, real: unit.real });
  if (CARDS[unit.real].spell) {
    s.lanes[side][lane] = null;
    castSpell(s, side, lane, unit.uid, out);
    return;
  }
  land(s, side, lane, unit, out);
}

function castSpell(s: State, side: Side, lane: number, uid: number, out: Event[]) {
  strike(s, side, lane, SPELL_DAMAGE, out, target => ({ t: 'spell', side, lane, uid, target, damage: SPELL_DAMAGE }));
  sweepDead(s, out);
  checkDeath(s, out);
}

/** The declaration stands. A believed spell goes off, whatever the card really was. */
export function believe(s: State): Event[] {
  const p = s.pending;
  if (!p) throw new Error('nothing declared');
  s.pending = null;
  const out: Event[] = [];
  if (!p.unit) castSpell(s, p.side, p.lane, p.card.uid, out);
  return out;
}

export function canCall(s: State, by: Side, lane: number) {
  if (s.over || s.matches[by] < 1) return false;
  if (s.pending) return s.pending.side !== by && s.pending.lane === lane;
  return s.turn === by && !!s.lanes[other(by)][lane]?.claim;
}

/** Strike a match. A liar's card burns; if the card was honest, whoever doubted takes its attack. */
export function call(s: State, by: Side, lane: number): Event[] {
  if (!canCall(s, by, lane)) throw new Error('illegal call');
  const out: Event[] = [];
  const foe = other(by);
  const p = s.pending;
  const unit = p ? p.unit : s.lanes[foe][lane];
  const real = p ? p.card.id : unit!.real;
  const claim = p ? p.claim : unit!.claim!;
  const uid = p ? p.card.uid : unit!.uid;
  s.matches[by]--;
  s.pending = null;
  s.known[foe].push(real);
  if (real !== claim) {
    s.caught[foe]++;
    if (unit) s.lanes[foe][lane] = null;
    out.push({ t: 'caught', side: foe, lane, uid, real, claim, unit: !!unit });
    return out;
  }
  s.proven[foe]++;
  if (unit) unit.claim = null;
  s.health[by] -= CARDS[real].atk;
  out.push({ t: 'honest', side: foe, lane, uid, real, damage: CARDS[real].atk });
  checkDeath(s, out);
  if (!unit && !s.over) castSpell(s, foe, lane, uid, out);
  return out;
}

function attack(s: State, side: Side, out: Event[]) {
  s.lanes[side].forEach((u, lane) => {
    if (!u || u.set) return;
    const damage = CARDS[shown(u)].atk;
    if (!s.lanes[side][lane] || s.over) return;
    strike(s, side, lane, damage, out, target => ({ t: 'hit', side, lane, uid: u.uid, target, damage }));
    if (u.real === 'jelly' && !u.claim) {
      for (const sideLane of [lane - 1, lane + 1]) {
        if (sideLane < 0 || sideLane > 2) continue;
        const splash = s.lanes[other(side)][sideLane];
        if (!splash) continue;
        splash.hp -= 1;
        out.push({ t: 'hit', side, lane: sideLane, uid: u.uid, target: splash.uid, damage: 1 });
      }
    }
  });
}

export function endTurn(s: State): Event[] {
  if (s.over || s.pending) throw new Error('cannot end turn');
  const out: Event[] = [];
  const side = s.turn;
  attack(s, side, out);
  sweepDead(s, out);
  checkDeath(s, out);
  if (s.over) return out;
  if (s.lastTurns !== null) s.lastTurns--;
  else {
    burn(s, 1, out);
    if (s.wax === 0) s.lastTurns = 2;
  }
  if (s.lastTurns === 0) return finale(s, out);
  s.turn = other(side);
  s.turnCount++;
  out.push({ t: 'turn', side: s.turn });
  const drawn = s.decks[s.turn].shift();
  if (drawn) {
    s.hands[s.turn].push(drawn);
    out.push({ t: 'draw', side: s.turn, uid: drawn.uid });
  }
  return out;
}

/** Every card turns over, liars burn, and what is left attacks once at the same moment. */
function finale(s: State, out: Event[]): Event[] {
  out.push({ t: 'finale' });
  for (const side of [0, 1] as Side[]) s.lanes[side].forEach((u, lane) => { if (u?.set) flipSet(s, side, lane, out); });
  sweepDead(s, out);
  for (const side of [0, 1] as Side[]) s.lanes[side].forEach((u, lane) => {
    if (!u?.claim) return;
    s.known[side].push(u.real);
    if (u.claim === u.real) { u.claim = null; return; }
    s.lanes[side][lane] = null;
    out.push({ t: 'caught', side, lane, uid: u.uid, real: u.real, claim: u.claim, unit: true });
  });
  attack(s, 0, out);
  attack(s, 1, out);
  sweepDead(s, out);
  finish(s, out, 'candle');
  return out;
}
