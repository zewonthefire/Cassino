// What stays on the device: settings, the game in progress, and the record per level. Keys start with
// cassino40.v2. and never touch the first version's.
import type { Preset } from '@kassino/engine';
import { LEVELS } from '@kassino/bots';
import type { Lang } from '../textes.ts';
import type { Place, Players } from './convives.ts';
import type { Saved } from './partie.ts';
import { knownTable, type TableLook } from './tables.ts';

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
  players: Players;
  /** Two people on this phone, and their names if they gave them. */
  here: boolean;
  people: [string, string];
  /** Places given to another character than the usual one, with three or four players. */
  others: Partial<Record<Place, string>>;
  /** The rules of the next game. */
  preset: Preset;
  table: TableLook;
  help: boolean;
  sound: boolean;
  /** Moves told twice as fast. */
  fast: boolean;
  /** The note that explains building has been shown. */
  buildTip: boolean;
  /** Said once each: what counts with three players, whose build a partner's is. */
  threeTip: boolean;
  teamTip: boolean;
}

/** A level this version does not have would never answer: the middle one takes its seat. */
export const knownLevel = (level: string): string => ((LEVELS as readonly string[]).includes(level) ? level : 'regular');

/** A first name: one line, twelve letters at most, no card symbol that would be drawn as a card. */
export const cleanName = (x: unknown): string => (typeof x === 'string' ? x.replace(/[♠♥♦♣@<>]/g, '').replace(/\s+/g, ' ').trimStart().slice(0, 12) : '');

export function loadSettings(): Settings {
  const browser: Lang = typeof navigator !== 'undefined' && /^fr/i.test(navigator.language) ? 'fr' : 'en';
  const s: Settings = { lang: browser, level: 'rookie', players: 2, here: false, people: ['', ''], others: {}, preset: 'khasino', table: 'grenadine', help: true, sound: true, fast: false, buildTip: false, threeTip: false, teamTip: false, ...get<Partial<Settings>>('reglages') };
  const others = Object.fromEntries(Object.entries(s.others ?? {}).map(([k, v]) => [k, knownLevel(v)]));
  const people = [0, 1].map((i) => cleanName(s.people?.[i])) as [string, string];
  return { ...s, people, here: s.here === true, level: knownLevel(s.level), players: ([2, 3, 4] as number[]).includes(s.players) ? s.players : 2, others, preset: s.preset === 'pagat' ? 'pagat' : 'khasino', table: knownTable(s.table) };
}
export const saveSettings = (s: Settings) => put('reglages', s);

/** Games saved before there were three and four players only name one level. */
type Older = Omit<Saved, 'levels' | 'players' | 'teams'> & Partial<Pick<Saved, 'levels' | 'players' | 'teams'>> & { level?: string };

export function loadGame(): Saved | null {
  const g = get<Older>('partie');
  if (!g || g.v !== 1 || !Array.isArray(g.moves) || g.deck?.length !== 40) return null;
  const teams = g.teams ?? [0, 1];
  const levels = teams.map((_, seat) => (g.people || seat === g.seat ? '' : knownLevel(g.levels?.[seat] ?? g.level ?? '')));
  return { ...g, players: g.players ?? 2, teams, levels };
}
export const saveGame = (g: Saved | null) => put('partie', g);
/** Another tab of the browser saved a game, or finished one. Returns the clean-up. */
export function onOtherTab(run: (g: Saved | null) => void): () => void {
  const listen = (e: StorageEvent) => e.key === `${KEY}partie` && run(loadGame());
  window.addEventListener('storage', listen);
  return () => window.removeEventListener('storage', listen);
}

/** Games won and played, and the most points, for each table: who sits where. A game left unfinished does not count. */
export interface Score {
  won: number;
  played: number;
  best?: number;
  /** The last game that beat the best score, to say it at its end. */
  beatenBy?: string;
}
export type Record2 = Record<string, Score>;
/** One opponent: its level. Three players: both, in any order. Four: the partner apart. */
export function recordKey(players: Players, levelAt: (p: Place) => string): string {
  if (players === 2) return `${levelAt('face')}-2`;
  const against = [levelAt('gauche'), levelAt('droite')].sort().join('+');
  return players === 3 ? `${against}-3` : `${levelAt('face')}~${against}-4`;
}
export const loadRecord = (): Record2 => get<Record2>('bilan') ?? {};
export function addResult(k: string, won: boolean, points: number, game: string | undefined): Record2 {
  const all = loadRecord();
  const old = all[k] ?? { won: 0, played: 0 };
  const beaten = old.best !== undefined && points > old.best;
  all[k] = { won: old.won + (won ? 1 : 0), played: old.played + 1, best: Math.max(old.best ?? 0, points), ...(beaten ? { beatenBy: game } : {}) };
  put('bilan', all);
  return all;
}
