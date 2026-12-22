import type { AnomalyId } from './anomalies.ts';
import type { CardId, Face } from './cards.ts';

export type Side = 0 | 1;
export type Move = -1 | 0 | 1;

export interface CardInst {
  uid: number;
  id: CardId;
}

export interface Creature {
  uid: number;
  id: CardId;
  owner: Side;
  col: number;
  face: Face | null;
  /** Round through which a forced move is blocked. 0 means none. */
  guardUntil: number;
  /** Round through which the creature cannot move at all. */
  lockUntil: number;
}

export interface Seal {
  owner: Side;
  col: number;
  until: number;
}

export interface Aim {
  uid?: number;
  col?: number;
  dir?: -1 | 1;
  keep?: boolean;
}

export interface Plan {
  pass: boolean;
  uid: number | null;
  col: number | null;
  replaceUid: number | null;
  move: Move;
  light: Aim;
  shadow: Aim;
}

export type GameEvent =
  | { type: 'ANOMALY'; id: AnomalyId; round: number }
  | { type: 'DRAW'; side: Side; id: CardId | null }
  | { type: 'REVEAL'; plans: [Plan, Plan] }
  | { type: 'CANDLE'; from: number; to: number; moves: [Move, Move]; paid: [number, number] }
  | { type: 'PLAYED'; side: Side; uid: number; id: CardId; col: number; face: Face }
  | { type: 'REPLACED'; side: Side; id: CardId; col: number }
  | { type: 'EFFECT'; side: Side; id: CardId; face: Face; text: string }
  | { type: 'FIZZLE'; side: Side; id: CardId; text: string }
  | { type: 'MOVED'; uid: number; id: CardId; from: number; to: number; forced: boolean }
  | { type: 'SEEN'; side: Side; id: CardId }
  | { type: 'SCORE'; anomaly: AnomalyId; scores: [number, number]; why: [string, string]; inverted: boolean }
  | { type: 'STAR'; side: Side | null }
  | { type: 'WAX'; wax: number; reason: string }
  | { type: 'LAST_LIGHT'; wax: number }
  | { type: 'END'; outcome: Outcome; stars: [number, number] };

export type Outcome = 'win' | 'loss' | 'draw';

export interface MatchState {
  seed: number;
  rng: number;
  round: number;
  phase: 'plan' | 'over';
  candle: number;
  wax: number;
  stars: [number, number];
  /** Side that resolves first this round. */
  first: Side;
  rows: [Creature[], Creature[]];
  hands: [CardInst[], CardInst[]];
  decks: [CardInst[], CardInst[]];
  discards: [CardInst[], CardInst[]];
  seals: Seal[];
  anomaly: AnomalyId;
  anomalyDeck: AnomalyId[];
  anomalyUsed: AnomalyId[];
  invert: number;
  nextUid: number;
  log: GameEvent[];
  plans: Plan[];
  outcome: Outcome | null;
  /** Cards Bog Eye has shown to a side. Public to that side only. */
  seen: [CardId[], CardId[]];
  lastRound: GameEvent[];
  movedByRival: number[];
  /** One extra round after a tied wax-out, so a close night can still find a winner. */
  lastLight: boolean;
}

export const emptyPlan = (): Plan => ({
  pass: true, uid: null, col: null, replaceUid: null, move: 0, light: {}, shadow: {},
});
