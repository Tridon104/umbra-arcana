export type CardId =
  | 'bogeye' | 'imp' | 'cheddar' | 'vial' | 'toad' | 'jelly' | 'diver' | 'smoke'
  | 'moth' | 'crow' | 'sleepwalker' | 'clock';

export type Rarity = 'common' | 'unusual' | 'arcane';
export type Face = 'light' | 'shadow';

/** What the player must point at while planning. */
export type Need =
  | 'none'
  | 'own-adjacent'
  | 'enemy-zone'
  | 'rival-free'
  | 'enemy-shift'
  | 'step-lit'
  | 'ally-shift'
  | 'seal'
  | 'own-creature'
  | 'look'
  | 'shadow-cell'
  | 'own-swap'
  | 'own-seal'
  | 'tie-step';

export interface CardDef {
  id: CardId;
  name: string;
  rarity: Rarity;
  kind: 'creature' | 'action';
  tags: string[];
  art: string | null;
  light: string;
  shadow: string;
  lightNeed: Need;
  shadowNeed: Need;
  flavor: string;
}

export const CARDS: Record<CardId, CardDef> = {
  bogeye: { id: 'bogeye', name: 'Bog Eye', rarity: 'common', kind: 'creature', tags: ['eye', 'toad'], art: 'bogeye', lightNeed: 'none', shadowNeed: 'none', light: 'Reveal a random card in the rival hand.', shadow: 'Draw a card, if you can.', flavor: 'It blinks at the wrong moment.' },
  cheddar: { id: 'cheddar', name: 'Cheddar Fiend', rarity: 'common', kind: 'creature', tags: ['cheese', 'cheddar'], art: 'cheddar', lightNeed: 'own-adjacent', shadowNeed: 'enemy-zone', light: 'Protect an adjacent ally from the next forced move.', shadow: 'Swap columns with a rival in the same zone, if both landings are free.', flavor: 'He laughs before the joke.' },
  imp: { id: 'imp', name: 'Ember Imp', rarity: 'common', kind: 'creature', tags: ['fire', 'imp'], art: 'imp', lightNeed: 'none', shadowNeed: 'tie-step', light: 'Burn 1 extra wax.', shadow: 'Step toward the nearest free lit cell. A tie goes left.', flavor: 'Breakfast can wait. The candle cannot.' },
  vial: { id: 'vial', name: 'Vial of Doom', rarity: 'common', kind: 'action', tags: ['glass', 'imp'], art: 'vial', lightNeed: 'seal', shadowNeed: 'own-creature', light: 'Remove a chosen seal.', shadow: 'Remove a chosen ally and draw a card.', flavor: 'The label is older than the cork.' },
  moth: { id: 'moth', name: 'Wax Moth', rarity: 'common', kind: 'creature', tags: ['wax', 'cheddar'], art: 'moth', lightNeed: 'own-adjacent', shadowNeed: 'none', light: 'Protect an adjacent ally from the next forced move.', shadow: 'Recover 1 wax, up to the starting amount.', flavor: 'It eats the part nobody watches.' },
  sleepwalker: { id: 'sleepwalker', name: 'Sleepwalker', rarity: 'common', kind: 'creature', tags: ['dream', 'smoke'], art: 'sleepwalker', lightNeed: 'none', shadowNeed: 'own-swap', light: 'Lock yourself in place until the end of next round.', shadow: 'Swap columns with an unprotected ally.', flavor: 'Still deciding whether to wake.' },
  toad: { id: 'toad', name: 'Toad Hexer', rarity: 'unusual', kind: 'creature', tags: ['hex', 'toad'], art: 'toad', lightNeed: 'rival-free', shadowNeed: 'enemy-shift', light: 'Seal a free rival cell until the end of next round.', shadow: 'Shift a rival one column into a free, unsealed, unprotected cell.', flavor: 'Genuine. Mostly.' },
  diver: { id: 'diver', name: 'Old Diver', rarity: 'unusual', kind: 'creature', tags: ['water', 'diver'], art: 'diver', lightNeed: 'none', shadowNeed: 'none', light: 'You cannot be force-moved until the end of next round.', shadow: 'Return the top of your discard to your hand, if there is room.', flavor: 'He has not finished the sentence.' },
  jelly: { id: 'jelly', name: 'Voltjelly', rarity: 'unusual', kind: 'creature', tags: ['spark', 'diver'], art: 'jelly', lightNeed: 'step-lit', shadowNeed: 'ally-shift', light: 'Step into a chosen adjacent lit free cell.', shadow: 'Shift an adjacent ally one column into a free cell.', flavor: 'Do not tap the glass.' },
  crow: { id: 'crow', name: 'Paper Crow', rarity: 'unusual', kind: 'creature', tags: ['paper', 'smoke'], art: 'crow', lightNeed: 'look', shadowNeed: 'shadow-cell', light: 'Look at the top card. Keep it, or send it to the bottom.', shadow: 'Step into a free cell in shadow.', flavor: 'Folded from a losing hand.' },
  smoke: { id: 'smoke', name: 'Mister Smoke', rarity: 'arcane', kind: 'creature', tags: ['smoke'], art: 'smoke', lightNeed: 'none', shadowNeed: 'none', light: 'Move the candle one step in your planned direction. No extra wax.', shadow: 'Invert light and shadow for this round of scoring only.', flavor: 'The hat is not the first hat.' },
  clock: { id: 'clock', name: 'Crooked Clock', rarity: 'arcane', kind: 'action', tags: ['time', 'smoke'], art: 'clock', lightNeed: 'own-seal', shadowNeed: 'none', light: 'Cancel a seal in your row. Draw if you did.', shadow: 'Return the last discarded card that is not Crooked Clock.', flavor: 'It is never the hour it shows.' },
};

export const CARD_IDS = Object.keys(CARDS) as CardId[];

export const RARITY_PIPS: Record<Rarity, number> = { common: 1, unusual: 2, arcane: 3 };

/** A legal starter: every card appears, no card more than twice except the commons that fill the last slots. */
export const STARTER: CardId[] = [
  'bogeye', 'bogeye', 'imp', 'imp', 'cheddar', 'cheddar', 'vial', 'toad',
  'jelly', 'diver', 'smoke', 'moth', 'crow', 'sleepwalker', 'clock',
];

export function needOf(id: CardId, face: Face): Need {
  return face === 'light' ? CARDS[id].lightNeed : CARDS[id].shadowNeed;
}
