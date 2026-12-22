import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { SCREENS } from './screens.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..');
const v4 = join(out, 'archivio', 'v4-cartoon');
const build = join(here, 'build');
mkdirSync(build, { recursive: true });

// The approved paintings stay untouched: only the regions holding words are taken from the English repaint.
async function patchWords(original, english, regions, file) {
  const { width, height } = await sharp(original).metadata();
  const shapes = regions.map(([x, y, w, h, r]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff"/>`).join('');
  const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`)).blur(3).png().toBuffer();
  const patch = await sharp(english).resize(width, height).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  await sharp(original).composite([{ input: patch }]).png().toFile(join(build, file));
}

async function keyMagenta(src, dst) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const key = Math.min(1, Math.max(0, (r - g - 95) / 70)) * (r > b * 1.12 && r > 120 ? 1 : 0);
    data[i + 3] = Math.round(255 * (1 - key));
  }
  await sharp(data, { raw: info }).png().toFile(dst);
}

await patchWords(join(v4, '01-menu-principale.jpg'), join(here, 'art/menu-english-signs.jpg'), [[30, 74, 284, 560, 30]], 'menu.png');
await patchWords(join(v4, '03-partita.jpg'), join(here, 'art/match-english-button.jpg'), [[1108, 524, 130, 130, 65]], 'match.png');
await keyMagenta(join(here, 'art/wrapper-magenta.jpg'), join(build, 'wrapper.png'));

// Pieces of the paintings that pass in front of the cards.
async function cutOut(src, polygon, file, blur = .6) {
  const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><polygon points="${polygon.map(p => p.map(v => v.toFixed(1)).join()).join(' ')}" fill="#fff"/></svg>`)).blur(blur).png().toBuffer();
  await sharp(src).resize(1280, 720).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toFile(join(build, file));
}
const fromCrop = (points, x, y, k) => points.map(([a, b]) => [x + a / k, y + b / k]);

await cutOut(join(build, 'menu.png'), fromCrop([
  [75, 372], [105, 335], [150, 318], [215, 316], [275, 328], [325, 355], [350, 392], [385, 374], [440, 371], [495, 369], [532, 388],
  [500, 345], [480, 305], [430, 265], [385, 232], [365, 205], [378, 182], [420, 175], [470, 192], [540, 228], [590, 275], [615, 330],
  [650, 360], [720, 362], [790, 350], [808, 420], [815, 500], [800, 580], [800, 700], [600, 700], [290, 525], [272, 490], [262, 460],
  [225, 430], [170, 412], [110, 412], [80, 398]], 540, 190, 6.827), 'menu-hand.png');
await cutOut(join(build, 'match.png'), fromCrop([
  [300, 200], [400, 250], [440, 325], [480, 345], [540, 350], [600, 368], [640, 345], [660, 340], [655, 375], [620, 410], [575, 445],
  [545, 458], [590, 510], [620, 570], [635, 640], [645, 705], [600, 660], [550, 640], [570, 690], [588, 760], [575, 850], [530, 920],
  [525, 900], [545, 860], [460, 800], [300, 800]], 650, 430, 14), 'match-hair.png');
await cutOut(join(here, 'art/bg-table.jpg'), [[321, 617], [446, 582], [576, 572], [716, 574], [850, 588], [1000, 622], [985, 725], [346, 725]], 'under-hand.png', 1.5);

// The laser is whatever differs between the painting and its version without laser, along the beam.
{
  const raw = src => sharp(src).resize(1280, 720).removeAlpha().raw().toBuffer();
  const [lit, unlit] = await Promise.all([raw(join(build, 'match.png')), raw(join(here, 'art/match-no-laser.jpg'))]);
  const px = Buffer.alloc(1280 * 720 * 4);
  const [hx, hy] = [504, 256], slope = .396;
  for (let y = 170; y < 460; y++) for (let x = 440; x < 980; x++) {
    const i = (y * 1280 + x), a = i * 3, b = i * 4;
    const beam = x > hx ? 1 - Math.max(0, Math.abs(y - hy - (x - hx) * slope) - 7) / 5 : 0;
    const burst = 1 - Math.max(0, Math.hypot(x - hx, y - hy) - 55) / 20;
    const near = Math.min(1, Math.max(0, beam, burst));
    if (!near) continue;
    // Recover colour and opacity of the light, so the old card underneath does not come along.
    const ratio = [0, 1, 2].map(c => (lit[a + c] - unlit[a + c]) / (256 - unlit[a + c]));
    if (ratio[0] < .12) continue;
    const alpha = Math.min(1, Math.max(...ratio));
    for (let c = 0; c < 3; c++) px[b + c] = Math.max(0, Math.min(255, unlit[a + c] + (lit[a + c] - unlit[a + c]) / alpha));
    const oldCheese = px[b + 1] - px[b + 2] > 45 || (x < hx - 28 && y < hy - 12);
    if (oldCheese) continue;
    px[b + 3] = Math.round(255 * near * (alpha - .12) / .88);
  }
  await sharp(px, { raw: { width: 1280, height: 720, channels: 4 } }).png().toFile(join(build, 'match-laser.png'));
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const tmp = join(here, '.page.html');
for (const [name, html] of Object.entries(SCREENS)) {
  writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="style.css">
    <svg class="defs"><filter id="rough" x="-5%" y="-5%" width="110%" height="112%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter><filter id="rough-fine" x="-5%" y="-5%" width="112%" height="112%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="9"/><feDisplacementMap in="SourceGraphic" scale="3"/></filter></svg>${html}`);
  await page.goto(pathToFileURL(tmp).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 93 });
  console.log(name);
}
rmSync(tmp);
await browser.close();
