import '@fontsource/londrina-solid/300.css';
import '@fontsource/londrina-solid/400.css';
import '@fontsource/londrina-solid/900.css';
import './style.css';
import { applyVolumes, setGloom, sound, wake } from './audio.ts';
import { foeOf, type FoeId } from './foes.ts';
import { CHAPTERS } from './story.ts';
import { Match, type DuelResult } from './duel.ts';
import * as screens from './screens.ts';
import { bumpMission, claimMission, deckError, finishPack, grantDuel, markMission, openPack, setMissionProgress, tonightOmen, unlockNext } from './progress.ts';
import { CARD_IDS } from './rules/cards.ts';
import { save, settings } from './settings.ts';
import { RULES } from './rules/config.ts';
import { STARTER, type CardId, type Rarity } from './rules/cards.ts';
import { element, loadArt, loadImage } from './ui.ts';

const stage = document.getElementById('stage')!;
let scale = 1;
let match: Match | null = null;
let visit = 0;
let nightId = 0;
let stopNightPick: (() => void) | null = null;
let closeOverlay: (() => void) | null = null;
let deckFilter: 'all' | Rarity = 'all';
let deckQuery = '';
let lastFoe: FoeId = 'cheddar';
let lastQuick = false;
let packCracks = 0;
let packFlipped: boolean[] = [];
let girlTaps = 0;
let shopKnocks = 0;

