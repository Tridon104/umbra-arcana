import { CARD_IDS, CARDS, type CardId, type Rarity } from './rules/cards.ts';
import { ODDS, RULES } from './rules/config.ts';
import { rngFrom } from './rules/rng.ts';
import { save, settings, type MissionState } from './settings.ts';

export const MISSIONS = [
  { id: 'first-star', name: 'First Star', text: 'Take a star in any duel.', goal: 1, reward: '2 Star Dust' },
  { id: 'first-win', name: 'The Table Remembers', text: 'Win a duel.', goal: 1, reward: 'A free pack' },
  { id: 'candle-hand', name: 'Move the Light', text: 'Move the candle yourself three times.', goal: 3, reward: '2 Star Dust' },
  { id: 'two-faces', name: 'Both Faces', text: 'Play one card in Light and one in Shadow.', goal: 2, reward: 'A notebook page' },
  { id: 'moonwalk', name: 'Night Walk', text: 'Take a star on Moonwalk.', goal: 1, reward: '2 Star Dust' },
  { id: 'spotlight', name: 'Hold the Light', text: 'Take a star on In the Spotlight.', goal: 1, reward: '2 Star Dust' },
  { id: 'center', name: 'Middle Seat', text: 'Take a star on Center Stage.', goal: 1, reward: '2 Star Dust' },
  { id: 'edges', name: 'Both Ends', text: 'Take a star on Edge Lords.', goal: 1, reward: '2 Star Dust' },
  { id: 'company', name: 'Odd Company', text: 'Take a star on Strange Company.', goal: 1, reward: '2 Star Dust' },
  { id: 'pair', name: 'Two in the Glow', text: 'Take a star on Perfect Pair.', goal: 1, reward: '2 Star Dust' },
  { id: 'lights-out', name: 'Lights Out', text: 'Win a duel without moving the candle yourself.', goal: 1, reward: 'A pack' },
  { id: 'cheese', name: 'Cheese Addiction', text: 'Take a star with three Cheddar Fiends on your side.', goal: 1, reward: 'A notebook page' },
  { id: 'last-drop', name: 'The Last Drop', text: 'Win on the round the candle reaches zero.', goal: 1, reward: 'The title Last Drop' },
  { id: 'wrong-place', name: 'Wrong Place, Right Time', text: 'Take a star with a creature a rival pushed from light into shadow.', goal: 1, reward: 'A notebook page' },
  { id: 'friendly-fire', name: 'Friendly Fire', text: 'Take a star after Vial of Doom removes one of your creatures.', goal: 1, reward: '3 Star Dust' },
  { id: 'seal-break', name: 'Uncorked', text: 'Break a seal with Vial of Doom or Crooked Clock.', goal: 1, reward: '2 Star Dust' },
  { id: 'invert', name: 'The Hat Trick', text: 'Invert the score with Mister Smoke.', goal: 1, reward: 'A notebook page' },
  { id: 'open-pack', name: 'Wax and Paper', text: 'Open a pack.', goal: 1, reward: '2 Star Dust' },
  { id: 'five-packs', name: 'Regular Customer', text: 'Open five packs.', goal: 5, reward: 'A free pack' },
  { id: 'full-shelf', name: 'Every Face', text: 'Own all twelve cards.', goal: 12, reward: '4 Star Dust' },
  { id: 'beat-cheddar', name: 'No Laughing Matter', text: 'Beat Cheddar Fiend.', goal: 1, reward: '2 Star Dust' },
  { id: 'beat-imp', name: 'Before Breakfast', text: 'Beat Ember Imp.', goal: 1, reward: '2 Star Dust' },
  { id: 'beat-toad', name: 'No Refunds', text: 'Beat Toad Hexer.', goal: 1, reward: '2 Star Dust' },
  { id: 'beat-diver', name: 'Low Tide', text: 'Beat Old Diver.', goal: 1, reward: '2 Star Dust' },
  { id: 'beat-smoke', name: 'Keep the Star', text: 'Beat Mister Smoke.', goal: 1, reward: 'A free pack' },
  { id: 'night-sweep', name: 'Three Tables', text: 'Win all three duels of a night.', goal: 1, reward: '4 Star Dust' },
  { id: 'watching', name: "Something's Watching", text: 'Find the quiet thing on the observatory roof.', goal: 1, reward: 'Hidden until found' },
  { id: 'bog-cheese', name: 'Wrong Blink', text: 'See Bog Eye sit beside Cheddar Fiend, both in shadow.', goal: 1, reward: 'A notebook page' },
  { id: 'girl-goggles', name: 'Look Up', text: 'Ask the girl on the roof what she is watching.', goal: 1, reward: 'A secret' },
  { id: 'empty-shelf', name: 'The Closed Shop', text: 'Knock on the shop counter until someone answers.', goal: 1, reward: 'A secret' },
] as const;

