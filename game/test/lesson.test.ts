import { expect, it } from 'vitest';
import { practiceMatch, practiceRival } from '../src/lesson.ts';
import { isLit, resolveRound } from '../src/rules/engine.ts';
import { emptyPlan } from '../src/rules/types.ts';
import { forecast } from '../src/rules/forecast.ts';
import { RULES } from '../src/rules/config.ts';

it('plays the lesson with the real deck, forecast and scoring rules', () => {
  const match = practiceMatch();
  expect(match.anomaly).toBe('spotlight');
  expect(match.hands[0][0].id).toBe('bogeye');
  expect(isLit(match.candle, 0)).toBe(false);
  const plan = { ...emptyPlan(), pass: false, uid: match.hands[0][0].uid, col: 0 };
  expect(forecast(match, 0, plan).find(f => !f.rivalMove)?.scores).toEqual([0, 0]);
  const left = { ...plan, move: -1 as const };
  expect(forecast(match, 0, left).find(f => !f.rivalMove)?.scores).toEqual([1, 0]);
  resolveRound(match, [left, practiceRival(match)]);
  expect(match.stars).toEqual([1, 0]);
  expect(match.wax).toBe(RULES.waxStart - 2);
  expect(match.lastRound).toContainEqual(expect.objectContaining({ type: 'SCORE', scores: [1, 0] }));
  expect(match.rows[0][0].face).toBe('light');
  expect(match.rows[1][0].face).toBe('shadow');
  expect(match.anomaly).toBe('moonwalk');
});
