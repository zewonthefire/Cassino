import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitElo, wilson } from '../src/arena.ts';
import { makeBot, parseSpec } from '../../../packages/bots/src/bots.ts';
import { makeRules } from '../../../packages/engine/src/engine.ts';
import { playMirrored } from '../src/match.ts';
import { runJob } from '../src/worker.ts';
import { splitBots } from '../src/cli.ts';

test('wilson interval contains p and narrows with n', () => {
  const [a, b] = wilson(0.6, 100);
  assert.ok(a < 0.6 && b > 0.6);
  const [c, d] = wilson(0.6, 10000);
  assert.ok(d - c < b - a);
});

test('elo: a stronger bot gets a higher rating', () => {
  const r = { aWins: 70, bWins: 30, draws: 0, diff: 0, aPoints: 0, bPoints: 0, games: 100 };
  const e = fitElo(2, [{ i: 0, j: 1, r }]);
  assert.ok(e[0] > e[1]);
  assert.ok(Math.abs(e[0] - e[1] - 147) < 20); // 70 % ~ +147 Elo
});

test('mirrored deal plays two games', () => {
  const r = playMirrored(makeRules('khasino'), 1, makeBot(parseSpec('casual')), makeBot(parseSpec('random')), 2);
  assert.equal(r.games, 2);
  assert.equal(r.aWins + r.bWins + r.draws, 2);
});

test('worker job aggregates results', () => {
  const r = runJob({ id: 0, rules: 'khasino', a: parseSpec('casual'), b: parseSpec('random'), decks: [1, 2, 3], seed: 4 });
  assert.equal(r.games, 6);
});

test('bot list parsing keeps options with their bot', () => {
  assert.deepEqual(splitBots('regular,regular:weights=a.json,casual'), ['regular', 'regular:weights=a.json', 'casual']);
  assert.deepEqual(splitBots('sharp:worlds=10,top=4,regular'), ['sharp:worlds=10,top=4', 'regular']);
});

test('spec parsing', () => {
  const s = parseSpec('sharp:worlds=10,top=4');
  assert.equal(s.name, 'sharp');
  assert.equal(s.opts.worlds, '10');
  assert.throws(() => parseSpec('nobody'));
});
