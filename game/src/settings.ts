export interface Settings { music: number; cards: number; wind: number; knowsRules: boolean; played: number; nights: number; dawns: number; stars: string[]; eggs: string[]; read: number }

const KEY = 'umbra-arcana';
const DEFAULTS: Settings = { music: 70, cards: 85, wind: 40, knowsRules: false, played: 0, nights: 0, dawns: 0, stars: [], eggs: [], read: 0 };

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = load();

export function save(change: Partial<Settings>) {
  Object.assign(settings, change);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch { /* private windows may refuse storage: the settings then last until the tab closes */ }
}
