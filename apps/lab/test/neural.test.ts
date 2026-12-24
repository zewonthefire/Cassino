// Neural bot: encoding, parity with PyTorch, data files, resume, and no look at hidden cards.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLASS, RANK, SPADE, parseCards } from '../../../packages/engine/src/cards.ts';
import { apply, clone, determinize, legalMoves, makeRules, newGame, unseenCards } from '../../../packages/engine/src/engine.ts';
import type { State } from '../../../packages/engine/src/engine.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';
import { makeBot, outcome, parseSpec } from '../../../packages/bots/src/bots.ts';
import type { Bot, NeuralBot } from '../../../packages/bots/src/bots.ts';
import { BEST_WEIGHTS, LEVELS, MASTER_NETS, RULES_SINCE_TRAINING, levelFor, levelsFor, masterSpec } from '../../../packages/bots/src/index.ts';
import {
  DECK_OFFSET, LOCATIONS, NBITS, NINPUTS, PLY_OFFSET, RECORD_BYTES, SCALARS, TARGET_OFFSET, encode, packRecord, unpackInputs,
} from '../../../packages/bots/src/encoding.ts';
import { NetEvaluator, parseNet, weightCount } from '../../../packages/bots/src/net.ts';
import type { Net, NetManifest } from '../../../packages/bots/src/net.ts';
import { duel, pairedStats } from '../src/duel.ts';
import { RECORDS_PER_GAME, generate, recordGame, shardName } from '../src/generate.ts';
import { checkGap, checkNetRules, loadNet, resolveSpec } from '../src/weights.ts';
import { position } from './helpers.ts';

