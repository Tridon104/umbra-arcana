import { ANOMALIES } from './rules/anomalies.ts';
import { CARD_IDS, CARDS, type CardId, type Rarity } from './rules/cards.ts';
import { RULES } from './rules/config.ts';
import { FOES, type Foe } from './foes.ts';
import { MISSIONS, deckError, owned, ownedKinds, packOdds, tonightOmen } from './progress.ts';
import { CHAPTERS } from './story.ts';
import { settings } from './settings.ts';
import { S } from './strings.ts';
import { ARROW, faceCardHTML, sign, stripHTML } from './ui.ts';
import type { DuelResult } from './duel.ts';

const SIGNS: [string, string, number, number, number, number][] = [
  ['play', 'Play', 77, 125, 379, 197],
  ['packs', 'Packs', 64, 328, 388, 175],
  ['deck', 'Deck', 82, 500, 343, 169],
  ['shop', 'Shop', 88, 670, 340, 161],
  ['settings', 'Settings', 155, 814, 246, 123],
];

const back = (title: string, size = 84) => `<button class="title" data-do="menu" style="font-size:${size}px">${ARROW}${title}</button>`;

export const menu = () => `
  <img class="fill" src="art/menu-clean.webp" alt="Umbra Arcana. Mister Smoke holds out a hand of cards on the observatory roof.">
  <div class="menu-glow" aria-hidden="true"></div>
  <div class="menu-motes" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--x:${480 + (i * 193) % 1370}px;--y:${110 + (i * 127) % 810}px;--delay:${-i * .71}s;--duration:${6 + i % 5}s"></i>`).join('')}</div>
  ${SIGNS.map(([action, name, left, top, w, h]) => `<button class="painted-sign" data-do="${action}" aria-label="${name}" style="left:${left}px;top:${top}px;width:${w}px;height:${h}px"><img class="hole" src="art/hole-${action}.webp" alt=""><img class="face" src="art/sign-${action}.webp" alt=""></button>`).join('')}
  ${sign('Notebook', 'teal', 'book', 'left:1560px;top:930px;width:260px;height:90px', 46, 1)}
  <p class="dust-chip">${settings.dust} Star Dust</p>`;

export const waiting = (name = 'Mister Smoke') => `
  <img class="fill" src="art/waiting.webp" alt="">
  <div class="abs" style="left:120px;top:104px"><h1 style="font-size:124px">Waiting for<br>${name}</h1></div>
  <div class="abs note" style="left:124px;top:372px;font-size:36px">The candle is already on the table.</div>
  ${sign('Cancel', 'grey', 'menu', 'left:120px;top:926px;width:250px;height:90px', 50, -1.5)}`;

export const rules = (button: string) => `
  <div class="over-all rules" role="dialog" aria-label="How to play">
    <h1>First to ${RULES.starsToWin} stars</h1>
    <p class="rules-lead">No health and no attack. Each round an anomaly scores both rows. The higher score takes the star. A tie, or both scores at zero, gives nothing.</p>
    <div class="rules-cols">
      <section>
        <h2>A round</h2>
        <ol>
          <li>An anomaly is shown. It does not change after you choose.</li>
          <li>In secret, pick a card and a free column on your row, or pass. If your row is full, you may replace one of your creatures.</li>
          <li>Choose Left, Stay, or Right for the candle. Your rival chooses at the same time and does not see your card.</li>
          <li>Both candle moves happen together. The candle stays on columns 2, 3, or 4. Opposite moves cancel.</li>
          <li>Cards are placed. Light or Shadow is set by the candle after that move, and it stays even if the light changes later.</li>
          <li>Effects resolve in the initiative shown before the choice. Then the anomaly scores the final table.</li>
        </ol>
      </section>
      <section>
        <h2>Light and shadow</h2>
        <p>The candle lights its column and the two beside it. A card played in the light uses Light. In shadow it uses Shadow. Creatures already on the table count for the anomaly. They do not attack, and they do not use their effect again.</p>
        <h2>Wax</h2>
        <p>The candle starts with ${RULES.waxStart} notches. Each round burns 1. Each side that moves the candle burns 1 more, even if the moves cancel. There is no timer. If the wax runs out, more stars wins. If the stars are tied, last light gives the candle ${RULES.lastLightWax} more notches. A second tie is a draw.</p>
        <h2>Anomalies</h2>
        <ul>${ANOMALIES.map(a => `<li><b>${a.name}.</b> ${a.rule}</li>`).join('')}</ul>
      </section>
    </div>
    ${sign(button, 'orange', 'close', 'left:790px;top:962px;width:340px;height:92px', 54, -1)}
  </div>`;

export const leaving = () => `
  <div class="over-all leaving" role="dialog" aria-label="Leave the table">
    <h1>Leave the table?</h1><p>The candle will remember. He might not.</p>
    ${sign('Stay', 'orange', 'close', 'position:relative;width:300px;height:100px', 56, -1)}
    ${sign('Leave', 'grey', 'menu', 'position:relative;width:300px;height:84px', 44, 0.8)}
  </div>`;

const escapeText = (value: string) => value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export const deck = (filter: 'all' | Rarity = 'all', query = '', draft = settings.deck) => {
  const ids = CARD_IDS;
  const used = (id: CardId) => draft.filter(card => card === id).length;
  const problem = deckError(draft);
  return `
  <div class="fill flat"></div>
  <div class="abs" style="left:70px;top:42px">${back('Collection')}</div>
  <div class="deck-tools">
    <button class="text${filter === 'all' ? ' on' : ''}" data-filter="all">All</button>
    <button class="text${filter === 'common' ? ' on' : ''}" data-filter="common">Common</button>
    <button class="text${filter === 'unusual' ? ' on' : ''}" data-filter="unusual">Unusual</button>
    <button class="text${filter === 'arcane' ? ' on' : ''}" data-filter="arcane">Arcane</button>
    <input data-search value="${escapeText(query)}" placeholder="Search" aria-label="Search cards">
  </div>
  <p class="deck-hint">Click a card to add a copy. Save applies changes; Back discards them.</p>
  <div class="abs grid deck-grid">${ids.map(id => `<button class="deck-pick" data-add="${id}" ${(filter !== 'all' && CARDS[id].rarity !== filter) || !CARDS[id].name.toLowerCase().includes(query.toLowerCase()) ? 'hidden' : ''} ${draft.length >= RULES.deckSize || used(id) >= Math.min(owned(id), RULES.maxCopies) ? 'disabled' : ''} aria-label="Add ${CARDS[id].name}">${faceCardHTML(id, 220, true)}<span class="deck-count">${used(id)} in deck · ${owned(id)} owned</span></button>`).join('') }<p class="note deck-empty" ${ids.some(id => (filter === 'all' || CARDS[id].rarity === filter) && CARDS[id].name.toLowerCase().includes(query.toLowerCase())) ? 'hidden' : ''}>No card matches.</p></div>
  <div class="abs side">
    <h1 style="font-size:64px">Night Shift</h1>
    <p class="deck-status">${draft.length} of ${RULES.deckSize} cards. ${problem ?? 'Ready to play.'}</p>
    <p class="side-hint">Click a name to remove one copy.</p>
    <div class="deck-list">${CARD_IDS.filter(id => used(id)).map(id => `<button class="deck-row" data-remove="${id}">${stripHTML(id, owned(id), used(id))}</button>`).join('')}</div>
    <p class="deck-invalid" ${problem ? '' : 'hidden'}>Complete the deck to save.</p>
    ${sign('Save', 'orange', 'save-deck', 'position:absolute;left:175px;bottom:36px;width:280px;height:88px', 48, -0.6).replace('<button', `<button ${problem ? 'hidden disabled' : ''}`)}
  </div>`;
};

const slider = (key: 'master' | 'music' | 'cards' | 'wind', name: string) =>
  `<label class="opt"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${settings[key]}" data-set="${key}" style="--v:${settings[key]}%"><b>${settings[key]}</b></label>`;

