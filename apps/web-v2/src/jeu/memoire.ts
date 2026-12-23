// What stays on the device: settings, the game in progress, and the record per level. Keys start with
// cassino40.v2. and never touch the first version's.
import type { Preset } from '@kassino/engine';
import { LEVELS } from '@kassino/bots';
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
/** False once the device has refused to keep something: private window, full storage. */
let keeps = true;
export const canSave = () => keeps;

function put(name: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(KEY + name);
    else localStorage.setItem(KEY + name, JSON.stringify(value));
  } catch {
    // The game goes on without saving, and the home screen says so.
    if (value !== null) keeps = false;
  }
}

export interface Settings {
  lang: Lang;
  level: string;
  /** The rules of the next game. */
  preset: Preset;
  help: boolean;
  sound: boolean;
  /** The note that explains building has been shown. */
  buildTip: boolean;
}

/** A level this version does not have would never answer: the middle one takes its seat. */
export const knownLevel = (level: string): string => ((LEVELS as readonly string[]).includes(level) ? level : 'regular');

export function loadSettings(): Settings {
  const browser: Lang = typeof navigator !== 'undefined' && /^fr/i.test(navigator.language) ? 'fr' : 'en';
  const s: Settings = { lang: browser, level: 'rookie', preset: 'khasino', help: true, sound: true, buildTip: false, ...get<Partial<Settings>>('reglages') };
  return { ...s, level: knownLevel(s.level), preset: s.preset === 'pagat' ? 'pagat' : 'khasino' };
}
export const saveSettings = (s: Settings) => put('reglages', s);

export function loadGame(): Saved | null {
  const g = get<Saved>('partie');
  return g && g.v === 1 && Array.isArray(g.moves) && g.deck?.length === 40 ? { ...g, level: knownLevel(g.level) } : null;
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
