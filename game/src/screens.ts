import { CARDS, CARD_IDS, DECK } from './cards.ts';
import { RULES } from './game.ts';
import { settings } from './settings.ts';
import type { Result } from './match.ts';
import { ARROW, backHTML, cardHTML, sign, stripHTML, unitHTML } from './ui.ts';

/** The signs are part of the painting. Each button lights up its own piece of it. */
const SIGNS: [string, string, string][] = [
  ['play', 'Play', '68px 128px,456px 124px,457px 297px,102px 335px'],
  ['packs', 'Packs', '57px 340px,454px 320px,454px 471px,90px 509px'],
  ['deck', 'Deck', '80px 511px,427px 484px,429px 633px,108px 671px'],
  ['shop', 'Shop', '88px 681px,426px 638px,426px 785px,116px 835px'],
  ['settings', 'Settings', '146px 831px,401px 793px,403px 899px,158px 947px'],
];

const back = (title: string, size = 84) => `<button class="title" data-do="menu" style="font-size:${size}px">${ARROW}${title}</button>`;

export const menu = () => `
  <img class="fill" src="art/menu.webp" alt="Umbra Arcana. Mister Smoke holds out a hand of cards on the observatory roof.">
  ${SIGNS.map(([action, name, quad]) => `<button class="painted-sign" data-do="${action}" aria-label="${name}" style="clip-path:polygon(${quad})"></button>`).join('')}
  <div class="closed" role="status" hidden></div>`;

export const waiting = () => `
  <img class="fill" src="art/waiting.webp" alt="">
  <div class="abs" style="left:120px;top:104px"><h1 style="font-size:124px">Waiting for<br>Mister Smoke</h1></div>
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
      ${rule('<img src="art/hat-flame.webp" alt="" style="height:150px">', 'Watch his hat', 'The flame shakes when he is nervous. Usually because he is lying. Not always.')}
      ${rule(`<div class="pair">${unitHTML('cheddar', 3, 98)}${unitHTML('bogeye', 2, 98)}</div>`, 'When it goes out', 'One last turn each. Then every card turns over, liars burn, the rest hit once more, and most health wins.')}
    </ol>
    ${sign(button, 'orange', 'close', 'left:790px;top:930px;width:340px;height:104px', 58, -1)}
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
