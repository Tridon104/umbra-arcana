import type { CardId } from './cards.ts';

export type AnomalyId = 'moonwalk' | 'spotlight' | 'center' | 'edges' | 'company' | 'pair' | 'threshold' | 'orbit' | 'chain';

export interface Anomaly {
  id: AnomalyId;
  name: string;
  rule: string;
}

export const ANOMALIES: Anomaly[] = [
  { id: 'moonwalk', name: 'Moonwalk', rule: 'Score one for each of your creatures in shadow.' },
  { id: 'spotlight', name: 'In the Spotlight', rule: 'Score one for each of your creatures in the light.' },
  { id: 'center', name: 'Center Stage', rule: 'Score 1 if you occupy column 3.' },
  { id: 'edges', name: 'Edge Lords', rule: 'Score one for each end you occupy, columns 1 and 5.' },
  { id: 'company', name: 'Strange Company', rule: 'Score one for each different creature in your row.' },
  { id: 'pair', name: 'Perfect Pair', rule: 'Score 1 if exactly two of your creatures are lit.' },
  { id: 'threshold', name: 'The Threshold', rule: 'Score one per adjacent pair straddling light and shadow.' },
  { id: 'orbit', name: 'Twin Orbit', rule: 'Score one per occupied mirrored pair: 1–5 or 2–4.' },
  { id: 'chain', name: 'The Constellation', rule: 'Score one per adjacent pair of different creatures.' },
];

export const anomalyOf = (id: AnomalyId) => ANOMALIES.find(a => a.id === id)!;

export interface Seat {
  col: number;
  id: CardId;
  lit: boolean;
}

function links(id: AnomalyId, row: Seat[]): [Seat, Seat][] {
  const pairs: [Seat, Seat][] = [];
  for (const a of row) for (const b of row) {
    if (a.col >= b.col) continue;
    if (id === 'threshold' && b.col - a.col === 1 && a.lit !== b.lit) pairs.push([a, b]);
    if (id === 'orbit' && a.col + b.col === 4) pairs.push([a, b]);
    if (id === 'chain' && b.col - a.col === 1 && a.id !== b.id) pairs.push([a, b]);
  }
  return pairs;
}

/** Highlight actual scoring pieces using the same definitions as scoreRow. */
export function scoringColumns(id: AnomalyId, row: Seat[]): Set<number> {
  if (id === 'threshold' || id === 'orbit' || id === 'chain') return new Set(links(id, row).flatMap(pair => pair.map(c => c.col)));
  const scored = row.filter(c => {
    if (id === 'moonwalk') return !c.lit;
    if (id === 'spotlight') return c.lit;
    if (id === 'center') return c.col === 2;
    if (id === 'edges') return c.col === 0 || c.col === 4;
    if (id === 'company') return row.find(first => first.id === c.id)?.col === c.col;
    return c.lit && row.filter(seat => seat.lit).length === 2;
  });
  return new Set(scored.map(c => c.col));
}

export function scoreRow(id: AnomalyId, row: Seat[]): { score: number; why: string } {
  if (id === 'moonwalk') {
    const n = row.filter(c => !c.lit).length;
    return { score: n, why: n === 1 ? '1 creature in shadow' : `${n} creatures in shadow` };
  }
  if (id === 'spotlight') {
    const n = row.filter(c => c.lit).length;
    return { score: n, why: n === 1 ? '1 creature in the light' : `${n} creatures in the light` };
  }
  if (id === 'center') {
    const hit = row.some(c => c.col === 2);
    return { score: hit ? 1 : 0, why: hit ? 'column 3 is occupied' : 'column 3 is empty' };
  }
  if (id === 'edges') {
    const n = row.filter(c => c.col === 0 || c.col === 4).length;
    return { score: n, why: n === 1 ? '1 end occupied' : `${n} ends occupied` };
  }
  if (id === 'company') {
    const n = new Set(row.map(c => c.id)).size;
    return { score: n, why: n === 1 ? '1 different creature' : `${n} different creatures` };
  }
  if (id === 'threshold' || id === 'orbit' || id === 'chain') {
    const score = links(id, row).length;
    return { score, why: `${score} ${id === 'threshold' ? 'light/shadow' : id === 'orbit' ? 'mirrored' : 'different adjacent'} pair${score === 1 ? '' : 's'}` };
  }
  const lit = row.filter(c => c.lit).length;
  return { score: lit === 2 ? 1 : 0, why: lit === 2 ? 'exactly two creatures lit' : `${lit} creatures lit` };
}
