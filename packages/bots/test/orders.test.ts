// Four players: the computer partner follows three orders (Alex, 2026-12-24: "ton partenaire t'écoute").
import { describe, expect, it } from 'vitest';
import { apply, determinize, exactMoveKey, legalMoves, makeRules, newGame, parseCard, Rng, type Move, type State } from '../../engine/src/index.ts';
import { makeBot, parseSpec } from '../src/bots.ts';
import { ORDERS, choice, obey } from '../src/orders.ts';

const cards = (t: string) => (t.trim() ? t.trim().split(/\s+/).map(parseCard) : []);

/** Seat 0 is the computer partner; seat 2 is the person who gives the orders. */
function table(hands: string[], loose: string, builds: { value: number; owner: number; cards: string }[]): State {
  return {
    rules: makeRules('khasino'), hands: hands.map(cards), stock: [], loose: cards(loose),
    builds: builds.map((b) => ({ ...b, cards: cards(b.cards), sets: 1 })), piles: [[], [], [], []],
    deal: 1, toMove: 0, lastCapturer: -1, done: false, ply: 20, teams: [0, 1, 0, 1],
  };
}

const LEVELS = ['rookie', 'casual', 'regular', 'sharp:worlds=4,top=4'].map((l) => makeBot(parseSpec(l)));
const takes = (m: Move, v: number) => m.type === 'capture' && m.value === v;

// The partner's build of 9, which an opponent may hold a 9 for; another build of 8 belongs to an opponent.
const both = () => table(['9S 8H 4C 2C', '3C 7D 5D 6C', '9D 6H AH 10H', '9C 8S 2D 3S'], '5S', [
  { value: 9, owner: 2, cards: '6S 3H' },
  { value: 8, owner: 1, cards: '7H AC' },
]);

describe('orders to the computer partner', () => {
  it('leave: every level keeps its hands off the person\'s build', () => {
    for (const bot of LEVELS) for (let k = 0; k < 5; k++) expect(takes(bot.choose(both(), 0, new Rng(k), { order: 'leave', by: 2 }), 9), bot.name).toBe(false);
  });

  it('take: every level captures the person\'s build first', () => {
    for (const bot of LEVELS) for (let k = 0; k < 5; k++) expect(takes(bot.choose(both(), 0, new Rng(k), { order: 'take', by: 2 }), 9), bot.name).toBe(true);
  });

  it('take: without a build of the person, an opponent\'s one', () => {
    const s = both();
    s.builds.shift();
    const kept = obey(s, legalMoves(s), { order: 'take', by: 2 });
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((m) => takes(m, 8) || m.type === 'takeover')).toBe(true);
  });

  it('an order that no move can follow changes nothing', () => {
    const s = both();
    s.builds = [];
    for (const o of ['leave', 'take'] as const) expect(obey(s, legalMoves(s), { order: o, by: 2 })).toEqual(legalMoves(s));
  });

  it('protect: only moves about as good as the best one, and never a less safe one', () => {
    const s = both();
    const moves = legalMoves(s);
    const far = moves.map((_, i) => (i === 1 ? 10 : 0));
    expect(choice(s, moves, far, 1, { order: 'protect', by: 2 })).toBe(1);
    // An ace or another card to lay on an empty table: with equal scores, the ace stays in hand.
    const bare = table(['AC 9H', '3C 7D', '9D 6H', '9C 8S'], '', []);
    const lay = legalMoves(bare);
    const m = lay[choice(bare, lay, lay.map(() => 0), 1, { order: 'protect', by: 2 })];
    expect(m.card).toBe(parseCard('9H'));
  });

  it('the opponents hear it: at equal value they go for the build, or the points, that were talked about', () => {
    const s = both();
    s.toMove = 3; // holds a 9: the person's build is within its reach
    const moves = legalMoves(s);
    const even = moves.map(() => 0);
    for (const order of ['leave', 'take'] as const) {
      const m = moves[choice(s, moves, even, 1, { order, by: 2 })];
      expect(takes(m, 9) || m.type === 'takeover', order).toBe(true);
    }
    s.loose = cards('5S AD 7S');
    s.hands[3] = cards('AS 7C 3S 2H');
    s.builds = [];
    const more = legalMoves(s);
    expect(takes(more[choice(s, more, more.map(() => 0), 1, { order: 'protect', by: 2 })], 1)).toBe(true);
  });

  it('the opponents do not throw a good move away for it', () => {
    const s = both();
    s.toMove = 3;
    const moves = legalMoves(s);
    const good = moves.findIndex((m) => m.type === 'discard');
    expect(choice(s, moves, moves.map((_, i) => (i === good ? 1 : 0)), 1, { order: 'take', by: 2 })).toBe(good);
  });

  it('means nothing outside teams', () => {
    for (const players of [2, 3] as const) {
      const s = newGame(makeRules('khasino'), new Rng(3), players);
      for (const bot of LEVELS) for (const o of ORDERS) expect(bot.choose(s, 0, new Rng(1), { order: o, by: 1 }), bot.name).toEqual(bot.choose(s, 0, new Rng(1)));
    }
  });

  it('whole games: every order gives legal moves that do not depend on the hidden cards', () => {
    for (let g = 0; g < 6; g++) {
      const s = newGame(makeRules(g % 2 ? 'pagat' : 'khasino'), new Rng(100 + g), 4);
      while (!s.done) {
        const me = s.toMove;
        const o = ORDERS[(s.ply + g) % 3];
        const legal = new Set(legalMoves(s).map(exactMoveKey));
        for (const bot of LEVELS.slice(1, 3)) {
          const a = bot.choose(determinize(s, me, new Rng(1)), me, new Rng(9), { order: o, by: g % 4 });
          const b = bot.choose(determinize(s, me, new Rng(2)), me, new Rng(9), { order: o, by: g % 4 });
          expect(legal.has(exactMoveKey(a))).toBe(true);
          expect(exactMoveKey(b)).toBe(exactMoveKey(a));
        }
        apply(s, LEVELS[2].choose(determinize(s, me, new Rng(1)), me, new Rng(9), { order: o, by: g % 4 }));
      }
    }
  });
});
