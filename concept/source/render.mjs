import { writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { SCREENS } from './screens.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..');
const v4 = join(out, 'archivio', 'v4-cartoon');

// The approved paintings stay untouched: only the regions holding words are taken from the English repaint.
async function patchWords(original, english, regions, file) {
  const { width, height } = await sharp(original).metadata();
  const shapes = regions.map(([x, y, w, h, r]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff"/>`).join('');
  const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`)).blur(3).png().toBuffer();
  const patch = await sharp(english).resize(width, height).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  await sharp(original).composite([{ input: patch }]).jpeg({ quality: 95 }).toFile(join(out, file));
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

await patchWords(join(v4, '01-menu-principale.jpg'), join(here, 'art/menu-english-signs.jpg'), [[30, 74, 284, 560, 30]], '01-main-menu.jpg');
await patchWords(join(v4, '03-partita.jpg'), join(here, 'art/match-english-button.jpg'), [[1108, 524, 130, 130, 65]], '03-match.jpg');
await keyMagenta(join(here, 'art/wrapper-magenta.jpg'), join(here, 'art/wrapper.png'));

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
