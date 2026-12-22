// Turns the source illustrations into the files the game loads (game/public/art). Run `npm run render` first for the menu.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const src = n => join(here, 'art', n);
const out = n => join(here, '..', '..', 'game', 'public', 'art', n);

/** Magenta to transparent, taking the pink fringe off the ink line. */
async function key(file) {
  const { data, info } = await sharp(src(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [kr, kg, kb] = [data[0], data[1], data[2]];
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const magenta = Math.min(r - g, b - g + 40);
    const full = Math.min(kr - kg, kb - kg + 40);
    const purple = b > r * 1.15 ? 0.35 : 1;
    const k = Math.min(1, Math.max(0, (magenta * purple - full * 0.28) / (full * 0.5)));
    if (k <= 0) continue;
    data[i + 3] = Math.round(255 * (1 - k));
    const keep = 1 - k;
    if (keep > 0.02) [kr, kg, kb].forEach((c, j) => { data[i + j] = Math.max(0, Math.min(255, (data[i + j] - c * k) / keep)); });
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

const webp = (img, name, quality = 86) => sharp(img).webp({ quality, alphaQuality: 95 }).toFile(out(name));
const cut = async (img, left, top, width, height) => sharp(await sharp(img).extract({ left, top, width, height }).toBuffer()).toBuffer();

for (const id of ['bogeye', 'imp', 'cheddar', 'vial', 'toad', 'jelly', 'diver', 'smoke']) await webp(await sharp(src(`${id}.jpg`)).resize(600).toBuffer(), `${id}.webp`);
for (const [from, to] of [['bg-table', 'table'], ['bg-waiting', 'waiting'], ['bg-victory', 'victory'], ['bg-defeat', 'defeat']]) await webp(src(`${from}.jpg`), `${to}.webp`, 88);
await webp(join(here, '..', '01-main-menu.jpg'), 'menu.webp', 88);
await import('./cut-signs.mjs');
for (const n of [1, 2, 3, 4]) await webp(src(`tale-${n}.jpg`), `tale-${n}.webp`, 86);
// The opponents, idle and caught, keyed off their magenta and trimmed the same way for both moods.
for (const foe of ['cheddar', 'imp', 'toad', 'diver']) {
  const keyed = await Promise.all(['idle', 'caught'].map(m => key(`${foe}-${m}-magenta.jpg`)));
  const boxes = await Promise.all(keyed.map(async k => (await sharp(k).trim({ threshold: 12 }).toBuffer({ resolveWithObject: true })).info));
  const left = Math.min(...boxes.map((b, i) => -b.trimOffsetLeft)), top = Math.min(...boxes.map(b => -b.trimOffsetTop));
  const right = Math.max(...boxes.map((b, i) => -b.trimOffsetLeft + b.width)), bottom = Math.max(...boxes.map(b => -b.trimOffsetTop + b.height));
  for (const [i, m] of ['idle', 'caught'].entries()) await webp(await sharp(keyed[i]).extract({ left, top, width: right - left, height: bottom - top }).resize({ height: 620 }).toBuffer(), `${foe}-${m}.webp`);
}
for (const m of ['idle', 'caught']) await sharp(out(`mister-${m}.webp`)).toFile(out(`smoke-${m}.webp`));
await sharp(join(here, '..', '01-main-menu.jpg')).extract({ left: 660, top: 0, width: 1260, height: 662 }).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 84 }).toFile(join(here, '..', '..', 'game', 'public', 'og.jpg'));

// Smoke's hat flame is its own picture, so it can tremble.
const hole = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><path d="M684 86H764V150L752 176 716 183 696 176 684 150Z"/></svg>');
for (const mood of ['idle', 'caught']) {
  const body = await sharp(await key(`smoke-${mood}-magenta.jpg`)).composite([{ input: hole, blend: 'dest-out' }]).png().toBuffer();
  await webp(await cut(body, 296, 76, 704, 544), `mister-${mood}.webp`);
}
await webp(await cut(await key('smoke-idle-magenta.jpg'), 688, 90, 64, 96), 'hat-flame.webp');

await webp(await sharp(await key('girl-back-magenta.jpg')).trim().toBuffer(), 'girl.webp');
await webp(await sharp(await key('matchstick-magenta.jpg')).trim().toBuffer(), 'matchstick.webp');
await webp(await sharp(await key('candle-tall-magenta.jpg')).trim().toBuffer(), 'candle.webp');
await webp(await sharp(await key('saucer-magenta.jpg')).trim().toBuffer(), 'saucer.webp');
