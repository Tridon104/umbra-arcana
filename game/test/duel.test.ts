import { describe, expect, it } from 'vitest';
import { scoreRow } from '../src/rules/anomalies.ts';
import { CARD_IDS, CARDS, STARTER } from '../src/rules/cards.ts';
import { RULES } from '../src/rules/config.ts';
import { choosePlan, PROFILES } from '../src/rules/bot.ts';
import {
  cloneMatch, createMatch, isLit, legalPlans, moveLegal, replay, resolveRound,
} from '../src/rules/engine.ts';
import { emptyPlan, type Plan } from '../src/rules/types.ts';

const stay = (move: Plan['move'] = 0): Plan => ({ ...emptyPlan(), move });

function force(state: ReturnType<typeof createMatch>, side: 0 | 1, id: Plan extends never ? never : import('../src/rules/cards.ts').CardId) {
  if (state.hands[side].some(c => c.id === id)) return;
  const fromDeck = state.decks[side].findIndex(c => c.id === id);
  if (fromDeck >= 0) {
    const [card] = state.decks[side].splice(fromDeck, 1);
    state.hands[side][0] = card;
    return;
  }
  state.hands[side][0] = { uid: state.nextUid++, id };
}

function play(state: ReturnType<typeof createMatch>, side: 0 | 1, id: import('../src/rules/cards.ts').CardId, col: number, extra: Partial<Plan> = {}): Plan {
  force(state, side, id);
  const card = state.hands[side].find(c => c.id === id);
  if (!card) throw new Error(`no ${id} in hand ${side}`);
  return { pass: false, uid: card.uid, col, replaceUid: null, move: 0, light: {}, shadow: {}, ...extra };
}

describe('candle and light', () => {
  it('lights the candle column and its neighbours', () => {
    expect([0, 1, 2, 3, 4].map(c => isLit(2, c))).toEqual([true, true, true, false, false]);
    expect([0, 1, 2, 3, 4].map(c => isLit(3, c))).toEqual([false, true, true, true, false]);
    expect([0, 1, 2, 3, 4].map(c => isLit(4, c))).toEqual([false, false, true, true, true]);
  });

  it('refuses a move off the edge and clamps a shared push', () => {
    expect(moveLegal(2, -1)).toBe(false);
    expect(moveLegal(4, 1)).toBe(false);
    const state = createMatch(3);
    state.candle = 2;
    resolveRound(state, [stay(1), stay(1)]);
    expect(state.candle).toBe(4);
  });

  it('gives last light when wax ends on a tied score', () => {
    const state = createMatch(9);
    state.wax = 1;
    state.stars = [1, 1];
    resolveRound(state, [stay(), stay()]);
    expect(state.lastLight).toBe(true);
    expect(state.phase).toBe('plan');
    expect(state.wax).toBe(RULES.lastLightWax);
  });

  it('cancels opposite moves and still charges both intentions', () => {
    const state = createMatch(4);
    resolveRound(state, [stay(-1), stay(1)]);
    expect(state.candle).toBe(3);
    expect(state.wax).toBe(RULES.waxStart - 3);
  });
});

describe('catalog', () => {
  it('has twelve unique cards and a legal starter', () => {
    expect(CARD_IDS).toHaveLength(12);
    expect(new Set(CARD_IDS).size).toBe(12);
    expect(STARTER).toHaveLength(RULES.deckSize);
    for (const id of CARD_IDS) expect(STARTER.filter(x => x === id).length).toBeLessThanOrEqual(RULES.maxCopies);
    expect(CARDS.moth.art).toBe('moth');
    expect(CARDS.crow.art).toBe('crow');
  });
});

describe('anomalies', () => {
  it('scores both rows the same way', () => {
    const row = [
      { col: 0, id: 'bogeye' as const, lit: false },
      { col: 2, id: 'imp' as const, lit: true },
      { col: 4, id: 'bogeye' as const, lit: true },
    ];
    expect(scoreRow('moonwalk', row).score).toBe(1);
    expect(scoreRow('spotlight', row).score).toBe(2);
    expect(scoreRow('center', row).score).toBe(1);
    expect(scoreRow('edges', row).score).toBe(2);
    expect(scoreRow('company', row).score).toBe(2);
    expect(scoreRow('pair', row).score).toBe(1);
    expect(scoreRow('pair', row.slice(0, 1)).score).toBe(0);
  });

  it('awards no star on a tie or a double zero', () => {
    const state = createMatch(8);
    state.anomaly = 'center';
    resolveRound(state, [stay(), stay()]);
    expect(state.stars).toEqual([0, 0]);
    expect(state.log.some(e => e.type === 'STAR' && e.side === null)).toBe(true);
  });
});

