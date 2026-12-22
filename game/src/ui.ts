import { CARDS, type CardId } from './cards.ts';

/** How each illustration sits in its frame, and in the thin strip of the deck list. */
const CROP: Record<CardId, { frame: string; strip: number }> = {
  bogeye: { frame: 'scale(1.12) translateY(3%)', strip: -52 },
  imp: { frame: 'scale(1.2) translateY(-1%)', strip: -62 },
  cheddar: { frame: 'scale(1.3) translateY(1%)', strip: -52 },
  vial: { frame: 'scale(1.12) translateY(2%)', strip: -76 },
  toad: { frame: 'scaleX(-1) scale(1.08)', strip: -48 },
  jelly: { frame: 'scale(1.1) translateX(-6%)', strip: -30 },
  diver: { frame: 'scale(1.05)', strip: -40 },
  smoke: { frame: 'scale(1.06)', strip: -58 },
};

const BLADE = '<svg viewBox="0 0 40 40"><path d="M20 1 37 14 34 38 6 38 3 14Z" fill="#c9641c" stroke="#17102b" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const HEART = '<svg viewBox="0 0 40 40"><path d="M20 38C7 28 1 21 2 12 3 3 15 0 20 9 25 0 37 3 38 12 39 21 33 28 20 38Z" fill="#bb3230" stroke="#17102b" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const ATOM = '<svg class="atom" viewBox="0 0 100 100" fill="none" stroke="#8d7bb8" stroke-width="2.6"><ellipse cx="50" cy="50" rx="46" ry="17"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(120 50 50)"/><circle cx="50" cy="50" r="5" fill="#8d7bb8"/></svg>';
export const ARROW = '<svg class="arrow" viewBox="0 0 62 52"><path d="M27 3 4 26 27 49M5 26H59" fill="none" stroke="#efe5cf" stroke-width="10"/></svg>';

const art = (id: CardId) => `<img src="art/${id}.webp" alt="" draggable="false" style="transform:${CROP[id].frame}">`;
const stats = (atk: number, hp: number, full: number) =>
  `<div class="stat atk">${BLADE}<b>${atk}</b></div><div class="stat hp${hp < full ? ' hurt' : ''}">${HEART}<b>${Math.max(0, hp)}</b></div>`;

export function cardHTML(id: CardId, w: number) {
  const c = CARDS[id];
  return `<div class="card${c.spell ? ' spell' : ''}" style="--w:${w}px">
    <div class="art">${art(id)}</div><div class="cost">${c.cost}</div>
    <div class="foot"><div class="name">${c.name}</div>${c.spell ? `<div class="rule">${c.spell}</div>` : ''}<div class="pips">${'<i></i>'.repeat(c.rarity)}</div>${c.spell ? '' : stats(c.atk, c.hp, c.hp)}</div></div>`;
}

/** On the table a card is only its picture and its two numbers. */
export function unitHTML(id: CardId, hp: number, w: number) {
  const c = CARDS[id];
  return `<div class="card unit" style="--w:${w}px"><div class="art">${art(id)}</div><div class="foot">${c.spell ? '' : stats(c.atk, hp, c.hp)}</div></div>`;
}

export function backHTML(w: number, claim?: { id: CardId; hp: number; truth?: string }) {
  if (!claim) return `<div class="card back" style="--w:${w}px"><div class="art">${ATOM}</div></div>`;
  const c = CARDS[claim.id];
  return `<div class="card back unit" style="--w:${w}px"><div class="art">${ATOM}</div>
    <div class="claim${claim.truth ? ' two' : ''}">${c.name}${claim.truth ? `<small>${claim.truth}</small>` : ''}</div>
    <div class="foot">${c.spell ? '' : stats(c.atk, claim.hp, c.hp)}</div></div>`;
}

export const stripHTML = (id: CardId) =>
  `<div class="row"><span class="n">${CARDS[id].cost}</span><span class="strip"><img src="art/${id}.webp" alt="" style="top:${CROP[id].strip}px"></span><span>${CARDS[id].name}</span><span class="x">${CARDS[id].copies}</span></div>`;

/** The painted boards of the main menu, as buttons. */
export const sign = (text: string, color: string, action: string, box: string, size: number, tilt = 0) =>
  `<button class="sign" data-do="${action}" style="--c:var(--${color});--tilt:${tilt}deg;font-size:${size}px;${box}"><span>${text}</span></button>`;

export const an = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

export function element(html: string) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

const ART = ['bogeye', 'imp', 'cheddar', 'vial', 'toad', 'jelly', 'diver', 'smoke', 'table', 'waiting', 'victory', 'defeat', 'mister-idle', 'mister-caught', 'hat-flame', 'girl', 'matchstick', 'candle', 'saucer'];
const kept: HTMLImageElement[] = [];

export function loadImage(name: string) {
  const img = new Image();
  img.src = `art/${name}.webp`;
  kept.push(img);
  return img.decode().catch(() => undefined);
}

let all: Promise<unknown> | undefined;
export const loadArt = () => (all ??= Promise.all(ART.map(loadImage)));