const FIXTURE = new URL('./fixtures/tiny-net.json', import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Required<NetManifest>;
const rules = makeRules('khasino');

function tempDir(t: { after(fn: () => void): void }): string {
  const d = mkdtempSync(join(tmpdir(), 'kassino-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
}

function neural(opts: string = ''): Bot {
  return makeBot(resolveSpec(parseSpec(`neural:net=${FIXTURE},weights=best${opts}`)));
}

// ---------------------------------------------------------------- encoding

test('encoding: every input of a hand-made position', () => {
  const s = position({
    hand: 'AS 7H 8C', oppHand: '2S 6D 10D', loose: '3H 4C', myPile: '9S 5D', oppPile: '2H AC 5S',
    builds: [{ value: 8, owner: 0, cards: '5H 3S 8D', sets: 2 }, { value: 6, owner: 1, cards: '4H 2D' }], deal: 2,
  });
  s.lastCapturer = 1;
  const x = new Float32Array(NINPUTS);
  encode(s, 0, x);
  const want = new Set<number>();
  const at = (loc: (typeof LOCATIONS)[number], cards: string): void => {
    for (const c of parseCards(cards)) want.add(LOCATIONS.indexOf(loc) * 40 + c);
  };
  at('my_hand', 'AS 7H 8C');
  at('opp_hand', '2S 6D 10D');
  at('loose', '3H 4C');
  at('my_build', '5H 3S 8D');
  at('opp_build', '4H 2D');
  at('my_pile', '9S 5D');
  at('opp_pile', '2H AC 5S');
  // Tops, by class: plain 5, 5 of spades; under them 9 of spades, plain ace.
  want.add(320 + 5 - 1).add(320 + 21 + 15 - 1).add(320 + 42 + 19 - 1).add(320 + 63 + 1 - 1);
  want.add(404 + 8 - 1).add(414 + 6 - 1); // build values
  want.add(424); // my build is locked, theirs is not
  want.add(426).add(427).add(429); // second deal, my turn, last capture by the opponent
  assert.equal(NBITS, 430);
  const got = [...x.slice(0, NBITS).keys()].filter((i) => x[i] !== 0);
  assert.deepEqual(got, [...want].sort((a, b) => a - b));
  const scalars = SCALARS.map((q, k) => Math.round(x[NBITS + k] * q.scale));
  assert.deepEqual(scalars, [2, 1, 0, 1, 2, 3, 1, 1, 3, 3]);
});

test('encoding: the two seats see the same position with sides swapped', () => {
  const rng = new Rng(5);
  const a = new Float32Array(NINPUTS), b = new Float32Array(NINPUTS);
  const s = newGame(rules, rng);
  while (!s.done) {
    encode(s, 0, a);
    encode(s, 1, b);
    for (const [p, q] of [[0, 1], [3, 4], [5, 6]]) for (let c = 0; c < 40; c++) assert.equal(a[p * 40 + c], b[q * 40 + c]);
    for (const loc of [2, 7]) for (let c = 0; c < 40; c++) assert.equal(a[loc * 40 + c], b[loc * 40 + c]);
    // Every card is somewhere, once.
    for (let c = 0; c < 40; c++) assert.equal(LOCATIONS.reduce((n, _, l) => n + a[l * 40 + c], 0), 1);
    assert.equal(a[427] + b[427], 1);
    const ms = legalMoves(s);
    apply(s, ms[rng.int(ms.length)]);
  }
});

test('encoding: records unpack to the inputs they were made from', () => {
  const rng = new Rng(8);
  const x = new Float32Array(NINPUTS), y = new Float32Array(NINPUTS);
  const view = new DataView(new ArrayBuffer(3 * RECORD_BYTES));
  const s = newGame(rules, rng);
  while (!s.done) {
    encode(s, s.ply % 2, x);
    packRecord(x, -1.25, 0xfedcba98, s.ply, view, RECORD_BYTES);
    unpackInputs(view, RECORD_BYTES, y);
    assert.deepEqual(y, x);
    assert.equal(view.getFloat32(RECORD_BYTES + TARGET_OFFSET, true), -1.25);
    assert.equal(view.getUint32(RECORD_BYTES + DECK_OFFSET, true), 0xfedcba98);
    assert.equal(view.getUint8(RECORD_BYTES + PLY_OFFSET), s.ply);
    const ms = legalMoves(s);
    apply(s, ms[rng.int(ms.length)]);
  }
  for (let i = 0; i < RECORD_BYTES; i++) assert.equal(view.getUint8(i) + view.getUint8(2 * RECORD_BYTES + i), 0);
});

test('encoding: refuses three and four players', () => {
  assert.throws(() => encode(newGame(rules, new Rng(1), 4), 0, new Float32Array(NINPUTS)));
});

// ---------------------------------------------------------------- network

test('the forward pass gives the outputs PyTorch computed', () => {
  const net = loadNet(FIXTURE);
  const records = Buffer.from(manifest.check.records, 'base64');
  assert.ok(manifest.check.outputs.length >= 30);
  assert.ok(new Set(manifest.check.outputs).size >= 30, 'the reference outputs differ from each other');
  assert.ok(checkGap(net, records, manifest.check.outputs) < 1e-6);
  assert.ok(checkGap(net, records, manifest.check.outputs.map((v) => v + 0.01)) > 0.009);
});

test('forward pass by hand on a two-layer network', () => {
  // 2 inputs -> 2 units -> 1. Rows of the matrix are inputs.
  const net: Net = { id: 't', players: 2, rules: 'khasino', ruleFlags: {}, sizes: [2, 2, 1], weights: Float32Array.from([1, -1, 2, 3, 0.5, 0, 4, -2, 1]) };
  // x = (1, 1): hidden = (1+2+0.5, -1+3+0) = (3.5, 2) -> 14 - 4 + 1 = 11
  assert.equal(new NetEvaluator(net).forward([1, 1]), 11);
  // x = (1, 0): hidden = (1.5, -1 -> 0) -> 6 + 1 = 7
  assert.equal(new NetEvaluator(net).forward([1, 0]), 7);
});

test('a network that does not fit the code is refused', () => {
  const bytes = new Uint8Array(weightCount(manifest.sizes) * 4);
  assert.throws(() => parseNet({ ...manifest, encoding: 999 }, bytes));
  assert.throws(() => parseNet({ ...manifest, sizes: [10, 4, 1] }, bytes));
  assert.throws(() => parseNet(manifest, bytes.slice(4)));
  assert.throws(() => makeBot(parseSpec('neural')));
  const spec = resolveSpec(parseSpec(`neural:net=${FIXTURE}`));
  const net = spec.net!;
  const trainedOn = (flags: object) => [{ ...spec, net: { ...net, ruleFlags: { ...flags } } }];
  checkNetRules(trainedOn(rules), 'khasino');
  assert.throws(() => checkNetRules(trainedOn(rules), 'pagat'));
  // Same name, but one rule has changed since the training.
  assert.throws(() => checkNetRules(trainedOn({ ...rules, takeoverExtras: !rules.takeoverExtras }), 'khasino'), /takeoverExtras/);
  // Trained before an option existed: accepted only while that option is in RULES_SINCE_TRAINING.
  const { takeoverStealNeedsJoin, ...before } = rules;
  assert.equal(takeoverStealNeedsJoin, true);
  if (RULES_SINCE_TRAINING.includes('takeoverStealNeedsJoin')) checkNetRules(trainedOn(before), 'khasino');
  else assert.throws(() => checkNetRules(trainedOn(before), 'khasino'), /takeoverStealNeedsJoin/);
  assert.throws(() => checkNetRules(trainedOn({ ...before, takeoverStealNeedsJoin: false }), 'khasino'), /takeoverStealNeedsJoin/);
});

test('the neural bot is the Master level and its experimental version, offered only where it has a network', () => {
  assert.deepEqual(LEVELS, ['rookie', 'casual', 'regular', 'sharp', 'master', 'deep']);
  for (const players of [2, 3, 4]) for (const preset of ['khasino', 'pagat']) {
    const has = MASTER_NETS.some((n) => n.players === players && n.preset === preset);
    assert.deepEqual(levelsFor(players, preset), has ? LEVELS : LEVELS.slice(0, 4));
    for (const l of ['master', 'deep'] as const) assert.equal(levelFor(l, players, preset), has ? l : 'sharp');
    for (const l of LEVELS.slice(0, 4)) assert.equal(levelFor(l, players, preset), l);
  }
  assert.equal(levelFor('master', 5, 'khasino'), 'sharp');
});

test('each network of the game is the lab copy, and fits its players and the rules of today', () => {
  assert.equal(new Set(MASTER_NETS.map((n) => `${n.players} ${n.preset}`)).size, MASTER_NETS.length, 'one network per game');
  const path = (dir: string, file: string): string => new URL(`../../../${dir}/weights/neural-${file}`, import.meta.url).pathname;
  for (const entry of MASTER_NETS) {
    for (const ext of ['.json', '.bin']) assert.deepEqual(readFileSync(path('packages/bots', entry.file) + ext), readFileSync(path('apps/lab', entry.file) + ext), entry.file + ext);
    // loadNet checks the hash and the outputs PyTorch computed.
    const net = loadNet(path('packages/bots', entry.file) + '.json');
    const spec = masterSpec(entry, net, BEST_WEIGHTS);
    checkNetRules([spec], entry.preset, entry.players);
    const bot = makeBot(spec) as NeuralBot;
    assert.deepEqual([bot.o.worlds, bot.o.top], [entry.worlds, entry.top]);
    const s = newGame(makeRules(entry.preset), new Rng(1), entry.players);
    const ahead = makeBot(masterSpec(entry, net, BEST_WEIGHTS, true)) as NeuralBot;
    assert.ok(ahead.o.look >= entry.players && ahead.net.net.id === net.id);
    for (const b of [bot, ahead]) {
      const m = b.choose(determinize(s, 0, new Rng(2)), 0, new Rng(3));
      assert.ok(legalMoves(s).some((k) => JSON.stringify(k) === JSON.stringify(m)));
    }
  }
});

// ---------------------------------------------------------------- bot

/** Another state the seat cannot tell from this one: hidden cards re-dealt, everything visible unchanged. */
function sameToSeat(s: State, seat: number, rng: Rng): State {
  const d = determinize(s, seat, rng);
  assert.deepEqual({ ...d, hands: d.hands[seat], stock: 0 }, { ...s, hands: s.hands[seat], stock: 0 });
  assert.deepEqual(unseenCards(d, seat), unseenCards(s, seat));
  return d;
}

for (const [name, opts] of [['', ',worlds=6'], [', looking ahead', ',worlds=3,look=4'], [', kept tree', ',worlds=2,tree=60']]) test(`no leak: the real hidden cards do not change the move${name}`, () => {
  const bot = neural(opts);
  const rng = new Rng(77);
  const x = new Float32Array(NINPUTS), y = new Float32Array(NINPUTS);
  let changed = 0;
  let decisions = 0;
  for (let g = 0; g < 6; g++) {
    const s = newGame(rules, new Rng(mix(3, g)));
    while (!s.done) {
      const seat = s.toMove;
      const seed = rng.next();
      const real = bot.choose(determinize(s, seat, new Rng(seed)), seat, new Rng(seed + 1));
      for (let k = 0; k < 3; k++) {
        const other = sameToSeat(s, seat, rng);
        // As in a game: the bot gets a re-dealt view.
        assert.deepEqual(bot.choose(determinize(other, seat, new Rng(seed)), seat, new Rng(seed + 1)), real);
        if (s.stock.length > 0) {
          // Harder: handed the raw state, the bot still must not use the cards it should not see.
          encode(s, seat, x);
          encode(other, seat, y);
          if (x.some((v, i) => v !== y[i])) changed++;
          assert.deepEqual(bot.choose(other, seat, new Rng(seed + 1)), bot.choose(s, seat, new Rng(seed + 1)));
        }
      }
      decisions++;
      const ms = legalMoves(s);
      apply(s, rng.float() < 0.3 ? rng.pick(ms) : real);
    }
  }
  assert.equal(decisions, 240);
  assert.ok(changed > 250, `the hidden cards really differed (${changed})`);
});

test('the kept search tree: optimal when it reaches the end of the game, and never over its budget', () => {
  let checked = 0;
  for (let g = 0; g < 60; g++) {
    const rng = new Rng(mix(9, g));
    const s = newGame(rules, rng);
    while (s.stock.length > 0 || s.hands[0].length + s.hands[1].length > 6) apply(s, rng.pick(legalMoves(s)));
    const seat = s.toMove;
    const moves = legalMoves(s);
    const before = clone(s);
    const bot = neural(',tree=1000000') as NeuralBot;
    const m = bot.grow(s, seat, moves);
    assert.deepEqual(s, before);
    const truth = moves.map((k) => {
      const c = clone(s);
      apply(c, k);
      return bot.exact.search(c, seat, -Infinity, Infinity);
    });
    assert.ok(Math.abs(truth[moves.indexOf(m)] - Math.max(...truth)) < 1e-9, `game ${g}`);
    if (Math.max(...truth) > Math.min(...truth)) checked++;

    const short = neural(',tree=40') as NeuralBot;
    assert.ok(moves.includes(short.grow(s, seat, moves)));
    assert.ok(short.visited <= 41);
  }
  assert.ok(checked > 20, `the choice mattered (${checked})`);
});

test('the neural bot plays legal moves in both deals, without touching the view', () => {
  for (const opts of ['', ',worlds=2,top=99,depth=1', ',depth=6,nodes=50', ',worlds=2,tree=1', ',worlds=2,tree=80']) {
    const bot = neural(opts);
    const rng = new Rng(4);
    const s = newGame(rules, rng);
    while (!s.done) {
      const view = determinize(s, s.toMove, rng);
      const before = clone(view);
      const m = bot.choose(view, s.toMove, rng);
      assert.deepEqual(view, before);
      assert.ok(legalMoves(s).some((k) => JSON.stringify(k) === JSON.stringify(m)));
      apply(s, m);
    }
  }
});

test('from 8 cards the neural bot plays an exact endgame, as good as sharp', () => {
  const sharp = makeBot(resolveSpec(parseSpec('sharp:weights=best')));
  const bot = neural();
  /** Best result the mover can force. */
  const solve = (s: State, seat: number): number => {
    if (s.done) return outcome(s, seat);
    const vs = legalMoves(s).map((m) => {
      const c = clone(s);
      apply(c, m);
      return solve(c, seat);
    });
    return s.toMove === seat ? Math.max(...vs) : Math.min(...vs);
  };
  for (let g = 0; g < 8; g++) {
    const rng = new Rng(mix(21, g));
    const s = newGame(rules, rng);
    while (s.stock.length > 0 || s.hands[0].length + s.hands[1].length > 5) {
      const ms = legalMoves(s);
      apply(s, ms[rng.int(ms.length)]);
    }
    const seat = s.toMove;
    const best = solve(s, seat);
    for (const b of [bot, sharp]) {
      const c = clone(s);
      apply(c, b.choose(determinize(s, seat, rng), seat, rng));
      assert.equal(solve(c, seat), best);
    }
  }
});

// ---------------------------------------------------------------- data files

test('a recorded game: 39 positions, results from each seat', () => {
  const bots = [makeBot(parseSpec('casual')), makeBot(parseSpec('regular'))];
  const view = new DataView(new ArrayBuffer(RECORDS_PER_GAME * RECORD_BYTES));
  recordGame(rules, 1234, bots, 5, view, 0);
  const x = new Float32Array(NINPUTS);
  const signs = new Set<number>();
  for (let i = 0; i < RECORDS_PER_GAME; i++) {
    const at = i * RECORD_BYTES;
    assert.equal(view.getUint8(at + PLY_OFFSET), i + 1);
    assert.equal(view.getUint32(at + DECK_OFFSET, true), 1234);
    unpackInputs(view, at, x);
    // Seat 0 plays the odd plies of the first deal and the even ones of the second, that seat 1 opens (ply 21).
    const mover = i + 1 < 20 ? (i + 1) % 2 : i % 2;
    const me = x[427] === 1 ? mover : 1 - mover;
    const target = view.getFloat32(at + TARGET_OFFSET, true);
    signs.add(Math.sign(target) * (me === 0 ? 1 : -1));
    assert.ok(Math.abs(target) > 1 && Math.abs(target) <= 1.56);
    const hands = x[NBITS + 8] * 10 + x[NBITS + 9] * 10;
    assert.equal(Math.round(hands), i < 19 ? 19 - i : 39 - i);
  }
  assert.equal(signs.size, 1, 'one winner, whichever seat looks');
});

const quiet = async (fn: () => Promise<unknown>): Promise<void> => {
  const log = console.log;
  console.log = () => {};
  try {
    await fn();
  } finally {
    console.log = log;
  }
};

test('generate: same files after a resume, refuses other settings', async (t) => {
  const dir = tempDir(t);
  const o = { bots: ['casual', 'regular:lite=1'], games: 40, shardGames: 10, eps: 0.1, rules: 'khasino', seed: 9, threads: 2 };
  const a = join(dir, 'a'), b = join(dir, 'b');
  await quiet(() => generate({ ...o, out: a }));
  // A run cut after two shards, one of them truncated, then resumed.
  await quiet(() => generate({ ...o, games: 20, out: b }));
  writeFileSync(join(b, shardName(1)), 'half');
  await quiet(() => generate({ ...o, out: b }));
  assert.deepEqual(readdirSync(b).sort(), ['manifest.json', ...[0, 1, 2, 3].map(shardName)]);
  for (const f of readdirSync(a)) assert.deepEqual(readFileSync(join(b, f)), readFileSync(join(a, f)), f);
  assert.equal(readFileSync(join(a, shardName(0))).length, 10 * RECORDS_PER_GAME * RECORD_BYTES);
  assert.notDeepEqual(readFileSync(join(a, shardName(0))), readFileSync(join(a, shardName(1))));
  await assert.rejects(quiet(() => generate({ ...o, eps: 0.2, out: b })), /eps/);
  await assert.rejects(quiet(() => generate({ ...o, games: 20, out: b })));
});

test('duel: resumes to the same result, and refuses another duel', async (t) => {
  const dir = tempDir(t);
  const o = { bots: ['casual', 'rookie'], pairs: 30, rules: 'khasino', seed: 3, threads: 2, out: join(dir, 'a.jsonl') };
  let whole: unknown, resumed: unknown;
  await quiet(async () => (whole = await duel(o)));
  const text = readFileSync(o.out, 'utf8');
  const cut = join(dir, 'b.jsonl');
  writeFileSync(cut, text.slice(0, text.length / 2)); // killed in the middle of a line, most likely
  await quiet(async () => (resumed = await duel({ ...o, out: cut })));
  const round = (s: unknown): unknown => JSON.parse(JSON.stringify(s), (_, v) => (typeof v === 'number' ? Number(v.toFixed(9)) : v));
  assert.deepEqual(round(resumed), round(whole));
  await assert.rejects(quiet(() => duel({ ...o, seed: 4, out: cut })));
});

test('paired interval: the pair is the unit', () => {
  // Mirror pairs that always split 1-1 carry no uncertainty at all.
  const even = pairedStats(Array.from({ length: 50 }, (_, k) => [k, 0.5, 0]));
  assert.deepEqual([even.winRate, ...even.ci], [0.5, 0.5, 0.5]);
  const s = pairedStats([[0, 1, 4], [1, 0, -2], [2, 1, 1], [3, 0.5, 0]]);
  assert.equal(s.winRate, 0.625);
  assert.ok(Math.abs(s.ci[1] - Math.min(1, 0.625 + 1.96 * Math.sqrt(0.6875 / 3 / 4))) < 1e-9);
  assert.equal(s.diff, 0.75);
});

test('card classes still fit the encoding', () => {
  for (let c = 0; c < 40; c++) assert.equal(CLASS[c], c === 29 ? 21 : SPADE[c] ? 10 + RANK[c] : RANK[c]);
});
