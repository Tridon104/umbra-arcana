export const CARDS = {
  bogeye:  { name: 'Bog Eye',       cost: 1, atk: 1, hp: 2, rarity: 1, copies: 3, t: 'scale(1.12) translateY(3%)', y: '-52px' },
  imp:     { name: 'Ember Imp',     cost: 1, atk: 2, hp: 1, rarity: 1, copies: 3, t: 'scale(1.2) translateY(-1%)', y: '-62px' },
  cheddar: { name: 'Cheddar Fiend', cost: 2, atk: 2, hp: 3, rarity: 1, copies: 3, t: 'scale(1.3) translateY(1%)', y: '-52px' },
  vial:    { name: 'Vial of Doom',  cost: 2, rule: 'Deal 4 damage.', rarity: 2, copies: 3, t: 'scale(1.12) translateY(2%)', y: '-76px' },
  toad:    { name: 'Toad Hexer',    cost: 3, atk: 3, hp: 4, rarity: 2, copies: 3, t: 'scaleX(-1) scale(1.08)', y: '-48px' },
  jelly:   { name: 'Voltjelly',     cost: 4, atk: 4, hp: 4, rarity: 3, copies: 2, t: 'scale(1.1) translateX(-6%)', y: '-30px' },
  diver:   { name: 'Old Diver',     cost: 5, atk: 3, hp: 7, rarity: 3, copies: 2, t: 'scale(1.05)', y: '-40px' },
  smoke:   { name: 'Mister Smoke',  cost: 7, atk: 7, hp: 7, rarity: 4, copies: 1, t: 'scale(1.06)', y: '-58px' },
};
const ORDER = Object.keys(CARDS);

const BLADE = '<svg viewBox="0 0 40 40"><path d="M20 1 37 14 34 38 6 38 3 14Z" fill="#c9641c" stroke="#17102b" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const HEART = '<svg viewBox="0 0 40 40"><path d="M20 38C7 28 1 21 2 12 3 3 15 0 20 9 25 0 37 3 38 12 39 21 33 28 20 38Z" fill="#bb3230" stroke="#17102b" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const ATOM = '<svg width="62%" viewBox="0 0 100 100" fill="none" stroke="#8d7bb8" stroke-width="2.6"><ellipse cx="50" cy="50" rx="46" ry="17"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(120 50 50)"/><circle cx="50" cy="50" r="5" fill="#8d7bb8"/></svg>';

const card = (id, w = 250, style = '', kind = '') => {
  const c = CARDS[id];
  const stats = c.rule ? '' : `<div class="stat atk">${BLADE}<b>${c.atk}</b></div><div class="stat hp">${HEART}<b>${c.hp}</b></div>`;
  return `<div class="card${c.rule ? ' spell' : ''} ${kind}" style="--w:${w}px;${style}">
    <div class="art"><img src="art/${id}.jpg" style="--t:${c.t}"></div>
    ${kind === 'unit' ? '' : `<div class="cost">${c.cost}</div>`}
    <div class="foot">${kind === 'unit' ? '' : `<div class="name">${c.name}</div>${c.rule ? `<div class="rule">${c.rule}</div>` : ''}
    <div class="pips">${'<i></i>'.repeat(c.rarity)}</div>`}${stats}</div></div>`;
};
const back = (w = 250, style = '') => `<div class="card back" style="--w:${w}px;${style}"><div class="art">${ATOM}</div></div>`;
const ARROW = '<svg class="arrow" viewBox="0 0 62 52"><path d="M27 3 4 26 27 49M5 26H59" fill="none" stroke="#efe5cf" stroke-width="10"/></svg>';
const sign = (text, color, x, y, w, h, size, tilt = 0) =>
  `<div class="sign" style="--c:var(--${color});left:${x}px;top:${y}px;width:${w}px;height:${h}px;font-size:${size}px;transform:rotate(${tilt}deg)">${text}</div>`;
const at = (x, y, html, extra = '') => `<div class="abs" style="left:${x}px;top:${y}px;${extra}">${html}</div>`;
const screen = (bg, html) => `<div class="screen" style="background-image:${bg}">${html}</div>`;
const flat = 'linear-gradient(#1c1238,#1c1238)';

