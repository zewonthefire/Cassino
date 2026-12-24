import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCards } from '../../../packages/engine/src/cards.ts';
import { apply, legalMoves, makeRules, newGame, pileOrder, score } from '../../../packages/engine/src/engine.ts';
import type { State } from '../../../packages/engine/src/engine.ts';
import { Rng } from '../../../packages/engine/src/rng.ts';
import { byCard, ids, position, sorted } from './helpers.ts';

test('empty table at the start: only discards are legal (announced builds aside)', () => {
  for (const preset of ['khasino:declareBuild=0', 'pagat']) {
    for (let seed = 1; seed <= 50; seed++) {
      const s = newGame(makeRules(preset), new Rng(seed));
      const moves = legalMoves(s);
      assert.ok(moves.length > 0);
      assert.ok(moves.every((m) => m.type === 'discard'), `${preset} seed ${seed}`);
    }
  }
});

test('loose 6,4,3,1 and a 10 played: 6+4 or 6+3+1, both legal', () => {
  const s = position({ hand: '10H 2C', loose: '6D 4C 3H AC' });
  const caps = byCard(legalMoves(s), '10H').filter((m) => m.type === 'capture');
  const takes = caps.map((m) => JSON.stringify(sorted(m.take))).sort();
  assert.deepEqual(takes, [JSON.stringify(ids('6D 4C')), JSON.stringify(ids('6D 3H AC'))].sort());
});

test('loose 9,5,4 plus a 9-build, 9 played: must take everything', () => {
  const s = position({ hand: '9H 2C', loose: '9D 5C 4H', builds: [{ value: 9, owner: 1, cards: '6S 3C' }] });
  const caps = byCard(legalMoves(s), '9H').filter((m) => m.type === 'capture');
  assert.equal(caps.length, 1);
  assert.deepEqual(sorted(caps[0].take), ids('9D 5C 4H'));
  const t = structuredClone(s);
  apply(t, caps[0]);
  assert.equal(t.builds.length, 0);
  assert.equal(t.loose.length, 0);
  assert.equal(t.piles[0].length, 6);
});

test('5-build plus loose 4, 9 played: no capture (a build counts only as a unit)', () => {
  const s = position({ hand: '9H 2C', loose: '4H', builds: [{ value: 5, owner: 1, cards: '3C 2D' }] });
  assert.equal(byCard(legalMoves(s), '9H').filter((m) => m.type === 'capture').length, 0);
});

test('holding a 9 while the opponent owns a 9-build: the 9 cannot be discarded', () => {
  const s = position({ hand: '9H 2C', loose: '', builds: [{ value: 9, owner: 1, cards: '6S 3C' }] });
  const m9 = byCard(legalMoves(s), '9H');
  assert.ok(m9.length > 0);
  assert.ok(m9.every((m) => m.type !== 'discard'));
});

test('owner of a 9-build with one 9 and a 3, loose 3: the 3 may capture, the 9 may only capture the build', () => {
  const s = position({ hand: '9H 3C', loose: '3D', builds: [{ value: 9, owner: 0, cards: '6S 3S' }] });
  const moves = legalMoves(s);
  const m3 = byCard(moves, '3C');
  assert.ok(m3.some((m) => m.type === 'capture' && m.take.length === 1 && m.take[0] === parseCards('3D')[0]));
  const m9 = byCard(moves, '9H');
  assert.ok(m9.length > 0);
  assert.ok(m9.every((m) => m.type === 'capture' && m.value === 9));
});

test('opponent owns 4+3 as a single 7, I hold an ace and an 8: the ace takes it over as my 8', () => {
  const s = position({ hand: 'AH 8C', builds: [{ value: 7, owner: 1, cards: '4D 3S' }] });
  const tk = byCard(legalMoves(s), 'AH').filter((m) => m.type === 'takeover');
  assert.equal(tk.length, 1);
  assert.equal(tk[0].value, 8);
  apply(s, tk[0]);
  assert.deepEqual(s.builds.map((b) => [b.value, b.owner, b.sets]), [[8, 0, 1]]);
});

test('augmented build: no take over', () => {
  const s = position({ hand: 'AH 8C', builds: [{ value: 7, owner: 1, cards: '4D 3S 7H', sets: 2 }] });
  assert.equal(legalMoves(s).filter((m) => m.type === 'takeover').length, 0);
});

const stealPos = (rules: string): State =>
  position({ rules, hand: '9H 2C', loose: '4H 7C', builds: [{ value: 9, owner: 1, cards: '6S 3C' }], oppPile: '2D 5C' });

test('frozen case (a): 4 + stolen 5, then 7 + the uncovered 2 (default: paired chains)', () => {
  const caps = byCard(legalMoves(stealPos('khasino')), '9H').filter((m) => m.type === 'capture');
  const full = caps.find((m) => m.steals.length === 2);
  assert.ok(full, 'chained steal expected');
  assert.deepEqual(full.steals, parseCards('5C 2D'));
  assert.deepEqual(sorted(full.take), ids('4H 7C'));
});

