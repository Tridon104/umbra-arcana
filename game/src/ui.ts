import { CARDS, RARITY_PIPS, type CardId, type Face } from './rules/cards.ts';

const CROP: Partial<Record<CardId, { frame: string; strip: number }>> = {
  bogeye: { frame: 'scale(1.12) translateY(3%)', strip: -52 },
  imp: { frame: 'scale(1.2) translateY(-1%)', strip: -62 },
  cheddar: { frame: 'scale(1.3) translateY(1%)', strip: -52 },
  vial: { frame: 'scale(1.12) translateY(2%)', strip: -76 },
  toad: { frame: 'scaleX(-1) scale(1.08)', strip: -48 },
  jelly: { frame: 'scale(1.1) translateX(-6%)', strip: -30 },
  diver: { frame: 'scale(1.05)', strip: -40 },
  smoke: { frame: 'scale(1.06)', strip: -58 },
};

const SKETCH: Partial<Record<CardId, string>> = {
  moth: '#dcb03a',
  crow: '#3a3058',
  sleepwalker: '#21807c',
  clock: '#7d2c7c',
};

const ATOM = '<svg class="atom" viewBox="0 0 100 100" fill="none" stroke="#8d7bb8" stroke-width="2.6"><ellipse cx="50" cy="50" rx="46" ry="17"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(120 50 50)"/><circle cx="50" cy="50" r="5" fill="#8d7bb8"/></svg>';
export const ARROW = '<svg class="arrow" viewBox="0 0 62 52"><path d="M27 3 4 26 27 49M5 26H59" fill="none" stroke="#efe5cf" stroke-width="10"/></svg>';

function art(id: CardId) {
  const crop = CROP[id];
  if (crop) return `<img src="art/${id}.webp" alt="" draggable="false" style="transform:${crop.frame}">`;
  return `<div class="sketch" style="background:${SKETCH[id]}"><b>${CARDS[id].name}</b><small>Sketch</small></div>`;
}

export function cardHTML(id: CardId, w: number, face: Face | null = null) {
  const c = CARDS[id];
  return `<div class="card duel-card${c.kind === 'action' ? ' spell' : ''}" style="--w:${w}px">
    <div class="art">${art(id)}</div>
    <div class="foot">
      <div class="name">${c.name}</div>
      <div class="faces">
        <p class="${face === 'light' ? 'on' : ''}"><b>Light</b> ${c.light}</p>
        <p class="${face === 'shadow' ? 'on' : ''}"><b>Shadow</b> ${c.shadow}</p>
      </div>
      <div class="pips" aria-label="${c.rarity}">${'<i></i>'.repeat(RARITY_PIPS[c.rarity])}</div>
    </div>
  </div>`;
}

/** Hand and collection cards keep the painted frame: picture, name, rarity. */
export function faceCardHTML(id: CardId, w: number) {
  const c = CARDS[id];
  return `<div class="card face-card${c.kind === 'action' ? ' spell' : ''}" style="--w:${w}px">
    <div class="art">${art(id)}</div>
    <div class="foot"><div class="name">${c.name}</div><div class="pips" aria-label="${c.rarity}">${'<i></i>'.repeat(RARITY_PIPS[c.rarity])}</div></div>
  </div>`;
}

export function unitHTML(id: CardId, face: Face | null, w: number) {
  const c = CARDS[id];
  const tag = face ? (face === 'light' ? 'Light' : 'Shadow') : '';
  return `<div class="card unit" style="--w:${w}px"><div class="art">${art(id)}</div>${tag ? `<span class="face-tag">${tag}</span>` : ''}<span class="sr">${c.name}</span></div>`;
}

export function backHTML(w: number) {
  return `<div class="card back" style="--w:${w}px"><div class="art">${ATOM}</div></div>`;
}

export const stripHTML = (id: CardId, owned: number, used: number) =>
  `<div class="row"><span class="strip">${CROP[id] ? `<img src="art/${id}.webp" alt="" style="top:${CROP[id]!.strip}px">` : `<i class="sketch-dot" style="background:${SKETCH[id]}"></i>`}</span><span>${CARDS[id].name}</span><span class="x">${used}/${owned}</span></div>`;

export const sign = (text: string, color: string, action: string, box: string, size: number, tilt = 0) =>
  `<button class="sign" data-do="${action}" style="--c:var(--${color});--tilt:${tilt}deg;font-size:${size}px;${box}"><span>${text}</span></button>`;

export function element(html: string) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

const ART = ['bogeye', 'imp', 'cheddar', 'vial', 'toad', 'jelly', 'diver', 'smoke', 'table', 'waiting', 'victory', 'defeat', 'mister-idle', 'girl', 'candle', 'saucer', 'hat-flame',
  'cheddar-idle', 'imp-idle', 'toad-idle', 'diver-idle', 'smoke-idle'];
const kept: HTMLImageElement[] = [];

export function loadImage(name: string) {
  const img = new Image();
  img.src = `art/${name}.webp`;
  kept.push(img);
  return img.decode().catch(() => undefined);
}

let all: Promise<unknown> | undefined;
export const loadArt = () => (all ??= Promise.all(ART.map(loadImage)));