const toggle = (key: 'reducedMotion' | 'skipAnim' | 'readable', name: string) =>
  `<div class="opt"><span>${name}</span><button class="text" data-toggle="${key}">${settings[key] ? 'On' : 'Off'}</button></div>`;

export const options = () => `
  <div class="fill flat"></div>
  <div class="abs band"></div>
  <div class="abs" style="left:80px;top:56px">${back('Settings', 76)}</div>
  <div class="abs settings-list" style="left:700px;top:132px;width:1080px">
    ${slider('master', 'Master')}${slider('music', 'Music')}${slider('cards', 'Cards and table')}${slider('wind', 'Wind on the roof')}
    ${toggle('reducedMotion', 'Reduced motion')}${toggle('skipAnim', 'Skip animations')}${toggle('readable', 'Larger text')}
    <div class="opt"><span>How to play</span><button class="text" data-do="rules">Read the rules</button></div>
    <div class="opt"><span>Full screen</span><button class="text" data-do="fullscreen">Switch</button></div>
    <div class="opt keys"><span>Keys</span><p><kbd>E</kbd> reveals your plan. <kbd>Esc</kbd> takes a choice back, or leaves.</p></div>
  </div>
  ${sign('Done', 'orange', 'menu', 'left:1560px;top:938px;width:220px;height:90px', 50, -1)}`;

