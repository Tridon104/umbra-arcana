import '@fontsource/londrina-solid/300.css';
import '@fontsource/londrina-solid/400.css';
import '@fontsource/londrina-solid/900.css';
import './style.css';
import { applyVolumes, setGloom, sound, wake } from './audio.ts';
import { SMOKE, YOU, type Side } from './game.ts';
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

async function play(first: Side) {
  show('waiting', screens.waiting());
  const mine = visit;
  await Promise.all([loadArt(), pause(2200)]);
  if (visit !== mine) return;
  if (!settings.knowsRules) {
    await openRules('Deal');
    if (visit !== mine) return;
    save({ knowsRules: true });
  }
  const screen = show('match');
  const current = match = new Match(screen, () => scale, first);
  const result = await current.run();
  if (!result || match !== current) return;
  save({ played: settings.played + 1 });
  setGloom(result.winner === YOU ? 0 : 0.6);
  show('ending', screens.ending(result));
  sound(result.winner === YOU ? 'win' : 'lose');
}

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

const ACTIONS: Record<string, () => void> = {
  play: () => void play(settings.played % 2 === 0 ? YOU : SMOKE),
  again: () => void play(settings.played % 2 === 0 ? YOU : SMOKE),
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
  const action = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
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