export type MissionId = typeof MISSIONS[number]['id'];

function slot(id: string): MissionState {
  return settings.missions[id] ?? { progress: 0, done: false, claimed: false };
}

export function missionOf(id: MissionId) {
  return MISSIONS.find(m => m.id === id)!;
}

export function bumpMission(id: MissionId, amount = 1) {
  const current = slot(id);
  if (current.done) return;
  const goal = missionOf(id).goal;
  current.progress = Math.min(goal, current.progress + amount);
  current.done = current.progress >= goal;
  settings.missions[id] = current;
  save();
}

export function markMission(id: MissionId) {
  bumpMission(id, missionOf(id).goal);
}

export function setMissionProgress(id: MissionId, progress: number) {
  const current = slot(id);
  if (current.done) return;
  const goal = missionOf(id).goal;
  current.progress = Math.min(goal, Math.max(current.progress, progress));
  current.done = current.progress >= goal;
  settings.missions[id] = current;
  save();
}

export function claimMission(id: MissionId) {
  const current = slot(id);
  if (!current.done || current.claimed) return false;
  current.claimed = true;
  settings.missions[id] = current;
  if (id === 'friendly-fire') settings.dust += RULES.dustMission;
  else if (id === 'first-win' || id === 'lights-out' || id === 'five-packs' || id === 'beat-smoke') settings.freePack = true;
  else if (id === 'full-shelf' || id === 'night-sweep') settings.dust += 4;
  else if (id === 'watching' || id === 'girl-goggles' || id === 'empty-shelf' || id === 'bog-cheese' || id === 'cheese' || id === 'wrong-place' || id === 'invert' || id === 'two-faces') {
    settings.secrets = [...new Set([...settings.secrets, id])];
  } else settings.dust += 2;
  if (id === 'watching') settings.secrets = [...new Set([...settings.secrets, 'watching'])];
  save();
  return true;
}

export function owned(id: CardId) {
  return settings.collection[id] ?? 0;
}

export function ownedKinds() {
  return CARD_IDS.filter(id => owned(id) > 0).length;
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

export interface PackPull {
  id: CardId | null;
  dust: number;
  fresh: boolean;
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
  settings.packsOpened += 1;
  bumpMission('open-pack');
  setMissionProgress('five-packs', settings.packsOpened);
  setMissionProgress('full-shelf', ownedKinds());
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
  if (won) settings.wins += 1;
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

export const OMENS = [
  { id: 'still', name: 'Still Air', text: 'A quiet night. Stars pay the usual dust.' },
  { id: 'thrift', name: 'Thrift Flame', text: 'Win without moving the candle: +2 Star Dust.' },
  { id: 'crowd', name: 'Full Roof', text: 'Take a star on Strange Company: +2 Star Dust.' },
  { id: 'edge', name: 'Wind at the Corners', text: 'Take a star on Edge Lords: +2 Star Dust.' },
  { id: 'pair', name: 'Two Flames', text: 'Take a star on Perfect Pair: +2 Star Dust.' },
] as const;

export function tonightOmen(nights: number) {
  return OMENS[nights % OMENS.length];
}
