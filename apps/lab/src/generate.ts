// Training data for the value network: self-play positions in fixed-size binary shards (see encoding.ts).
// Every shard depends only on the options and its number, so a run that was killed resumes to the same files.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { outcome, parseSpec, specLabel } from '../../../packages/bots/src/bots.ts';
import type { Bot } from '../../../packages/bots/src/bots.ts';
import { encodingFor, packRecord, recordLayout } from '../../../packages/bots/src/encoding.ts';
import type { Players } from '../../../packages/bots/src/encoding.ts';
import { clone, legalMoves, makeRules } from '../../../packages/engine/src/engine.ts';
import type { Move, Rules, State } from '../../../packages/engine/src/engine.ts';
import { apply } from '../../../packages/engine/src/engine.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';
import { isSlow } from './arena.ts';
import { codeVersion, writeAtomic } from './files.ts';
import { playGame, seating } from './match.ts';
import { Pool } from './pool.ts';
import { checkNetRules, resolveSpec } from './weights.ts';
import type { Job } from './worker.ts';

/** Every position of a game is recorded, except the start and the end: 40 plies in every game, 39 with three players. */
export const recordsPerGame = (players: number): number => encodingFor(players).plies - 1;
export const RECORDS_PER_GAME = recordsPerGame(2);

export interface ShardJob {
  file: string;
  /** Number of the shard's first game: the bots change sides from one game to the next. */
  firstGame: number;
  /** Probability that a move is replaced by a random legal one. */
  eps: number;
}

/** Plays like the bot it wraps, except for a random legal move with probability eps. */
export function exploring(bot: Bot, eps: number): Bot {
  return {
    name: bot.name,
    choose(view: State, seat: number, rng: Rng): Move {
      if (rng.float() < eps) return rng.pick(legalMoves(view));
      return bot.choose(view, seat, rng);
    },
  };
}

/**
 * Play one game (one bot per seat) and pack its positions at `at`: each is seen from one seat, labelled with the
 * final result. Two players: a random seat, since the bot also asks for positions deeper in its search. Three and
 * four: the seat that has just moved, the only view the bot ever asks for (random seats waste most of the data).
 */
export function recordGame(rules: Rules, deck: number, bots: Bot[], botSeed: number, out: DataView, at: number): void {
  const players = bots.length;
  const e = encodingFor(players);
  const records = recordsPerGame(players);
  const x = new Float32Array(e.ninputs);
  const seats: number[] = [];
  const rng = new Rng(mix(botSeed, 0x5ea7));
  let last: State | undefined;
  playGame(rules, deck, bots, botSeed, (s, m) => {
    // The state before ply k + 1 is the position reached by ply k.
    if (s.ply > 0) {
      const me = players === 2 ? rng.int(2) : (s.toMove + players - 1) % players;
      e.encode(s, me, x);
      packRecord(x, 0, deck, s.ply, out, at + seats.length * e.recordBytes, e);
      seats.push(me);
    }
    if (s.ply === records) {
      last = clone(s);
      apply(last, m);
    }
  });
  if (!last?.done || seats.length !== records) throw new Error('partie de longueur inattendue');
  const end = last;
  const result = bots.map((_, seat) => outcome(end, seat));
  seats.forEach((me, i) => out.setFloat32(at + i * e.recordBytes + e.targetOffset, result[me], true));
}

export function writeShard(rules: Rules, decks: number[], bots: Bot[], seed: number, o: ShardJob, players: Players = 2): void {
  const gameBytes = recordsPerGame(players) * encodingFor(players).recordBytes;
  const bytes = new Uint8Array(decks.length * gameBytes);
  const view = new DataView(bytes.buffer);
  const [a, b] = bots.map((q) => exploring(q, o.eps));
  decks.forEach((deck, i) => {
    recordGame(rules, deck, seating(a, b, players, o.firstGame + i), mix(seed, 0xb07, o.firstGame + i), view, i * gameBytes);
  });
  writeAtomic(o.file, bytes);
}

export interface GenerateOptions {
  out: string;
  /** Default 2. */
  players?: Players;
  /** Two bots; the second holds the two other seats with three players, the other team with four. */
  bots: string[];
  games: number;
  shardGames: number;
  eps: number;
  rules: string;
  seed: number;
  threads: number;
}

export const shardName = (i: number): string => `shard-${String(i).padStart(6, '0')}.bin`;

