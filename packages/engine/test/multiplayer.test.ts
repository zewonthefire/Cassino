// Three- and four-player games (Alex, 2026-12-21 16:29Z): one against two computers, or two teams of two.
import { describe, expect, it } from 'vitest';
import {
  apply,
  clone,
  determinize,
  exactMoveKey,
  legalMoves,
  legalMovesExhaustive,
  makeRules,
  newGame,
  opponentsOf,
  parseCard,
  Rng,
  score,
  scoreDetail,
  unseenCards,
  type State,
} from '../src/index.ts';

const cards = (t: string) => (t.trim() ? t.trim().split(/\s+/).map(parseCard) : []);

function table(p: { hands: string[]; loose?: string; piles?: string[]; builds?: { value: number; owner: number; cards: string; sets?: number }[]; teams: number[] }): State {
  return {
    rules: makeRules('khasino'),
    hands: p.hands.map(cards),
    stock: [],
    loose: cards(p.loose ?? ''),
    builds: (p.builds ?? []).map((b) => ({ value: b.value, owner: b.owner, cards: cards(b.cards), sets: b.sets ?? 1 })),
    piles: p.hands.map((_, i) => cards(p.piles?.[i] ?? '')),
    deal: 1,
    toMove: 0,
    lastCapturer: -1,
    done: false,
    ply: 0,
    teams: p.teams,
  };
}

const all40 = (s: State) => [...s.hands.flat(), ...s.stock, ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles.flat()].sort((a, b) => a - b);

describe('deal', () => {
  it('three players: 13 cards each, the last card face up, one deal', () => {
    const s = newGame(makeRules(), new Rng(3), 3);
    expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13]);
    expect(s.loose.length).toBe(1);
    expect(s.stock.length).toBe(0);
    expect(opponentsOf(s, 0)).toEqual([1, 2]);
  });

  it('four players: 10 cards each, one deal, partners sit opposite', () => {
    const s = newGame(makeRules(), new Rng(4), 4);
    expect(s.hands.map((h) => h.length)).toEqual([10, 10, 10, 10]);
    expect(s.stock.length).toBe(0);
    expect(opponentsOf(s, 0)).toEqual([1, 3]);
    expect(opponentsOf(s, 1)).toEqual([0, 2]);
  });
});

