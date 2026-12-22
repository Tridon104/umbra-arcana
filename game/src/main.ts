import '@fontsource/londrina-solid/300.css';
import '@fontsource/londrina-solid/400.css';
import '@fontsource/londrina-solid/900.css';
import './style.css';
import './arena.css';
import { applyVolumes, setGloom, sound, wake } from './audio.ts';
import { foeOf, type FoeId } from './foes.ts';
import { CHAPTERS } from './story.ts';
import { Match, type DuelResult } from './duel.ts';
import * as screens from './screens.ts';
import { MISSIONS, bumpMission, claimMission, deckError, finishPack, grantDuel, markMission, openPack, setMissionProgress, tonightOmen, unlockNext } from './progress.ts';
import { CARD_IDS, CARDS } from './rules/cards.ts';
import { save, settings } from './settings.ts';
import { RULES } from './rules/config.ts';
import { createMatch } from './rules/engine.ts';
import { decksFor } from './rules/rivals.ts';
import { STARTER, type CardId, type Rarity } from './rules/cards.ts';
import { element, loadImage, stripHTML } from './ui.ts';

const stage = document.getElementById('stage')!;
let scale = 1;
let match: Match | null = null;
let visit = 0;
let nightId = 0;
let stopNightPick: (() => void) | null = null;
let closeOverlay: ((action?: string) => void) | null = null;
let deckFilter: 'all' | Rarity = 'all';
let deckQuery = '';
let deckDraft: CardId[] = [];
let packCracks = 0;
let packFlipped: boolean[] = [];
let girlTaps = 0;
let shopKnocks = 0;

function fit() {
  // Mobile innerWidth can include the unscaled 1920px stage overflow.
  // The actual layout viewport must determine the scale on touch devices.
  const { clientWidth, clientHeight } = document.documentElement;
  scale = Math.min(clientWidth / 1920, clientHeight / 1080);
  stage.style.transform = `translate(-50%,-50%) scale(${scale})`;
}
addEventListener('resize', fit);
fit();

function show(name: string, html = '') {
  visit++;
  cancelStory?.();
  match?.leave();
  match = null;
  const screen = document.createElement('main');
  screen.className = `screen ${name}`;
  screen.classList.toggle('reduce-motion', settings.reducedMotion || settings.skipAnim);
  screen.innerHTML = html;
  stage.replaceChildren(screen);
  return screen;
}

function cancelNightPick() {
  stopNightPick?.();
  stopNightPick = null;
}

function menu() {
  nightId++;
  cancelNightPick();
  setGloom(0.15);
  show('menu', screens.menu());
}

const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

let cancelStory: (() => void) | null = null;

function storyChoice() {
  return new Promise<'next' | 'skip' | 'cancel'>(done => {
    const finish = (choice: 'next' | 'skip' | 'cancel') => {
      stage.removeEventListener('click', on);
      cancelStory = null;
      done(choice);
    };
    const on = (e: Event) => {
      const action = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (action === 'story-next') finish('next');
      if (action === 'story-skip') finish('skip');
    };
    stage.addEventListener('click', on);
    cancelStory = () => finish('cancel');
  });
}

async function story(chapter: number) {
  for (let page = 0; page < CHAPTERS[chapter].pages.length; page++) {
    show('story', screens.storyPage(chapter, page));
    const mine = visit;
    const choice = await storyChoice();
    if (visit !== mine || choice === 'cancel') return;
    if (choice === 'skip') break;
  }
  save({ read: Math.max(settings.read, chapter + 1) });
}