/** What the content of the shards depends on. A run resumes only if all of it is unchanged. */
function datasetManifest(o: GenerateOptions) {
  const specs = o.bots.map((b) => resolveSpec(parseSpec(b)));
  const players = o.players ?? 2;
  const encoding = encodingFor(players);
  checkNetRules(specs, o.rules, players);
  return {
    specs,
    fixed: {
      format: 'kassino-shards-1',
      commit: codeVersion(),
      rules: o.rules,
      ruleFlags: makeRules(o.rules),
      bots: specs.map((s) => ({ spec: specLabel(s), weights: s.weights ?? null, net: s.net?.id ?? null })),
      eps: o.eps,
      seed: o.seed,
      gamesPerShard: o.shardGames,
      recordsPerGame: recordsPerGame(players),
      ...recordLayout(encoding),
    },
  };
}

export async function generate(o: GenerateOptions): Promise<void> {
  if (o.bots.length !== 2) throw new Error('generate : il faut exactement deux bots (--bots a,b)');
  if (!(o.eps >= 0 && o.eps <= 1)) throw new Error('--eps doit être entre 0 et 1');
  if (!(Number.isInteger(o.shardGames) && o.shardGames > 0 && o.games > 0)) throw new Error('--games et --shard-games doivent être positifs');
  const { specs, fixed } = datasetManifest(o);
  const shards = Math.ceil(o.games / o.shardGames);
  mkdirSync(o.out, { recursive: true });
  const path = join(o.out, 'manifest.json');
  if (existsSync(path)) {
    const { shards: had, ...old } = JSON.parse(readFileSync(path, 'utf8'));
    for (const [k, v] of Object.entries(fixed)) {
      if (JSON.stringify(old[k]) !== JSON.stringify(v)) {
        throw new Error(`${path} : « ${k} » a changé (${JSON.stringify(old[k])} → ${JSON.stringify(v)}). Prendre un autre dossier, ou revenir aux mêmes réglages.`);
      }
    }
    if (had > shards) throw new Error(`${path} : ce jeu de données a déjà ${had} fichiers, --games en demande ${shards}`);
  } else if (readdirSync(o.out).some((f) => f.startsWith('shard-'))) throw new Error(`${o.out} contient des fichiers sans manifeste`);
  writeAtomic(path, JSON.stringify({ ...fixed, shards }, null, 2) + '\n');

  const size = o.shardGames * fixed.recordsPerGame * fixed.record.bytes;
  const todo: number[] = [];
  for (let i = 0; i < shards; i++) {
    const f = join(o.out, shardName(i));
    if (!existsSync(f) || statSync(f).size !== size) todo.push(i);
  }
  const total = todo.length * o.shardGames;
  console.log(`Données : ${shards} fichiers de ${o.shardGames} parties (${((shards * size) / 1e6).toFixed(0)} Mo), ${shards - todo.length} déjà faits, ${o.threads} threads, ${fixed.players} joueurs, règles ${o.rules}, encodage v${fixed.encoding}`);
  if (!todo.length) return;
  const jobs: Job[] = todo.map((i, id) => {
    const firstGame = i * o.shardGames;
    return {
      id, kind: 'shard', players: fixed.players, rules: o.rules, a: specs[0], b: specs[1], seed: o.seed,
      decks: Array.from({ length: o.shardGames }, (_, k) => mix(o.seed, 0xda7a, firstGame + k)),
      shard: { file: join(o.out, shardName(i)), firstGame, eps: o.eps },
    };
  });
  const pool = new Pool(Math.min(o.threads, jobs.length));
  const t0 = performance.now();
  let done = 0;
  let last = t0;
  try {
    await pool.runAll(jobs, (r) => {
      done += r.games;
      const now = performance.now();
      if (now - last > 5000 || done === total) {
        last = now;
        const sec = (now - t0) / 1000;
        console.log(`  ${done}/${total} parties, ${(done / sec).toFixed(0)} parties/s, ${((done * fixed.recordsPerGame) / sec / 1000).toFixed(1)} k positions/s, reste ~${(((total - done) * sec) / done).toFixed(0)} s`);
      }
    });
  } finally {
    await pool.close();
  }
}

/** Default shard size: a shard is what a kill can lose, so keep it to seconds of work. */
export function defaultShardGames(bots: string[]): number {
  return bots.some((b) => isSlow(parseSpec(b))) ? 50 : 1000;
}

