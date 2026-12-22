export type CardId = 'bogeye' | 'imp' | 'cheddar' | 'vial' | 'toad' | 'jelly' | 'diver' | 'smoke';

export interface Card {
  id: CardId;
  name: string;
  cost: number;
  atk: number;
  hp: number;
  spell?: string;
  rarity: number;
  copies: number;
}

export const SPELL_DAMAGE = 4;

export const CARDS: Record<CardId, Card> = {
  bogeye: { id: 'bogeye', name: 'Bog Eye', cost: 1, atk: 1, hp: 2, rarity: 1, copies: 3 },
  imp: { id: 'imp', name: 'Ember Imp', cost: 1, atk: 2, hp: 1, rarity: 1, copies: 3 },
  cheddar: { id: 'cheddar', name: 'Cheddar Fiend', cost: 2, atk: 2, hp: 3, rarity: 1, copies: 3 },
  vial: { id: 'vial', name: 'Vial of Doom', cost: 2, atk: SPELL_DAMAGE, hp: 0, spell: `Deal ${SPELL_DAMAGE} damage.`, rarity: 2, copies: 3 },
  toad: { id: 'toad', name: 'Toad Hexer', cost: 3, atk: 3, hp: 4, rarity: 2, copies: 3 },
  jelly: { id: 'jelly', name: 'Voltjelly', cost: 4, atk: 4, hp: 4, rarity: 3, copies: 2 },
  diver: { id: 'diver', name: 'Old Diver', cost: 5, atk: 3, hp: 7, rarity: 3, copies: 2 },
  smoke: { id: 'smoke', name: 'Mister Smoke', cost: 7, atk: 7, hp: 7, rarity: 4, copies: 1 },
};

export const CARD_IDS = Object.keys(CARDS) as CardId[];
export const DECK: CardId[] = CARD_IDS.flatMap(id => Array<CardId>(CARDS[id].copies).fill(id));
