import { CARDS, CARD_IDS, DECK } from './cards.ts';
import { FOES, type Foe } from './foes.ts';
import { CHAPTERS } from './story.ts';
import { RULES } from './game.ts';
import { settings } from './settings.ts';
import type { Result } from './match.ts';
import { ARROW, backHTML, cardHTML, sign, stripHTML, unitHTML } from './ui.ts';

/** Each sign is its own picture, cut from the painting. left, top, width, height. */
const SIGNS: [string, string, number, number, number, number][] = [
  ['play', 'Play', 77, 125, 379, 197],
  ['packs', 'Packs', 64, 328, 388, 175],
  ['deck', 'Deck', 82, 500, 343, 169],
  ['shop', 'Shop', 88, 670, 340, 161],
  ['settings', 'Settings', 155, 814, 246, 123],
];

const back = (title: string, size = 84) => `<button class="title" data-do="menu" style="font-size:${size}px">${ARROW}${title}</button>`;

export const menu = () => `
  <img class="fill" src="art/menu.webp" alt="Umbra Arcana. Mister Smoke holds out a hand of cards on the observatory roof.">
  ${SIGNS.map(([action, name, left, top, w, h]) => `<button class="painted-sign" data-do="${action}" aria-label="${name}" style="left:${left}px;top:${top}px;width:${w}px;height:${h}px"><img class="hole" src="art/hole-${action}.webp" alt=""><img class="face" src="art/sign-${action}.webp" alt=""></button>`).join('')}
  ${sign('Notebook', 'teal', 'book', 'left:1560px;top:930px;width:260px;height:90px', 46, 1)}
  <div class="closed" role="status" hidden></div>`;

export const waiting = (name = 'Mister Smoke') => `
  <img class="fill" src="art/waiting.webp" alt="">
  <div class="abs" style="left:120px;top:104px"><h1 style="font-size:124px">Waiting for<br>${name}</h1></div>
  <div class="abs note" style="left:124px;top:372px;font-size:36px">He says he is on his way. He says a lot of things.</div>
  ${sign('Cancel', 'grey', 'menu', 'left:120px;top:926px;width:250px;height:90px', 50, -1.5)}`;

const rule = (pic: string, title: string, text: string) => `<li><div class="pic">${pic}</div><div><h2>${title}</h2><p>${text}</p></div></li>`;

export const rules = (button: string) => `
  <div class="over-all rules" role="dialog" aria-label="How to play">
    <h1>One candle, two liars</h1>
    <ol>
      ${rule('<img src="art/candle.webp" alt="" style="height:178px"><img src="art/hat-flame.webp" alt="" class="tip">', 'You share the light', `Every card burns wax equal to its cost. On your turn, keep playing until you have burned more than he has.`)}
      ${rule(unitHTML('toad', 4, 150), 'Cards hit straight ahead', `When you end your turn, each of your cards hits the one in front of it. Nobody there? It hits the player instead. You both start with ${RULES.health} health.`)}
      ${rule(backHTML(150, { id: 'diver', hp: 7 }), 'In the dark, you can lie', `At ${RULES.sidesDark} wax the side lanes go dark. At 0 they all do. Cards there go face down and fight as whatever you say they are, for ${RULES.darkCost} wax each.`)}
      ${rule('<img src="art/matchstick.webp" alt="" style="height:178px;rotate:14deg">', 'Three matches each', 'Strike one at a card you don\'t believe. If it was a lie, the card burns. If it was true, it hits you.')}
      ${rule('<img src="art/hat-flame.webp" alt="" style="height:150px">', 'Watch for the tell', 'Everyone at the table has one: a shaking flame, a darting eye, flaring hair. It usually means a lie. Not always.')}
      ${rule('<div class="blow-pic">Blow</div>', 'One breath each', `Once a match, you may blow on the candle. It loses ${RULES.blow} wax, and the dark comes early for both of you.`)}
      ${rule(`<div class="pair">${unitHTML('cheddar', 3, 98)}${unitHTML('bogeye', 2, 98)}</div>`, 'When it goes out', 'One last turn each. Then every card turns over, liars burn, the rest hit once more, and most health wins.')}
      ${rule('<div class="lives"><i></i><i></i><i></i></div>', 'Five tables a night', 'The candle gets shorter every table. Lose three tables and the night is over. Win, and you take back a star.')}
    </ol>
    ${sign(button, 'orange', 'close', 'left:790px;top:962px;width:340px;height:92px', 54, -1)}
  </div>`;

