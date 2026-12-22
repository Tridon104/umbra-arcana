/** The story, told in short pages between nights. In-game text stays in English. */
export interface Page { art?: string; lines: string[] }

export const CHAPTERS: { title: string; pages: Page[] }[] = [
  {
    title: 'The sky',
    pages: [
      { art: 'tale-1', lines: ['Every night, Grandmother took me up to the roof of the observatory.', 'She knew the name of every star. There were more than anyone could count.'] },
      { art: 'tale-2', lines: ['Then a gentleman made of smoke came to play cards.', 'He never asked for money. He played for stars.', 'Grandmother was very clever. She lost anyway.'] },
      { art: 'tale-3', lines: ['One morning the sky was empty, and so was her chair.', 'She left me her goggles, and a match.', 'Tonight I am going back up.'] },
    ],
  },
  {
    title: 'The regulars',
    pages: [
      { lines: ['Mister Smoke does not play alone. He has friends. Or customers. It is hard to tell.', 'The Cheddar Fiend believes everything. The Ember Imp believes nothing.', 'The Toad Hexer sells you your own cards. The Old Diver has not lied since the flood. Probably.'] },
      { lines: ['Each of them keeps a star in a jar behind the bar.', 'Win it back, and it goes up where it belongs.'] },
    ],
  },
  {
    title: 'What the Diver said',
    pages: [
      { lines: ['After the third night, the Old Diver spoke. It took him a while.', '"He does not win the stars," he said. "He wins the games. The stars go up on their own, when somebody plays honestly."', 'I asked him if that was true. He said: "Hm."'] },
    ],
  },
  {
    title: 'Grandmother\'s notebook',
    pages: [
      { lines: ['I found her notebook under the telescope. Every game, written down.', 'The last page says: "He only wins when you are afraid to lose."', 'Under that, in smaller writing: "Also he cheats."'] },
    ],
  },
  {
    title: 'Dawn',
    pages: [
      { art: 'tale-4', lines: ['The last star went up, and the sky was full again.', 'Mister Smoke took off his hat. Under it there was another hat.', '"Same time tomorrow?" he said.', 'I said yes. Somebody has to keep an eye on him.'] },
    ],
  },
];

/** Which chapter a player has earned, from nights played and dawns reached. */
export const chapterFor = (nights: number, dawns: number) => (dawns > 0 ? 4 : Math.min(3, Math.floor(nights / 1)));
