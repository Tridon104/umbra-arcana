import { createMatch, type MatchState } from './rules/engine.ts';
import { emptyPlan } from './rules/types.ts';
import { RULES } from './rules/config.ts';

// A normal starter game with Bog Eye, a rival Diver and two contrasting goals.
// Covered by a gameplay test so a shuffle or balance change cannot break Learn.
export const practiceMatch = () => createMatch(187);
export const practiceRival = (state: MatchState) => ({
  ...emptyPlan(), pass: false, uid: state.hands[1].find(c => c.id === 'diver')!.uid, col: 4,
});

interface Page {
  id: string;
  focus: string;
  title: string;
  text: string;
  cue: string;
  action?: 'card' | 'space' | 'move' | 'reveal';
}

export const lessonPages: Page[] = [
  {
    id: 'goal', focus: '.hud', title: 'Catch a star',
    text: `Win ${RULES.starsToWin} stars to win the duel. Each round has a new goal. This time, every creature in the light scores a point. Beat your rival’s score to take the star.`,
    cue: 'Try a turn',
  },
  {
    id: 'hand', focus: '.hand-card:first-child', action: 'card', title: 'Meet Bog Eye',
    text: 'Your hand is at the bottom. Creatures stay on the table. An action card does its trick once, then leaves.',
    cue: 'Tap Bog Eye, the one with the helmet.',
  },
  {
    id: 'place', focus: '.you-cell[data-col="0"]', action: 'space', title: 'Into the dark',
    text: 'Play on the bottom row. Bog Eye draws a card in shadow. In light, he peeks at a rival card. Let’s start in shadow and change that.',
    cue: 'Tap column 1 on your row.',
  },
  {
    id: 'move', focus: '[data-move="-1"]', action: 'move', title: 'Steal the light',
    text: 'The candle lights its own column and one on each side. Bog Eye is just outside its reach. Move the flame to bring him into the light.',
    cue: 'Tap the left arrow by Stay.',
  },
  {
    id: 'reveal', focus: '[data-confirm]', action: 'reveal', title: 'A point in sight',
    text: 'See the star on Bog Eye? Now he can score. Both players choose in secret. Opposite moves cancel. This time your rival will stay.',
    cue: 'Tap Reveal to play both plans.',
  },
  {
    id: 'score', focus: '.stars-now', title: 'One star for you',
    text: 'Bog Eye stood in the light. Old Diver stayed in shadow. You won 1–0 and took the star. On a tie, nobody gets one.',
    cue: 'Check the wax',
  },
  {
    id: 'wax', focus: '.candle', title: 'Mind the wax',
    text: 'One wax burns each round, plus one per player who moves the candle. You used two. When it runs out, most stars wins. A tie grants a short extension.',
    cue: 'See the next goal',
  },
  {
    id: 'next', focus: '.hud', title: 'A new moon',
    text: 'Now shadow scores. Both creatures stay, but their tricks don’t fire again. You can play another card or pass and just move the candle.',
    cue: 'Back to the duel',
  },
];

export function lessonNote(page: Page) {
  return `<article>
    <h2>${page.title}</h2><p>${page.text}</p>
    ${page.action ? `<strong>${page.cue}</strong>` : `<button data-guide-next>${page.cue} →</button>`}
  </article>
  <button data-guide-close>${lessonPages.indexOf(page) + 1} / ${lessonPages.length} · ${page.id === "next" ? "Finish" : "Skip practice"}</button>`;
}
