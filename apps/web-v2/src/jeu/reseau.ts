// The two hardest levels need a network of about 700 KB to 1 MB, compressed. It is asked for as soon as the
// character is chosen, so that the first turn does not wait for it, and what is left to load can be shown.
import { useSyncExternalStore } from 'react';
import { masterNet, needsNet, type Level } from '@kassino/bots';
import { Rng, dealFromDeck, fullDeck, makeRules, type Preset } from '@kassino/engine';
import { askBot } from '../../../web/src/game/ai.ts';
import type { Players } from './convives.ts';

export interface Load {
  state: 'loading' | 'ready' | 'failed';
  /** 0 to 100; null when the host does not let us count. */
  pct: number | null;
}

const loads = new Map<string, Load>();
const listeners = new Set<() => void>();
const set = (file: string, load: Load) => {
  loads.set(file, load);
  for (const f of listeners) f();
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

const fileOf = (level: string, players: Players, preset: Preset) => (needsNet(level as Level) ? masterNet(players, preset)?.file : undefined);

/** Where the network of the first of these levels that needs one stands. */
export function useLoad(levels: readonly string[], players: Players, preset: Preset): Load | null {
  const file = levels.map((l) => fileOf(l, players, preset)).find((f) => f !== undefined);
  return useSyncExternalStore(subscribe, () => (file === undefined ? null : (loads.get(file) ?? null)));
}

/** Written by the build (vite.config.ts): the script that holds each network, and its size once unpacked. */
type Files = Record<string, { url: string; bytes: number }>;
let files: Promise<Files> | undefined;
const listed = () => (files ??= fetch('./reseaux.json').then((r) => (r.ok ? (r.json() as Promise<Files>) : ({} as Files))).catch((): Files => ({})));

/** Downloads the script once, counting. The worker then finds it in the browser's cache. */
async function count(file: string): Promise<void> {
  const entry = (await listed())[file];
  if (!entry) return;
  const body = (await fetch(entry.url)).body?.getReader();
  let got = 0;
  for (let part = await body?.read(); part && !part.done; part = await body?.read()) {
    got += part.value.length;
    set(file, { state: 'loading', pct: Math.min(99, Math.floor((100 * got) / entry.bytes)) });
  }
}

const running = new Map<string, Promise<void>>();

export function warmUp(level: string, players: Players, preset: Preset): void {
  const file = fileOf(level, players, preset);
  if (file === undefined || running.has(file) || loads.get(file)?.state === 'ready') return;
  set(file, { state: 'loading', pct: null });
  const down = count(file).catch(() => {});
  running.set(file, down);
  // A move on a deal nobody will see.
  void down
    .then(() => askBot(dealFromDeck(makeRules(preset), new Rng(1).shuffle(fullDeck()), players), level as Level, 1))
    .then((x) => {
      running.delete(file);
      // It did not load: another choice of the same character tries again.
      set(file, x.level === level ? { state: 'ready', pct: 100 } : { state: 'failed', pct: null });
    });
}

/** Nothing new for this long: another level plays instead. */
const STALLED = 12_000;

/** Waits for a network that is on its way, as long as it comes. */
export function arrived(level: string, players: Players, preset: Preset): Promise<void> {
  const file = fileOf(level, players, preset);
  const down = file === undefined ? undefined : running.get(file);
  if (!down) return Promise.resolve();
  return new Promise((done) => {
    let timer = setTimeout(done, STALLED);
    const off = subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(done, STALLED);
    });
    void down.then(() => {
      off();
      clearTimeout(timer);
      done();
    });
  });
}
