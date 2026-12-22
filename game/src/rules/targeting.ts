import { aimsFor } from './engine.ts';
import type { Need } from './cards.ts';
import type { Aim, MatchState, Side } from './types.ts';

export interface TargetCell { side: Side; col: number; aim: Aim; partial: boolean }

/** Map the engine's aims to exact clickable cells, including two-step shifts. */
export function targetCells(state: MatchState, side: Side, need: Need, selfCol: number, picked: Aim): TargetCell[] {
  const rival = side === 0 ? 1 : 0;
  const cells: TargetCell[] = [];
  for (const aim of aimsFor(state, side, need, selfCol)) {
    if (need === 'enemy-shift' || need === 'ally-shift') {
      const owner = need === 'enemy-shift' ? rival : side;
      const creature = state.rows[owner].find(c => c.uid === aim.uid);
      if (!creature || aim.dir === undefined) continue;
      if (picked.uid === undefined) cells.push({ side: owner, col: creature.col, aim: { uid: creature.uid }, partial: true });
      else if (picked.uid === creature.uid) cells.push({ side: owner, col: creature.col + aim.dir, aim, partial: false });
    } else if (need === 'step-lit' && aim.dir !== undefined) {
      cells.push({ side, col: selfCol + aim.dir, aim, partial: false });
    } else if (need === 'seal' && aim.col !== undefined && (aim.uid === 0 || aim.uid === 1)) {
      cells.push({ side: aim.uid, col: aim.col, aim, partial: false });
    } else if (aim.col !== undefined) {
      cells.push({ side: need === 'rival-free' ? rival : side, col: aim.col, aim, partial: false });
    } else if (aim.uid !== undefined) {
      const owner = need === 'enemy-zone' ? rival : side;
      const creature = state.rows[owner].find(c => c.uid === aim.uid);
      if (creature) cells.push({ side: owner, col: creature.col, aim, partial: false });
    }
  }
  return cells;
}
