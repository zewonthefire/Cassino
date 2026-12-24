// Evolution strategy on the regular bot's weights, by self-play on worker threads.

import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadWeights } from './weights.ts';
import type { BotSpec } from '../../../packages/bots/src/bots.ts';
import type { Players } from '../../../packages/bots/src/encoding.ts';
import { DEFAULT_ARRAY, FEATURES, NF, activeFeatures, weightsToObject } from '../../../packages/bots/src/features.ts';
import { addPair, emptyPair } from './match.ts';
import type { PairResult } from './match.ts';
import { Pool, chunk } from './pool.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';
import { winRate } from './arena.ts';
import type { Job } from './worker.ts';

export interface TrainOptions {
  name: string;
  generations: number;
  pop: number;
  games: number;
  gateGames: number;
  reportGames: number;
  threads: number;
  rules: string;
  /** Default 2. */
  players?: Players;
  seed: number;
  resume: boolean;
  from: string;
  dir: string;
  /** Initial per-weight sigma as a fraction of |w|/sqrt(n) (default 0.25). */
  sigma: number;
  /** Extra fixed opponents: weight files, or "default". */
  pool: string[];
  seedOffset?: number;
}

interface TrainState {
  version: 1;
  options: TrainOptions;
  gen: number;
  mean: number[];
  sigma: number[];
  norm: number;
  champion: number[];
  championGen: number;
  older: number[][];
  elapsed: number;
}

function vnorm(v: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  return Math.sqrt(s);
}

function regular(w: number[]): BotSpec {
  return { name: 'regular', opts: {}, weights: w };
}
const CASUAL: BotSpec = { name: 'casual', opts: {} };

function writeJson(path: string, data: unknown): void {
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(data, null, 2));
  renameSync(tmp, path);
}

/** Play A against B over the given decks on the pool, return A's aggregated result. */
async function duel(pool: Pool, rules: string, players: Players, a: BotSpec, b: BotSpec, decks: number[], seed: number, size = 10): Promise<PairResult> {
  const jobs: Job[] = chunk(decks, size).map((ds, i) => ({ id: i, rules, players, a, b, decks: ds, seed }));
  const total = emptyPair();
  for (const r of await pool.runAll(jobs)) addPair(total, r);
  return total;
}

export function fitness(r: PairResult): number {
  return winRate(r) + (0.02 * r.diff) / Math.max(1, r.games);
}

