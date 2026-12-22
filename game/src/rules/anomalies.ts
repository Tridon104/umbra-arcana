import type { CardId } from './cards.ts';

export type AnomalyId = 'moonwalk' | 'spotlight' | 'center' | 'edges' | 'company' | 'pair';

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
];

export const anomalyOf = (id: AnomalyId) => ANOMALIES.find(a => a.id === id)!;

export interface Seat {
  col: number;
  id: CardId;
  lit: boolean;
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
  const lit = row.filter(c => c.lit).length;
  return { score: lit === 2 ? 1 : 0, why: lit === 2 ? 'exactly two creatures lit' : `${lit} creatures lit` };
}
