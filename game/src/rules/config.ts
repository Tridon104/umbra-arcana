/** Initial balance. Change numbers here, not in the screens. */
export const RULES = {
  version: 1,
  columns: 5,
  candleMin: 2,
  candleMax: 4,
  candleStart: 3,
  waxStart: 11,
  lastLightWax: 2,
  starsToWin: 3,
  deckSize: 15,
  maxCopies: 3,
  handStart: 4,
  handMax: 6,
  nightDuels: 3,
  dustFinish: 2,
  dustWin: 1,
  dustMission: 3,
  packCost: 10,
  packSize: 3,
  duplicateDust: 2,
} as const;

export const ODDS = {
  open: { common: 0.65, unusual: 0.3, arcane: 0.05 },
  guaranteed: { unusual: 0.85, arcane: 0.15 },
} as const;