export const nightMap = (nightDuels: number, line: string) => {
  const omen = tonightOmen(settings.nights);
  return `
  <div class="fill flat"></div>
  <div class="abs" style="left:110px;top:70px"><h1 style="font-size:110px">${S.tonight}</h1><p class="note" style="font-size:36px;margin-top:10px">${line}</p><p class="omen">${omen.name}. ${omen.text}</p></div>
  <p class="abs dust-chip" style="right:110px;top:96px;left:auto">Duel ${Math.min(nightDuels + 1, RULES.nightDuels)} of ${RULES.nightDuels}</p>
  <div class="abs tables">${FOES.map(f => {
    const open = settings.unlocked.includes(f.id);
    return `<button class="seat${open ? '' : ' locked'}" data-seat="${f.id}" ${open ? '' : 'disabled'}>
      <img src="art/${f.id}-idle.webp" alt="">
      <h2>${f.name}</h2>
      <p>${open ? f.habit : 'Locked. Win the table before this one.'}</p>
      <div class="nums"><span>${open ? f.difficulty : 'Locked'}</span></div>
      ${settings.stars.includes(f.id) ? '<b class="star on"></b>' : ''}
    </button>`;
  }).join('')}</div>
  ${sign(S.quick, 'teal', 'quick', 'left:760px;top:930px;width:400px;height:96px', 48, -0.6)}
  ${sign('Leave', 'grey', 'menu', 'left:110px;top:940px;width:220px;height:84px', 44, 0.8)}`;
};

export const duelResult = (foe: Foe, result: DuelResult, dust: number, quick: boolean, missions: string[]) => `
  <div class="over-all result" role="dialog">
    <h1>${result.outcome === 'win' ? S.win : result.outcome === 'loss' ? S.loss : S.draw}</h1>
    <div class="result-stars"><span>You ${Array.from({ length: RULES.starsToWin }, (_, i) => `<i class="star${i < result.stars[0] ? ' on' : ''}"></i>`).join('')}</span><span>${foe.name} ${Array.from({ length: RULES.starsToWin }, (_, i) => `<i class="star${i < result.stars[1] ? ' on' : ''}"></i>`).join('')}</span></div>
    <p>${result.rounds} rounds · Seed ${result.seed}</p>
    <p>${dust} Star Dust from this duel. Already saved.</p>
    <p>${foe.name}: ${result.outcome === 'win' ? 'He will mention this later.' : 'The table is still warm.'}</p>
    ${missions.length ? `<div class="result-missions"><b>Notebook updated</b><span>${missions.slice(0, 3).join(' · ') + (missions.length > 3 ? ' · +' + (missions.length - 3) + ' more' : '')}</span></div>` : ''}
    ${quick ? sign(S.rematch, 'orange', 'quick-rematch', 'position:relative;width:340px;height:100px', 54, -1) : sign('Next table', 'orange', 'continue-night', 'position:relative;width:340px;height:100px', 50, -1)}
    ${sign(S.menu, 'grey', 'menu', 'position:relative;width:340px;height:84px', 42, 0.4)}
  </div>`;