// Lays a card on four painted corners (TL, TR, BR, BL), given in the 1280x720 space of the paintings.
const onQuad = (id, ratio, corners, kind = '') => {
  const w = 300, h = w * ratio;
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners.map(p => p.map(v => v * 1.5));
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
  const m = [
    (x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w,
    (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h,
    0, 0, 1, 0, x0, y0, 0, 1];
  return `<div class="quad" style="transform:matrix3d(${m.map(v => v.toFixed(8)).join(',')})">${card(id, w, `--r:${ratio}`, kind)}</div>`;
};
const layer = name => `<img class="layer" src="build/${name}.png">`;

const FAN = [
  ['toad',  [[392, 243], [449, 167], [569, 279], [510.5, 338]]],
  ['jelly', [[424, 180.5], [499, 122], [598, 259], [525, 306]]],
  ['smoke', [[480.5, 126], [567, 89], [633, 240], [552.5, 271.5]]],
  ['diver', [[557, 88], [651, 75.5], [673, 235], [592.5, 247]]],
  ['imp',   [[645, 73.5], [740, 89], [704.5, 250.5], [629, 234]]],
];
const FLOOR = [
  ['cheddar', [[437, 530.5], [561.5, 541], [488.5, 681.5], [337.5, 654]]],
  ['bogeye',  [[578.5, 542.5], [699, 550.5], [668, 702.5], [512, 681.5]]],
  ['vial',    [[734, 545.5], [860.5, 559], [834, 712.5], [681.5, 689.5]]],
];
const TABLE = [
  ['cheddar', [[424, 196], [542, 197], [532, 318], [397.5, 316]]],
  ['jelly',   [[573, 196], [696, 197], [700.5, 318], [562.5, 316.5]]],
  ['diver',   [[723, 196], [846, 196], [866, 317.5], [727.5, 316.5]]],
  ['bogeye',  [[401.5, 331], [539, 331], [529.5, 482.5], [375.5, 480]]],
  ['toad',    [[685.5, 331], [815, 331], [827.5, 484.5], [677.5, 482.5]]],
];
const HAND = [['imp', 412, 581, -7], ['vial', 528, 569, -3.5], ['smoke', 645, 565, 0], ['jelly', 762, 569, 3.5], ['cheddar', 878, 581, 7]];

const curve = () => {
  const bars = [1, 2, 3, 4, 5, 6, 7].map(n => ORDER.filter(id => CARDS[id].cost === n).reduce((s, id) => s + CARDS[id].copies, 0));
  return `<div class="curve">${bars.map((v, i) => `<div><i style="height:${v * 13 + 3}px"></i>${i + 1}</div>`).join('')}</div>`;
};
const total = ORDER.reduce((s, id) => s + CARDS[id].copies, 0);

export const SCREENS = {
  '01-main-menu': screen('url(build/menu.png)', `
    <div class="painted">${FAN.map(([id, q]) => onQuad(id, 1.66, q)).join('')}${FLOOR.map(([id, q]) => onQuad(id, 1.42, q)).join('')}</div>
    ${layer('menu-hand')}`),

  '03-match': screen('url(build/match.png)', `
    ${layer('under-hand')}
    <div class="painted">${TABLE.map(([id, q]) => onQuad(id, 1.08, q, 'unit')).join('')}</div>
    ${layer('match-laser')}${layer('match-hair')}
    <div class="painted">${HAND.map(([id, x, y, a]) => at(x * 1.5 - 90, y * 1.5, card(id, 180, `transform:rotate(${a}deg);transform-origin:50% 40%`))).join('')}</div>`),

  '02-matchmaking': screen('url(art/bg-waiting.jpg)', `
    ${at(120, 104, '<h1 style="font-size:124px">Finding an<br>opponent</h1>')}
    ${at(1630, 104, '<h1 style="font-size:124px">0:12</h1>')}
    ${at(124, 372, '<div class="note" style="font-size:36px">Smoke cards vanish after three turns. Play them late.</div>')}
    ${sign('Cancel', 'grey', 120, 926, 250, 90, 50, -1.5)}`),

  '04-pack-opening': screen('url(art/bg-table.jpg)', `
    ${at(80, 56, '<h1 style="font-size:84px">' + ARROW + 'Packs</h1>')}
    ${at(1500, 74, '<div style="font-size:46px;text-align:right;width:340px">2 packs left</div>')}
    <img class="abs" src="build/wrapper.png" style="left:18px;top:250px;width:440px;transform:rotate(-9deg)">
    ${at(452, 368, card('bogeye', 244, 'transform:rotate(-3deg)'))}
    ${at(722, 342, card('cheddar', 244, 'transform:rotate(1.5deg)'))}
    ${at(992, 362, card('vial', 244, 'transform:rotate(-1deg)'))}
    ${at(1262, 340, card('toad', 244, 'transform:rotate(2.5deg)'))}
    ${at(1540, 330, back(270, 'transform:rotate(-2deg)'))}
    ${at(1540, 738, '<div style="width:270px;text-align:center;font-size:36px">Click to turn over</div>')}
    ${sign('Open another', 'orange', 770, 890, 380, 104, 58, -1)}`),

  '05-deck': screen(flat, `
    ${at(80, 50, '<h1 style="font-size:84px">' + ARROW + 'Collection</h1>')}
    ${at(760, 74, `<div style="display:flex;gap:30px;font-size:42px;color:var(--dim)"><span style="color:var(--cream);border-bottom:5px solid var(--orange)">All</span>${[1, 2, 3, 4, 5, 6, '7+'].map(n => `<span>${n}</span>`).join('')}</div>`)}
    <div class="abs" style="left:80px;top:188px;display:grid;grid-template-columns:repeat(4,250px);gap:40px 38px">
      ${ORDER.map(id => `<div>${card(id, 250)}<div style="text-align:center;font-size:28px;color:var(--dim);margin-top:14px">${CARDS[id].copies} in deck</div></div>`).join('')}
    </div>
    <div class="abs" style="left:1290px;top:0;width:630px;height:1080px;background:#123f42;padding:50px 60px">
      <h1 style="font-size:64px">Night Shift</h1>
      <div style="font-size:32px;color:#9fc4bd;margin:6px 0 14px">${total} of 20 cards</div>
      ${ORDER.map(id => `<div class="row"><span class="n">${CARDS[id].cost}</span><span class="strip"><img src="art/${id}.jpg" style="--y:${CARDS[id].y}"></span><span>${CARDS[id].name}</span><span class="x">${CARDS[id].copies}</span></div>`).join('')}
      <div class="abs" style="left:60px;bottom:44px">${curve()}</div>
    </div>
    ${sign('Save', 'orange', 1690, 948, 170, 86, 48, -1)}`),

  '06-victory': screen('url(art/bg-victory.jpg)', `
    ${at(1346, 130, '<h1 style="font-size:158px">You win</h1>')}
    <div class="abs" style="left:1350px;top:320px;width:480px">
      <div class="line">Coins<b>+150</b></div>
      <div class="line">Trophies<b>+30</b></div>
      <div class="line" style="border:0">Level 12<b>+25 XP</b></div>
      <div style="height:20px;background:#0f0a22;border:4px solid var(--ink)"><div style="height:100%;width:68%;background:var(--yellow)"></div></div>
    </div>
    ${sign('Continue', 'orange', 1350, 660, 480, 100, 60, -.6)}
    ${sign('Play again', 'teal', 1350, 786, 480, 84, 48, .6)}`),

  '07-card-design': screen(flat, `
    ${at(110, 120, card('smoke', 500))}
    ${at(110, 880, '<div class="note" style="width:520px">Top left: cost. Orange: attack. Red: health.<br>Dots under the name: rarity, from one to four.</div>')}
    <div class="abs" style="left:740px;top:120px;display:grid;grid-template-columns:repeat(4,250px);gap:50px 28px">
      ${ORDER.filter(id => id !== 'smoke').map(id => card(id, 250)).join('')}${back(250)}
    </div>`),
};
