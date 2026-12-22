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
  moth: { frame: 'scale(1)', strip: -42 },
  crow: { frame: 'scale(1)', strip: -42 },
  sleepwalker: { frame: 'scale(1)', strip: -42 },
  clock: { frame: 'scale(1)', strip: -42 },
};

const DRAWN: Partial<Record<CardId, string>> = {
  moth: `<svg class="drawn" viewBox="0 0 200 240" aria-hidden="true">
    <rect width="200" height="240" fill="#e2b84a"/>
    <ellipse cx="100" cy="128" rx="28" ry="46" fill="#6b3a18"/>
    <ellipse cx="58" cy="108" rx="42" ry="28" fill="#f3e2b0" transform="rotate(-28 58 108)"/>
    <ellipse cx="142" cy="108" rx="42" ry="28" fill="#f3e2b0" transform="rotate(28 142 108)"/>
    <ellipse cx="62" cy="150" rx="34" ry="22" fill="#efe5cf" transform="rotate(18 62 150)"/>
    <ellipse cx="138" cy="150" rx="34" ry="22" fill="#efe5cf" transform="rotate(-18 138 150)"/>
    <circle cx="90" cy="92" r="5" fill="#17102b"/><circle cx="110" cy="92" r="5" fill="#17102b"/>
    <path d="M86 78c-10-16-22-18-28-10M114 78c10-16 22-18 28-10" fill="none" stroke="#17102b" stroke-width="4"/>
  </svg>`,
  crow: `<svg class="drawn" viewBox="0 0 200 240" aria-hidden="true">
    <rect width="200" height="240" fill="#2a3358"/>
    <path d="M46 150 100 48l54 102-54 28z" fill="#efe5cf"/>
    <path d="M100 48 154 150 100 132z" fill="#d8c7a4"/>
    <path d="M70 128h60" stroke="#17102b" stroke-width="4"/>
    <circle cx="86" cy="108" r="5" fill="#17102b"/>
    <path d="M128 118 168 108 132 132z" fill="#dd7426"/>
    <path d="M78 168c8 22 36 22 44 0" fill="none" stroke="#17102b" stroke-width="4"/>
  </svg>`,
  sleepwalker: `<svg class="drawn" viewBox="0 0 200 240" aria-hidden="true">
    <rect width="200" height="240" fill="#1d6a68"/>
    <ellipse cx="100" cy="78" rx="34" ry="36" fill="#efe5cf"/>
    <path d="M78 74c8 8 16 8 22 0M108 74c8 8 16 8 22 0" fill="none" stroke="#17102b" stroke-width="4"/>
    <path d="M70 118c8-18 52-18 60 0v78H70z" fill="#3a2d68"/>
    <path d="M62 150c-18 8-22 28-8 36M138 150c18 8 22 28 8 36" fill="none" stroke="#efe5cf" stroke-width="8"/>
    <circle cx="148" cy="52" r="10" fill="#dcb03a"/>
  </svg>`,
  clock: `<svg class="drawn" viewBox="0 0 200 240" aria-hidden="true">
    <rect width="200" height="240" fill="#5a245c"/>
    <circle cx="100" cy="118" r="62" fill="#efe5cf" stroke="#17102b" stroke-width="8"/>
    <circle cx="100" cy="118" r="6" fill="#17102b"/>
    <path d="M100 118V78M100 118l28 18" stroke="#17102b" stroke-width="6" stroke-linecap="round"/>
    <path d="M100 48v12M100 176v12M38 118h12M150 118h12" stroke="#17102b" stroke-width="5"/>
    <path d="M148 62c18 8 22 28 8 40" fill="none" stroke="#dcb03a" stroke-width="6"/>
  </svg>`,
};

const ATOM = '<svg class="atom" viewBox="0 0 100 100" fill="none" stroke="#8d7bb8" stroke-width="2.6"><ellipse cx="50" cy="50" rx="46" ry="17"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(120 50 50)"/><circle cx="50" cy="50" r="5" fill="#8d7bb8"/></svg>';
export const ARROW = '<svg class="arrow" viewBox="0 0 62 52"><path d="M27 3 4 26 27 49M5 26H59" fill="none" stroke="#efe5cf" stroke-width="10"/></svg>';

function art(id: CardId, lazy = false) {
  const crop = CROP[id];
  if (crop) return `<img src="art/${id}.webp" alt="" decoding="async" ${lazy ? 'loading="lazy"' : ''} draggable="false" style="transform:${crop.frame}">`;
  return DRAWN[id] ?? `<div class="sketch"><b>${CARDS[id].name}</b></div>`;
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
export function faceCardHTML(id: CardId, w: number, lazy = false) {
  const c = CARDS[id];
  return `<div class="card face-card${c.kind === 'action' ? ' spell' : ''}" style="--w:${w}px">
    <div class="art">${art(id, lazy)}</div>
    <div class="foot"><div class="name">${c.name}</div><div class="pips" aria-label="${c.rarity}">${'<i></i>'.repeat(RARITY_PIPS[c.rarity])}</div></div>
  </div>`;
}

export function handCardHTML(id: CardId, w: number) {
  const c = CARDS[id];
  return `<div class="card hand-face${c.kind === 'action' ? ' spell' : ''}" style="--w:${w}px">
    <div class="art">${art(id)}</div>
    <div class="foot">
      <div class="name">${c.name}</div>
      <div class="mini-faces"><b>L</b> ${c.light}<br><b>S</b> ${c.shadow}</div>
    </div>
  </div>`;
}

export function unitHTML(id: CardId, face: Face | null, w: number) {
  const c = CARDS[id];
  const tag = face ? (face === 'light' ? 'Light' : 'Shadow') : '';
  return `<div class="card unit${face === 'shadow' ? ' in-shadow' : face === 'light' ? ' in-light' : ''}" style="--w:${w}px"><div class="art">${art(id)}</div>${tag ? `<span class="face-tag">${tag}</span>` : ''}<span class="unit-name">${c.name}</span><span class="sr">${c.name}</span></div>`;
}

export function backHTML(w: number) {
  return `<div class="card back" style="--w:${w}px"><div class="art">${ATOM}</div></div>`;
}

export const stripHTML = (id: CardId, owned: number, used: number) =>
  `<div class="row"><span class="strip">${CROP[id] ? `<img src="art/${id}.webp" alt="" decoding="async" loading="lazy">` : `<i class="sketch-dot drawn-dot">${DRAWN[id] ?? ''}</i>`}</span><span>${CARDS[id].name}</span><span class="x">${used}/${owned}</span></div>`;

export const sign = (text: string, color: string, action: string, box: string, size: number, tilt = 0) =>
  `<button class="sign" data-do="${action}" style="--c:var(--${color});--tilt:${tilt}deg;font-size:${size}px;${box}"><span>${text}</span></button>`;

export function element(html: string) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

const loaded = new Map<string, Promise<void | undefined>>();
export function loadImage(name: string) {
  const cached = loaded.get(name);
  if (cached) return cached;
  const img = new Image();
  img.src = `art/${name}.webp`;
  const ready = img.decode().catch(() => undefined);
  loaded.set(name, ready);
  return ready;
}
