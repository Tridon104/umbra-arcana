import './packs.css';
import { sound } from './audio.ts';
import { finishPack, openPack, owned, packOdds, testPack } from './progress.ts';
import { CARDS, type CardId, type Rarity } from './rules/cards.ts';
import { ODDS, RULES } from './rules/config.ts';
import { settings } from './settings.ts';
import { ARROW, faceCardHTML } from './ui.ts';

// Set VITE_TEST_PACKS=false at build time to ship only the collection table.
const testing = import.meta.env.VITE_TEST_PACKS !== 'false';

function oddsLine(odds: Partial<Record<Rarity, number>>) {
  return Object.entries(odds).filter(([, p]) => p)
    .map(([name, p]) => `${Math.round(p * 1000) / 10}% ${name}`).join(' · ');
}

function burst(parent: Element, count: number) {
  const stars = document.createElement('span');
  stars.className = 'stardust';
  stars.setAttribute('aria-hidden', 'true');
  stars.innerHTML = Array.from({ length: count }, (_, i) => {
    const a = i * 2 * Math.PI / count;
    const r = 165 + Math.random() * 210;
    return `<i style="--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px;--lag:${(i % 5) * 33}ms"></i>`;
  }).join('');
  parent.append(stars);
  setTimeout(() => stars.remove(), 1300);
}

function pullHTML(id: CardId, i: number, ids: CardId[], practice: boolean) {
  const { rarity } = CARDS[id];
  const fresh = owned(id) === ids.slice(i).filter(c => c === id).length;
  const slot = i - (ids.length - 1) / 2;
  return `<div class="pull ${rarity}" style="--slot:${slot};--delay:${i * 95}ms">
    <button class="turn-card" data-flip="${i}" aria-label="Reveal card ${i + 1}">
      <span class="revolver">
        <img src="art/star-back.webp" alt="">
        <span class="prize" aria-hidden="true">${faceCardHTML(id, 298)}</span>
      </span>
    </button>
    <div class="pull-label" aria-hidden="true">${rarity}${practice ? '' : `<small>${fresh ? 'New discovery' : 'Another copy'}</small>`}</div>
  </div>`;
}

/** One screen owns the packet, drag, flips and timers. A saved pack can be
 * resumed, even after leaving mid-tear. Test pulls live only on this screen. */
