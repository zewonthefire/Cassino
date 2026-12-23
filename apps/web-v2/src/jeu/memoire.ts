// What stays on the device: settings, the game in progress, and the record per level. Keys start with
// cassino40.v2. and never touch the first version's.
import type { Lang } from '../textes.ts';
import type { Saved } from './partie.ts';

const KEY = 'cassino40.v2.';

function get<T>(name: string): T | null {
  try {
    const x = localStorage.getItem(KEY + name);
    return x ? (JSON.parse(x) as T) : null;
  } catch {
    return null;
  }
}
function put(name: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(KEY + name);
    else localStorage.setItem(KEY + name, JSON.stringify(value));
  } catch {
    /* private window or full storage: the game goes on without saving */
  }
}

export interface Settings {
  lang: Lang;
  level: string;
  help: boolean;
  sound: boolean;
  /** The sentence that explains building has been shown. */
  buildTip: boolean;
}

export function loadSettings(): Settings {
  const browser: Lang = typeof navigator !== 'undefined' && /^fr/i.test(navigator.language) ? 'fr' : 'en';
  return { lang: browser, level: 'rookie', help: true, sound: true, buildTip: false, ...get<Partial<Settings>>('reglages') };
}
export const saveSettings = (s: Settings) => put('reglages', s);

export function loadGame(): Saved | null {
  const g = get<Saved>('partie');
  return g && g.v === 1 && Array.isArray(g.moves) && g.deck?.length === 40 ? g : null;
}
export const saveGame = (g: Saved | null) => put('partie', g);

/** Games won and played, by level and number of players. A game left unfinished does not count. */
export type Record2 = Record<string, { won: number; played: number }>;
export const recordKey = (level: string, players = 2) => `${level}-${players}`;
export const loadRecord = (): Record2 => get<Record2>('bilan') ?? {};
export function addResult(level: string, won: boolean): Record2 {
  const all = loadRecord();
  const k = recordKey(level);
  const old = all[k] ?? { won: 0, played: 0 };
  all[k] = { won: old.won + (won ? 1 : 0), played: old.played + 1 };
  put('bilan', all);
  return all;
}