export async function train(o: TrainOptions): Promise<void> {
  const runDir = join(o.dir, o.name);
  const statePath = join(runDir, 'state.json');
  const logPath = join(runDir, 'log.csv');
  let st: TrainState;
  if (o.resume) {
    if (!existsSync(statePath)) throw new Error(`Pas de state.json dans ${runDir} : rien à reprendre.`);
    st = JSON.parse(readFileSync(statePath, 'utf8')) as TrainState;
    // Keep the original run settings except the number of generations and threads.
    st.options = { ...st.options, generations: o.generations, threads: o.threads };
    console.log(`Reprise de « ${o.name} » à la génération ${st.gen + 1}.`);
  } else {
    if (existsSync(statePath)) throw new Error(`Le run « ${o.name} » existe déjà (${runDir}). Utilise --resume ou un autre --name.`);
    mkdirSync(runDir, { recursive: true });
    const norm = vnorm(DEFAULT_ARRAY);
    let mean: number[];
    if (o.from === 'default') mean = Array.from(DEFAULT_ARRAY);
    else if (o.from === 'zero') mean = new Array(NF).fill(0);
    else mean = loadWeights(o.from);
    const s0 = ((o.sigma || 0.25) * norm) / Math.sqrt(activeFeatures(o.players ?? 2));
    st = {
      version: 1,
      options: o,
      gen: 0,
      mean,
      sigma: Array.from({ length: NF }, (_, i) => (i < activeFeatures(o.players ?? 2) ? s0 : 0)),
      norm,
      champion: mean.slice(),
      championGen: 0,
      older: [],
      elapsed: 0,
    };
    writeJson(statePath, st);
    writeFileSync(logPath, 'gen,best_fitness,mean_fitness,sigma,gate_winrate,promoted,champion_gen,wr_vs_default,wr_vs_casual,elapsed_s\n');
  }
  const opt = st.options;
  const players = opt.players ?? 2;
  const nf = activeFeatures(players);
  const floor = (Math.min(0.02, (opt.sigma || 0.25) / 5) * st.norm) / Math.sqrt(nf);
  const extra: BotSpec[] = (opt.pool ?? []).map((f) => regular(f === 'default' ? Array.from(DEFAULT_ARRAY) : loadWeights(f)));

  const pool = new Pool(opt.threads);
  let stop = false;
  const onSig = (): void => {
    if (stop) process.exit(130);
    stop = true;
    console.log('\nInterruption demandée : arrêt… (la génération en cours est abandonnée, le run reste reprenable avec --resume)');
    pool.close().then(() => process.exit(130));
  };
  process.on('SIGINT', onSig);
  process.on('SIGTERM', onSig);

  const t0 = performance.now() - st.elapsed * 1000;
  console.log(`Entraînement « ${opt.name} » : ${opt.generations} générations, population ${opt.pop}, ${opt.games} parties par candidat, ${opt.threads} threads, ${players} joueurs, règles ${opt.rules}, graine ${opt.seed}.`);
  if (extra.length) console.log(`Adversaires fixes en plus : ${opt.pool.join(', ')}`);
  console.log('gen | fitness max / moy. | sigma  | barrière (vs champion)   | vs défaut | vs casual | temps');
  try {
    while (st.gen < opt.generations && !stop) {
      const g = st.gen + 1;
      const rng = new Rng(mix(opt.seed, g, 0xe5));

      // 1. Sample antithetic candidates around the mean.
      const half = Math.max(1, Math.floor(opt.pop / 2));
      const cands: number[][] = [];
      for (let k = 0; k < half; k++) {
        const eps = Array.from({ length: NF }, (_, i) => (i < nf ? rng.normal() : 0));
        cands.push(st.mean.map((m, i) => m + st.sigma[i] * eps[i]));
        cands.push(st.mean.map((m, i) => m - st.sigma[i] * eps[i]));
      }

      // 2. Evaluate all candidates on the same fresh mirrored deals against the pool.
      const opponents: BotSpec[] = [regular(st.champion), ...st.older.slice(-2).map(regular), ...extra, CASUAL];
      const decksPerOpp = Math.max(1, Math.round(opt.games / 2 / opponents.length));
      const jobs: Job[] = [];
      const owner: number[] = [];
      opponents.forEach((opp, oi) => {
        const decks = Array.from({ length: decksPerOpp }, (_, k) => mix(opt.seed, g, oi, k));
        for (let c = 0; c < cands.length; c++) {
          for (const ds of chunk(decks, 10)) {
            jobs.push({ id: jobs.length, rules: opt.rules, players, a: regular(cands[c]), b: opp, decks: ds, seed: mix(opt.seed, g, oi) });
            owner.push(c);
          }
        }
      });
      const res = cands.map(() => emptyPair());
      for (const r of await pool.runAll(jobs)) addPair(res[owner[r.id]], r);
      if (stop) break;
      const fit = res.map(fitness);

      // 3. Move the mean toward the rank-weighted best quarter; adapt sigma from the elite spread.
      const idx = cands.map((_, i) => i).sort((a, b) => fit[b] - fit[a]);
      const mu = Math.max(2, Math.floor(cands.length / 4));
      const rw = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1));
      const rs = rw.reduce((a, b) => a + b, 0);
      const newMean = new Array(NF).fill(0);
      for (let e = 0; e < mu; e++) for (let i = 0; i < NF; i++) newMean[i] += (rw[e] / rs) * cands[idx[e]][i];
      const newSigma = st.sigma.map((s, i) => {
        if (i >= nf) return 0;
        let v = 0;
        for (let e = 0; e < mu; e++) v += (rw[e] / rs) * (cands[idx[e]][i] - st.mean[i]) ** 2;
        return Math.max(floor, 0.6 * s + 0.4 * Math.sqrt(v));
      });
      const n = vnorm(newMean);
      const mean = n > 0 ? newMean.map((x) => (x * st.norm) / n) : newMean;

      // 4. Gate: the new mean must beat the champion by more than 52 %.
      const gateDecks = Array.from({ length: Math.max(1, Math.round(opt.gateGames / 2)) }, (_, k) => mix(opt.seed, g, 0x6a7e, k));
      const gate = await duel(pool, opt.rules, players, regular(mean), regular(st.champion), gateDecks, mix(opt.seed, g, 0x6a7));
      if (stop) break;
      const gwr = winRate(gate);
      const promoted = gwr > 0.52;
      let champion = st.champion;
      let older = st.older;
      let championGen = st.championGen;
      if (promoted) {
        older = [...st.older, st.champion].slice(-2);
        champion = mean.slice();
        championGen = g;
      }

      // 5. Report: champion vs the hand-set defaults and vs casual.
      const repDecks = Array.from({ length: Math.max(1, Math.round(opt.reportGames / 2)) }, (_, k) => mix(opt.seed, g, 0x4e9, k));
      const vsDef = await duel(pool, opt.rules, players, regular(champion), regular(Array.from(DEFAULT_ARRAY)), repDecks, mix(opt.seed, g, 1));
      const vsCas = await duel(pool, opt.rules, players, regular(champion), CASUAL, repDecks, mix(opt.seed, g, 2));
      if (stop) break;

      const elapsed = (performance.now() - t0) / 1000;
      const sigmaMean = newSigma.reduce((a, b) => a + b, 0) / nf;
      const meanFit = fit.reduce((a, b) => a + b, 0) / fit.length;
      st = { ...st, gen: g, mean, sigma: newSigma, champion, championGen, older, elapsed };

      writeJson(join(runDir, `gen-${String(g).padStart(4, '0')}.json`), {
        gen: g,
        mean: weightsToObject(mean),
        sigma: weightsToObject(newSigma),
        fitness: idx.map((i) => ({ fitness: fit[i], weights: weightsToObject(cands[i]) })),
        gate: { winRate: gwr, games: gate.games, promoted },
      });
      writeJson(join(runDir, 'champion.json'), {
        name: opt.name,
        generation: championGen,
        features: FEATURES,
        weights: weightsToObject(champion),
        vsDefault: winRate(vsDef),
        vsCasual: winRate(vsCas),
      });
      writeJson(join(runDir, 'mean.json'), { name: opt.name, generation: g, players, rules: opt.rules, features: FEATURES, weights: weightsToObject(mean) });
      writeJson(statePath, st);
      appendFileSync(
        logPath,
        [g, fit[idx[0]].toFixed(4), meanFit.toFixed(4), sigmaMean.toFixed(4), gwr.toFixed(4), promoted ? 1 : 0, championGen, winRate(vsDef).toFixed(4), winRate(vsCas).toFixed(4), elapsed.toFixed(1)].join(',') + '\n',
      );
      const p = (x: number): string => (100 * x).toFixed(1).padStart(5) + ' %';
      console.log(
        `${String(g).padStart(3)} | ${fit[idx[0]].toFixed(3)} / ${meanFit.toFixed(3)}      | ${sigmaMean.toFixed(3)}  | ${p(gwr)} ${promoted ? '→ nouveau champion' : '  champion gardé  '} | ${p(winRate(vsDef))}   | ${p(winRate(vsCas))}   | ${formatTime(elapsed)}`,
      );
    }
  } finally {
    process.off('SIGINT', onSig);
    process.off('SIGTERM', onSig);
    if (!stop) await pool.close();
  }
  if (!stop) {
    console.log(`Terminé. Champion (génération ${st.championGen}) : ${join(runDir, 'champion.json')}`);
    console.log(`Pour le tester : ./kassino arena --bots regular,regular:weights=${join(runDir, 'champion.json')},casual --games 4000`);
  }
}

export function formatTime(s: number): string {
  if (s < 60) return `${s.toFixed(0)} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
