// Two bots on mirrored deals, with statistics per deal (the games of a deal share their cards, so they are not
// independent). With three players, A plays against two B, once from each seat. With four, A and B are two teams of
// partners. Every finished deal is appended to a file, and a run that was killed resumes from it.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseSpec, specLabel } from '../../../packages/bots/src/bots.ts';
import type { Players } from '../../../packages/bots/src/encoding.ts';
import { mix } from '../../../packages/engine/src/rng.ts';
import { winRate } from './arena.ts';
import { codeVersion } from './files.ts';
import { sidesOf } from './match.ts';
import { Pool } from './pool.ts';
import { checkNetRules, resolveSpec } from './weights.ts';
import type { Job } from './worker.ts';

export interface DuelOptions {
  bots: string[];
  /** Default 2. */
  players?: Players;
  /** Deals: two games each (mirrored pair), three with three players. */
  pairs: number;
  rules: string;
  seed: number;
  threads: number;
  /** Results file (JSON lines). */
  out: string;
}

/** One deal: its number, share of its games won by A (0, ¼, ½, ¾, 1 for a mirrored pair), points of A minus B per game. */
export type PairRow = [number, number, number];

export interface PairedStats {
  pairs: number;
  winRate: number;
  ci: [number, number];
  diff: number;
  diffCi: [number, number];
}

function meanCi(xs: number[], z = 1.96): { mean: number; ci: [number, number] } {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  const half = n > 1 ? (z * sd) / Math.sqrt(n) : Infinity;
  return { mean, ci: [mean - half, mean + half] };
}

/** 95 % intervals with the deal as the unit. */
export function pairedStats(rows: PairRow[]): PairedStats {
  const w = meanCi(rows.map((r) => r[1]));
  const d = meanCi(rows.map((r) => r[2]));
  return { pairs: rows.length, winRate: w.mean, ci: [Math.max(0, w.ci[0]), Math.min(1, w.ci[1])], diff: d.mean, diffCi: d.ci };
}

/** Header, then one row per line. A line cut by a kill is dropped. */
function readRows(path: string): { header: string; rows: PairRow[] } {
  const lines = readFileSync(path, 'utf8').split('\n');
  lines.pop(); // after the last newline: empty, or a line that was being written
  const rows = lines.slice(1).map((l) => JSON.parse(l) as PairRow);
  return { header: lines[0] ?? '', rows };
}

export async function duel(o: DuelOptions): Promise<PairedStats> {
  if (o.bots.length !== 2) throw new Error('duel : il faut exactement deux bots (--bots a,b)');
  const specs = o.bots.map((b) => resolveSpec(parseSpec(b)));
  const players = o.players ?? 2;
  const games = sidesOf(players);
  checkNetRules(specs, o.rules, players);
  const header = JSON.stringify({
    format: 'kassino-duel-1', commit: codeVersion(), rules: o.rules, players, seed: o.seed,
    bots: specs.map((s) => ({ spec: specLabel(s), weights: s.weights ?? null, net: s.net?.id ?? null })),
  });
  let rows: PairRow[] = [];
  if (existsSync(o.out)) {
    const old = readRows(o.out);
    if (old.header && old.header !== header) throw new Error(`${o.out} contient un autre duel (bots, joueurs, règles, graine ou version du code). Prendre un autre fichier avec --out.`);
    rows = old.rows;
  }
  mkdirSync(dirname(o.out), { recursive: true });
  writeFileSync(o.out, [header, ...rows.map((r) => JSON.stringify(r)), ''].join('\n'));

  const done = new Set(rows.map((r) => r[0]));
  const jobs: Job[] = [];
  const index: number[] = [];
  for (let k = 0; k < o.pairs; k++) {
    if (done.has(k)) continue;
    jobs.push({ id: jobs.length, players, rules: o.rules, a: specs[0], b: specs[1], decks: [mix(o.seed, 0xdec, k)], seed: mix(o.seed, 0xd0e1) });
    index.push(k);
  }
  console.log(`Duel : ${o.bots.join(' contre ')}, ${players} joueurs, ${o.pairs} ${UNIT[games]} (${games * o.pairs} parties), ${o.pairs - jobs.length} déjà jouées, ${o.threads} threads, règles ${o.rules}, graine ${o.seed}`);
  if (jobs.length) {
    const pool = new Pool(Math.min(o.threads, jobs.length));
    const t0 = performance.now();
    let last = t0;
    let n = 0;
    try {
      await pool.runAll(jobs, (r) => {
        const row: PairRow = [index[r.id], winRate(r), r.diff / r.games];
        rows.push(row);
        appendFileSync(o.out, JSON.stringify(row) + '\n');
        n++;
        const now = performance.now();
        if (now - last > 15000 || n === jobs.length) {
          last = now;
          const sec = (now - t0) / 1000;
          console.log(`  ${rows.length}/${o.pairs} donnes, ${((games * n) / sec).toFixed(1)} parties/s, reste ~${(((jobs.length - n) * sec) / n).toFixed(0)} s`);
        }
      });
    } finally {
      await pool.close();
    }
  }
  return pairedStats(rows.filter((r) => r[0] < o.pairs));
}

/** Name of a deal by its number of games. */
const UNIT = { 2: 'paires miroir', 3: 'donnes jouées de chaque place' };

export function printDuel(bots: string[], s: PairedStats, players: Players = 2): void {
  const games = sidesOf(players);
  const p = (x: number): string => (100 * x).toFixed(1);
  const d = (x: number): string => (x >= 0 ? '+' : '') + x.toFixed(2);
  console.log(`RÉSULTAT ${bots[0]} contre ${bots[1]} : ${p(s.winRate)} % [${p(s.ci[0])} – ${p(s.ci[1])}] de victoires${players === 2 ? '' : players === 3 ? ' (part normale 33,3 %)' : ' (équipes de 2)'}, écart ${d(s.diff)} [${d(s.diffCi[0])} ; ${d(s.diffCi[1])}] points par partie (${games * s.pairs} parties, IC 95 % par ${games === 2 ? 'paire miroir' : 'donne'})`);
}
