// Round-robin arena on worker threads, with Wilson intervals and a fitted Elo ladder.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSpec, specLabel } from '../../../packages/bots/src/bots.ts';
import { checkNetRules, resolveSpec } from './weights.ts';
import type { BotSpec } from '../../../packages/bots/src/bots.ts';
import { addPair, emptyPair } from './match.ts';
import type { PairResult } from './match.ts';
import { Pool, chunk } from './pool.ts';
import { mix } from '../../../packages/engine/src/rng.ts';
import type { Job } from './worker.ts';

export function wilson(p: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const z2 = z * z;
  const den = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / den;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

/** Win rate of A, draws counted as half a win. */
export function winRate(r: PairResult): number {
  return r.games ? (r.aWins + 0.5 * r.draws) / r.games : 0;
}

export interface PairingOut {
  a: string;
  b: string;
  result: PairResult;
  winRate: number;
  ci: [number, number];
  avgDiff: number;
  gamesPerSec: number;
}

/** Bradley-Terry fit (MM algorithm) with a small prior, on the Elo scale, mean 1500. */
export function fitElo(n: number, pairs: { i: number; j: number; r: PairResult }[]): number[] {
  const W = new Float64Array(n);
  const N: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const { i, j, r } of pairs) {
    const prior = 1; // one virtual draw each way keeps ratings finite
    W[i] += r.aWins + 0.5 * r.draws + prior * 0.5;
    W[j] += r.bWins + 0.5 * r.draws + prior * 0.5;
    N[i][j] += r.games + prior;
    N[j][i] += r.games + prior;
  }
  let g = new Float64Array(n).fill(1);
  for (let it = 0; it < 5000; it++) {
    const ng = new Float64Array(n);
    let maxDelta = 0;
    for (let i = 0; i < n; i++) {
      let den = 0;
      for (let j = 0; j < n; j++) if (j !== i && N[i][j]) den += N[i][j] / (g[i] + g[j]);
      ng[i] = den > 0 ? W[i] / den : g[i];
    }
    let gm = 0;
    for (let i = 0; i < n; i++) gm += Math.log(ng[i]);
    gm = Math.exp(gm / n);
    for (let i = 0; i < n; i++) {
      ng[i] /= gm;
      maxDelta = Math.max(maxDelta, Math.abs(ng[i] - g[i]));
    }
    g = ng;
    if (maxDelta < 1e-10) break;
  }
  return Array.from(g, (x) => 1500 + 400 * Math.log10(x));
}

export interface ArenaOptions {
  bots: string[];
  games: number;
  threads: number;
  rules: string;
  seed: number;
  /** Games for pairings that involve a slow bot, sharp or neural (default: same as games). */
  sharpGames?: number;
  out?: string;
  quiet?: boolean;
}

export interface ArenaOutput {
  options: ArenaOptions;
  pairings: PairingOut[];
  ranking: { bot: string; elo: number; score: number; games: number }[];
  seconds: number;
  file?: string;
}

function pct(x: number): string {
  return (100 * x).toFixed(1).padStart(5) + ' %';
}

/** Bots that take milliseconds per move: small jobs, and --sharp-games applies. */
export function isSlow(spec: BotSpec): boolean {
  return spec.name === 'sharp' || spec.name === 'neural';
}

