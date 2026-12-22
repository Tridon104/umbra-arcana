import type { Style } from './rules/bot.ts';

export type FoeId = Style;

export interface Foe {
  id: FoeId;
  name: string;
  card: FoeId;
  habit: string;
  difficulty: string;
}

export const FOES: Foe[] = [
  { id: 'cheddar', name: 'Cheddar Fiend', card: 'cheddar', habit: 'Casual. He likes creatures that sit close together, and he sometimes looks at the wrong column.', difficulty: 'Easy' },
  { id: 'imp', name: 'Ember Imp', card: 'imp', habit: 'Impatient. He spends wax to shorten the night when he is ahead.', difficulty: 'Sharp' },
  { id: 'toad', name: 'Toad Hexer', card: 'toad', habit: 'He moves pieces, seals cells, and breaks whatever you just built.', difficulty: 'Sly' },
  { id: 'diver', name: 'Old Diver', card: 'diver', habit: 'Slow. He protects a creature and waits for the candle to do the rest.', difficulty: 'Patient' },
  { id: 'smoke', name: 'Mister Smoke', card: 'smoke', habit: 'He plays the light and the shadow as if they were the same card.', difficulty: 'Hard' },
];

export const foeOf = (id: FoeId) => FOES.find(f => f.id === id)!;