export const nightOver = (stars: number) => `
  <img class="fill" src="art/${stars > 0 ? 'victory' : 'defeat'}.webp" alt="">
  <div class="abs end-note">
    <h1 style="font-size:110px">Night over</h1>
    <p>${stars} of ${RULES.nightDuels} duels won. All earned rewards are saved.</p>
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

export const book = () => `
  <div class="fill flat"></div>
  <div class="abs band"></div>
  <div class="abs" style="left:80px;top:56px">${back('Notebook', 76)}</div>
  <div class="abs" style="left:90px;top:200px;width:430px">
    <div class="line">Nights<b>${settings.nights}</b></div>
    <div class="line">Star Dust<b>${settings.dust}</b></div>
    <div class="line">Secrets<b>${settings.secrets.length}</b></div>
    <div class="line">Wins<b>${settings.wins}</b></div>
    ${settings.secrets.includes('last-drop') ? '<div class="line">Title<b>Last Drop</b></div>' : ''}
  </div>
  <div class="mission-list">${MISSIONS.map(m => {
    const state = settings.missions[m.id];
    const secret = m.id === 'watching' || m.id === 'bog-cheese' || m.id === 'counterflame' || m.id === 'girl-goggles' || m.id === 'empty-shelf';
    const hidden = secret && !state?.done;
    const progress = `${state?.progress ?? 0} / ${m.goal}`;
    return `<article><h2>${hidden ? 'A closed page' : m.name}</h2><p>${hidden ? 'Something on the roof is waiting to be noticed.' : m.text}</p><p>${state?.claimed ? 'Claimed' : state?.done ? 'Ready' : progress} ${hidden ? '' : ' · ' + m.reward}</p><progress max="${m.goal}" value="${state?.progress ?? 0}"></progress>${state?.done && !state.claimed ? `<button class="text" data-claim="${m.id}">Claim</button>` : ''}</article>`;
  }).join('')}</div>
  <div class="abs chapters">${CHAPTERS.map((c, i) => `<button class="chapter${i <= settings.read ? '' : ' locked'}" data-do="chapter" data-chapter="${i}" ${i <= settings.read ? '' : 'disabled'}><b>${i + 1}</b><span>${i <= settings.read ? c.title : 'Not yet'}</span></button>`).join('')}</div>`;

export const packs = (opts: { cracks?: number; flipped?: boolean[] } = {}) => {
  const odds = packOdds();
  const pending = settings.pendingPack;
  const cracks = opts.cracks ?? 0;
  const flipped = opts.flipped ?? [];
  const canOpen = odds.remaining > 0 && (settings.freePacks > 0 || settings.dust >= RULES.packCost);
  const allFlipped = !!pending && pending.every((_, i) => flipped[i]);
  return `
    <div class="fill pack-night"></div>
    <div class="abs" style="left:80px;top:50px">${back('Packs')}</div>
    <p class="abs dust-chip">${settings.dust} Star Dust · ${settings.packsOpened} opened</p>
    <div class="pack-stage">
      ${pending ? `
        <h1>${allFlipped ? 'Your discoveries' : 'Break the seal'}</h1>
        <p>${allFlipped ? 'Saved to your collection.' : cracks < 3 ? 'Click the wax seal three times. Then turn each card.' : 'Turn each card in any order.'}</p>
        ${cracks < 3 ? `<button class="wax-seal${cracks ? ' cracked' : ''}" data-do="crack-seal" aria-label="Break the wax seal"><b>${3 - cracks}</b><span>Break the wax</span></button>` : `
          <div class="pack-cards">${pending.map((id, i) => flipped[i]
            ? `<div class="pack-flip on rarity-${CARDS[id].rarity}">${faceCardHTML(id, 210)}<em>${CARDS[id].rarity}</em><b class="pull-tag">${pullLabel(id, i, pending)}</b></div>`
            : `<button class="pack-flip" data-flip="${i}" aria-label="Reveal card ${i + 1}">${'<div class="card back" style="--w:210px"><div class="art"><span>Turn</span></div></div>'}</button>`).join('')}</div>
          ${allFlipped && settings.pendingPackDust ? `<p>+ ${settings.pendingPackDust} Star Dust for unavailable copies.</p>` : ''}
          ${allFlipped ? sign('Put them away', 'orange', 'finish-pack', 'position:relative;width:340px;height:90px;margin-top:24px', 42, -0.5) : '<p class="note">Click a face-down card.</p>'}`}
      ` : `
        <div class="sealed-pack" aria-hidden="true"><span class="pack-mark">✦</span><i>✦</i><b>Umbra<br>Arcana</b><span>Three cards</span></div>
        <h1>A pack</h1>
        <p>${ownedKinds()} / ${CARD_IDS.length} discoveries · ${settings.freePacks} free packs</p>
        <p>${odds.remaining === 0 ? 'Collection complete. Your Star Dust and earned packs stay yours.' : odds.rareAvailable ? 'First slot is Unusual or Arcane while available.' : 'All Unusual and Arcane copies are owned. Only Common copies remain.'}</p>
        <p class="odds">Next open slot: Common ${Math.round(odds.open.common * 100)}%, Unusual ${Math.round(odds.open.unusual * 100)}%, Arcane ${Math.round(odds.open.arcane * 100)}%. First slot: Common ${Math.round(odds.guaranteed.common * 100)}%, Unusual ${Math.round(odds.guaranteed.unusual * 100)}%, Arcane ${Math.round(odds.guaranteed.arcane * 100)}%. Odds adapt after each pull; unavailable slots return ${RULES.duplicateDust} dust.</p>
        ${canOpen ? sign(settings.freePacks ? 'Open free pack' : `Open · ${RULES.packCost} dust`, 'orange', 'open-pack', 'position:relative;width:380px;height:86px;margin-top:20px', 40, -0.6) : '<p class="note">' + (odds.remaining ? 'Earn Star Dust by playing duels.' : 'No further packs to open.') + '</p>'}

      `}
    </div>`;
};

export const shop = () => `
  <div class="fill flat"></div>
  <div class="abs" style="left:80px;top:50px">${back('Shop')}</div>
  <div class="abs pack-copy">
    <h1>${S.comingSoon}</h1>
    <p>${S.shopSoon}</p>
    <button class="shop-counter" data-shop-knock aria-label="Knock on the counter">The counter is closed. The wood is warm.</button>
  </div>`;

function pullLabel(id: CardId, index: number, pending: CardId[]) {
  const earlier = pending.slice(0, index + 1).filter(card => card === id).length;
  const before = owned(id) - pending.filter(card => card === id).length;
  return before + earlier === 1 ? 'New' : 'Copy';
}

export const quickPick = () => `
  <div class="fill flat"></div>
  <div class="abs" style="left:80px;top:50px">${back(S.quick)}</div>
  <div class="abs tables" style="top:220px">${FOES.filter(f => settings.unlocked.includes(f.id)).map(f => `
    <button class="seat" data-seat="${f.id}"><img src="art/${f.id}-idle.webp" alt=""><h2>${f.name}</h2><p>${f.difficulty}</p></button>`).join('')}</div>`;
