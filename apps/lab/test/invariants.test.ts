import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANK } from '../../../packages/engine/src/cards.ts';
import { apply, clone, determinize, legalMoves, makeRules, moveKey, newGame, score, unseenCards } from '../../../packages/engine/src/engine.ts';
import type { State } from '../../../packages/engine/src/engine.ts';
import { makeBot, parseSpec } from '../../../packages/bots/src/bots.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';

function allCards(s: State): number[] {
  const out = [...s.hands[0], ...s.hands[1], ...s.stock, ...s.loose, ...s.piles[0], ...s.piles[1]];
  for (const b of s.builds) out.push(...b.cards);
  return out;
}

function checkState(s: State, where: string): void {
  const cs = allCards(s);
  assert.equal(cs.length, 40, `${where}: 40 cards`);
  assert.equal(new Set(cs).size, 40, `${where}: no duplicates`);
  // R16 and build shape
  const values = new Set<number>();
  const owners = new Set<number>();
  for (const b of s.builds) {
    assert.ok(s.hands[b.owner].some((c) => RANK[c] === b.value), `${where}: R16 (build ${b.value})`);
    assert.ok(b.value >= 2 && b.value <= 10, `${where}: build value`);
    assert.ok(!values.has(b.value), `${where}: two builds share a value`);
    assert.ok(!owners.has(b.owner), `${where}: a side owns two builds`);
    values.add(b.value);
    owners.add(b.owner);
    const sum = b.cards.reduce((a, c) => a + RANK[c], 0);
    assert.equal(sum, b.value * b.sets, `${where}: build sum = value x sets`);
  }
}

function runGames(preset: string, n: number, specs: string[]): void {
  const rules = makeRules(preset);
  const bots = specs.map((x) => makeBot(parseSpec(x)));
  for (let g = 0; g < n; g++) {
    const s = newGame(rules, new Rng(mix(7, g)));
    const rng = new Rng(mix(11, g));
    const pair = [bots[g % bots.length], bots[(g + 1) % bots.length]];
    let deal = 1;
    while (!s.done) {
      const moves = legalMoves(s);
      assert.ok(moves.length > 0, `${preset} game ${g}: a legal move exists`);
      const view = determinize(s, s.toMove, rng);
      const m = pair[s.toMove].choose(view, s.toMove, rng);
      // A move chosen on the view is legal on the real state.
      const keys = new Set(moves.map(moveKey));
      assert.ok(keys.has(moveKey(m)), `${preset} game ${g}: move legal on the real state`);
      apply(s, m);
      if (s.deal !== deal) {
        assert.equal(s.builds.length, 0, 'no build survives a deal');
        deal = s.deal;
      }
      checkState(s, `${preset} game ${g} ply ${s.ply}`);
    }
    assert.equal(s.builds.length, 0, 'no build at the end');
    const p = score(s);
    if (preset === 'khasino' && s.lastCapturer >= 0) assert.equal(p[0] + p[1], 11);
  }
}

for (const preset of ['khasino', 'pagat', 'khasino:stealChain=none', 'khasino:stealChain=all,stealOnCreate=1']) {
  test(`invariants over random games (${preset})`, () => runGames(preset, 2000, ['random']));
  test(`invariants over heuristic games (${preset})`, () => runGames(preset, 300, ['rookie', 'casual', 'regular', 'regular:lite=1']));
}

test('determinize: own view kept, hidden cards re-dealt, opponent build owner keeps a card of its value', () => {
  const rules = makeRules('khasino');
  let checked = 0;
  for (let g = 0; g < 200; g++) {
    const s = newGame(rules, new Rng(g));
    const rng = new Rng(g + 1);
    while (!s.done) {
      const seat = s.toMove;
      const d = determinize(s, seat, rng);
      assert.deepEqual(d.hands[seat], s.hands[seat]);
      assert.deepEqual(d.loose, s.loose);
      assert.deepEqual(d.piles, s.piles);
      assert.deepEqual(unseenCards(d, seat), unseenCards(s, seat));
      assert.equal(d.hands[1 - seat].length, s.hands[1 - seat].length);
      for (const b of d.builds) if (b.owner !== seat) assert.ok(d.hands[b.owner].some((c) => RANK[c] === b.value));
      checked++;
      const ms = legalMoves(s);
      apply(s, ms[rng.int(ms.length)]);
    }
  }
  assert.ok(checked > 1000);
});

test('determinize does not leak the real opponent hand', () => {
  const s = newGame(makeRules('khasino'), new Rng(5));
  let same = 0;
  for (let i = 0; i < 50; i++) {
    const d = determinize(s, 0, new Rng(i));
    if (JSON.stringify([...d.hands[1]].sort()) === JSON.stringify([...s.hands[1]].sort())) same++;
  }
  assert.ok(same <= 1);
});

test('games are reproducible from (seed, bot specs)', async () => {
  const { playGame } = await import('../src/match.ts');
  const rules = makeRules('khasino');
  const bots = [makeBot(parseSpec('regular')), makeBot(parseSpec('casual'))];
  const a = playGame(rules, 42, bots, 9);
  const b = playGame(rules, 42, bots, 9);
  assert.deepEqual(a, b);
});

test('clone is deep', () => {
  const s = newGame(makeRules('khasino'), new Rng(3));
  const c = clone(s);
  c.hands[0].pop();
  assert.equal(s.hands[0].length, 10);
});
