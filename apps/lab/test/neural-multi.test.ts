// Neural pipeline with three and four players, and proof that the two-player results did not move.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RANK, parseCards } from '../../../packages/engine/src/cards.ts';
import { apply, clone, determinize, legalMoves, makeRules, newGame, teamOf, unseenCards } from '../../../packages/engine/src/engine.ts';
import type { Move, State } from '../../../packages/engine/src/engine.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';
import { NeuralBot, makeBot, outcome, parseSpec } from '../../../packages/bots/src/bots.ts';
import type { Bot } from '../../../packages/bots/src/bots.ts';
import { encodingFor, packRecord, unpackInputs } from '../../../packages/bots/src/encoding.ts';
import type { Players } from '../../../packages/bots/src/encoding.ts';
import { NF, features, makeCtx } from '../../../packages/bots/src/features.ts';
import { parseNet } from '../../../packages/bots/src/net.ts';
import type { NetManifest } from '../../../packages/bots/src/net.ts';
import { duel, pairedStats } from '../src/duel.ts';
import type { PairRow } from '../src/duel.ts';
import { generate, recordGame, recordsPerGame, shardName } from '../src/generate.ts';
import { playGame, playMirrored, seating, winShare } from '../src/match.ts';
import { checkGap, checkNetRules, loadNet, resolveSpec } from '../src/weights.ts';

const at = (name: string): string => new URL(name, import.meta.url).pathname;
const FIXTURE: Record<Players, string> = { 2: at('./fixtures/tiny-net.json'), 3: at('./fixtures/tiny-net-3.json'), 4: at('./fixtures/tiny-net-4.json') };
const R1 = at('../weights/neural-r1.json');
const MULTI = [3, 4] as const;
const RULES = ['khasino', 'pagat'] as const;
/** Before Alex's rules of 2026-12-22 (declareBuild) and 2026-12-24 (takeoverStealNeedsJoin, stealFromView, dealsAlternate): the rules of r1, of the test networks and of the reference hashes. */
const OLD = 'khasino:declareBuild=0,takeoverStealNeedsJoin=0,stealFromView=0,dealsAlternate=0';
const sha = (x: string | Uint8Array): string => createHash('sha256').update(x).digest('hex');
const spec = (text: string) => resolveSpec(parseSpec(text));
const neural = (players: Players, opts = ''): Bot => makeBot(spec(`neural:net=${FIXTURE[players]},weights=best${opts}`));

