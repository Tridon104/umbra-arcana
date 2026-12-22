import { CARDS, CARD_IDS, SPELL_DAMAGE, type CardId } from './cards.ts';
import { RULES, canPlaceIn, canSet, costIn, laneLit, other, shown, type Held, type Random, type Side, type State } from './game.ts';

/** How a computer player behaves. Mister Smoke uses the default; the simulator plays the others against him. */
export interface Temper { lies: number; doubts: number; noise: number; prior: number; fear: number }
export const MISTER_SMOKE: Temper = { lies: 1, doubts: 1, noise: 1.6, prior: 0.2, fear: 1.15 };

const choose = (n: number, k: number) => {
  let r = 1;
  for (let i = 0; i < k; i++) r *= (n - i) / (i + 1);
  return n < k ? 0 : r;
};

/** How likely `side`'s declaration is a lie, using only what the other player can see. */
export function suspicion(s: State, side: Side, claim: CardId, uid: number, prior = MISTER_SMOKE.prior) {
  const known = s.known[side];
  const dark = s.lanes[side].filter(u => u?.claim && u.uid !== uid);
  const seen = known.filter(id => id === claim).length;
  const alsoClaimed = dark.filter(u => u!.claim === claim).length;
  const copies = CARDS[claim].copies - seen - alsoClaimed * 0.6;
  if (copies <= 0) return 1;
  const hand = s.hands[side].length + 1;
  const pool = hand + s.decks[side].length + dark.length;
  const whole = Math.max(1, Math.round(copies));
  const has = (1 - choose(pool - whole, hand) / choose(pool, hand)) * Math.min(1, copies / whole);
  // A player who gets caught a lot is believed less, one who keeps proving honest is believed more.
  const habit = prior * 2 * (s.caught[side] + 1) / (s.caught[side] + s.proven[side] * 1.5 + 2);
  return habit / (habit + has);
}

const strength = (id: CardId) => (CARDS[id].spell ? 6 : CARDS[id].atk + CARDS[id].hp);

function worth(s: State, side: Side, lane: number, id: CardId, honest: boolean) {
  const foe = s.lanes[other(side)][lane];
  const card = CARDS[id];
  const left = s.health[other(side)];
  if (card.spell) {
    if (!foe) return SPELL_DAMAGE >= left ? 100 : SPELL_DAMAGE * 1.1;
    const atk = CARDS[shown(foe)].atk;
    return SPELL_DAMAGE >= foe.hp ? atk * 1.7 + foe.hp * 0.5 : SPELL_DAMAGE * 0.7;
  }
  const foeAtk = foe ? CARDS[shown(foe)].atk : 0;
  const lasts = s.lastTurns !== null ? (honest ? 2 : 1) : 2.4;
  const rounds = foeAtk ? Math.min(lasts, Math.max(1, Math.ceil(card.hp / foeAtk))) : lasts;
  let v = rounds * card.atk * (foe ? 0.8 : 1.1);
  v += foe ? Math.min(card.hp, foeAtk * rounds) * 0.8 : card.hp * 0.3;
  if (foe && card.atk >= foe.hp) v += 1 + foeAtk * 0.6;
  if (!foe && card.atk >= left) v += 100;
  return v;
}

export interface Plan { uid: number; lane: number; claim: CardId | null; set?: boolean }

export function plan(s: State, side: Side, t: Temper, rnd: Random): Plan | null {
  let best: Plan | null = null;
  let top = 0;
  const consider = (held: Held, lane: number, claim: CardId | null) => {
    const as = claim ?? held.id;
    if (!canPlaceIn(s, side, lane, as)) return;
    const honest = as === held.id;
    let v = worth(s, side, lane, as, honest);
    if (claim) {
      const asked = s.matches[other(side)] > 0 ? 1 : 0;
      const doubt = asked * Math.min(0.95, suspicion(s, side, as, held.uid) * t.fear);
      if (honest) v += doubt * CARDS[as].atk * 0.8;
      else v = ((1 - doubt) * v - doubt * strength(held.id) * 0.6 - strength(held.id) * 0.2) * t.lies - (1 - t.lies) * 50;
    }
    v -= costIn(s, lane, held.id) * (s.lastTurns !== null ? 0.2 : 1.1);
    v += (rnd() - 0.5) * 2 * t.noise;
    if (v > top) { top = v; best = { uid: held.uid, lane, claim }; }
  };
  for (const held of s.hands[side]) for (let lane = 0; lane < 3; lane++) {
    if (laneLit(s, lane)) consider(held, lane, null);
    else for (const id of CARD_IDS) consider(held, lane, id);
    // A set card is worth it when something across the lane is about to hit.
    if (canSet(s, side, lane) && s.lanes[other(side)][lane]) {
      let v = 3.2 + CARDS[held.id].atk * 0.4 - CARDS[held.id].cost * 0.7;
      v += (rnd() - 0.5) * 2 * t.noise;
      if (v > top) { top = v; best = { uid: held.uid, lane, claim: null, set: true }; }
    }
  }
  return best;
}

/** Whether `by` should strike a match at a face-down card, declared just now or earlier. */
export function doubts(s: State, by: Side, lane: number, t: Temper, rnd: Random) {
  const foe = other(by);
  const unit = s.pending ? s.pending.unit : s.lanes[foe][lane];
  const claim = s.pending ? s.pending.claim : unit?.claim;
  const uid = s.pending ? s.pending.card.uid : unit?.uid;
  if (!claim || uid === undefined || s.matches[by] < 1) return false;
  const lie = suspicion(s, foe, claim, uid, t.prior);
  const card = CARDS[claim];
  const mine = s.lanes[by][lane];
  const gain = card.spell ? 4.5 : card.atk * (mine ? 1.3 : 2) + (unit?.hp ?? 0) * 0.35;
  const loss = card.atk >= s.health[by] ? 100 : card.atk * 1.2;
  const price = s.lastTurns !== null ? 0.5 : 1 + (RULES.matches - s.matches[by]) * 0.7;
  return lie * gain * t.doubts - (1 - lie) * loss + (rnd() - 0.5) * t.noise > price;
}
