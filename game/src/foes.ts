import type { Temper } from './smoke.ts';
import { MISTER_SMOKE } from './smoke.ts';

export type FoeId = 'cheddar' | 'imp' | 'toad' | 'diver' | 'smoke';

export interface Foe {
  id: FoeId;
  name: string;
  /** The card he is named after, shown on the night map. */
  card: FoeId;
  temper: Temper;
  wax: number;
  health: number;
  /** What he is like, in one line, on the night map. */
  habit: string;
  /** Where his tell shows, as a box on the 1280x720 sprite, and what it is. */
  tell: { box: [number, number, number, number]; what: string };
  lines: Record<'open' | 'declare' | 'again' | 'caught' | 'honest' | 'calling' | 'gotYou' | 'wrongYou' | 'passes' | 'blow' | 'win' | 'lose', string[]>;
  declare: (name: string) => string[];
}

const An = (name: string) => `${/^[aeiou]/i.test(name) ? 'An' : 'A'} ${name}`;

export const FOES: Foe[] = [
  {
    id: 'cheddar', name: 'Cheddar Fiend', card: 'cheddar', temper: { ...MISTER_SMOKE, doubts: 0.25 }, wax: 36, health: 18,
    habit: 'Believes almost anything. Lie to his face.',
    tell: { box: [470, 250, 130, 110], what: 'His eye darts away' },
    declare: n => [`${n}. Obviously.`, `Sure, ${An(n)}. Why not.`, `${n}. I believe you too, you know.`],
    lines: {
      open: ['Oh good, a new face. I believe everything you say.', 'Sit, sit. I trust you completely. Mostly.'],
      declare: [], again: ['Another one. Of course.'],
      caught: ['Oh. Oh no.', 'I knew it. I did not know it.', 'Rude.'],
      honest: ['See? Trust.', 'I never doubted you. I did doubt you.'],
      calling: ['Wait. Is that true?', 'Hold on.'],
      gotYou: ['Ha! I knew it. Eventually.', 'Got you. I am shaking.'],
      wrongYou: ['Oh. Sorry. Sorry.', 'You were honest? Nobody is honest.'],
      passes: ['Lovely.', 'Great card.', 'Wonderful.'],
      blow: ['Is it cold in here? It is dark in here.'],
      win: ['I won? I won!', 'Tell everyone. Nobody will believe me.'],
      lose: ['Good game. I believe you won.', 'Fine. Fine!'],
    },
  },
  {
    id: 'imp', name: 'Ember Imp', card: 'imp', temper: { ...MISTER_SMOKE, doubts: 3.2, prior: 0.35 }, wax: 32, health: 21,
    habit: 'Doubts everything. Tell the truth and let him burn his matches.',
    tell: { box: [500, 120, 300, 250], what: 'His hair flares' },
    declare: n => [`${n}.`, `${n}. Obviously.`, `It is ${An(n)}. Write it down.`],
    lines: {
      open: ['Do not talk. Play.', 'I have seen every trick. Show me a new one.'],
      declare: [], again: ['Again. Sure.'],
      caught: ['Fine.', 'Lucky guess.', 'Whatever.'],
      honest: ['Told you.', 'Burn your matches. See if I care.'],
      calling: ['Liar.', 'No.', 'Show me. Now.'],
      gotYou: ['Knew it.', 'Everybody lies. Especially you.'],
      wrongYou: ['Tch.', 'Once. It happened once.'],
      passes: ['Hm.', 'For now.'],
      blow: ['Dark. Good. I can see anyway.'],
      win: ['Obviously.', 'Next.'],
      lose: ['Rematch. Now.', 'You got lucky. Twice.'],
    },
  },
  {
    id: 'toad', name: 'Toad Hexer', card: 'toad', temper: { ...MISTER_SMOKE, fear: 0.55 }, wax: 28, health: 25,
    habit: 'Lies three times out of four, and smiles.',
    tell: { box: [470, 330, 330, 110], what: 'His grin twitches' },
    declare: n => [`${n}, friend.`, `A genuine ${n}. Look at it.`, `${n}. Would I lie to you?`, `For you, ${An(n)}. Special price.`],
    lines: {
      open: ['Friend! Sit. Everything here is genuine.', 'Welcome, welcome. Honest game tonight.'],
      declare: [], again: ['Another genuine one.'],
      caught: ['A misunderstanding.', 'That was a sample.', 'No refunds.'],
      honest: ['Genuine, as promised.', 'You hurt my feelings. And my face.'],
      calling: ['Let me see that, friend.', 'A quick look. For quality.'],
      gotYou: ['Business is business.', 'You should have paid for the good cards.'],
      wrongYou: ['Honest? In my house?', 'How unusual.'],
      passes: ['Pleasure doing business.', 'Excellent choice.'],
      blow: ['A little mood lighting. On the house.'],
      win: ['Come again, friend.', 'Pleasure.'],
      lose: ['A discount. For next time.', 'You drive a hard bargain.'],
    },
  },
  {
    id: 'diver', name: 'Old Diver', card: 'diver', temper: { ...MISTER_SMOKE, fear: 2.6, doubts: 0.7 }, wax: 24, health: 27,
    habit: 'Almost never lies. Believe him and play your cards well.',
    tell: { box: [520, 210, 240, 190], what: 'Bubbles rise from his helmet' },
    declare: n => [`${n}.`, `${n}. As I said.`, `It is ${An(n)}.`],
    lines: {
      open: ['Evening.', 'Sit. The water is cold tonight.'],
      declare: [], again: ['Another.'],
      caught: ['...', 'Hm.'],
      honest: ['I said.', 'Yes.'],
      calling: ['No.', 'Show me.'],
      gotYou: ['Hm.', 'Down you go.'],
      wrongYou: ['Told you.', 'Hm.'],
      passes: ['Hm.', 'Fine.'],
      blow: ['Dark. Like the bottom.'],
      win: ['Hm.', 'The tide turns.'],
      lose: ['Well played.', 'Hm. Good.'],
    },
  },
  {
    id: 'smoke', name: 'Mister Smoke', card: 'smoke', temper: MISTER_SMOKE, wax: 20, health: 30,
    habit: 'A bit of everything. No recipe: read the hat.',
    tell: { box: [688, 90, 64, 96], what: 'The flame on his hat shakes' },
    declare: n => [`${n}. Naturally.`, `This one? ${An(n)}.`, `Put me down for ${An(n).toLowerCase().replace('mister', 'Mister')}.`, `${n}. You can trust me.`, `And here we have ${An(n).toLowerCase().replace('mister', 'Mister')}.`],
    lines: {
      open: ['Sit down. The candle is already burning.', 'You brought your own goggles. Good.', 'Same cards as last time. Probably.'],
      declare: [], again: [],
      caught: ['Worth a try.', 'It was dark.', 'Hm. Must have been the wrong one.', 'You were not meant to look.'],
      honest: ['I said so.', 'Manners. It was the truth.', 'That was a waste of a match.'],
      calling: ['No. Show me.', 'I have a match for that.', 'Let us have a look.'],
      gotYou: ['I thought so.', 'You blinked.', 'I do this for a living.'],
      wrongYou: ['Oh. It really was.', 'How disappointing. You are honest.'],
      passes: ['If you say so.', 'Fine.', 'I will allow it.', 'Sounds likely.'],
      blow: ['Now we can talk.'],
      win: ['The night is mine.', 'Come back tomorrow. I will be here.'],
      lose: ['Well. Well, well.', 'Enjoy the stars. They were never yours.'],
    },
  },
];

export const foeOf = (id: FoeId) => FOES.find(f => f.id === id)!;