function tempDir(t: { after(fn: () => void): void }): string {
  const d = mkdtempSync(join(tmpdir(), 'kassino-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
}

const quiet = async <T>(fn: () => Promise<T>): Promise<T> => {
  const log = console.log;
  console.log = () => {};
  try {
    return await fn();
  } finally {
    console.log = log;
  }
};

/** Random games: calls `see` on every position before the end. */
function randomGames(players: Players, rules: string, games: number, seed: number, see: (s: State, rng: Rng) => void): void {
  for (let g = 0; g < games; g++) {
    const rng = new Rng(mix(seed, players, g));
    const s = newGame(makeRules(rules), rng, players);
    while (!s.done) {
      see(s, rng);
      apply(s, rng.pick(legalMoves(s)));
    }
  }
}

// ---------------------------------------------------------------- two players: nothing moved

test('two players: shards, duels and the moves of r1 are those of the code that trained r1 (commit b5d3303)', async (t) => {
  // Hashes computed by running the same calls on that commit.
  const want = {
    khasino: {
      shards: ['e5f44d87d1eeee5b7ffc9796214c07680c351c67f37c3b53cfabf47a3191b267', '439afa2ebf84b7d54df0af9e42b8eeec778923bb13b1e56b4726c1e17c0f19d8'],
      duel: '9e656423204dc74d998538e7f539fb29b0abf6d6d9eabfd81fac9836361751e3',
    },
    pagat: {
      shards: ['734a45d46362c0316135116755dea43b4ec35a0b8b496dae461bfcb2ee505f66', '045e8381e1411bb0024257314ae1ad5ed2ef51494713f9f1a798f52f29d16e62'],
      duel: 'd9437465cb0d29bf8693a307c46f2f9c2973fbaaa45503daaf50f0b4bb04e6c3',
    },
  };
  const bots = ['regular:weights=best', 'casual'];
  for (const rules of RULES) {
    const dir = tempDir(t);
    const out = join(dir, 'g'), file = join(dir, 'd.jsonl');
    await quiet(() => generate({ out, bots, games: 20, shardGames: 10, eps: 0.1, rules: rules === 'khasino' ? OLD : 'pagat:dealsAlternate=0', seed: 9, threads: 2 }));
    assert.deepEqual([0, 1].map((i) => sha(readFileSync(join(out, shardName(i))))), want[rules].shards, rules);
    await quiet(() => duel({ bots, pairs: 12, rules: rules === 'khasino' ? OLD : 'pagat:dealsAlternate=0', seed: 3, threads: 2, out: file }));
    assert.equal(sha(readFileSync(file, 'utf8').split('\n').slice(1).filter(Boolean).sort().join('\n')), want[rules].duel, rules);
  }
  const pair = [makeBot(spec(`neural:net=${R1},worlds=5,weights=best`)), makeBot(spec('sharp:worlds=3,top=4,weights=best'))];
  const moves: Move[] = [];
  for (let g = 0; g < 6; g++) playGame(makeRules(OLD), mix(41, g), g % 2 ? [pair[1], pair[0]] : pair, mix(42, g), (_, m) => moves.push(m));
  assert.equal(moves.length, 240);
  assert.equal(sha(JSON.stringify(moves)), 'd222aaacdd25db89e72366556772b21977fcf61bf881fb4e1a23a0b74e8461d6');
});

test('r1 loads as a two-player network for the khasino rules of its time and is refused elsewhere', async (t) => {
  const s = spec(`neural:net=${R1},weights=best`);
  assert.equal(s.net!.players, 2);
  checkNetRules([s], OLD);
  assert.throws(() => checkNetRules([s], 'pagat'), /autres règles/);
  assert.throws(() => checkNetRules([s], 'khasino'), /declareBuild/);
  for (const players of MULTI) {
    assert.throws(() => checkNetRules([s], OLD, players), /2 joueurs/);
    const game = newGame(makeRules(OLD), new Rng(1), players);
    assert.throws(() => makeBot(s).choose(determinize(game, 0, new Rng(1)), 0, new Rng(1)), /2 joueurs/);
    const bots = [`neural:net=${R1}`, 'casual'];
    const o = { bots, rules: OLD, seed: 1, threads: 1, players };
    await assert.rejects(quiet(() => duel({ ...o, pairs: 1, out: join(tempDir(t), 'd.jsonl') })), /2 joueurs/);
    await assert.rejects(quiet(() => generate({ ...o, games: 1, shardGames: 1, eps: 0, out: join(tempDir(t), 'g') })), /2 joueurs/);
  }
});

// ---------------------------------------------------------------- encoding

test('encoding: every input of a hand-made position with four players', () => {
  const cards = (text: string): number[] => parseCards(text);
  const s: State = {
    rules: makeRules('khasino'), teams: [0, 1, 0, 1], stock: [], deal: 1, toMove: 3, lastCapturer: 0, done: false, ply: 30,
    hands: [cards('AS 7H'), cards('2S 6D'), cards('10D 8C'), cards('9H')],
    piles: [cards('9S 5D 2D'), cards('10S'), cards('2H AC 5S'), []],
    loose: cards('3H 4C'),
    builds: [{ value: 8, owner: 2, cards: cards('5H 3S 8D'), sets: 2 }, { value: 6, owner: 1, cards: cards('4H 2C'), sets: 1 }],
  };
  // Seen from seat 1: next = 2, partner = 3, previous = 0.
  const e = encodingFor(4);
  const x = new Float32Array(e.ninputs);
  e.encode(s, 1, x);
  const want = new Set<number>();
  const loc = (name: string, text: string): void => {
    assert.ok(e.locations.includes(name), name);
    for (const c of cards(text)) want.add(e.locations.indexOf(name) * 40 + c);
  };
  loc('my_hand', '2S 6D');
  loc('next_hand', '10D 8C');
  loc('partner_hand', '9H');
  loc('prev_hand', 'AS 7H');
  loc('my_build', '4H 2C');
  loc('next_build', '5H 3S 8D');
  loc('my_pile', '10S');
  loc('next_pile', '2H AC 5S');
  loc('prev_pile', '9S 5D 2D');
  loc('loose', '3H 4C');
  assert.equal(e.locations.length, 13);
  const tops = 13 * 40;
  want.add(tops + 20 - 1).add(tops + 21 + 15 - 1).add(tops + 63 + 2 - 1); // tops: 10 of spades, 5 of spades, plain 2
  want.add(tops + 84 + 21 + 1 - 1).add(tops + 84 + 63 + 5 - 1); // under them: plain ace, plain 5
  const values = tops + 168;
  want.add(values + 6 - 1).add(values + 10 + 8 - 1);
  want.add(values + 40 + 1); // the next player's build is locked
  want.add(values + 44 + 2); // my partner plays
  want.add(values + 48 + 3); // the previous player captured last
  assert.equal(e.nbits, values + 52);
  assert.deepEqual([...x.slice(0, e.nbits).keys()].filter((i) => x[i] !== 0), [...want].sort((a, b) => a - b));
  const scalars = Object.fromEntries(e.scalars.map((q, k) => [q.name, Math.round(x[e.nbits + k] * q.scale)]));
  assert.deepEqual(scalars, {
    my_build_sets: 1, next_build_sets: 2, partner_build_sets: 0, prev_build_sets: 0,
    my_hand_size: 2, next_hand_size: 2, partner_hand_size: 1, prev_hand_size: 2,
    my_side_points: 0, their_side_points: 1, my_side_cards: 1, their_side_cards: 6, my_side_spades: 1, their_side_spades: 2,
  });
});

/** The same game with every seat moved k places further. */
function turned(s: State, k: number): State {
  const n = s.hands.length;
  const c = clone(s);
  const seat = (q: number): number => (q + k) % n;
  s.hands.forEach((h, q) => (c.hands[seat(q)] = h.slice()));
  s.piles.forEach((p, q) => (c.piles[seat(q)] = p.slice()));
  for (const b of c.builds) b.owner = seat(b.owner);
  c.toMove = seat(s.toMove);
  if (s.lastCapturer >= 0) c.lastCapturer = seat(s.lastCapturer);
  return c;
}

test('encoding: only relative seats count, and each seat sees the others where they sit', () => {
  for (const players of MULTI) {
    const e = encodingFor(players);
    const x = new Float32Array(e.ninputs), y = new Float32Array(e.ninputs);
    const block = (v: Float32Array, name: string): Float32Array => {
      const l = e.locations.indexOf(name);
      return v.slice(l * 40, l * 40 + 40);
    };
    let builds = 0;
    randomGames(players, 'khasino', 6, 5, (s) => {
      assert.equal(s.stock.length, 0);
      builds += s.builds.length;
      assert.equal(new Set(s.builds.map((b) => b.owner)).size, s.builds.length, 'one build per seat at most');
      for (let me = 0; me < players; me++) {
        e.encode(s, me, x);
        for (let c = 0; c < 40; c++) assert.equal(e.locations.reduce((t, _, l) => t + x[l * 40 + c], 0), 1);
        for (let k = 1; k < players; k++) {
          e.encode(turned(s, k), (me + k) % players, y);
          assert.deepEqual(y, x);
        }
        e.encode(s, (me + 1) % players, y);
        for (const what of ['hand', 'build', 'pile']) {
          assert.deepEqual(block(y, `my_${what}`), block(x, `next_${what}`));
          assert.deepEqual(block(y, `prev_${what}`), block(x, `my_${what}`));
          if (players === 4) assert.deepEqual(block(y, `next_${what}`), block(x, `partner_${what}`));
        }
        assert.deepEqual(block(y, 'loose'), block(x, 'loose'));
      }
    });
    assert.ok(builds > 20);
  }
});

test('encoding: records unpack to the inputs they were made from, with three and four players', () => {
  for (const players of MULTI) {
    const e = encodingFor(players);
    const x = new Float32Array(e.ninputs), y = new Float32Array(e.ninputs);
    const n = e.recordBytes;
    const view = new DataView(new ArrayBuffer(3 * n));
    randomGames(players, 'pagat', 3, 8, (s) => {
      e.encode(s, s.ply % players, x);
      packRecord(x, 0.75, 0xfedcba98, s.ply, view, n, e);
      unpackInputs(view, n, y, e);
      assert.deepEqual(y, x);
      assert.equal(view.getFloat32(n + e.targetOffset, true), 0.75);
      assert.equal(view.getUint32(n + e.deckOffset, true), 0xfedcba98);
      assert.equal(view.getUint8(n + e.plyOffset), s.ply);
    });
    for (let i = 0; i < n; i++) assert.equal(view.getUint8(i) + view.getUint8(2 * n + i), 0);
  }
});

test('encoding: refuses another number of players, and four players without partners', () => {
  const game = (n: Players, partners = true): State => newGame(makeRules(), new Rng(1), n, partners);
  for (const a of [2, 3, 4] as const) {
    for (const b of [2, 3, 4] as const) {
      const run = (): void => encodingFor(a).encode(game(b), 0, new Float32Array(encodingFor(a).ninputs));
      if (a === b) run();
      else assert.throws(run);
    }
  }
  assert.throws(() => encodingFor(4).encode(game(4, false), 0, new Float32Array(encodingFor(4).ninputs)), /équipes/);
  assert.throws(() => encodingFor(5));
});

// ---------------------------------------------------------------- network

test('three- and four-player networks: PyTorch outputs, and refusal of what does not fit', () => {
  for (const players of MULTI) {
    const m = JSON.parse(readFileSync(FIXTURE[players], 'utf8')) as Required<NetManifest>;
    const net = loadNet(FIXTURE[players]);
    assert.equal(net.players, players);
    const records = Buffer.from(m.check.records, 'base64');
    assert.ok(new Set(m.check.outputs).size >= 30);
    assert.ok(checkGap(net, records, m.check.outputs) < 1e-6);
    const bytes = readFileSync(FIXTURE[players].replace('.json', '.bin'));
    parseNet(m, bytes);
    assert.throws(() => parseNet({ ...m, players: 7 - players }, bytes), /tailles/);
    assert.throws(() => parseNet({ ...m, players: undefined }, bytes), /encodage/);
    assert.throws(() => parseNet({ ...m, encoding: 1 }, bytes), /encodage/);
    assert.throws(() => parseNet({ ...m, players: 5 }, bytes));
    const s = spec(`neural:net=${FIXTURE[players]}`);
    checkNetRules([s], OLD, players);
    for (const other of [2, 3, 4]) if (other !== players) assert.throws(() => checkNetRules([s], OLD, other), /joueurs/);
    assert.throws(() => checkNetRules([s], 'pagat', players), /autres règles/);
    assert.throws(() => checkNetRules([s], `${OLD},threeWayMajorities=1`, players), /threeWayMajorities/);
  }
});

// ---------------------------------------------------------------- bot

test('no leak with three and four players: re-dealing the hidden cards does not change the move', () => {
  for (const players of MULTI) for (const look of [0, players]) {
    const bot = neural(players, `,worlds=${look ? 2 : 4},look=${look}`);
    const rng = new Rng(mix(77, players));
    let differ = 0;
    let decisions = 0;
    for (let g = 0; g < 4; g++) {
      const s = newGame(makeRules(RULES[g % 2]), new Rng(mix(3, g)), players);
      while (!s.done) {
        const seat = s.toMove;
        const seed = rng.next();
        const m = bot.choose(clone(s), seat, new Rng(seed));
        for (let k = 0; k < 3; k++) {
          const other = determinize(s, seat, rng);
          assert.deepEqual({ ...other, hands: other.hands[seat] }, { ...s, hands: s.hands[seat] });
          assert.deepEqual(unseenCards(other, seat), unseenCards(s, seat));
          if (JSON.stringify(other.hands.map((h) => h.slice().sort())) !== JSON.stringify(s.hands.map((h) => h.slice().sort()))) differ++;
          assert.deepEqual(bot.choose(other, seat, new Rng(seed)), m);
        }
        decisions++;
        apply(s, rng.float() < 0.3 ? rng.pick(legalMoves(s)) : m);
      }
    }
    assert.equal(decisions, 4 * encodingFor(players).plies);
    assert.ok(differ > 300, `the hidden cards really differed (${differ})`);
  }
});

test('looking ahead: whole rounds only with three and four players', () => {
  for (const players of MULTI) {
    assert.throws(() => neural(players, ',look=1'), /multiple/);
    neural(players, `,look=${2 * players}`);
  }
  neural(2, ',look=1');
});

test('with three and four players the neural bot plays legal moves without touching the view', () => {
  for (const players of MULTI) {
    for (const rules of RULES) {
      for (const opts of ['', ',worlds=2,top=99', `,worlds=2,look=${players}`]) {
        const bot = neural(players, opts);
        const rng = new Rng(4);
        const s = newGame(makeRules(rules), rng, players);
        while (!s.done) {
          const view = determinize(s, s.toMove, rng);
          const before = clone(view);
          const m = bot.choose(view, s.toMove, rng);
          assert.deepEqual(view, before);
          assert.ok(legalMoves(s).some((k) => JSON.stringify(k) === JSON.stringify(m)));
          apply(s, m);
        }
      }
    }
  }
});

test('with three and four players the exact search starts only when nothing is hidden, and is then optimal', () => {
  for (const players of MULTI) {
    const bot = neural(players) as NeuralBot;
    let searched = 0;
    const search = bot.exact.search.bind(bot.exact);
    bot.exact.search = (...a) => (searched++, search(...a));
    let checked = 0;
    randomGames(players, 'khasino', 200, 21, (s, rng) => {
      const seat = s.toMove;
      const holders = s.hands.filter((h, q) => q !== seat && h.length).length;
      if (s.ply < encodingFor(players).plies - 4) return;
      searched = 0;
      const m = bot.choose(determinize(s, seat, rng), seat, rng);
      if (holders > 1) assert.equal(searched, 0);
      if (holders !== 1 || legalMoves(s).length < 2) return;
      assert.ok(searched > 0);
      // One card each: the next player, an opponent, answers with the worst for me.
      const worth = (move: Move): number => {
        const c = clone(s);
        apply(c, move);
        return Math.min(...legalMoves(c).map((r) => {
          const d = clone(c);
          apply(d, r);
          return outcome(d, seat);
        }));
      };
      assert.equal(worth(m), Math.max(...legalMoves(s).map(worth)));
      checked++;
    });
    assert.ok(checked > 10, `${checked} endgames`);
  }
});

test('with three and four players the network is only asked for the view it was trained on', () => {
  for (const players of MULTI) {
    const bot = neural(players) as NeuralBot;
    const s = newGame(makeRules(), new Rng(2), players);
    const mover = s.toMove;
    apply(s, legalMoves(s)[0]);
    assert.ok(Number.isFinite(bot.value(s, mover)));
    assert.throws(() => bot.value(s, s.toMove));
  }
});

// ---------------------------------------------------------------- scoring

test('a win is shared by the players tied for first, and the training target ranks results the same way', () => {
  assert.deepEqual([0, 1, 2].map((q) => winShare([3, 2, 2], q)), [1, 0, 0]);
  assert.deepEqual([0, 1, 2].map((q) => winShare([3, 1, 3], q)), [0.5, 0, 0.5]);
  assert.deepEqual([0, 1, 2].map((q) => winShare([3, 3, 3], q)), [1 / 3, 1 / 3, 1 / 3]);
  const bot = makeBot(spec('regular:weights=best'));
  let ties = 0;
  for (const players of MULTI) {
    for (let g = 0; g < 150; g++) {
      let last: State | undefined;
      const res = playGame(makeRules(RULES[g % 2]), mix(7, g), seating(bot, bot, players, 0), mix(8, g), (s, m) => {
        last = clone(s);
        apply(last, m);
      });
      assert.ok(last!.done);
      assert.equal(res.plies, encodingFor(players).plies);
      for (let q = 0; q < players; q++) {
        const share = winShare(res.points, teamOf(last!, q));
        const y = outcome(last!, q);
        // First alone: above 1. Tied for first: 0. Beaten: below -1.
        assert.ok(share === 1 ? y > 1 : share === 0 ? y < -1 : y === 0);
        if (share > 0 && share < 1) ties++;
      }
    }
  }
  assert.ok(ties > 10);
});

test('seating: A takes each side of the table once', () => {
  const all = (players: Players): string[] => Array.from({ length: players }, (_, g) => seating('A', 'b', players, g).join(''));
  assert.deepEqual(all(2), ['Ab', 'bA']);
  assert.deepEqual(all(3), ['Abb', 'bAb', 'bbA']);
  assert.deepEqual(all(4), ['AbAb', 'bAbA', 'AbAb', 'bAbA']);
});

test('playing each deal from every side is fair: a bot against itself gets exactly its normal share', () => {
  const first: Bot = { name: 'first', choose: (v) => legalMoves(v)[0] };
  for (const [players, games, share] of [[2, 2, 1 / 2], [3, 3, 1 / 3], [4, 2, 1 / 2]] as const) {
    for (let d = 0; d < 20; d++) {
      const r = playMirrored(makeRules(RULES[d % 2]), mix(5, d), first, first, d, players);
      assert.equal(r.games, games);
      assert.ok(Math.abs((r.aWins + 0.5 * r.draws) / r.games - share) < 1e-12);
      assert.ok(Math.abs(r.diff) < 1e-12);
    }
  }
});

test('three players: a deal is scored on A against the two others', () => {
  const first: Bot = { name: 'first', choose: (v) => legalMoves(v)[0] };
  const last: Bot = { name: 'last', choose: (v) => legalMoves(v).at(-1)! };
  let split = 0;
  for (let d = 0; d < 40; d++) {
    const rules = makeRules('khasino');
    const r = playMirrored(rules, d, first, last, 9, 3);
    let wins = 0;
    let diff = 0;
    for (let g = 0; g < 3; g++) {
      const p = playGame(rules, d, [0, 1, 2].map((q) => (q === g ? first : last)), 0).points;
      const others = p.filter((_, q) => q !== g);
      if (p[g] > Math.max(...others)) wins++;
      else if (p[g] === Math.max(...others)) {
        wins += 1 / 2;
        split++;
      }
      diff += p[g] - (others[0] + others[1]) / 2;
    }
    assert.deepEqual([r.aWins, r.bWins, r.draws, r.games], [wins, 3 - wins, 0, 3]);
    assert.ok(Math.abs(r.diff - diff) < 1e-12);
  }
  assert.ok(split > 0);
});

// ---------------------------------------------------------------- data files

test('a recorded game with three and four players: every position, seen by the seat that has just moved', () => {
  const bots = [makeBot(parseSpec('casual')), makeBot(parseSpec('regular'))];
  for (const players of MULTI) {
    const e = encodingFor(players);
    const records = recordsPerGame(players);
    assert.equal(records, players === 3 ? 38 : 39);
    const view = new DataView(new ArrayBuffer(records * e.recordBytes));
    const x = new Float32Array(e.ninputs), y = new Float32Array(e.ninputs);
    const table = seating(bots[0], bots[1], players, 0);
    recordGame(makeRules('khasino'), 1234, table, 5, view, 0);
    // The same game again, position by position.
    const states: State[] = [];
    let end: State | undefined;
    playGame(makeRules('khasino'), 1234, table, 5, (s, m) => {
      if (s.ply > 0) states.push(clone(s));
      end = clone(s);
      apply(end, m);
    });
    assert.equal(states.length, records);
    states.forEach((s, i) => {
      const p = i * e.recordBytes;
      const me = i % players; // seat 0 plays ply 1
      e.encode(s, me, x);
      unpackInputs(view, p, y, e);
      assert.deepEqual(y, x);
      assert.equal(view.getUint8(p + e.plyOffset), i + 1);
      assert.equal(view.getUint32(p + e.deckOffset, true), 1234);
      assert.ok(Math.abs(view.getFloat32(p + e.targetOffset, true) - outcome(end!, me)) < 1e-6);
    });
  }
});

test('generate with three and four players: resumes to the same files, refuses other settings', async (t) => {
  for (const players of MULTI) {
    const dir = tempDir(t);
    const o = { players, bots: ['casual', 'regular:lite=1'], games: 24, shardGames: 6, eps: 0.1, rules: 'pagat', seed: 9, threads: 2 };
    const a = join(dir, 'a'), b = join(dir, 'b');
    await quiet(() => generate({ ...o, out: a }));
    await quiet(() => generate({ ...o, games: 12, out: b }));
    writeFileSync(join(b, shardName(1)), 'half');
    await quiet(() => generate({ ...o, out: b }));
    assert.deepEqual(readdirSync(b).sort(), ['manifest.json', ...[0, 1, 2, 3].map(shardName)]);
    for (const f of readdirSync(a)) assert.deepEqual(readFileSync(join(b, f)), readFileSync(join(a, f)), f);
    const m = JSON.parse(readFileSync(join(a, 'manifest.json'), 'utf8'));
    assert.deepEqual([m.players, m.rules, m.encoding, m.recordsPerGame], [players, 'pagat', 2, recordsPerGame(players)]);
    assert.equal(readFileSync(join(a, shardName(0))).length, 6 * m.recordsPerGame * m.record.bytes);
    await assert.rejects(quiet(() => generate({ ...o, players: players === 3 ? 4 : 3, out: b })), /recordsPerGame|players/);
    await assert.rejects(quiet(() => generate({ ...o, rules: 'khasino', out: b })), /rules/);
  }
});

test('duel with three and four players: resumes to the same rows, refuses another number of players', async (t) => {
  for (const players of MULTI) {
    const dir = tempDir(t);
    const o = { players, bots: ['regular:weights=best', 'rookie'], pairs: 24, rules: 'khasino', seed: 3, threads: 2, out: join(dir, 'a.jsonl') };
    const whole = await quiet(() => duel(o));
    const text = readFileSync(o.out, 'utf8');
    const cut = join(dir, 'b.jsonl');
    writeFileSync(cut, text.slice(0, text.length / 2));
    await quiet(() => duel({ ...o, out: cut }));
    const rows = (f: string): PairRow[] => readFileSync(f, 'utf8').trim().split('\n').slice(1).map((l) => JSON.parse(l) as PairRow).sort((p, q) => p[0] - q[0]);
    assert.deepEqual(rows(cut), rows(o.out));
    assert.equal(rows(cut).length, 24);
    const s = pairedStats(rows(cut));
    assert.ok(Math.abs(s.winRate - whole.winRate) < 1e-12);
    assert.ok(s.winRate > 0.5, `regular beats rookie (${s.winRate})`);
    await assert.rejects(quiet(() => duel({ ...o, players: players === 3 ? 4 : 3, out: cut })), /autre duel/);
  }
});

test('command line: --players is checked, and refused where it has no effect', () => {
  const run = (...args: string[]): string => {
    try {
      return execFileSync(process.execPath, [at('../src/cli.ts'), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return (e as { stderr: string }).stderr;
    }
  };
  assert.match(run('duel', '--players', '5'), /2, 3 ou 4/);
  assert.match(run('arena', '--players', '3'), /deux joueurs seulement/);
});

test('threat estimate: with three and four players the unseen cards are shared between the other hands', () => {
  for (const players of MULTI) {
    let shared = 0;
    randomGames(players, 'khasino', 20, 0x7ea7, (s) => {
      const seat = s.toMove;
      const { p } = makeCtx(s, seat);
      const unseen = unseenCards(s, seat).map((c) => RANK[c]);
      const next = s.hands[(seat + 1) % players].length;
      for (let v = 1; v <= 10; v++) {
        if (next === 0 || !unseen.includes(v)) assert.equal(p[v], 0);
        else if (next === unseen.length) assert.equal(p[v], 1);
        else if (unseen.filter((r) => r !== v).length >= next) {
          assert.ok(p[v] > 0 && p[v] < 1);
          shared++;
        }
      }
    });
    assert.ok(shared > 100);
  }
});

test('features do not depend on the positions seen before', () => {
  for (const players of [2, 3, 4] as const) {
    const cases: { s: State; m: Move }[] = [];
    randomGames(players, 'pagat', 40, 0x0de5, (s) => {
      for (const m of legalMoves(s)) cases.push({ s: clone(s), m });
    });
    const run = ({ s, m }: { s: State; m: Move }): string => {
      const out = new Float64Array(NF);
      features(s, m, makeCtx(s, s.toMove), out);
      return out.join();
    };
    const forward = cases.map(run);
    const backward = cases.slice().reverse().map(run).reverse();
    assert.deepEqual(backward, forward);
  }
});