describe('stealing and builds with several opponents', () => {
  it('steals from either opponent, never from the partner', () => {
    // Seat 0 holds a 9 with a loose 9 (a base) and a 6: piles show 3♥ (seat 1), 3♦ (partner), 3♣ (seat 3).
    const s = table({ hands: ['9S AH', '2C', '2D', '2H'], loose: '9H 6C', piles: ['', '3H', '3D', '3C'], teams: [0, 1, 0, 1] });
    const caps = legalMovesExhaustive(s).filter((m) => m.card === parseCard('9S') && m.type === 'capture');
    const stolen = new Set(caps.flatMap((m) => m.steals));
    expect(stolen.has(parseCard('3H'))).toBe(true);
    expect(stolen.has(parseCard('3C'))).toBe(true);
    expect(stolen.has(parseCard('3D'))).toBe(false);
    const fast = new Set(legalMoves(s).flatMap((m) => m.steals));
    expect(fast.has(parseCard('3D'))).toBe(false);
    // Applying a steal takes the card off the right pile.
    const m = caps.find((x) => x.steals.includes(parseCard('3C')))!;
    const next = clone(s);
    apply(next, m);
    expect(next.piles[3]).toEqual([]);
    expect(next.piles[1]).toEqual(cards('3H'));
    expect(next.toMove).toBe(1);
  });

  it("cannot raise the partner's build, can raise an opponent's, can capture the partner's", () => {
    const s = table({
      hands: ['2S 8H 7C', '2C', '2D', '2H'],
      builds: [
        { value: 5, owner: 2, cards: '3S 2H' },
        { value: 6, owner: 1, cards: '4S 2D' },
      ],
      teams: [0, 1, 0, 1],
    });
    const moves = legalMovesExhaustive(s);
    const tk = moves.filter((m) => m.type === 'takeover');
    expect(tk.some((m) => m.value === 8)).toBe(true); // 6 (opponent) + 2
    expect(tk.some((m) => m.value === 7)).toBe(false); // 5 (partner) + 2
    expect(legalMoves(s).some((m) => m.type === 'takeover' && m.value === 7)).toBe(false);
    // Capturing the partner's 5 needs a 5; none in hand here, so check the team's own 5 is not raised by a build either.
    expect(moves.some((m) => m.type === 'build' && m.value === 7 && m.take.length === 0 && m.steals.length === 0)).toBe(false);
  });

  it('adds a set to the partner\'s build, which stays the partner\'s (Alex 17:14Z)', () => {
    const s = table({
      hands: ['3S 8D 2C', '2D', '9C', '2H'],
      loose: '5C',
      builds: [{ value: 8, owner: 2, cards: '5S 3H' }],
      teams: [0, 1, 0, 1],
    });
    const isAdd = (m: { type: string; card: number; value: number; take: number[] }) =>
      m.type === 'build' && m.card === parseCard('3S') && m.value === 8 && m.take.includes(parseCard('5C'));
    const m = legalMovesExhaustive(s).find(isAdd)!;
    expect(m).toBeDefined();
    expect(legalMoves(s).some(isAdd)).toBe(true);
    const next = clone(s);
    apply(next, m);
    expect(next.builds).toEqual([{ value: 8, owner: 2, cards: cards('5S 3H 5C 3S'), sets: 2 }]);
    // Without an 8 in hand you cannot add to it.
    const no8 = table({ hands: ['3S 7D 2C', '2D', '9C', '2H'], loose: '5C', builds: [{ value: 8, owner: 2, cards: '5S 3H' }], teams: [0, 1, 0, 1] });
    expect(legalMovesExhaustive(no8).some((x) => x.type === 'build' && x.value === 8)).toBe(false);
  });

  it('a take-over to the value of the partner\'s build joins it (Alex 17:14Z)', () => {
    const s = table({
      hands: ['3S 9S 2C', '2D', '9C', '2H'],
      builds: [
        { value: 6, owner: 1, cards: '4H 2H' },
        { value: 9, owner: 2, cards: '5S 4D' },
      ],
      teams: [0, 1, 0, 1],
    });
    const isJoin = (m: { type: string; card: number; value: number }) => m.type === 'takeover' && m.card === parseCard('3S') && m.value === 9;
    const m = legalMovesExhaustive(s).find(isJoin)!;
    expect(m).toBeDefined();
    expect(legalMoves(s).some(isJoin)).toBe(true);
    const next = clone(s);
    apply(next, m);
    expect(next.builds).toEqual([{ value: 9, owner: 2, cards: cards('4H 2H 3S 5S 4D'), sets: 2 }]);
  });

  it('helping the partner, you still keep a card of your own build', () => {
    const s = table({
      hands: ['3S 9S 2C', '2D', '9C', '2H'],
      loose: '5C',
      builds: [
        { value: 2, owner: 0, cards: 'AH AD' },
        { value: 8, owner: 2, cards: '5S 3H' },
        { value: 6, owner: 1, cards: '4H 2H' },
      ],
      teams: [0, 1, 0, 1],
    });
    // Playing the 2♣ would leave no 2 for your own 2-build.
    const moves = legalMovesExhaustive(s);
    expect(moves.some((m) => m.card === parseCard('2C') && (m.type === 'build' || m.type === 'takeover'))).toBe(false);
    // The 3♠ joins the opponent's 6 into nothing (no 9-build on the team) while you own a 2-build: refused.
    expect(moves.some((m) => m.type === 'takeover')).toBe(false);
  });

  it('a discard stands only if the card can capture from no pile (Pagat direct steal)', () => {
    const s = table({ hands: ['4S 9H', '2C', '2D'], piles: ['', '7H', '4D'], teams: [0, 1, 2] });
    s.rules = makeRules('pagat');
    const fours = legalMovesExhaustive(s).filter((m) => m.card === parseCard('4S'));
    expect(fours.some((m) => m.type === 'capture')).toBe(true);
    expect(fours.some((m) => m.type === 'discard')).toBe(false);
    expect(legalMoves(s).filter((m) => m.card === parseCard('4S')).some((m) => m.type === 'discard')).toBe(false);
  });
});

describe('scoring', () => {
  it('three players: no points for most cards or most spades, 7 points in all', () => {
    const s = table({ hands: ['', '', ''], piles: ['AS AH AD AC 10D 2S', '3S 4S 5S 6S 7S 8S 9S 10S 3H', '4H'], teams: [0, 1, 2] });
    s.done = true;
    const d = scoreDetail(s);
    expect(d.points).toEqual([7, 0, 0]);
    expect(score(s)).toEqual([7, 0, 0]);
  });

  it('three players: majorities come back with threeWayMajorities', () => {
    const s = table({ hands: ['', '', ''], piles: ['AS AH AD AC 10D 2S', '3S 4S 5S 6S 7S 8S 9S 10S 3H', '4H'], teams: [0, 1, 2] });
    s.rules = makeRules('khasino:threeWayMajorities=1');
    expect(scoreDetail(s).points).toEqual([7, 4, 0]);
  });

  it('four players: partners pool their piles, 11 points in all', () => {
    const s = newGame(makeRules(), new Rng(9), 4);
    const rng = new Rng(10);
    while (!s.done) {
      const ms = legalMoves(s);
      apply(s, ms[rng.int(ms.length)]);
    }
    const d = scoreDetail(s);
    expect(d.points.length).toBe(2);
    const pts = score(s);
    expect(pts[0]).toBe(pts[2]);
    expect(pts[1]).toBe(pts[3]);
    expect(d.points[0] + d.points[1]).toBe(11);
  });
});