test('stealChain=none (old rule): only the top card at the start of the turn; the 2 cannot be used, the 7 stays', () => {
  const caps = byCard(legalMoves(stealPos('khasino:stealChain=none')), '9H').filter((m) => m.type === 'capture');
  const withSteal = caps.filter((m) => m.steals.length);
  assert.ok(withSteal.length >= 1);
  assert.ok(withSteal.every((m) => m.steals.length === 1));
  assert.ok(withSteal.some((m) => m.steals[0] === parseCards('5C')[0] && sorted(m.take).join() === ids('4H').join()));
  const seven = parseCards('7C')[0];
  assert.ok(caps.every((m) => !m.take.includes(seven) && !m.steals.includes(parseCards('2D')[0])));
});

test('loose 4, no 9 on the table, opponent top 5, 9 played: no capture in khasino (Alex 15:30Z), legal with stealNoBase=1 and in pagat', () => {
  const k = position({ hand: '9H 2C', loose: '4H', oppPile: '5C' });
  assert.equal(byCard(legalMoves(k), '9H').filter((m) => m.type === 'capture').length, 0);
  const on = position({ rules: 'khasino:stealNoBase=1', hand: '9H 2C', loose: '4H', oppPile: '5C' });
  const kc = byCard(legalMoves(on), '9H').filter((m) => m.type === 'capture');
  assert.equal(kc.length, 1);
  assert.deepEqual(kc[0].steals, parseCards('5C'));
  const p = position({ rules: 'pagat', hand: '9H 2C', loose: '4H', oppPile: '5C' });
  const caps = byCard(legalMoves(p), '9H').filter((m) => m.type === 'capture');
  assert.equal(caps.length, 1);
  assert.deepEqual(caps[0].steals, parseCards('5C'));
});

test('khasino: the pile top is never captured without a base; pagat: it can be', () => {
  const k = position({ hand: '9H 2C', loose: '4D', oppPile: '9C' });
  assert.ok(byCard(legalMoves(k), '9H').every((m) => m.steals.length === 0));
  const p = position({ rules: 'pagat', hand: '9H 2C', loose: '4D', oppPile: '9C' });
  assert.ok(byCard(legalMoves(p), '9H').some((m) => m.type === 'capture' && m.steals.length === 1 && m.take.length === 0));
});

test('a stolen card equal to the value may join a base captured this turn (loose card or build)', () => {
  const a = position({ hand: '9H 2C', loose: '9D', oppPile: '9C' });
  assert.ok(byCard(legalMoves(a), '9H').some((m) => m.type === 'capture' && m.steals.length === 1));
  const b = position({ hand: '9H 2C', builds: [{ value: 9, owner: 1, cards: '6S 3C' }], oppPile: '9C' });
  assert.ok(byCard(legalMoves(b), '9H').some((m) => m.type === 'capture' && m.steals.length === 1));
});

test('augment: a stolen card equal to the build value joins with the played card alone', () => {
  const s = position({ hand: '8H 8C 3H', loose: '5C', builds: [{ value: 8, owner: 0, cards: '6D 2H' }], oppPile: '8S' });
  const builds = legalMoves(s).filter((m) => m.type === 'build' && m.steals.length);
  assert.ok(builds.some((m) => m.card === parseCards('8H')[0] && m.take.length === 0), '8 played + stolen 8');
  assert.ok(builds.some((m) => m.card === parseCards('3H')[0] && sorted(m.take).join() === ids('5C').join()), '3 + 5 + stolen 8');
});

test('a lone stolen 8 uncovers the 5, which goes with a 3 of the table but never with the 3 played (before stealFromView: nothing)', () => {
  const pos = (rules: string, pile: string, loose = '3D'): State =>
    position({ rules, hand: '3H 8C 8H', loose, builds: [{ value: 8, owner: 0, cards: '6D 2H' }], oppPile: pile });
  const five = parseCards('5C')[0];
  const eight = parseCards('8S')[0];
  assert.ok(legalMoves(pos('khasino', '5C 8S')).some((m) => m.steals.includes(five) && m.take.includes(parseCards('3D')[0])), 'the 5 with the 3 of the table');
  assert.ok(legalMoves(pos('khasino', '5C 8S', '10D')).every((m) => !m.steals.includes(five) && !m.preSteals.includes(five)), 'no 3 on the table: the 5 stays');
  const moves = legalMoves(pos('khasino:stealFromView=0', '5C 8S'));
  assert.ok(moves.every((m) => !m.steals.includes(five) && !m.preSteals.includes(five)), 'the 5 under a lone 8 is out of reach');
  assert.ok(moves.some((m) => m.type === 'build' && m.steals.length === 1 && m.steals[0] === eight && m.take.length === 0), 'lone 8 joining with the hand 8');
  assert.ok(moves.some((m) => m.type === 'capture' && m.value === 8 && m.steals[0] === eight), 'lone 8 onto the captured build');
  const top5 = legalMoves(pos('khasino', '8S 5C'));
  assert.ok(top5.some((m) => m.type === 'build' && m.card === parseCards('3H')[0] && m.steals[0] === five), '3 + stolen 5 when the 5 is on top');
  // stealChain=all: the lone 8 then 5 + 3 becomes legal (option only).
  assert.ok(legalMoves(pos('khasino:stealFromView=0,stealChain=all', '5C 8S')).some((m) => m.steals.includes(five) || m.preSteals.includes(five)));
});

