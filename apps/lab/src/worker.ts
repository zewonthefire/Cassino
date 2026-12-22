// Worker thread: plays batches of mirrored deals and reports aggregated results.

import { parentPort } from 'node:worker_threads';
import { makeBot } from '../../../packages/bots/src/bots.ts';
import type { Bot, BotSpec } from '../../../packages/bots/src/bots.ts';
import type { Players } from '../../../packages/bots/src/encoding.ts';
import { makeRules } from '../../../packages/engine/src/engine.ts';
import { addPair, emptyPair, playMirrored } from './match.ts';
import type { PairResult } from './match.ts';
import { mix } from '../../../packages/engine/src/rng.ts';
import { addStats, emptyStats, statsGame } from './stats.ts';
import type { Stats } from './stats.ts';
import { writeShard } from './generate.ts';
import type { ShardJob } from './generate.ts';

export interface Job {
  id: number;
  rules: string;
  a: BotSpec;
  b: BotSpec;
  /** Default 2. */
  players?: Players;
  /** Each deck seed is played once with A on each side of the table. */
  decks: number[];
  seed: number;
  /** 'stats': play each deck once (a in seat 0) and collect game statistics. 'shard': write training positions. */
  kind?: 'games' | 'stats' | 'shard';
  shard?: ShardJob;
}

export interface JobResult extends PairResult {
  id: number;
  ms: number;
  error?: string;
  stats?: Stats;
}

const cache = new Map<string, Bot>();
function bot(spec: BotSpec): Bot {
  const key = JSON.stringify([spec.name, spec.opts, spec.weights, spec.net?.id]);
  let b = cache.get(key);
  if (!b) {
    b = makeBot(spec);
    cache.set(key, b);
    if (cache.size > 64) cache.delete(cache.keys().next().value as string);
  }
  return b;
}

export function runJob(job: Job): JobResult {
  const t0 = performance.now();
  const rules = makeRules(job.rules);
  const a = bot(job.a);
  const b = bot(job.b);
  const total = emptyPair();
  if (job.kind === 'stats') {
    const st = emptyStats();
    for (const d of job.decks) {
      const one = emptyStats();
      statsGame(rules, d, [a, b], mix(job.seed, d), one);
      addStats(st, one);
    }
    total.games = st.games;
    return { ...total, id: job.id, ms: performance.now() - t0, stats: st };
  }
  if (job.kind === 'shard' && job.shard) {
    writeShard(rules, job.decks, [a, b], job.seed, job.shard, job.players);
    total.games = job.decks.length;
    return { ...total, id: job.id, ms: performance.now() - t0 };
  }
  for (const d of job.decks) addPair(total, playMirrored(rules, d, a, b, mix(job.seed, d), job.players));
  return { ...total, id: job.id, ms: performance.now() - t0 };
}

if (parentPort) {
  const port = parentPort;
  port.on('message', (job: Job) => {
    try {
      port.postMessage(runJob(job));
    } catch (e) {
      port.postMessage({ ...emptyPair(), id: job.id, ms: 0, error: String((e as Error)?.stack ?? e) });
    }
  });
}
