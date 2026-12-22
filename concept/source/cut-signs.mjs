// Cuts the five painted menu signs out of menu.webp.
// The painting stays as it is. Each sign becomes its own picture, and each hole
// becomes a patch of the wall behind it, so a sign can lift without dragging the wall.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const art = join(here, '..', '..', 'game', 'public', 'art');
const src = join(art, 'menu.webp');
const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const at = (x, y) => { const i = (y * W + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };

const body = {
  play: (r, g, b) => r > 120 && r > g + 30 && g > b,
  packs: (r, g, b) => g > r + 18 && b > r + 12 && g > 30 && b > 28 && r < 150,
  deck: (r, g, b) => r > g + 15 && b > g + 8 && r > 35 && b > 25,
  shop: (r, g, b) => r > 70 && g > 40 && r > b + 30 && g > b + 8 && b < 130,
  settings: (r, g, b) => r > 70 && g > 65 && b > 70 && Math.abs(r - b) < 28 && Math.abs(r - g) < 22 && r + g + b > 220,
};
const BOX = {
  play: [60, 470, 114, 322],
  packs: [50, 470, 328, 516],
  deck: [70, 445, 500, 678],
  shop: [78, 445, 670, 844],
  settings: [140, 415, 814, 954],
};
const PAD = 14;

const signs = {};
for (const [name, [x0, x1, y0, y1]] of Object.entries(BOX)) {
  const test = body[name];
  const raw = new Uint8Array(W * H);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (test(...at(x, y))) raw[y * W + x] = 1;
  const label = new Int32Array(W * H); let best = 0, bestN = 0, id = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (!raw[y * W + x] || label[y * W + x]) continue;
    id++; let n = 0; const st = [[x, y]]; label[y * W + x] = id;
    while (st.length) {
      const [cx, cy] = st.pop(); n++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = cx + dx, b = cy + dy;
        if (a < x0 || a >= x1 || b < y0 || b >= y1 || label[b * W + a] || !raw[b * W + a]) continue;
        label[b * W + a] = id; st.push([a, b]);
      }
    }
    if (n > bestN) { bestN = n; best = id; }
  }
  let closed = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) closed[i] = label[i] === best ? 1 : 0;
  for (let k = 0; k < 2; k++) {
    const n = Uint8Array.from(closed);
    for (let y = y0 + 1; y < y1 - 1; y++) for (let x = x0 + 1; x < x1 - 1; x++) {
      if (closed[y * W + x]) continue;
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (closed[(y + dy) * W + x + dx]) c++;
      if (c >= 5) n[y * W + x] = 1;
    }
    closed = n;
  }
  const outside = new Uint8Array(W * H); const st = [];
  const push = (x, y) => { if (x < x0 || x >= x1 || y < y0 || y >= y1 || outside[y * W + x] || closed[y * W + x]) return; outside[y * W + x] = 1; st.push([x, y]); };
  for (let x = x0; x < x1; x++) { push(x, y0); push(x, y1 - 1); }
  for (let y = y0; y < y1; y++) { push(x0, y); push(x1 - 1, y); }
  while (st.length) { const [x, y] = st.pop(); push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  const filled = Uint8Array.from(closed);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (!outside[y * W + x]) filled[y * W + x] = 1;
  let mask = filled;
  for (let k = 0; k < 5; k++) {
    const n = Uint8Array.from(mask);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (mask[y * W + x]) continue;
      if (!(mask[y * W + x - 1] || mask[y * W + x + 1] || mask[(y - 1) * W + x] || mask[(y + 1) * W + x])) continue;
      const [r, g, b] = at(x, y), sum = r + g + b;
      const blueWall = b > r + 14 && b > g + 8 && sum < 220;
      if (!blueWall && sum < 190) n[y * W + x] = 1;
    }
    mask = n;
  }
  let left = W, top = H, right = 0, bottom = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y); }
  const w = right - left + 1, h = bottom - top + 1, rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = left + x, sy = top + y, o = (y * w + x) * 4;
    const [r, g, b] = at(sx, sy);
    rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b;
    if (!mask[sy * W + sx]) { rgba[o + 3] = 0; continue; }
    let edge = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!mask[(sy + dy) * W + sx + dx]) edge++;
    rgba[o + 3] = edge >= 2 ? 150 : edge ? 220 : 255;
  }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toFile(join(art, `sign-${name}.webp`));
  signs[name] = { left, top, w, h, mask };
  console.log(name, left, top, w, h);
}

const hole = new Uint8Array(W * H);
for (const { mask } of Object.values(signs)) for (let i = 0; i < W * H; i++) if (mask[i]) hole[i] = 1;
for (let k = 0; k < 11; k++) {
  const n = Uint8Array.from(hole);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!hole[y * W + x] && (hole[y * W + x - 1] || hole[y * W + x + 1] || hole[(y - 1) * W + x] || hole[(y + 1) * W + x])) n[y * W + x] = 1;
  hole.set(n);
}
const wall = (x, y) => {
  if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || hole[y * W + x]) return false;
  const [r, g, b] = at(x, y), sum = r + g + b;
  return b > r + 6 && b + 4 >= g && sum > 50 && sum < 280;
};
const sample = (x, y) => {
  let r = 0, g = 0, b = 0, n = 0;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (!wall(x + dx, y + dy)) continue;
    const c = at(x + dx, y + dy); r += c[0]; g += c[1]; b += c[2]; n++;
  }
  return n ? [r / n, g / n, b / n] : null;
};
const find = (x, y, dir) => { for (let k = 1; k < 80; k++) { const xx = x + dir * k; if (xx < 2 || xx >= W - 2) break; if (wall(xx, y) && sample(xx, y)) return xx; } return -1; };
const bg = Buffer.from(data);
for (let y = 0; y < H; y++) {
  let x = 0;
  while (x < W) {
    if (!hole[y * W + x]) { x++; continue; }
    const x0 = x; while (x < W && hole[y * W + x]) x++;
    const x1 = x - 1;
    let L = find(x0, y, -1), R = find(x1, y, 1);
    let lc = L < 0 ? null : sample(L, y), rc = R < 0 ? null : sample(R, y);
    if (!lc && !rc) { lc = rc = [22, 20, 64]; L = x0; R = x1; }
    if (!lc) { lc = rc; L = R; }
    if (!rc) { rc = lc; R = L; }
    for (let xx = x0; xx <= x1; xx++) {
      const t = L === R ? 0 : (xx - L) / (R - L), i = y * W + xx;
      for (let c = 0; c < 3; c++) bg[i * 3 + c] = Math.round(lc[c] * (1 - t) + rc[c] * t);
    }
  }
}
for (const [name, box] of Object.entries(signs)) {
  const x0 = Math.max(0, box.left - PAD), y0 = Math.max(0, box.top - PAD);
  const w = box.w + PAD * 2, h = box.h + PAD * 2, rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x0 + x, sy = y0 + y, i = sy * W + sx, o = (y * w + x) * 4;
    rgba[o] = bg[i * 3]; rgba[o + 1] = bg[i * 3 + 1]; rgba[o + 2] = bg[i * 3 + 2];
    rgba[o + 3] = hole[i] ? 255 : 0;
  }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 88, alphaQuality: 95 }).toFile(join(art, `hole-${name}.webp`));
}