test('table sets may carry the stolen card into a build owned before the turn', () => {
  // Own 8-build; pre-step 5 + stolen 3 into it, then the 2 captures the loose 2.
  const s = position({ hand: '8C 2H', loose: '5D 2C', builds: [{ value: 8, owner: 0, cards: '6D 2S' }], oppPile: '3S' });
  const m = legalMoves(s).find((x) => x.type === 'capture' && x.card === parseCards('2H')[0] && x.preSteals.length === 1);
  assert.ok(m, 'pre-step with a stolen card expected');
  assert.deepEqual(m.pre, parseCards('5D'));
  apply(s, m);
  assert.equal(s.piles[1].length, 0);
  assert.equal(s.builds[0].cards.length, 4);
  assert.equal(s.builds[0].sets, 2);
});

test('table sets: a lone stolen card needs another set joining in the same move', () => {
  const lone = position({ hand: '8C 2H', loose: '2C', builds: [{ value: 8, owner: 0, cards: '6D 2S' }], oppPile: '8S' });
  assert.ok(legalMoves(lone).every((m) => m.preSteals.length === 0));
  const withSet = position({ hand: '8C 2H', loose: '5D 3C 2C', builds: [{ value: 8, owner: 0, cards: '6D 2S' }], oppPile: '8S' });
  assert.ok(legalMoves(withSet).some((m) => m.preSteals.length === 1 && m.pre.length === 2));
});

test('table sets never steal into a build created by the pre-step', () => {
  const s = position({ hand: '8C 2H', loose: '5D 3C 2C', oppPile: '8S' });
  assert.ok(legalMoves(s).every((m) => m.preSteals.length === 0));
});

test('a stolen card cannot help create a new build (unless stealOnCreate)', () => {
  const opts = { hand: '3H 7D 2C', loose: '4C', oppPile: '7S' };
  const k = legalMoves(position(opts)).filter((m) => m.type === 'build');
  assert.ok(k.some((m) => m.value === 7), 'the 3+4 build of 7 itself is legal');
  assert.ok(k.every((m) => m.steals.length === 0));
  const o = legalMoves(position({ ...opts, rules: 'khasino:stealOnCreate=1' })).filter((m) => m.type === 'build');
  assert.ok(o.some((m) => m.value === 7 && m.steals.length === 1));
});

test('playing a 7 beside a loose 7 is a valid (locked) build of 7', () => {
  const s = position({ hand: '7H 7C 2D', loose: '7D' });
  const b = byCard(legalMoves(s), '7H').find((m) => m.type === 'build' && m.value === 7 && m.take.length > 0);
  assert.ok(b);
  assert.equal(b.sets, 2);
});

test('pile order: highest rank deepest, lowest on top, least valuable on top among equals', () => {
  const order = pileOrder(parseCards('AS AH 10D 10H 2S 2C 5S'));
  assert.deepEqual(order, parseCards('10D 10H 5S 2S 2C AS AH'));
});

test('table sets: an owner may first move loose sets into the build, then capture', () => {
  const s = position({ hand: '8H 8C 4H', loose: '5C 3D 4S', builds: [{ value: 8, owner: 0, cards: '6D 2H' }] });
  const m = legalMoves(s).find((x) => x.type === 'capture' && x.card === parseCards('4H')[0] && x.pre.length === 2);
  assert.ok(m, 'pre-step + capture of the loose 4 expected');
  apply(s, m);
  assert.equal(s.builds[0].cards.length, 4);
  assert.equal(s.builds[0].sets, 2);
});

test('khasino awards 11 points in total, pagat 10 or 11', () => {
  for (let seed = 1; seed <= 30; seed++) {
    for (const preset of ['khasino', 'pagat']) {
      const s = newGame(makeRules(preset), new Rng(seed));
      const rng = new Rng(seed + 1000);
      while (!s.done) {
        const ms = legalMoves(s);
        apply(s, ms[rng.int(ms.length)]);
      }
      const p = score(s);
      if (preset === 'khasino') assert.equal(p[0] + p[1], 11);
      else assert.ok(p[0] + p[1] >= 10 && p[0] + p[1] <= 11);
    }
  }
});
