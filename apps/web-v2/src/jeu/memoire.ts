// What stays on the device: settings, the game in progress, and the record per level. Keys start with
// cassino40.v2. and never touch the first version's.
import type { Preset } from '@kassino/engine';
import { LEVELS } from '@kassino/bots';
import type { Lang } from '../textes.ts';
import { usualAt, type Place, type Players } from './convives.ts';
import type { Saved } from './partie.ts';
import { knownTable, type TableLook } from './tables.ts';
import { styleConnu, type StyleNom } from '../styles/contrat.ts';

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

export type Pace = 'slow' | 'normal' | 'fast';
export const PACES: Record<Pace, number> = { slow: 1 / 1.62, normal: 1, fast: 1 / 0.64 };

export interface Settings {
  lang: Lang;
  level: string;
  players: Players;
  /** Two people on this phone, and their names if they gave them. */
  here: boolean;
  people: [string, string];
  /** The face each of them chose: a level's character, or none for a plain token. */
  heads: [string, string];
  /** Places given to another character than the usual one, with three or four players. */
  others: Partial<Record<Place, string>>;
  /** The rules of the next game. */
  preset: Preset;
  table: TableLook;
  /** How the whole game is drawn: src/styles. */
  style: StyleNom;
  help: boolean;
  sound: boolean;
  /** How fast the others' moves are told. */
  pace: Pace;
  /** The note that explains building has been shown. */
  buildTip: boolean;
  /** Said once each: what counts with three players, whose build a partner's is. */
  threeTip: boolean;
  teamTip: boolean;
  /** The yellow tabs were explained. */
  tabTip: boolean;
}

/** A level this version does not have would never answer: the middle one takes its seat. */
export const knownLevel = (level: string): string => ((LEVELS as readonly string[]).includes(level) ? level : 'regular');

/** A first name: one line, twelve letters at most, no card symbol that would be drawn as a card. */
export const cleanName = (x: unknown): string => (typeof x === 'string' ? x.replace(/[♠♥♦♣@<>]/g, '').replace(/\s+/g, ' ').trimStart().slice(0, 12) : '');

export function loadSettings(): Settings {
  // Before the three paces there was only a switch, « Jeu rapide ».
  const { fast, ...old } = get<Partial<Settings> & { fast?: boolean }>('reglages') ?? {};
  if (fast && !old.pace) old.pace = 'fast';
  const browser: Lang = typeof navigator !== 'undefined' && /^fr/i.test(navigator.language) ? 'fr' : 'en';
  const s: Settings = { lang: browser, level: 'rookie', players: 2, here: false, people: ['', ''], heads: ['', ''], others: {}, preset: 'khasino', table: 'grenadine', style: 'lampe', help: true, sound: true, pace: 'normal', buildTip: false, threeTip: false, teamTip: false, tabTip: false, ...old };
  const others = Object.fromEntries(Object.entries(s.others ?? {}).map(([k, v]) => [k, knownLevel(v)]));
  const people = [0, 1].map((i) => cleanName(s.people?.[i])) as [string, string];
  const heads = [0, 1].map((i) => ((LEVELS as readonly string[]).includes(s.heads?.[i]) ? s.heads[i] : '')) as [string, string];
  return { ...s, people, heads, here: s.here === true, level: knownLevel(s.level), players: ([2, 3, 4] as number[]).includes(s.players) ? s.players : 2, others, pace: s.pace in PACES ? s.pace : 'normal', preset: s.preset === 'pagat' ? 'pagat' : 'khasino', table: knownTable(s.table), style: styleConnu(s.style) };
}
/** Who sits at a place of the next game. */
export const levelAt = (s: Settings, p: Place): string => (s.players === 2 ? s.level : (s.others[p] ?? usualAt(s.level, p)));
export const saveSettings = (s: Settings) => put('reglages', s);

/** Games saved before there were three and four players only name one level. */
type Older = Omit<Saved, 'levels' | 'players' | 'teams'> & Partial<Pick<Saved, 'levels' | 'players' | 'teams'>> & { level?: string };

/** One game waits for each way of playing: lending the phone for a game of two never costs the one with the team. */
export type Mode = '2' | '3' | '4' | 'ici';
export const MODES: Mode[] = ['2', '3', '4', 'ici'];
export const modeOf = (g: { players?: Players; people?: unknown }): Mode => (g.people ? 'ici' : (String(g.players ?? 2) as Mode));
export const modeChosen = (s: Settings): Mode => (s.here ? 'ici' : (String(s.players) as Mode));

export function loadGame(mode: Mode): Saved | null {
  // Before, a single game was kept, whatever its mode.
  const only = get<Older>('partie');
  if (only) {
    if (!get<Older>(`partie.${modeOf(only)}`)) put(`partie.${modeOf(only)}`, only);
    put('partie', null);
  }
  const g = get<Older>(`partie.${mode}`);
  if (!g || g.v !== 1 || !Array.isArray(g.moves) || g.deck?.length !== 40) return null;
  const teams = g.teams ?? [0, 1];
  const levels = teams.map((_, seat) => (g.people || seat === g.seat ? '' : knownLevel(g.levels?.[seat] ?? g.level ?? '')));
  return { ...g, players: g.players ?? 2, teams, levels };
}
export const saveGame = (g: Saved) => put(`partie.${modeOf(g)}`, g);
/** What opened the last game dealt this way (`openerOf`), finished or not: the next one is opened by the other. */
export const loadOpener = (mode: Mode): number | null => get<number>(`ouvre.${mode}`);
export const saveOpener = (mode: Mode, opener: number) => put(`ouvre.${mode}`, opener);
/** Who comes to the next game started from the home screen, among the three people of each level: 0, 1 or 2 (guestsAt). */
export const loadTurn = (): number => [0, 1, 2].find((x) => x === get<number>('tour')) ?? 0;
export const saveTurn = (turn: number) => put('tour', turn % 3);
export const forgetGame = (mode: Mode) => put(`partie.${mode}`, null);
/** Another tab of the browser saved a game of this mode (any mode when null), or finished one. Returns the clean-up. */
export function onOtherTab(mode: Mode | null, run: (g: Saved | null) => void): () => void {
  const listen = (e: StorageEvent) => {
    const which = MODES.find((m) => e.key === `${KEY}partie.${m}`);
    if (which && (mode === null || mode === which)) run(loadGame(which));
  };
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
