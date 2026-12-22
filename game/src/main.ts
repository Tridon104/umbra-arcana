import '@fontsource/londrina-solid/300.css';
import '@fontsource/londrina-solid/400.css';
import '@fontsource/londrina-solid/900.css';
import './style.css';
import { applyVolumes, setGloom, sound, wake } from './audio.ts';
import { SMOKE, YOU } from './game.ts';
import { FOES } from './foes.ts';
import { CHAPTERS, chapterFor } from './story.ts';
import { Match } from './match.ts';
import * as screens from './screens.ts';
import { save, settings } from './settings.ts';
import { element, loadArt, loadImage } from './ui.ts';

const stage = document.getElementById('stage')!;
let scale = 1;
let match: Match | null = null;
/** Goes up on every change of screen, so a slow screen knows it is no longer wanted. */
let visit = 0;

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

function menu() {
  setGloom(0.15);
  show('menu', screens.menu());
}

const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

/** Resolves when the player presses the button with this action. */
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

const LINES_BETWEEN = ['The candle is shorter at the next table.', 'Nobody here plays the same way twice. Except the Diver.', 'Keep your matches. You will want them later.', 'He is watching from the bar. He always is.'];

async function night() {
  const mine = ++nightId;
  if (settings.read < 1 && settings.nights === 0) await story(0);
  if (nightId !== mine) return;
  let losses = 0, table = 0;
  const wonTonight: string[] = [];
  while (table < FOES.length && losses < 3) {
    const foe = FOES[table];
    show('night', screens.nightMap(table, settings.stars, losses, table === 0 ? 'Five tables. Three chances. One candle, getting shorter.' : LINES_BETWEEN[table % LINES_BETWEEN.length]));
    await pressed('sit');
    if (nightId !== mine) return;
    show('waiting', screens.waiting(foe.name));
    const v = visit;
    await Promise.all([loadArt(), pause(1600)]);
    if (visit !== v) return;
    if (!settings.knowsRules) {
      await openRules('Deal');
      if (visit !== v) return;
      save({ knowsRules: true });
    }
    const screen = show('match');
    const current = match = new Match(screen, () => scale, (settings.played + table) % 2 === 0 ? YOU : SMOKE, foe);
    const result = await current.run();
    if (!result || match !== current) return;
    save({ played: settings.played + 1 });
    const won = result.winner === YOU;
    if (won) {
      wonTonight.push(foe.id);
      if (!settings.stars.includes(foe.id)) save({ stars: [...settings.stars, foe.id] });
      sound('win');
    } else { losses++; sound('lose'); }
    table++;
    if (table < FOES.length && losses < 3) {
      await overlay(screens.tableResult(foe, won, settings.stars.length, won ? foe.lines.lose[0] : foe.lines.win[0]));
      if (nightId !== mine) return;
    }
  }
  const dawn = losses < 3;
  save({ nights: settings.nights + 1, dawns: settings.dawns + (dawn ? 1 : 0) });
  setGloom(dawn ? 0 : 0.7);
  show('night-end', screens.nightOver(dawn, wonTonight.length, settings.nights));
  sound(dawn ? 'win' : 'lose');
  const chapter = chapterFor(settings.nights, settings.dawns);
  if (chapter > settings.read) {
    await pause(2600);
    if (nightId !== mine || !stage.querySelector('.night-end')) return;
    await story(chapter);
    if (nightId === mine + 0 && !match) show('night-end', screens.nightOver(dawn, wonTonight.length, settings.nights));
  }
}

let nightId = 0;

let closeOverlay: (() => void) | null = null;

function overlay(html: string) {
  return new Promise<void>(done => {
    const el = element(html);
    stage.append(el);
    el.querySelector<HTMLElement>('.sign')?.focus({ preventScroll: true });
    closeOverlay = () => { closeOverlay = null; el.remove(); done(); };
  });
}

const openRules = (button = 'Got it') => overlay(screens.rules(button));

function closed(text: string, y: number) {
  const el = stage.querySelector<HTMLElement>('.closed')!;
  el.textContent = text;
  el.style.top = `${y}px`;
  el.hidden = false;
  el.getAnimations().forEach(a => a.cancel());
  el.animate([{ opacity: 0, transform: 'translateX(-24px) rotate(-3deg)' }, { opacity: 1, transform: 'rotate(-2deg)', offset: 0.08 }, { opacity: 1, transform: 'rotate(-2deg)', offset: 0.88 }, { opacity: 0, transform: 'rotate(-2deg)' }], 2200).onfinish = () => { el.hidden = true; };
  sound('closed');
}

function found(id: string, text: string) {
  if (!settings.eggs.includes(id)) save({ eggs: [...settings.eggs, id] });
  const note = element(`<div class="egg">${text}</div>`);
  stage.append(note);
  sound('caught');
  setTimeout(() => note.remove(), 4200);
}
let hatTaps = 0;

const ACTIONS: Record<string, () => void> = {
  play: () => void night(),
  again: () => void night(),
  book: () => show('book', screens.book(settings.stars, settings.nights, settings.dawns, settings.eggs.length, settings.read)),
  packs: () => closed('No packs tonight.', 366),
  shop: () => closed('Closed. The owner is playing cards.', 690),
  deck: () => show('deck', screens.deck()),
  settings: () => show('settings', screens.options()),
  menu: () => { closeOverlay?.(); menu(); },
  rules: () => void openRules(),
  leave: () => void overlay(screens.leaving()),
  close: () => closeOverlay?.(),
  fullscreen: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => sound('closed')),
};

stage.addEventListener('click', e => {
  const hit = e.target as HTMLElement;
  if (hit.matches('.menu .painted-sign') === false && hit.closest('.menu') && !hit.closest('[data-do]')) {
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
    if (x > 1130 && x < 1330 && y > 60 && y < 300) { hatTaps++; if (hatTaps === 5) found('hat', 'The flame on his hat is not a candle. Do not tell him.'); }
    if (x > 1560 && y > 300 && y < 520) found('dome', 'The telescope still points at the empty part of the sky. She never moved it.');
  }
  if (hit.closest('.match .candle') && match) found('saucer', 'Brass. Stolen, probably. The wax is not.');
  const el = (e.target as Element).closest<HTMLElement>('[data-do]');
  const action = el?.dataset.do;
  if (action === 'chapter' && el?.dataset.chapter) { sound('click'); void story(Number(el.dataset.chapter)).then(menu); return; }
  if (!action || !ACTIONS[action]) return;
  if (action !== 'packs' && action !== 'shop') sound('click');
  ACTIONS[action]();
});

stage.addEventListener('input', e => {
  const input = e.target as HTMLInputElement;
  const key = input.dataset.set as 'music' | 'cards' | 'wind' | undefined;
  if (!key) return;
  save({ [key]: Number(input.value) });
  input.style.setProperty('--v', `${input.value}%`);
  input.nextElementSibling!.textContent = input.value;
  applyVolumes();
});
stage.addEventListener('change', e => { if ((e.target as HTMLInputElement).dataset.set === 'cards') sound('place'); });

addEventListener('keydown', e => {
  wake();
  if (e.key !== 'Escape') return;
  if (closeOverlay) closeOverlay();
  else if (match) ACTIONS.leave();
  else if (!stage.querySelector('.menu')) menu();
});
addEventListener('pointerdown', wake, { capture: true });
stage.addEventListener('dragstart', e => e.preventDefault());

await Promise.all([loadImage('menu'), document.fonts.load('900 20px "Londrina Solid"'), document.fonts.load('400 20px "Londrina Solid"')]);
menu();
void loadArt();
