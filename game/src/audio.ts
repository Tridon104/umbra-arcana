import { settings } from './settings.ts';

export type Sound =
  | 'foil' | 'common' | 'unusual' | 'arcane'
  | 'draw' | 'place' | 'down' | 'hit' | 'hurt' | 'die' | 'strike' | 'burn' | 'dark'
  | 'caught' | 'wrong' | 'click' | 'spell' | 'win' | 'lose' | 'closed';

let ctx: AudioContext | null = null;
let music: GainNode;
let cards: GainNode;
let wind: GainNode;
let room: ConvolverNode;
let tone: BiquadFilterNode;
let noise: AudioBuffer;

/** 0: the candle is tall. 1: it is out. The waltz slows, sinks and loses its bass on the way. */
let gloom = 0;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function build() {
  ctx = new AudioContext();
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14;
  master.ratio.value = 5;
  master.connect(ctx.destination);

  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

  const tail = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
  for (const c of [0, 1]) {
    const d = tail.getChannelData(c);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      low += ((Math.random() * 2 - 1) - low) * 0.28;
      d[i] = low * (1 - i / d.length) ** 3.2;
    }
  }
  room = ctx.createConvolver();
  room.buffer = tail;
  room.connect(master);

  tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 5200;
  music = ctx.createGain();
  tone.connect(music);
  music.connect(master);
  const musicRoom = ctx.createGain();
  musicRoom.gain.value = 0.75;
  music.connect(musicRoom).connect(room);

  cards = ctx.createGain();
  cards.connect(master);
  const cardsRoom = ctx.createGain();
  cardsRoom.gain.value = 0.16;
  cards.connect(cardsRoom).connect(room);

  wind = ctx.createGain();
  wind.connect(master);
  const air = ctx.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 380;
  band.Q.value = 1.3;
  const swell = ctx.createGain();
  swell.gain.value = 0.5;
  for (const [rate, depth, param] of [[0.07, 170, band.frequency], [0.11, 0.3, swell.gain]] as const) {
    const lfo = ctx.createOscillator();
    const amount = ctx.createGain();
    lfo.frequency.value = rate;
    amount.gain.value = depth;
    lfo.connect(amount).connect(param);
    lfo.start();
  }
  air.connect(band).connect(swell).connect(wind);
  air.start();
}

export function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const master = (settings.master / 100) ** 1.6;
  music.gain.setTargetAtTime((settings.music / 100) ** 1.6 * 0.6 * master, t, 0.08);
  cards.gain.setTargetAtTime((settings.cards / 100) ** 1.6 * 1.1 * master, t, 0.03);
  wind.gain.setTargetAtTime((settings.wind / 100) ** 1.6 * (0.16 + gloom * 0.22) * master, t, 0.4);
}

export function setGloom(value: number) {
  gloom = Math.min(1, Math.max(0, value));
  if (ctx) tone.frequency.setTargetAtTime(5200 - gloom * 3900, ctx.currentTime, 0.8);
  applyVolumes();
}

/** Browsers only allow sound after the first click or key. */
export function wake() {
  if (!ctx) {
    build();
    applyVolumes();
    nextBeat = ctx!.currentTime + 0.25;
    setInterval(schedule, 90);
  }
  if (ctx!.state === 'suspended' && !document.hidden) void ctx!.resume();
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) void ctx.suspend();
  else void ctx.resume();
});