export const leaving = () => `
  <div class="over-all leaving" role="dialog" aria-label="Leave the table">
    <h1>Leave the table?</h1><p>He will tell everyone he won.</p>
    ${sign('Stay', 'orange', 'close', 'position:relative;width:300px;height:100px', 56, -1)}
    ${sign('Leave', 'grey', 'menu', 'position:relative;width:300px;height:84px', 44, 0.8)}
  </div>`;

const curve = () => `<div class="curve" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 7].map(n => `<div><i style="height:${DECK.filter(id => CARDS[id].cost === n).length * 13 + 3}px"></i>${n}</div>`).join('')}</div>`;

export const deck = () => `
  <div class="fill flat"></div>
  <div class="abs" style="left:80px;top:50px">${back('Deck')}</div>
  <div class="abs grid">${CARD_IDS.map(id => `<div>${cardHTML(id, 250)}<span>${CARDS[id].copies === 1 ? 'one copy' : `${CARDS[id].copies} copies`}</span></div>`).join('')}</div>
  <div class="abs side">
    <h1 style="font-size:64px">Night Shift</h1>
    <p>${DECK.length} cards. He plays the same ones, so count.</p>
    ${CARD_IDS.map(stripHTML).join('')}
    <div class="abs" style="left:60px;bottom:44px">${curve()}</div>
  </div>`;

const slider = (key: 'music' | 'cards' | 'wind', name: string) =>
  `<label class="opt"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${settings[key]}" data-set="${key}" style="--v:${settings[key]}%"><b>${settings[key]}</b></label>`;

export const options = () => `
  <div class="fill flat"></div>
  <div class="abs band"></div>
  <div class="abs" style="left:80px;top:56px">${back('Settings', 76)}</div>
  <div class="abs" style="left:700px;top:205px;width:1080px">
    ${slider('music', 'Music')}${slider('cards', 'Cards and table')}${slider('wind', 'Wind on the roof')}
    <div class="opt"><span>How to play</span><button class="text" data-do="rules">Read the rules</button></div>
    <div class="opt"><span>Full screen</span><button class="text" data-do="fullscreen">Switch</button></div>
    <div class="opt keys"><span>Keys</span><p><kbd>E</kbd> ends your turn. <kbd>Tab</kbd> and <kbd>Enter</kbd> pick a card and a lane. <kbd>Esc</kbd> goes back.</p></div>
  </div>
  ${sign('Done', 'orange', 'menu', 'left:1560px;top:938px;width:220px;height:90px', 50, -1)}`;

export function ending(r: Result) {
  const [title, bg] = r.winner === 0 ? ['You win', 'victory'] : r.winner === 1 ? ['You lose', 'defeat'] : ['A draw', 'waiting'];
  const line = (name: string, value: string | number) => `<div class="line">${name}<b>${value}</b></div>`;
  return `
    <img class="fill" src="art/${bg}.webp" alt="">
    <div class="abs" style="left:1346px;top:130px"><h1 style="font-size:134px;white-space:nowrap">${title}</h1></div>
    <div class="abs" style="left:1350px;top:310px;width:480px">
      ${line('Health', `${r.health[0]} to ${r.health[1]}`)}
      ${line('Lies you got away with', r.gotAway)}
      ${line('Lies you caught', r.caught)}
      ${line('Turns', r.turns)}
    </div>
    ${sign('Play again', 'orange', 'again', 'left:1350px;top:680px;width:480px;height:104px', 60, -0.6)}
    ${sign('Menu', 'teal', 'menu', 'left:1350px;top:812px;width:480px;height:84px', 48, 0.6)}`;
}