function overlay(html: string) {
  return new Promise<string>(done => {
    const el = element(html);
    stage.append(el);
    el.querySelector<HTMLElement>('.sign')?.focus({ preventScroll: true });
    closeOverlay = (action = 'close') => { closeOverlay = null; el.remove(); done(action); };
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
    if (anomaly === 'moonwalk' || anomaly === 'spotlight' || anomaly === 'center' || anomaly === 'edges' || anomaly === 'company' || anomaly === 'pair' || anomaly === 'threshold' || anomaly === 'orbit' || anomaly === 'chain') {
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
  if (result.counterflame) markMission('counterflame');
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
  const foe = foeOf(foeId);
  show('waiting', screens.waiting(foe.name));
  const v = visit;
  await Promise.race([Promise.all([loadImage('arena'), loadImage(`${foe.id}-idle`)]), pause(350)]);
  if (visit !== v) return null;
  const screen = show('match');
  let seed = (Date.now() % 100000) + settings.played * 17;
  if (!settings.knowsRules) {
    const decks = decksFor(foeId, settings.deck);
    for (let i = 0; i < 250; i++) {
      const sample = createMatch(seed + i, decks);
      if (sample.anomaly === "spotlight" && sample.hands[0].some(c => c.id === "bogeye" || c.id === "diver")) { seed += i; break; }
    }
  }
  save({ lastSeed: seed });
  const current = match = new Match(screen, foe, seed);
  const result = await current.run();
  if (!result || match !== current) return null;
  const before = settings.dust;
  const completed = new Set(MISSIONS.filter(m => settings.missions[m.id]?.done).map(m => m.id));
  const first = settings.played === 0;
  grantDuel(result.outcome === 'win');
  const bonus = quick ? 0 : omenBonus(result);
  if (bonus) save({ dust: settings.dust + bonus });
  noteMissions(result, foeId);
  if (result.outcome === 'win') {
    unlockNext(foeId);
    sound('win');
  } else sound('lose');
  if (first) save({ tutorialDone: true, freePacks: settings.freePacks + 1 });
  const missions = MISSIONS.filter(m => settings.missions[m.id]?.done && !completed.has(m.id)).map(m => m.name);
  const action = await overlay(screens.duelResult(foe, result, settings.dust - before, quick, missions));
  return { result, action };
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
    const completion = await sit(foeId, false);
    if (nightId !== mine || !completion) return;
    if (completion.action === 'menu') return;
    played += 1;
    if (completion.result.outcome === 'win') won += 1;
  }
  save({ nights: settings.nights + 1, dawns: settings.dawns + (won === RULES.nightDuels ? 1 : 0) });
  if (won === RULES.nightDuels) markMission('night-sweep');
  show('night-end', screens.nightOver(won));
}

async function quickDuel(foeId: FoeId) {
  let completion = await sit(foeId, true);
  while (completion?.action === 'quick-rematch') completion = await sit(foeId, true);
  if (stage.querySelector('.match') || stage.querySelector('.waiting')) menu();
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
  const screen = stage.querySelector<HTMLElement>('.deck');
  if (!screen) { show('deck', screens.deck(deckFilter, deckQuery, deckDraft)); return; }
  const used = (id: CardId) => deckDraft.filter(card => card === id).length;
  const problem = deckError(deckDraft);
  let visible = 0;
  for (const button of screen.querySelectorAll<HTMLButtonElement>('[data-add]')) {
    const id = button.dataset.add as CardId, count = used(id), owned = settings.collection[id] ?? 0;
    button.hidden = (deckFilter !== 'all' && CARDS[id].rarity !== deckFilter) || !CARDS[id].name.toLowerCase().includes(deckQuery.toLowerCase());
    if (!button.hidden) visible++;
    button.disabled = deckDraft.length >= RULES.deckSize || count >= Math.min(owned, RULES.maxCopies);
    button.querySelector('.deck-count')!.textContent = `${count} in deck · ${owned} owned`;
  }
  screen.querySelector<HTMLElement>('.deck-empty')!.hidden = visible > 0;
  screen.querySelectorAll<HTMLElement>('[data-filter]').forEach(btn => btn.classList.toggle('on', btn.dataset.filter === deckFilter));
  screen.querySelector('.deck-status')!.textContent = `${deckDraft.length} of ${RULES.deckSize} cards. ${problem ?? 'Ready to play.'}`;
  screen.querySelector('.deck-list')!.innerHTML = CARD_IDS.filter(id => used(id)).map(id => `<button class="deck-row" data-remove="${id}">${stripHTML(id, settings.collection[id] ?? 0, used(id))}</button>`).join('');
  screen.querySelector<HTMLElement>('.deck-invalid')!.hidden = !problem;
  const saveButton = screen.querySelector<HTMLButtonElement>('[data-do=save-deck]')!;
  saveButton.hidden = saveButton.disabled = !!problem;
}

const ACTIONS: Record<string, () => void> = {
  play: () => void night(),
  quick: () => { cancelNightPick(); show('quick', screens.quickPick()); },
  again: () => void night(),
  'quick-rematch': () => closeOverlay?.('quick-rematch'),
  'continue-night': () => closeOverlay?.('continue-night'),
  book: () => show('book', screens.book()),
  packs: () => {
    if (settings.pendingPack && !packFlipped.length) {
      packCracks = 3;
      packFlipped = settings.pendingPack.map(() => false);
    }
    show('packs', screens.packs({ cracks: packCracks, flipped: packFlipped }));
  },
  shop: () => show('shop', screens.shop()),
  deck: () => { deckDraft = settings.deck.slice(); refreshDeck(); },
  settings: () => show('settings', screens.options()),
  menu: () => { closeOverlay?.('menu'); menu(); },
  rules: () => void overlay(screens.rules('Got it')),
  leave: () => void overlay(screens.leaving()),
  close: () => closeOverlay?.(),
  fullscreen: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => sound('closed')),
  'save-deck': () => { if (!deckError(deckDraft)) { save({ deck: deckDraft.slice() }); menu(); } },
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
  'finish-pack': () => { if (!settings.pendingPack?.every((_, i) => packFlipped[i])) return; finishPack(); packCracks = 0; packFlipped = []; show('packs', screens.packs()); },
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
    void quickDuel(seat.dataset.seat as FoeId);
    return;
  }
  const filter = hit.closest<HTMLElement>('[data-filter]');
  if (filter?.dataset.filter) { deckFilter = filter.dataset.filter as 'all' | Rarity; refreshDeck(); return; }
  const add = hit.closest<HTMLElement>('[data-add]');
  if (add?.dataset.add) {
    const id = add.dataset.add as CardId;
    const used = deckDraft.filter(card => card === id).length;
    if (deckDraft.length < RULES.deckSize && used < RULES.maxCopies && used < (settings.collection[id] ?? 0)) deckDraft.push(id);
    refreshDeck();
    return;
  }
  const remove = hit.closest<HTMLElement>('[data-remove]');
  if (remove?.dataset.remove) {
    const id = remove.dataset.remove as CardId;
    const at = deckDraft.lastIndexOf(id);
    if (at >= 0) deckDraft.splice(at, 1);
    refreshDeck();
    return;
  }
  const flip = hit.closest<HTMLElement>('[data-flip]');
  if (flip?.dataset.flip) {
    const i = Number(flip.dataset.flip);
    if (!settings.pendingPack || i < 0 || i >= settings.pendingPack.length || packFlipped[i]) return;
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
    refreshDeck();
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

menu();