/* The waltz. Each bar: root, chord, melody as [midi, beats]. */
type Bar = [number, number[], [number, number][]];
const Dm = [57, 62, 65], Gm = [58, 62, 67], Bb = [58, 62, 65], A7 = [57, 61, 67], F = [57, 60, 65], Eo = [58, 64, 67];
const WALTZ: Bar[] = [
  [38, Dm, [[69, 1], [74, 1], [77, 1]]],
  [45, Dm, [[76, 2], [74, 1]]],
  [43, Gm, [[70, 1], [74, 1], [79, 1]]],
  [38, Dm, [[77, 3]]],
  [46, Bb, [[77, 1], [82, 1], [81, 1]]],
  [43, Gm, [[79, 2], [74, 1]]],
  [45, A7, [[73, 1], [76, 1], [79, 1]]],
  [40, A7, [[81, 3]]],
  [38, Dm, [[81, 1], [77, 1], [74, 1]]],
  [41, F, [[72, 2], [69, 1]]],
  [43, Gm, [[70, 1], [74, 1], [72, 0.5], [70, 0.5]]],
  [46, Bb, [[77, 3]]],
  [40, Eo, [[76, 1], [79, 1], [82, 1]]],
  [45, A7, [[81, 1], [76, 1], [73, 1]]],
  [38, Dm, [[74, 3]]],
  [45, Dm, []],
  [46, Bb, [[86, 1.5], [82, 1.5]]],
  [41, F, [[84, 1.5], [81, 1.5]]],
  [43, Gm, [[82, 1], [79, 1], [74, 1]]],
  [38, Dm, [[77, 2], [76, 1]]],
  [46, Bb, [[74, 1.5], [70, 1.5]]],
  [43, Gm, [[79, 3]]],
  [45, A7, [[76, 1], [73, 1], [69, 1]]],
  [45, A7, []],
];

let bar = 0;
let beat = 0;
let nextBeat = 0;

function schedule() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05;
  while (nextBeat < ctx.currentTime + 0.35) {
    const length = 60 / (112 - gloom * 40);
    const [root, chord, melody] = WALTZ[bar];
    if (beat === 0) {
      pad(chord, nextBeat, length * 3.1);
      pluck(root, nextBeat, 0.34);
      let at = 0;
      melody.forEach(([note, beats], i) => {
        // Notes start going missing as the light does.
        if (gloom < 0.55 || i === 0 || Math.random() > gloom * 0.7) box(note - (gloom > 0.95 ? 12 : 0), nextBeat + at * length + Math.random() * 0.012, 0.2);
        at += beats;
      });
    } else if (gloom < 0.95) chord.slice(1).forEach(n => pluck(n, nextBeat, 0.07 * (1 - gloom * 0.6)));
    nextBeat += length;
    if (++beat === 3) { beat = 0; bar = (bar + 1) % WALTZ.length; }
  }
}

function envelope(at: number, peak: number, attack: number, decay: number, out: AudioNode) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(out);
  return g;
}

function osc(type: OscillatorType, from: number, to: number, at: number, length: number, out: AudioNode) {
  const o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + length);
  o.connect(out);
  o.start(at);
  o.stop(at + length + 0.05);
}

function box(note: number, at: number, level: number) {
  const f = hz(note) * (1 + (Math.random() - 0.5) * 0.002 * (1 + gloom * 5));
  for (const [ratio, amount, decay] of [[1, 1, 1.7], [3.01, 0.22, 0.6], [6.3, 0.09, 0.16]]) osc('sine', f * ratio, f * ratio, at, decay, envelope(at, level * amount, 0.003, decay, tone));
}

function pluck(note: number, at: number, level: number) {
  osc('triangle', hz(note), hz(note), at, 0.75, envelope(at, level, 0.008, 0.7, tone));
}

function pad(chord: number[], at: number, length: number) {
  const soft = ctx!.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 620;
  soft.connect(tone);
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(0.035 + gloom * 0.03, at + length * 0.35);
  g.gain.linearRampToValueAtTime(0, at + length);
  g.connect(soft);
  for (const n of chord) for (const cents of [-6, 7]) osc('sawtooth', hz(n) * 2 ** (cents / 1200), hz(n) * 2 ** (cents / 1200), at, length, g);
}

function hiss(at: number, level: number, attack: number, decay: number, type: BiquadFilterType, from: number, to: number, q = 0.8) {
  const s = ctx!.createBufferSource();
  s.buffer = noise;
  const f = ctx!.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  s.connect(f).connect(envelope(at, level, attack, decay, cards));
  s.start(at, Math.random() * 1.5);
  s.stop(at + attack + decay + 0.05);
}

const thump = (at: number, level: number, from: number, to: number, length: number) =>
  osc('sine', from, to, at, length, envelope(at, level, 0.004, length, cards));