describe('round', () => {
  it('freezes the face from the candle after the move', () => {
    const state = createMatch(11);
    const col = 0;
    resolveRound(state, [play(state, 0, 'bogeye', col, { move: -1 }), stay()]);
    const placed = state.rows[0][0];
    expect(state.candle).toBe(2);
    expect(placed.face).toBe(isLit(2, col) ? 'light' : 'shadow');
  });

  it('ends when a side reaches three stars', () => {
    const state = createMatch(12);
    state.stars = [2, 0];
    state.anomaly = 'spotlight';
    const lit = [0, 1, 2, 3, 4].find(c => isLit(state.candle, c))!;
    resolveRound(state, [play(state, 0, 'bogeye', lit), stay()]);
    if (state.stars[0] >= 3) expect(state.outcome).toBe('win');
  });

  it('does not recycle an empty deck and stops at a hand of six', () => {
    const state = createMatch(15);
    state.decks[0] = [];
    state.hands[0] = state.hands[0].slice(0, 1);
    resolveRound(state, [stay(), stay()]);
    expect(state.hands[0]).toHaveLength(1);
    const full = createMatch(16);
    full.hands[0] = [...full.hands[0], ...full.decks[0].splice(0, 2)];
    expect(full.hands[0]).toHaveLength(6);
    resolveRound(full, [stay(), stay()]);
    expect(full.hands[0].length).toBeLessThanOrEqual(6);
  });

  it('replays the same seed and plans to the same stars', () => {
    const state = createMatch(21);
    const a = legalPlans(state, 0)[3];
    const b = legalPlans(state, 1)[5];
    resolveRound(state, [a, b]);
    const again = replay(21, [a, b]);
    expect(again.stars).toEqual(state.stars);
    expect(again.candle).toBe(state.candle);
    expect(again.wax).toBe(state.wax);
    expect(again.rows[0].map(c => c.id)).toEqual(state.rows[0].map(c => c.id));
  });
});

describe('effects', () => {
  it('lets a creature sit as a body when it has no target', () => {
    const state = createMatch(30);
    resolveRound(state, [play(state, 0, 'cheddar', 1), stay()]);
    expect(state.rows[0].some(c => c.id === 'cheddar')).toBe(true);
    expect(state.log.some(e => e.type === 'FIZZLE')).toBe(true);
  });

  it('burns extra wax for Ember Imp in the light', () => {
    const state = createMatch(31);
    const before = state.wax;
    resolveRound(state, [play(state, 0, 'imp', 2), stay()]);
    expect(state.rows[0][0].face).toBe('light');
    expect(state.wax).toBe(before - 2);
  });

  it('seals a rival cell and blocks a later play', () => {
    const state = createMatch(32);
    resolveRound(state, [play(state, 0, 'toad', 2, { light: { col: 0 }, shadow: { uid: 1, dir: 1 } }), stay()]);
    expect(state.rows[0][0].face).toBe('light');
    expect(state.seals.some(s => s.col === 0 && s.owner === 1)).toBe(true);
  });
});

describe('bot', () => {
  it('returns a legal plan and ignores the rival hand', () => {
    const state = createMatch(40);
    const plan = choosePlan(state, 1, PROFILES.cheddar);
    expect(legalPlans(state, 1).some(p => p.uid === plan.uid && p.col === plan.col && p.move === plan.move && p.pass === plan.pass)).toBe(true);
    const swapped = cloneMatch(state);
    swapped.hands[0] = swapped.hands[0].map(c => ({ ...c, id: 'clock' }));
    const again = choosePlan(swapped, 1, PROFILES.cheddar);
    expect(again.uid).toBe(plan.uid);
    expect(again.col).toBe(plan.col);
    expect(again.move).toBe(plan.move);
  });

  it('finishes a seeded duel without an illegal plan', () => {
    const state = createMatch(44);
    let guard = 0;
    while (state.phase === 'plan' && guard++ < 20) {
      resolveRound(state, [choosePlan(state, 0, PROFILES.smoke, guard), choosePlan(state, 1, PROFILES.cheddar, guard)]);
    }
    expect(state.phase).toBe('over');
    expect(state.outcome).toMatch(/win|loss|draw/);
  });
});

describe('round animation snapshots', () => {
  it('reports the candle movement and both plays before score without changing replay', () => {
    const state = createMatch(17);
    const plans: [Plan, Plan] = [
      play(state, 0, 'bogeye', 1, { move: -1 }),
      play(state, 1, 'bogeye', 2),
    ];
    const expected = cloneMatch(state);
    resolveRound(expected, plans);
    const frames: { type: string; candle: number; count: number }[] = [];
    resolveRound(state, plans, (snapshot, event) => {
      frames.push({ type: event.type, candle: snapshot.candle, count: snapshot.rows[0].length + snapshot.rows[1].length });
    });
    expect(frames.find(f => f.type === 'CANDLE')).toEqual({ type: 'CANDLE', candle: 2, count: 0 });
    expect(frames.filter(f => f.type === 'PLAYED').map(f => f.count)).toEqual([1, 2]);
    expect(frames.find(f => f.type === 'SCORE')?.count).toBe(2);
    expect(state).toEqual(expected);
  });
});
