import { beforeEach, describe, expect, it } from 'vitest';
import { CARDS, CARD_IDS, STARTER } from '../src/rules/cards.ts';
import { RULES } from '../src/rules/config.ts';
import { claimMission, finishPack, markMission, openPack, packOdds, testPack } from '../src/progress.ts';
import { settings } from '../src/settings.ts';

beforeEach(() => {
  Object.assign(settings, {
    dust: 200, collection: Object.fromEntries(CARD_IDS.map(id => [id, STARTER.filter(c => c === id).length])),
    deck: STARTER.slice(), missions: {}, secrets: [], freePacks: 0, pendingPack: null, pendingPackDust: 0, packsOpened: 0,
  });
});

describe('earned packs', () => {
  it('awards each free pack once and does not overwrite existing rewards', () => {
    markMission('first-win'); markMission('lights-out');
    expect(claimMission('first-win')).toBe(true);
    expect(claimMission('lights-out')).toBe(true);
    expect(claimMission('first-win')).toBe(false);
    expect(settings.freePacks).toBe(2);
    openPack(19);
    expect(settings.freePacks).toBe(1);
    expect(settings.dust).toBe(200);
    const before = structuredClone(settings);
    expect(openPack(20)).toEqual(before.pendingPack);
    expect(settings).toEqual(before);
  });
  it('draws only eligible copies, respects the guarantee and does not take currency once full', () => {
    for (let seed = 0; seed < 16; seed++) {
      const before = packOdds();
      const cards = openPack(seed);
      if (!cards) break;
      if (before.rareAvailable) expect(CARDS[cards[0]].rarity).not.toBe('common');
      for (const id of CARD_IDS) expect(settings.collection[id]).toBeLessThanOrEqual(RULES.maxCopies);
      finishPack();
    }
    expect(packOdds().remaining).toBe(0);
    const before = settings.dust;
    expect(openPack(99)).toBeNull();
    expect(settings.dust).toBe(before);
  });
  it('updates rarity odds and compensates for unavailable slots at the copy limit', () => {
    settings.collection = Object.fromEntries(CARD_IDS.map(id => [id, RULES.maxCopies]));
    settings.collection.bogeye = RULES.maxCopies - 1;
    expect(packOdds().guaranteed).toEqual({ common: 1, unusual: 0, arcane: 0 });
    expect(openPack(23)).toEqual(['bogeye']);
    expect(settings.pendingPackDust).toBe(4);
    expect(settings.dust).toBe(194);
    expect(settings.collection.bogeye).toBe(3);
  });
  it('new players have genuine discoveries to make', () => {
    expect(STARTER).toHaveLength(RULES.deckSize);
    expect(CARD_IDS.filter(id => !STARTER.includes(id))).toEqual(['smoke', 'clock']);
  });
});

it('opens unlimited test packs on a full save without disturbing a pending reward', () => {
  settings.dust = 0;
  settings.freePacks = 1;
  openPack(103);
  settings.collection = Object.fromEntries(CARD_IDS.map(id => [id, RULES.maxCopies]));
  const before = structuredClone(settings);
  const seen = new Set();
  for (let seed = 0; seed < 1000; seed++) {
    const pack = testPack(seed);
    expect(pack).toHaveLength(RULES.packSize);
    expect(CARDS[pack[0]].rarity).not.toBe('common');
    for (const id of pack) seen.add(id);
  }
  expect(seen).toEqual(new Set(CARD_IDS));
  expect(settings).toEqual(before);
});
