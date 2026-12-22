import { expect, it, vi } from 'vitest';
import { CARD_IDS } from '../src/rules/cards.ts';

it('migrates schema 3 without losing a valid legacy deck or earned pack', async () => {
  const priorDeck = ['bogeye','bogeye','imp','imp','cheddar','cheddar','vial','toad','jelly','diver','smoke','moth','crow','sleepwalker','clock'];
  const legacy = {
    schemaVersion: 3, deck: priorDeck,
    collection: Object.fromEntries(CARD_IDS.map(id => [id, priorDeck.filter(c => c === id).length])),
    dust: 17, freePack: true, wins: 3, pendingPack: ['smoke'], packsOpened: 1,
  };
  const map = new Map([['umbra-arcana', JSON.stringify(legacy)]]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value),
  });
  vi.resetModules();
  try {
    const { settings } = await import('../src/settings.ts');
    expect(settings.schemaVersion).toBe(4);
    expect(settings.freePacks).toBe(1);
    expect(settings.deck).toEqual(priorDeck);
    expect(settings.pendingPack).toEqual(['smoke']);
    expect(settings.dust).toBe(17);
    expect(settings.wins).toBe(3);
  } finally { vi.unstubAllGlobals(); }
});