function fit() {
  scale = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%,-50%) scale(${scale})`;
}
addEventListener('resize', fit);
fit();

function show(name: string, html = '') {
  visit++;
  match?.leave();
  match = null;
  const screen = document.createElement('main');
  screen.className = `screen ${name}`;
  screen.innerHTML = html;
  stage.replaceChildren(screen);
  return screen;
}

function cancelNightPick() {
  stopNightPick?.();
  stopNightPick = null;
}

function menu() {
  cancelNightPick();
  setGloom(0.15);
  show('menu', screens.menu());
}

const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

function pressed(action: string) {
  return new Promise<void>(done => {
    const on = (e: Event) => {
      if ((e.target as Element).closest?.(`[data-do=${action}]`)) { stage.removeEventListener('click', on); done(); }
    };
    stage.addEventListener('click', on);
  });
}

async function story(chapter: number) {
  for (let page = 0; page < CHAPTERS[chapter].pages.length; page++) {
    show('story', screens.storyPage(chapter, page));
    const mine = visit;
    const skip = await Promise.race([pressed('story-next').then(() => false), pressed('story-skip').then(() => true)]);
    if (visit !== mine) return;
    if (skip) break;
  }
  save({ read: Math.max(settings.read, chapter + 1) });
}

function overlay(html: string) {
  return new Promise<void>(done => {
    const el = element(html);
    stage.append(el);
    el.querySelector<HTMLElement>('.sign')?.focus({ preventScroll: true });
    closeOverlay = () => { closeOverlay = null; el.remove(); done(); };
  });
}

function noteMissions(result: DuelResult, foeId: FoeId) {
  if (result.tookStar) markMission('first-star');
  if (result.outcome === 'win') {
    markMission('first-win');
    markMission(`beat-${foeId}` as 'beat-cheddar');
  }
  if (result.voluntary) bumpMission('candle-hand', result.voluntary);
  if (result.playedLight && !settings.playedFaces.includes('light')) save({ playedFaces: [...settings.playedFaces, 'light'] });
  if (result.playedShadow && !settings.playedFaces.includes('shadow')) save({ playedFaces: [...settings.playedFaces, 'shadow'] });
  setMissionProgress('two-faces', settings.playedFaces.length);
  for (const anomaly of result.starAnomalies) {
    if (anomaly === 'moonwalk' || anomaly === 'spotlight' || anomaly === 'center' || anomaly === 'edges' || anomaly === 'company' || anomaly === 'pair') {
      markMission(anomaly);
    }
  }
  if (result.outcome === 'win' && result.voluntary === 0) markMission('lights-out');
  if (result.cheese) markMission('cheese');
  if (result.lastDrop) markMission('last-drop');
  if (result.wrongPlace) markMission('wrong-place');
  if (result.vialStar) markMission('friendly-fire');
  if (result.sealed) markMission('seal-break');
  if (result.inverted) markMission('invert');
  if (result.bogCheese) markMission('bog-cheese');
  setMissionProgress('full-shelf', CARD_IDS.filter(id => (settings.collection[id] ?? 0) > 0).length);
}

function omenBonus(result: DuelResult) {
  const omen = tonightOmen(settings.nights);
  if (omen.id === 'thrift' && result.outcome === 'win' && result.voluntary === 0) return 2;
  if (omen.id === 'crowd' && result.starAnomalies.includes('company')) return 2;
  if (omen.id === 'edge' && result.starAnomalies.includes('edges')) return 2;
  if (omen.id === 'pair' && result.starAnomalies.includes('pair')) return 2;
  return 0;
}

async function sit(foeId: FoeId, quick: boolean) {
  lastFoe = foeId;
  lastQuick = quick;
  const foe = foeOf(foeId);
  show('waiting', screens.waiting(foe.name));
  const v = visit;
  await Promise.all([loadArt(), pause(900)]);
  if (visit !== v) return null;
  const screen = show('match');
  const seed = (Date.now() % 100000) + settings.played * 17;
  save({ lastSeed: seed });
  const current = match = new Match(screen, foe, seed);
  const result = await current.run();
  if (!result || match !== current) return null;
  const before = settings.dust;
  const first = settings.played === 0;
  grantDuel(result.outcome === 'win');
  const bonus = omenBonus(result);
  if (bonus) save({ dust: settings.dust + bonus });
  noteMissions(result, foeId);
  if (result.outcome === 'win') {
    unlockNext(foeId);
    sound('win');
  } else sound('lose');
  if (first) save({ tutorialDone: true, freePack: true });
  await overlay(screens.duelResult(foe, result, settings.dust - before));
  return result;
}

async function night() {
  const mine = ++nightId;
  if (settings.read < 1 && settings.nights === 0) await story(0);
  if (nightId !== mine) return;
  let played = 0;
  let won = 0;
  while (played < RULES.nightDuels) {
    show('night', screens.nightMap(played, played === 0 ? 'Three duels. The candle is full again at every table.' : 'Pick the next table.'));
    const foeId = await new Promise<FoeId | null>(done => {
      const on = (e: Event) => {
        if (!stage.querySelector('.night')) return;
        const seat = (e.target as Element).closest<HTMLElement>('[data-seat]');
        const leave = (e.target as Element).closest('[data-do=menu]');
        if (!seat && !leave) return;
        stage.removeEventListener('click', on);
        stopNightPick = null;
        done(seat?.dataset.seat as FoeId | undefined ?? null);
      };
      stage.addEventListener('click', on);
      stopNightPick = () => {
        stage.removeEventListener('click', on);
        done(null);
      };
    });
    stopNightPick = null;
    if (nightId !== mine || !foeId) return;
    const result = await sit(foeId, false);
    if (nightId !== mine) return;
    if (!result) return;
    played += 1;
    if (result.outcome === 'win') won += 1;
  }
  save({ nights: settings.nights + 1, dawns: settings.dawns + (won === RULES.nightDuels ? 1 : 0) });
  if (won === RULES.nightDuels) markMission('night-sweep');
  show('night-end', screens.nightOver(won));
}

function found(id: string, text: string) {
  if (!settings.secrets.includes(id)) save({ secrets: [...settings.secrets, id], eggs: [...settings.eggs, id] });
  if (id === 'watching' || id === 'girl-goggles' || id === 'empty-shelf') markMission(id);
  const note = element(`<div class="egg">${text}</div>`);
  stage.append(note);
  sound('caught');
  setTimeout(() => note.remove(), 4200);
}

let hatTaps = 0;

function refreshDeck() {
  show('deck', screens.deck(deckFilter, deckQuery));
}

const ACTIONS: Record<string, () => void> = {
  play: () => void night(),
  quick: () => { cancelNightPick(); show('quick', screens.quickPick()); },
  again: () => void night(),
  rematch: () => { closeOverlay?.(); void sit(lastFoe, lastQuick); },
  tonight: () => { closeOverlay?.(); void night(); },
  book: () => show('book', screens.book()),
  packs: () => {
    if (settings.pendingPack && !packFlipped.length) {
      packCracks = 3;
      packFlipped = settings.pendingPack.map(() => false);
    }
    show('packs', screens.packs({ cracks: packCracks, flipped: packFlipped }));
  },
  shop: () => show('shop', screens.shop()),
  deck: () => refreshDeck(),
  settings: () => show('settings', screens.options()),
  menu: () => { closeOverlay?.(); menu(); },
  rules: () => void overlay(screens.rules('Got it')),
  leave: () => void overlay(screens.leaving()),
  close: () => closeOverlay?.(),
  fullscreen: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => sound('closed')),
  'save-deck': () => { if (!deckError()) save(); refreshDeck(); },
  'open-pack': () => {
    const cards = openPack(Date.now() % 100000);
    if (!cards) { sound('closed'); return; }
    packCracks = 0;
    packFlipped = cards.map(() => false);
    show('packs', screens.packs({ cracks: packCracks, flipped: packFlipped }));
  },
  'crack-seal': () => {
    packCracks = Math.min(3, packCracks + 1);
    sound(packCracks === 3 ? 'caught' : 'place');
    show('packs', screens.packs({ cracks: packCracks, flipped: packFlipped }));
  },
  'finish-pack': () => { finishPack(); packCracks = 0; packFlipped = []; show('packs', screens.packs()); },
};

stage.addEventListener('click', e => {
  const hit = e.target as HTMLElement;
  if (!hit.closest('.menu .painted-sign') && hit.closest('.menu') && !hit.closest('[data-do]')) {
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
    if (x > 1130 && x < 1330 && y > 60 && y < 300) { hatTaps++; if (hatTaps === 5) found('watching', 'The flame on his hat is not a candle. Do not tell him.'); }
    if (x > 1560 && y > 300 && y < 520) found('dome', 'The telescope still points at the empty part of the sky.');
  }
  const seat = hit.closest<HTMLElement>('[data-seat]');
  if (seat?.dataset.seat && stage.querySelector('.quick')) {
    void sit(seat.dataset.seat as FoeId, true).then(() => {
      if (stage.querySelector('.match') || stage.querySelector('.waiting')) menu();
    });
    return;
  }
  const filter = hit.closest<HTMLElement>('[data-filter]');
  if (filter?.dataset.filter) { deckFilter = filter.dataset.filter as 'all' | Rarity; refreshDeck(); return; }
  const add = hit.closest<HTMLElement>('[data-add]');
  if (add?.dataset.add) {
    const id = add.dataset.add as CardId;
    const used = settings.deck.filter(card => card === id).length;
    if (settings.deck.length < RULES.deckSize && used < RULES.maxCopies && used < (settings.collection[id] ?? 0)) settings.deck.push(id);
    refreshDeck();
    return;
  }
  const remove = hit.closest<HTMLElement>('[data-remove]');
  if (remove?.dataset.remove) {
    const id = remove.dataset.remove as CardId;
    const at = settings.deck.lastIndexOf(id);
    if (at >= 0) settings.deck.splice(at, 1);
    refreshDeck();
    return;
  }
  const flip = hit.closest<HTMLElement>('[data-flip]');
  if (flip?.dataset.flip) {
    const i = Number(flip.dataset.flip);
    packFlipped[i] = true;
    sound('draw');
    show('packs', screens.packs({ cracks: packCracks, flipped: packFlipped }));
    return;
  }
  if (hit.closest('[data-shop-knock]')) {
    shopKnocks += 1;
    sound('click');
    if (shopKnocks >= 7) found('empty-shelf', 'Someone knocks back. Once. Then the shop is quiet again.');
    return;
  }
  if (hit.closest('.match .girl')) {
    girlTaps += 1;
    if (girlTaps === 3) found('girl-goggles', 'She is not watching the cards. She is watching the empty chair.');
    return;
  }
  const claim = hit.closest<HTMLElement>('[data-claim]');
  if (claim?.dataset.claim) { claimMission(claim.dataset.claim as 'lights-out'); show('book', screens.book()); return; }
  const toggle = hit.closest<HTMLElement>('[data-toggle]');
  if (toggle?.dataset.toggle) {
    const key = toggle.dataset.toggle as 'reducedMotion' | 'skipAnim' | 'readable';
    save({ [key]: !settings[key] });
    show('settings', screens.options());
    return;
  }
  const el = hit.closest<HTMLElement>('[data-do]');
  const action = el?.dataset.do;
  if (action === 'chapter' && el?.dataset.chapter) { sound('click'); void story(Number(el.dataset.chapter)).then(menu); return; }
  if (!action || !ACTIONS[action]) return;
  sound('click');
  ACTIONS[action]();
});

stage.addEventListener('input', e => {
  const input = e.target as HTMLInputElement;
  if (input.dataset.search !== undefined) {
    deckQuery = input.value;
    const caret = input.selectionStart ?? deckQuery.length;
    refreshDeck();
    const next = stage.querySelector<HTMLInputElement>('[data-search]');
    next?.focus();
    next?.setSelectionRange(caret, caret);
    return;
  }
  const key = input.dataset.set as 'master' | 'music' | 'cards' | 'wind' | undefined;
  if (!key) return;
  save({ [key]: Number(input.value) });
  input.style.setProperty('--v', `${input.value}%`);
  input.nextElementSibling!.textContent = input.value;
  applyVolumes();
});
stage.addEventListener('change', e => {
  const input = e.target as HTMLInputElement;
  if (input.dataset.search !== undefined) { deckQuery = input.value; refreshDeck(); }
  if (input.dataset.set === 'cards') sound('place');
});

addEventListener('keydown', e => {
  wake();
  if (e.key !== 'Escape') return;
  if (closeOverlay) closeOverlay();
  else if (match) { if (!match.cancelChoice()) ACTIONS.leave(); }
  else if (!stage.querySelector('.menu')) menu();
});
addEventListener('pointerdown', wake, { capture: true });
stage.addEventListener('dragstart', e => e.preventDefault());

if (settings.deck.length !== RULES.deckSize) save({ deck: STARTER.slice() });

await Promise.all([loadImage('menu'), document.fonts.load('900 20px "Londrina Solid"'), document.fonts.load('400 20px "Londrina Solid"')]);
menu();
void loadArt();
