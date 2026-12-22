import { scoreRow } from './anomalies.ts';
import { CARDS, type Face } from './cards.ts';
import { candleOutcomes, isLit, placementError } from './engine.ts';
import type { MatchState, Move, Plan, Side } from './types.ts';

export interface Forecast {
  rivalMove: Move;
  candle: number;
  face: Face | null;
  scores: [number, number];
}

/**
 * Public-information board projection, not a predicted result.
 * Includes your intended placement, but never the rival's hidden play or effects.
 */
export function forecast(state: MatchState, side: Side, plan: Plan): Forecast[] {
  const held = state.hands[side].find(card => card.uid === plan.uid);
  const col = plan.col;
  const valid = !plan.pass && !!held && col !== null && !placementError(state, side, held.id, col, plan.replaceUid);
  return candleOutcomes(state, plan.move).map(({ move, candle }) => {
    const rows = state.rows.map((row, i) => {
      const seats = row.filter(c => !(valid && i === side && CARDS[held.id].kind === 'creature' && c.col === col))
        .map(c => ({ col: c.col, id: c.id, lit: isLit(candle, c.col) }));
      if (valid && i === side && CARDS[held.id].kind === 'creature') seats.push({ col, id: held.id, lit: isLit(candle, col) });
      return seats;
    });
    return {
      rivalMove: move, candle,
      face: valid ? (isLit(candle, col) ? 'light' : 'shadow') : null,
      scores: [scoreRow(state.anomaly, rows[0]).score, scoreRow(state.anomaly, rows[1]).score],
    };
  });
}
