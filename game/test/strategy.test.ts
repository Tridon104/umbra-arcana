import { describe, expect, it } from 'vitest';
import { CARD_IDS, CARDS } from '../src/rules/cards.ts';
import { RULES } from '../src/rules/config.ts';
import { createMatch, legalPlans, planError, replay, resolveRound } from '../src/rules/engine.ts';
import { forecast } from '../src/rules/forecast.ts';
import { targetCells } from '../src/rules/targeting.ts';
import { decksFor, RIVAL_DECKS } from '../src/rules/rivals.ts';
import { choosePlan, PROFILES, type Style } from '../src/rules/bot.ts';
import { emptyPlan, type Creature } from '../src/rules/types.ts';

describe('public forecast', () => {
  it('enumerates legal rival candle moves, includes intended creature, and never mutates state', () => {
    const state = createMatch(15);
    state.anomaly = 'moonwalk';
    state.hands[0] = [{ uid: 1, id: 'bogeye' }];
    const plan = { ...emptyPlan(), pass: false, uid: 1, col: 0 };
    const before = structuredClone(state);
    const cases = forecast(state, 0, plan);
    expect(cases.map(c => c.candle)).toEqual([2, 3, 4]);
    expect(cases.map(c => c.face)).toEqual(['light', 'shadow', 'shadow']);
    expect(cases.map(c => c.scores)).toEqual([[0, 0], [1, 0], [1, 0]]);
    expect(state).toEqual(before);
    state.hands[1] = [{ uid: 100, id: 'smoke' }];
    expect(forecast(state, 0, plan)).toEqual(cases);
    state.candle = 2;
    expect(forecast(state, 0, plan).map(c => c.rivalMove)).toEqual([0, 1]);
  });
  it('does not add an action to the board', () => {
    const state = createMatch(17);
    state.anomaly = 'center';
    state.hands[0] = [{ uid: 1, id: 'vial' }];
    const result = forecast(state, 0, { ...emptyPlan(), pass: false, uid: 1, col: 2 });
    expect(result.every(c => c.scores[0] === 0)).toBe(true);
  });
});

describe('precise target hints', () => {
  it('shows only legal rival creatures, then only valid destination cells', () => {
    const state = createMatch(42);
    const rival: Creature = { uid: 71, id: 'bogeye', col: 2, owner: 1, face: 'light', guardUntil: 0, lockUntil: 0 };
    state.rows[1] = [rival];
    expect(targetCells(state, 0, 'enemy-shift', 1, {}).every(c => c.side === 1 && c.col === 2 && c.partial)).toBe(true);
    expect(targetCells(state, 0, 'enemy-shift', 1, { uid: 71 }).map(c => c.col)).toEqual([1, 3]);
    expect(targetCells(state, 0, 'enemy-shift', 1, { uid: 71 }).every(c => !c.partial)).toBe(true);
    rival.guardUntil = state.round;
    expect(targetCells(state, 0, 'enemy-shift', 1, {})).toEqual([]);
  });
});

describe('rival identity and deterministic matches', () => {
  it('gives each opponent a distinct legal deck', () => {
    expect(new Set(Object.values(RIVAL_DECKS).map(d => d.join(','))).size).toBe(5);
    for (const [style, deck] of Object.entries(RIVAL_DECKS)) {
      expect(deck.length).toBe(RULES.deckSize);
      expect(deck.filter(c => c === style).length).toBeGreaterThanOrEqual(3);
      for (const id of CARD_IDS) expect(deck.filter(c => c === id).length).toBeLessThanOrEqual(RULES.maxCopies);
    }
  });
  it('can replay fixed-deck rivals exactly across complete duels', () => {
    for (const style of Object.keys(RIVAL_DECKS) as Style[]) {
      const decks = decksFor(style);
      const state = createMatch(27, decks);
      let rounds = 0;
      while (state.phase === 'plan' && rounds++ < 25) {
        const a = choosePlan(state, 0, PROFILES.smoke, rounds);
        const b = choosePlan(state, 1, PROFILES[style], rounds);
        expect(planError(state, 0, a)).toBeNull();
        expect(planError(state, 1, b)).toBeNull();
        resolveRound(state, [a,b]);
      }
      expect(state.phase).toBe('over');
      expect(replay(27, state.plans, decks)).toEqual(state);
    }
  });
  it('always has at least one plan and legal cards at the start', () => {
    const state = createMatch(77);
    expect(legalPlans(state, 0).some(p => p.uid !== null && CARDS[state.hands[0].find(c => c.uid === p.uid)!.id])).toBe(true);
  });
});

describe('new positional anomalies', () => {
  it('distinguishes adjacent borders, mirrored seats, and mixed creature chains', async () => {
    const { scoreRow, scoringColumns } = await import('../src/rules/anomalies.ts');
    const row = [
      { col: 0, id: 'bogeye' as const, lit: false },
      { col: 1, id: 'imp' as const, lit: true },
      { col: 2, id: 'imp' as const, lit: true },
      { col: 3, id: 'toad' as const, lit: true },
      { col: 4, id: 'bogeye' as const, lit: false },
    ];
    expect(scoreRow('threshold', row).score).toBe(2);
    expect(scoreRow('orbit', row).score).toBe(2);
    expect(scoreRow('chain', row).score).toBe(3);
    expect([...scoringColumns('threshold', row)].sort()).toEqual([0, 1, 3, 4]);
    expect([...scoringColumns('orbit', row)].sort()).toEqual([0, 1, 3, 4]);
  });
});

it('does not repeat an anomaly across a shuffled bag boundary', () => {
  for (let seed = 0; seed < 100; seed++) {
    const state = createMatch(seed);
    state.anomalyDeck = [];
    const previous = state.anomaly;
    resolveRound(state, [emptyPlan(), emptyPlan()]);
    expect(state.anomaly).not.toBe(previous);
  }
});