const ring = (at: number, note: number, level: number, length: number) =>
  osc('triangle', hz(note), hz(note), at, length, envelope(at, level, 0.005, length, cards));

const SOUNDS: Record<Sound, (t: number) => void> = {
  foil: t => {
    hiss(t, .26, .025, .24, 'highpass', 2000, 6200);
    for (let i = 0; i < 10; i++) hiss(t + i * .019, .19, .002, .035, 'bandpass', 5500, 1500);
    thump(t + .2, .48, 180, 62, .28);
    [50, 62, 69].forEach((n, i) => ring(t + .26 + i * .08, n, .12, .72));
  },
  common: t => { thump(t, .18, 245, 100, .1); ring(t, 69, .16, .43); },
  unusual: t => [69, 76, 81].forEach((n, i) => ring(t + i * .064, n, .16, .72)),
  arcane: t => {
    thump(t, .44, 126, 46, .52);
    hiss(t, .11, .13, .68, 'bandpass', 850, 5800);
    [50, 62, 69, 74, 77, 81, 88].forEach((n, i) => ring(t + i * .059, n, .17, 1.24));
  },
  draw: t => hiss(t, 0.22, 0.03, 0.12, 'bandpass', 1800, 4200),
  place: t => { hiss(t, 0.3, 0.002, 0.07, 'lowpass', 2600, 700); thump(t, 0.5, 170, 70, 0.13); },
  down: t => { hiss(t, 0.18, 0.02, 0.16, 'bandpass', 900, 500); thump(t + 0.05, 0.35, 120, 60, 0.12); },
  hit: t => { hiss(t, 0.5, 0.002, 0.11, 'lowpass', 3400, 400); thump(t, 0.75, 210, 48, 0.2); },
  hurt: t => { hiss(t, 0.45, 0.002, 0.16, 'lowpass', 1500, 200); thump(t, 0.95, 130, 34, 0.38); },
  die: t => { hiss(t, 0.22, 0.02, 0.32, 'bandpass', 1500, 260); thump(t + 0.02, 0.3, 150, 45, 0.3); },
  strike: t => { hiss(t, 0.5, 0.012, 0.13, 'highpass', 2200, 5200); hiss(t + 0.13, 0.34, 0.03, 0.55, 'bandpass', 3200, 700); },
  burn: t => {
    hiss(t, 0.4, 0.12, 0.85, 'bandpass', 900, 420, 0.5);
    for (let i = 0; i < 12; i++) hiss(t + 0.06 + Math.random() * 0.75, 0.3, 0.001, 0.02, 'highpass', 2400, 3000);
  },
  dark: t => { hiss(t, 0.5, 0.2, 1.3, 'lowpass', 1200, 90); thump(t + 0.12, 0.85, 82, 30, 1.6); ring(t + 0.1, 50, 0.13, 2.2); ring(t + 0.1, 51, 0.1, 2.2); },
  caught: t => [62, 65, 69, 74].forEach((n, i) => ring(t + i * 0.075, n, 0.26, 0.4)),
  wrong: t => [62, 61, 58].forEach((n, i) => ring(t + i * 0.15, n - 12, 0.4, 0.42)),
  click: t => { hiss(t, 0.16, 0.001, 0.03, 'bandpass', 2300, 1500); thump(t, 0.22, 300, 160, 0.05); },
  spell: t => { hiss(t, 0.3, 0.02, 0.28, 'bandpass', 2600, 500, 3); osc('sine', 880, 190, t, 0.35, envelope(t, 0.2, 0.01, 0.34, cards)); },
  win: t => [62, 65, 69, 74, 77, 81].forEach((n, i) => ring(t + i * 0.13, n, 0.28, 1.1)),
  lose: t => [69, 65, 62, 58, 50].forEach((n, i) => ring(t + i * 0.24, n - 5, 0.3, 1.1)),
  closed: t => { thump(t, 0.5, 120, 70, 0.1); thump(t + 0.13, 0.5, 110, 65, 0.1); },
};

export function sound(name: Sound) {
  if (ctx?.state === 'running') SOUNDS[name](ctx.currentTime + 0.005);
}
