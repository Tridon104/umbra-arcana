import { CARD_IDS, CARDS, type CardId, type Rarity } from './rules/cards.ts';
import { ODDS, RULES } from './rules/config.ts';
import { rngFrom } from './rules/rng.ts';
import { save, settings, type MissionState } from './settings.ts';

export const MISSIONS = [
  { id: 'lights-out', name: 'Lights Out', text: 'Win a duel without moving the candle yourself.', reward: 'A pack' },
  { id: 'cheese', name: 'Cheese Addiction', text: 'Take a star with three Cheddar Fiends on your side.', reward: 'A notebook page' },
  { id: 'last-drop', name: 'The Last Drop', text: 'Win on the round the candle reaches zero.', reward: 'The title Last Drop' },
  { id: 'wrong-place', name: 'Wrong Place, Right Time', text: 'Take a star with a creature a rival pushed from light into shadow.', reward: 'A notebook page' },
  { id: 'watching', name: "Something's Watching", text: 'Find the quiet thing on the observatory roof.', reward: 'Hidden until found' },
  { id: 'friendly-fire', name: 'Friendly Fire', text: 'Take a star after Vial of Doom removes one of your creatures.', reward: '3 Star Dust' },
] as const;

export type MissionId = typeof MISSIONS[number]['id'];

function slot(id: string): MissionState {
  return settings.missions[id] ?? { progress: 0, done: false, claimed: false };
}

export function markMission(id: MissionId) {
  const current = slot(id);
  if (current.done) return;
  settings.missions[id] = { progress: 1, done: true, claimed: false };
  save();
}

export function claimMission(id: MissionId) {
  const current = slot(id);
  if (!current.done || current.claimed) return false;
  current.claimed = true;
  settings.missions[id] = current;
  if (id === 'friendly-fire') settings.dust += RULES.dustMission;
  if (id === 'lights-out') settings.freePack = true;
  if (id === 'watching') settings.secrets = [...new Set([...settings.secrets, 'watching'])];
  save();
  return true;
}

export function owned(id: CardId) {
  return settings.collection[id] ?? 0;
}

export function deckError(deck: CardId[] = settings.deck) {
  if (deck.length !== RULES.deckSize) return `A deck needs ${RULES.deckSize} cards.`;
  const counts = new Map<CardId, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    if (n > RULES.maxCopies) return `${CARDS[id].name} is over the copy limit.`;
    if (n > owned(id)) return `You do not own ${n} copies of ${CARDS[id].name}.`;
  }
  return null;
}

function pool(rarity: Rarity, freshOnly: boolean) {
  return CARD_IDS.filter(id => {
    if (CARDS[id].rarity !== rarity) return false;
    if (owned(id) >= RULES.maxCopies) return false;
    if (freshOnly && owned(id) > 0) return false;
    return true;
  });
}

function roll(rand: () => number, table: Record<string, number>, allowed: Rarity[]) {
  const entries = allowed.map(r => [r, table[r] ?? 0] as const).filter(([, w]) => w > 0);
  const total = entries.reduce((n, [, w]) => n + w, 0);
  if (!total) return allowed[0];
  let n = rand() * total;
  for (const [rarity, weight] of entries) {
    n -= weight;
    if (n <= 0) return rarity;
  }
  return entries[entries.length - 1][0];
}

function drawCard(rand: () => number, rarity: Rarity, freshOnly: boolean): CardId | null {
  const order: Rarity[] = [rarity, 'unusual', 'common', 'arcane'];
  for (const step of order) {
    const list = pool(step, freshOnly);
    if (list.length) return list[Math.floor(rand() * list.length)];
  }
  for (const step of order) {
    const list = pool(step, false);
    if (list.length) return list[Math.floor(rand() * list.length)];
  }
  return null;
}

/** Effective odds after copy limits, for the table shown before opening. */
export function packOdds() {
  const available = (rarity: Rarity) => pool(rarity, false).length > 0;
  const open = { ...ODDS.open };
  const guaranteed = { ...ODDS.guaranteed };
  return { open, guaranteed, available: { common: available('common'), unusual: available('unusual'), arcane: available('arcane') } };
}

export function openPack(seed: number) {
  if (settings.pendingPack) return settings.pendingPack;
  if (!settings.freePack && settings.dust < RULES.packCost) return null;
  if (settings.freePack) settings.freePack = false;
  else settings.dust -= RULES.packCost;
  const rand = rngFrom(seed);
  const cards: CardId[] = [];
  const fresh = CARD_IDS.some(id => owned(id) === 0);
  const guaranteed = roll(rand, ODDS.guaranteed, (['unusual', 'arcane'] as Rarity[]).filter(r => pool(r, false).length));
  const first = drawCard(rand, guaranteed, fresh);
  if (first) cards.push(first);
  for (let i = cards.length; i < RULES.packSize; i++) {
    const rarity = roll(rand, ODDS.open, (['common', 'unusual', 'arcane'] as Rarity[]).filter(r => pool(r, false).length));
    const card = drawCard(rand, rarity, false);
    if (card) cards.push(card);
  }
  if (!cards.length) settings.dust += RULES.duplicateDust * RULES.packSize;
  for (const id of cards) settings.collection[id] = owned(id) + 1;
  settings.pendingPack = cards;
  save();
  return cards;
}

export function finishPack() {
  settings.pendingPack = null;
  save();
}

export function grantDuel(won: boolean) {
  settings.dust += RULES.dustFinish + (won ? RULES.dustWin : 0);
  settings.played += 1;
  save();
}

export function unlockNext(foe: string) {
  const order = ['cheddar', 'imp', 'toad', 'diver', 'smoke'];
  const i = order.indexOf(foe);
  const next = order[i + 1];
  if (next && !settings.unlocked.includes(next)) settings.unlocked.push(next);
  if (!settings.stars.includes(foe)) settings.stars.push(foe);
  save();
}
