import { STARTER, type CardId } from './cards.ts';
import type { Style } from './bot.ts';

/** Each opponent has a legal fixed deck, independent of the player's collection. */
export const RIVAL_DECKS: Record<Style, CardId[]> = {
  cheddar: ['cheddar','cheddar','cheddar','bogeye','bogeye','moth','moth','imp','imp','vial','toad','jelly','diver','crow','sleepwalker'],
  imp: ['imp','imp','imp','bogeye','bogeye','vial','vial','jelly','jelly','crow','moth','cheddar','toad','sleepwalker','smoke'],
  toad: ['toad','toad','toad','jelly','jelly','cheddar','cheddar','vial','vial','bogeye','diver','crow','imp','sleepwalker','clock'],
  diver: ['diver','diver','diver','moth','moth','moth','cheddar','cheddar','sleepwalker','sleepwalker','bogeye','jelly','crow','toad','clock'],
  smoke: ['smoke','smoke','smoke','clock','clock','crow','crow','sleepwalker','sleepwalker','toad','jelly','diver','imp','moth','bogeye'],
};

export const decksFor = (style: Style, deck: CardId[] = STARTER): [CardId[], CardId[]] =>
  [deck.slice(), RIVAL_DECKS[style].slice()];