const norm = (s: State) =>
  JSON.stringify({
    hands: s.hands.map((h) => h.slice().sort((a, b) => a - b)),
    loose: s.loose.slice().sort((a, b) => a - b),
    builds: s.builds.map((b) => ({ ...b, cards: b.cards.slice().sort((a, c) => a - c) })).sort((a, b) => a.value - b.value),
    piles: s.piles,
    rest: [s.stock, s.deal, s.toMove, s.lastCapturer, s.done],
  });

describe('random games', () => {
  for (const players of [3, 4] as const) {
    for (const preset of ['khasino', 'khasino:stealFromView=0', 'pagat']) {
      it(`${players} players, ${preset}: fast moves are legal, 40 cards kept, game ends`, () => {
        for (let g = 0; g < 25; g++) {
          const rng = new Rng(700 + g);
          const s = newGame(makeRules(preset), rng, players);
          let plies = 0;
          while (!s.done) {
            const fast = legalMoves(s);
            const all = legalMovesExhaustive(s);
            expect(fast.length).toBeGreaterThan(0);
            const keys = new Set(all.map(exactMoveKey));
            for (const m of fast) expect(keys.has(exactMoveKey(m))).toBe(true);
            const w = determinize(s, s.toMove, rng);
            expect(unseenCards(w, s.toMove)).toEqual(unseenCards(s, s.toMove));
            const pick = rng.float() < 0.3 ? all[rng.int(all.length)] : fast[rng.int(fast.length)];
            const next = clone(s);
            apply(next, pick);
            apply(s, pick);
            expect(norm(next)).toBe(norm(s));
            expect(all40(s)).toEqual(Array.from({ length: 40 }, (_, i) => i));
            plies++;
          }
          expect(plies).toBe(players === 3 ? 39 : 40);
          const total = scoreDetail(s).points.reduce((a, b) => a + b, 0);
          // Pagat scores 1 for each side with five spades or more, not a majority.
          const spadePts = preset === 'pagat' ? scoreDetail(s).spades.filter((x) => x >= 5).length : 0;
          if (players === 4) expect(total).toBe(preset === 'pagat' ? 9 + spadePts : 11);
          else expect(total).toBe(7 + spadePts);
        }
      });
    }
  }
});

describe('stealing from several piles in one turn (Alex, 2026-12-22)', () => {
  const both = (s: State) => {
    const fast = legalMoves(s);
    const all = legalMovesExhaustive(s);
    const keys = new Set(all.map(exactMoveKey));
    for (const m of fast) expect(keys.has(exactMoveKey(m))).toBe(true);
    return { fast, all };
  };
  const sameSet = (a: number[], b: string) => a.slice().sort((x, y) => x - y).join() === cards(b).sort((x, y) => x - y).join();

  it("Alex's game: my 9 takes the 9 on the table, the 9♥ on one pile and the 9♦ on another", () => {
    const s = table({
      hands: ['9S 2C', '3D 4D', '5H 6H', '7C AD'],
      loose: '9C 8C',
      piles: ['', '5S 9H', '8S', '3H 9D'],
      builds: [{ value: 7, owner: 3, cards: '7S 7H', sets: 2 }],
      teams: [0, 1, 0, 1],
    });
    const { fast, all } = both(s);
    const want = (m: (typeof all)[number]) => m.type === 'capture' && m.card === parseCard('9S') && sameSet(m.steals, '9H 9D');
    expect(all.some(want)).toBe(true);
    expect(fast.some(want)).toBe(true);
    const m = all.find(want)!;
    apply(s, m);
    expect(s.piles[1]).toEqual(cards('5S'));
    expect(s.piles[3]).toEqual(cards('3H'));
    expect(s.piles[2]).toEqual(cards('8S')); // never the partner's pile
  });

  it('three players: a build grows with one card from each opponent', () => {
    const s = table({
      hands: ['3S 8H', '2C', '4C'],
      loose: '5D',
      piles: ['', '6C 8D', 'AH 8C'],
      builds: [{ value: 8, owner: 0, cards: '6S 2S' }],
      teams: [0, 1, 2],
    });
    const { fast, all } = both(s);
    const want = (m: (typeof all)[number]) => m.type === 'build' && m.card === parseCard('3S') && m.value === 8 && sameSet(m.steals, '8D 8C');
    expect(all.some(want)).toBe(true);
    expect(fast.some(want)).toBe(true);
  });

  it('a chain still goes down one pile only when each card is paired', () => {
    const s = table({
      hands: ['9S 2C', '3D', '4D'],
      loose: '9C 4H 5H',
      piles: ['', '7C 5S', '9H'],
      teams: [0, 1, 2],
    });
    const { all } = both(s);
    // 4♥ + 5♠ (pile 1), then 7♣ uncovered needs 2 more: none left, so it stays; 9♥ (pile 2) joins alone.
    expect(all.some((m) => m.type === 'capture' && sameSet(m.steals, '5S 9H'))).toBe(true);
    expect(all.some((m) => m.steals.includes(parseCard('7C')))).toBe(false);
  });
});
