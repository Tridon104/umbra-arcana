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

const card = (id, w = 250, style = '') => {
  const c = CARDS[id];
  const stats = c.rule ? '' : `<div class="stat atk">${BLADE}<b>${c.atk}</b></div><div class="stat hp">${HEART}<b>${c.hp}</b></div>`;
  return `<div class="card${c.rule ? ' spell' : ''}" style="--w:${w}px;${style}">
    <div class="art"><img src="art/${id}.jpg" style="--t:${c.t}"></div>
    <div class="cost">${c.cost}</div>
    <div class="foot"><div class="name">${c.name}</div>${c.rule ? `<div class="rule">${c.rule}</div>` : ''}
    <div class="pips">${'<i></i>'.repeat(c.rarity)}</div>${stats}</div></div>`;
};
const back = (w = 250, style = '') => `<div class="card back" style="--w:${w}px;${style}"><div class="art">${ATOM}</div></div>`;
const ARROW = '<svg class="arrow" viewBox="0 0 62 52"><path d="M27 3 4 26 27 49M5 26H59" fill="none" stroke="#efe5cf" stroke-width="10"/></svg>';
const sign = (text, color, x, y, w, h, size, tilt = 0) =>
  `<div class="sign" style="--c:var(--${color});left:${x}px;top:${y}px;width:${w}px;height:${h}px;font-size:${size}px;transform:rotate(${tilt}deg)">${text}</div>`;
const at = (x, y, html, extra = '') => `<div class="abs" style="left:${x}px;top:${y}px;${extra}">${html}</div>`;
const screen = (bg, html) => `<div class="screen" style="background-image:${bg}">${html}</div>`;
const flat = 'linear-gradient(#1c1238,#1c1238)';

const curve = () => {
  const bars = [1, 2, 3, 4, 5, 6, 7].map(n => ORDER.filter(id => CARDS[id].cost === n).reduce((s, id) => s + CARDS[id].copies, 0));
  return `<div class="curve">${bars.map((v, i) => `<div><i style="height:${v * 13 + 3}px"></i>${i + 1}</div>`).join('')}</div>`;
};
const total = ORDER.reduce((s, id) => s + CARDS[id].copies, 0);

export const SCREENS = {
  '02-matchmaking': screen('url(art/bg-waiting.jpg)', `
    ${at(120, 104, '<h1 style="font-size:124px">Finding an<br>opponent</h1>')}
    ${at(1630, 104, '<h1 style="font-size:124px">0:12</h1>')}
    ${at(124, 372, '<div class="note" style="font-size:36px">Smoke cards vanish after three turns. Play them late.</div>')}
    ${sign('Cancel', 'grey', 120, 926, 250, 90, 50, -1.5)}`),

  '04-pack-opening': screen('url(art/bg-table.jpg)', `
    ${at(80, 56, '<h1 style="font-size:84px">' + ARROW + 'Packs</h1>')}
    ${at(1500, 74, '<div style="font-size:46px;text-align:right;width:340px">2 packs left</div>')}
    <img class="abs" src="art/wrapper.png" style="left:18px;top:250px;width:440px;transform:rotate(-9deg)">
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