export async function runArena(o: ArenaOptions): Promise<ArenaOutput> {
  const specs: BotSpec[] = o.bots.map((b) => resolveSpec(parseSpec(b)));
  checkNetRules(specs, o.rules);
  const labels = specs.map(specLabel);
  if (specs.length < 2) throw new Error('Il faut au moins deux bots.');
  const nDecks = Math.max(1, Math.round(o.games / 2));
  const sharpDecks = Math.max(1, Math.round((o.sharpGames ?? o.games) / 2));
  const decks = Array.from({ length: Math.max(nDecks, sharpDecks) }, (_, k) => mix(o.seed, 0xdec, k));
  const pairs: { i: number; j: number }[] = [];
  for (let i = 0; i < specs.length; i++) for (let j = i + 1; j < specs.length; j++) pairs.push({ i, j });

  const jobs: Job[] = [];
  const jobPair: number[] = [];
  for (let p = 0; p < pairs.length; p++) {
    const { i, j } = pairs[p];
    const slow = isSlow(specs[i]) || isSlow(specs[j]);
    const size = slow ? 1 : Math.max(5, Math.min(50, Math.ceil(nDecks / (o.threads * 3))));
    for (const ds of chunk(decks.slice(0, slow ? sharpDecks : nDecks), size)) {
      jobs.push({ id: jobs.length, rules: o.rules, a: specs[i], b: specs[j], decks: ds, seed: mix(o.seed, i, j) });
      jobPair.push(p);
    }
  }
  // Slow jobs first for better load balance.
  const order = jobs.slice().sort((x, y) => Number(isSlow(y.a) || isSlow(y.b)) - Number(isSlow(x.a) || isSlow(x.b)));

  const totals = pairs.map(() => emptyPair());
  const cpuMs = pairs.map(() => 0);
  const pool = new Pool(o.threads);
  const t0 = performance.now();
  let doneGames = 0;
  const allGames = pairs.reduce((a, { i, j }) => a + 2 * (isSlow(specs[i]) || isSlow(specs[j]) ? Math.min(sharpDecks, nDecks) : nDecks), 0);
  let lastPrint = 0;
  try {
    await pool.runAll(order, (r) => {
      const p = jobPair[r.id];
      addPair(totals[p], r);
      cpuMs[p] += r.ms;
      doneGames += r.games;
      const now = performance.now();
      if (!o.quiet && (now - lastPrint > 1000 || doneGames === allGames)) {
        lastPrint = now;
        const el = (now - t0) / 1000;
        const eta = doneGames ? (el * (allGames - doneGames)) / doneGames : 0;
        process.stderr.write(`\r  ${doneGames}/${allGames} parties  ${el.toFixed(0)} s écoulées  ~${eta.toFixed(0)} s restantes   `);
      }
    });
  } finally {
    await pool.close();
  }
  if (!o.quiet) process.stderr.write('\n');
  const seconds = (performance.now() - t0) / 1000;

  const pairings: PairingOut[] = pairs.map(({ i, j }, p) => {
    const r = totals[p];
    const wr = winRate(r);
    return {
      a: labels[i],
      b: labels[j],
      result: r,
      winRate: wr,
      ci: wilson(wr, r.games),
      avgDiff: r.games ? r.diff / r.games : 0,
      gamesPerSec: cpuMs[p] ? (r.games * 1000) / cpuMs[p] : 0,
    };
  });
  const elo = fitElo(specs.length, pairs.map(({ i, j }, p) => ({ i, j, r: totals[p] })));
  const ranking = labels.map((bot, i) => {
    let sc = 0, g = 0;
    pairs.forEach(({ i: a, j: b }, p) => {
      const r = totals[p];
      if (a === i) {
        sc += r.aWins + 0.5 * r.draws;
        g += r.games;
      } else if (b === i) {
        sc += r.bWins + 0.5 * r.draws;
        g += r.games;
      }
    });
    return { bot, elo: elo[i], score: g ? sc / g : 0, games: g };
  });
  ranking.sort((x, y) => y.elo - x.elo);

  const out: ArenaOutput = { options: o, pairings, ranking, seconds };
  const dir = o.out ?? 'results';
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = join(dir, `arena-${stamp}.json`);
  writeFileSync(file, JSON.stringify(out, null, 2));
  out.file = file;
  return out;
}

export function printArena(out: ArenaOutput): void {
  const w = Math.max(10, ...out.pairings.map((p) => Math.max(p.a.length, p.b.length)));
  console.log('');
  console.log(`Confrontations (règles ${out.options.rules}, donnes miroir, taux de victoire de A, nul = ½) :`);
  console.log(`${'A'.padEnd(w)}  ${'B'.padEnd(w)}  ${'parties'.padStart(7)}  ${'V A'.padStart(5)} ${'V B'.padStart(5)} ${'nuls'.padStart(5)}  ${'taux A'.padStart(7)}  ${'IC 95 %'.padStart(17)}  ${'écart pts'.padStart(9)}  ${'parties/s/cœur'.padStart(14)}`);
  for (const p of out.pairings) {
    const r = p.result;
    console.log(
      `${p.a.padEnd(w)}  ${p.b.padEnd(w)}  ${String(r.games).padStart(7)}  ${String(r.aWins).padStart(5)} ${String(r.bWins).padStart(5)} ${String(r.draws).padStart(5)}  ${pct(p.winRate)}  [${pct(p.ci[0])} – ${pct(p.ci[1])}]  ${((p.avgDiff >= 0 ? '+' : '') + p.avgDiff.toFixed(2)).padStart(9)}  ${p.gamesPerSec.toFixed(1).padStart(14)}`,
    );
  }
  // Win-rate matrix (row against column), in the Elo order.
  const order = out.ranking.map((r) => r.bot);
  if (order.length > 2) {
    const short = order.map((_, k) => `#${k + 1}`);
    console.log('');
    console.log('Matrice des taux de victoire (ligne contre colonne) :');
    console.log(`${''.padEnd(w + 4)} ${short.map((x) => x.padStart(6)).join(' ')}`);
    order.forEach((rb, ri) => {
      const cells = order.map((cb) => {
        if (cb === rb) return '     —';
        const p = out.pairings.find((x) => (x.a === rb && x.b === cb) || (x.a === cb && x.b === rb));
        if (!p) return '      ';
        const wr = p.a === rb ? p.winRate : 1 - p.winRate;
        return `${(100 * wr).toFixed(1)}`.padStart(6);
      });
      console.log(`#${String(ri + 1).padEnd(2)} ${rb.padEnd(w)} ${cells.join(' ')}`);
    });
  }
  console.log('');
  console.log('Classement (Elo ajusté sur tous les résultats, moyenne 1500) :');
  out.ranking.forEach((r, k) => {
    console.log(`${String(k + 1).padStart(2)}. ${r.bot.padEnd(w)}  Elo ${r.elo.toFixed(0).padStart(5)}   score ${pct(r.score)}  (${r.games} parties)`);
  });
  console.log('');
  console.log(`Durée : ${out.seconds.toFixed(1)} s. Résultats enregistrés dans ${out.file}`);
}