export function mountPacks(root: HTMLElement) {
  const still = settings.skipAnim || settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, still ? 0 : ms));
  let practice = testing && !settings.pendingPack;
  let pack: CardId[] = [];
  let tearing = false;
  let drag: { id: number; x: number } | null = null;
  let batch = 0;
  let count = 0;

  function layout() {
    batch++;
    drag = null;
    count = 0;
    pack = [];
    const odds = packOdds();
    const available = practice || (odds.remaining > 0 && (settings.freePacks > 0 || settings.dust >= RULES.packCost));
    const label = practice ? 'Open test pack' : settings.freePacks ? 'Use free pack' : `Open for ${RULES.packCost} dust`;
    const help = practice ? 'Unlimited test packs · No cost · Cards stay here' : `${settings.freePacks} free packs  ·  ${settings.dust} Star Dust  ·  Cards join your collection`;
    const table = practice ? ODDS : odds;
    root.innerHTML = `
      <button class="title" data-do="menu">${ARROW}Packs</button>
      <h1 class="pack-banner">${practice ? 'Test packs' : 'Collection packs'}</h1>
      ${testing ? `<button data-mode>${practice ? (settings.pendingPack ? 'Resume saved pack' : settings.freePacks ? `Collection packs · ${settings.freePacks} free` : 'Collection packs') : 'Unlimited test packs'} →</button>` : ''}
      <div class="pack-orbit" aria-hidden="true"></div>
      <div class="packet">
        <button data-open class="foil" aria-label="${label}" ${available ? '' : 'disabled'}>
          <span class="foil-art"><span class="foil-top"></span><span class="foil-base"></span><span class="foil-glare"></span></span>
        </button>
      </div>
      <div class="spread"></div>
      <footer>
        <p class="pack-tip" aria-live="polite">${available ? 'Tap the pack or swipe across the seal.' : odds.remaining ? 'Win Star Dust by playing duels.' : 'You own every copy.'}</p>
        <div class="pack-buttons">${available ? `<button data-open class="brass-button">${label}</button>` : '<button data-do="deck" class="brass-button">View deck</button>'}</div>
        <p class="pack-help">${help}</p>
      </footer>
      <details class="odds">
        <summary>Card odds</summary>
        <article>${practice || odds.remaining ? `<h2>First card</h2>${oddsLine(table.guaranteed)}
        <h2>Other cards</h2>${oddsLine(table.open)}
        <p>${practice ? 'Test packs draw from the full set. They do not award cards or mission progress.' : `Odds update as you collect copies. Each unavailable slot returns ${RULES.duplicateDust} Star Dust.`}</p>` : 'Collection complete.'}</article>
      </details>`;
    if (!practice && settings.pendingPack) deal(settings.pendingPack);
  }

  function deal(ids: CardId[]) {
    pack = ids;
    if (!practice) {
      root.querySelector(".pack-help")!.textContent = `${settings.freePacks} free packs  ·  ${settings.dust} Star Dust  ·  Cards join your collection`;
      root.querySelector("details")!.hidden = true;
    }
    count = 0;
    root.querySelector('.packet')!.remove();
    root.querySelector('.spread')!.innerHTML = ids.map((id, i) => pullHTML(id, i, ids, practice)).join('');
    root.querySelector('.pack-tip')!.textContent = 'Turn over a card.';
    root.querySelector('.pack-buttons')!.innerHTML = '<button data-all class="brass-button">Reveal all</button>';
    root.querySelector<HTMLElement>('[data-flip]')!.focus({ preventScroll: true });
    tearing = false;
  }

  async function tear() {
    if (tearing || pack.length) return;
    const seed = Date.now() >>> 0;
    const ids = practice ? testPack(seed) : openPack(seed);
    if (!ids) { sound('closed'); return; }
    tearing = true;
    sound('foil');
    root.querySelector('details')!.open = false;
    root.querySelectorAll<HTMLButtonElement>('[data-open], [data-mode]').forEach(button => button.disabled = true);
    const packet = root.querySelector('.packet')!;
    packet.classList.add('tearing');
    burst(packet, 32);
    root.querySelector('.pack-tip')!.textContent = '';
    root.querySelector('.pack-buttons')!.innerHTML = '';
    await wait(620);
    if (!root.isConnected) return;
    deal(ids);
    root.querySelector<HTMLButtonElement>('[data-mode]')?.removeAttribute('disabled');
    sound('draw');
  }

  function turn(button: HTMLButtonElement) {
    if (button.disabled || !root.contains(button)) return;
    const card = CARDS[pack[Number(button.dataset.flip)]];
    const pull = button.parentElement!;
    button.disabled = true;
    button.setAttribute('aria-label', `${card.name}, ${card.rarity}`);
    pull.classList.add('turned');
    count++;
    const token = batch;
    setTimeout(() => {
      if (!root.isConnected || batch !== token) return;
      sound(card.rarity);
      if (!still) burst(pull, { common: 7, unusual: 17, arcane: 38 }[card.rarity]);
    }, still ? 0 : 210);
    const tip = root.querySelector('.pack-tip')!;
    if (count < pack.length) {
      tip.textContent = `${card.name} · ${card.rarity}  —  ${count} of ${pack.length}`;
      return;
    }
    const refund = practice ? 0 : settings.pendingPackDust;
    if (!practice) finishPack();
    tip.textContent = refund ? `+${refund} Star Dust for missing copies` : practice ? 'Test complete · Collection unchanged' : 'Added to your collection';
    root.querySelector('.pack-buttons')!.innerHTML = `<button class="brass-button" data-next>${practice ? 'Open another' : 'Put cards away'}</button>`;
    root.querySelector<HTMLElement>('[data-next]')!.focus({ preventScroll: true });
  }

  root.addEventListener('pointerdown', e => {
    const foil = (e.target as Element).closest<HTMLButtonElement>('.foil');
    if (!foil || foil.disabled || !e.isPrimary || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX };
    foil.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const delta = (e.clientX - drag.x) / root.getBoundingClientRect().width;
    root.querySelector<HTMLElement>('.foil')?.style.setProperty('--tilt', `${Math.min(8, Math.max(-8, delta * 85))}deg`);
  });
  function release() {
    drag = null;
    root.querySelector<HTMLElement>('.foil')?.style.removeProperty('--tilt');
  }
  root.addEventListener('pointercancel', release);
  root.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const distance = Math.abs(e.clientX - drag.x);
    release();
    if (distance > root.getBoundingClientRect().width * .075) void tear();
  });
  // Some touch browsers suppress the synthetic click following a swipe.
  // Handle a tap on a dealt card or its controls once, on release inside.
  root.addEventListener('touchend', e => {
    const button = (e.target as Element).closest<HTMLButtonElement>('[data-flip], [data-all], [data-next]');
    if (!button || button.disabled || !e.cancelable || e.touches.length || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const hit = document.elementFromPoint(touch.clientX, touch.clientY);
    if (!button.contains(hit)) return;
    e.preventDefault();
    button.click();
  }, { passive: false });
  root.addEventListener('click', async e => {
    const button = (e.target as Element).closest('button');
    if (!button || button.disabled || tearing) return;
    if (button.hasAttribute('data-mode')) { practice = !practice; layout(); return; }
    if (button.hasAttribute('data-open')) { void tear(); return; }
    if (button.hasAttribute('data-next')) { layout(); if (practice) void tear(); return; }
    if (button.hasAttribute('data-flip')) { turn(button); return; }
    if (button.hasAttribute('data-all')) {
      button.disabled = true;
      for (const card of root.querySelectorAll<HTMLButtonElement>('[data-flip]:enabled')) {
        turn(card);
        await wait(235);
      }
    }
  });
  layout();
}