export const nightMap = (table: number, stars: string[], losses: number, line: string) => `
  <div class="fill flat"></div>
  <div class="abs" style="left:110px;top:70px"><h1 style="font-size:110px">Tonight</h1><p class="note" style="font-size:36px;margin-top:10px">${line}</p></div>
  <div class="abs lives big" style="right:110px;top:96px" aria-label="${3 - losses} chances left">${[0, 1, 2].map(i => `<i class="${i < losses ? 'gone' : ''}"></i>`).join('')}</div>
  <div class="abs tables">${FOES.map((f, i) => `
    <div class="seat${i === table ? ' now' : ''}${stars.includes(f.id) ? ' won' : ''}">
      <img src="art/${f.id}-idle.webp" alt="">
      <h2>${f.name}</h2>
      <p>${f.habit}</p>
      <div class="nums"><span>${f.wax} wax</span><span>${f.health} health</span></div>
      ${stars.includes(f.id) ? '<b class="star" title="Star won back"></b>' : ''}
    </div>`).join('')}</div>
  ${table < FOES.length ? sign('Sit down', 'orange', 'sit', 'left:790px;top:930px;width:340px;height:104px', 58, -1) : ''}
  ${sign('Leave', 'grey', 'menu', 'left:110px;top:940px;width:220px;height:84px', 44, 0.8)}`;

export const tableResult = (_foe: Foe, won: boolean, stars: number, line: string) => `
  <div class="over-all result" role="dialog">
    <h1>${won ? 'Star won back' : 'Not this time'}</h1>
    <p>${line}</p>
    <div class="jar">${Array.from({ length: stars }, () => '<b class="star"></b>').join('') || '<span>No stars yet.</span>'}</div>
    ${sign(won ? 'Next table' : 'Next table', 'orange', 'close', 'position:relative;width:340px;height:100px', 54, -1)}
  </div>`;

export const nightOver = (dawn: boolean, stars: number, nights: number) => `
  <img class="fill" src="art/${dawn ? 'tale-4' : 'defeat'}.webp" alt="">
  <div class="abs end-note">
    <h1 style="font-size:${dawn ? 120 : 130}px">${dawn ? 'Dawn' : 'The night is over'}</h1>
    <p>${dawn ? `Five stars back in the sky. Night ${nights}.` : `${stars === 1 ? 'One star' : `${stars} stars`} back tonight. The rest can wait until tomorrow.`}</p>
    ${sign('Another night', 'orange', 'play', 'position:relative;width:400px;height:100px;margin-top:30px', 54, -0.6)}
    ${sign('Menu', 'teal', 'menu', 'position:relative;width:400px;height:84px;margin-top:26px', 46, 0.6)}
  </div>`;

export const storyPage = (chapter: number, page: number) => {
  const c = CHAPTERS[chapter], p = c.pages[page], last = page === c.pages.length - 1;
  return `
    ${p.art ? `<img class="fill" src="art/${p.art}.webp" alt="">` : '<div class="fill flat"></div>'}
    <div class="abs tale${p.art ? '' : ' plain'}" style="${p.art === 'tale-1' || p.art === 'tale-3' ? 'left:auto;right:110px' : ''}">
      <h1>${c.title}</h1>
      ${p.lines.map(l => `<p>${l}</p>`).join('')}
    </div>
    ${sign(last ? 'Close the book' : 'Next', 'orange', 'story-next', 'left:1480px;top:930px;width:330px;height:96px', 50, -1)}
    <button class="text skip" data-do="story-skip">Skip</button>`;
};

export const book = (stars: string[], nights: number, dawns: number, eggs: number, read: number) => `
  <div class="fill flat"></div>
  <div class="abs band"></div>
  <div class="abs" style="left:80px;top:56px">${back('Notebook', 76)}</div>
  <div class="abs" style="left:120px;top:230px;width:360px">
    <div class="line">Nights<b>${nights}</b></div>
    <div class="line">Dawns<b>${dawns}</b></div>
    <div class="line">Stars<b>${stars.length} / 5</b></div>
    <div class="line">Secrets<b>${eggs}</b></div>
  </div>
  <div class="abs chapters">${CHAPTERS.map((c, i) => `<button class="chapter${i <= read ? '' : ' locked'}" data-do="chapter" data-chapter="${i}" ${i <= read ? '' : 'disabled'}><b>${i + 1}</b><span>${i <= read ? c.title : 'Not yet'}</span></button>`).join('')}</div>
  <div class="abs sky">${FOES.map(f => `<div class="kept${stars.includes(f.id) ? ' on' : ''}"><b class="star"></b><span>${f.name}</span></div>`).join('')}</div>`;
