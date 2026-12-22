import { CARD_IDS, STARTER, type CardId } from './rules/cards.ts';
import { RULES } from './rules/config.ts';

export interface MissionState { progress: number; done: boolean; claimed: boolean }

export interface Settings {
  schemaVersion: number;
  music: number;
  cards: number;
  wind: number;
  master: number;
  reducedMotion: boolean;
  skipAnim: boolean;
  readable: boolean;
  knowsRules: boolean;
  learnedTable: boolean;
  tutorialDone: boolean;
  played: number;
  nights: number;
  dawns: number;
  stars: string[];
  eggs: string[];
  read: number;
  dust: number;
  collection: Partial<Record<CardId, number>>;
  deck: CardId[];
  missions: Record<string, MissionState>;
  secrets: string[];
  unlocked: string[];
  pendingPack: CardId[] | null;
  freePacks: number;
  pendingPackDust: number;
  lastSeed: number;
  packsOpened: number;
  wins: number;
  playedFaces: string[];
}

const KEY = 'umbra-arcana';
const BACKUP = 'umbra-arcana-v1';

function starterCollection(): Partial<Record<CardId, number>> {
  const owned: Partial<Record<CardId, number>> = {};
  for (const id of CARD_IDS) owned[id] = STARTER.filter(card => card === id).length;
  return owned;
}

const DEFAULTS: Settings = {
  schemaVersion: 4,
  music: 70, cards: 85, wind: 40, master: 80,
  reducedMotion: false, skipAnim: false, readable: false,
  knowsRules: false, learnedTable: false, tutorialDone: false,
  played: 0, nights: 0, dawns: 0, stars: [], eggs: [], read: 0,
  dust: 0, collection: starterCollection(), deck: STARTER.slice(),
  missions: {}, secrets: [], unlocked: ['cheddar'],
  pendingPack: null, freePacks: 0, pendingPackDust: 0, lastSeed: 1,
  packsOpened: 0, wins: 0, playedFaces: [],
};

function migrate(raw: Record<string, unknown>): Settings {
  const next = { ...DEFAULTS, ...raw } as Settings;
  if (raw.schemaVersion !== 4) {
    next.schemaVersion = 4;
    next.packsOpened = typeof raw.packsOpened === 'number' ? raw.packsOpened : 0;
    next.wins = typeof raw.wins === 'number' ? raw.wins : 0;
    next.playedFaces = Array.isArray(raw.playedFaces) ? raw.playedFaces as string[] : [];
  }
  if (raw.schemaVersion !== 2 && raw.schemaVersion !== 3 && raw.schemaVersion !== 4) {
    next.collection = starterCollection();
    next.deck = STARTER.slice();
    next.dust = typeof raw.dust === 'number' ? raw.dust : 0;
    next.unlocked = Array.isArray(raw.stars) && raw.stars.length ? ['cheddar', 'imp', 'toad', 'diver', 'smoke'] : ['cheddar'];
    next.missions = {};
    next.secrets = Array.isArray(raw.eggs) ? raw.eggs as string[] : [];
    next.pendingPack = null;
    next.tutorialDone = false;
  }
  next.freePacks = typeof raw.freePacks === 'number' && Number.isFinite(raw.freePacks)
    ? Math.max(0, Math.floor(raw.freePacks)) : raw.freePack === true ? 1 : 0;
  next.pendingPackDust = typeof raw.pendingPackDust === 'number' && Number.isFinite(raw.pendingPackDust)
    ? Math.max(0, Math.floor(raw.pendingPackDust)) : 0;
  if (!Array.isArray(next.pendingPack)) next.pendingPack = null;
  else next.pendingPack = next.pendingPack.filter(id => CARD_IDS.includes(id));
  if (next.pendingPack?.length === 0) next.pendingPack = null;
  if (!Array.isArray(next.deck) || next.deck.length !== RULES.deckSize || next.deck.some(id => !CARD_IDS.includes(id))) next.deck = STARTER.slice();
  if (!next.collection || typeof next.collection !== 'object') next.collection = starterCollection();
  for (const id of CARD_IDS) {
    const n = next.collection[id] ?? 0;
    next.collection[id] = Number.isFinite(n) ? Math.min(RULES.maxCopies, Math.max(0, Math.floor(n))) : 0;
  }
  // Recover a playable owned deck if a historical save contains invalid cards/copies.
  const validDeck = next.deck.every(id => next.deck.filter(card => card === id).length <= (next.collection[id] ?? 0));
  if (!validDeck) {
    for (const [id, count] of Object.entries(starterCollection())) {
      const card = id as CardId;
      next.collection[card] = Math.max(next.collection[card] ?? 0, count);
    }
    next.deck = STARTER.slice();
  }
  if (!Array.isArray(next.unlocked) || !next.unlocked.length) next.unlocked = ['cheddar'];
  return next;
}

function load(): Settings {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return { ...DEFAULTS, collection: starterCollection(), deck: STARTER.slice() };
    const raw = JSON.parse(text) as Record<string, unknown>;
    if (raw.schemaVersion !== 2 && !localStorage.getItem(BACKUP)) localStorage.setItem(BACKUP, text);
    return migrate(raw);
  } catch {
    return { ...DEFAULTS, collection: starterCollection(), deck: STARTER.slice() };
  }
}

export const settings = load();

export function save(change: Partial<Settings> = {}) {
  Object.assign(settings, change);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch { /* private windows may refuse storage */ }
}

save();
