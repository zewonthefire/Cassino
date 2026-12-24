// One test per ruling in the rules document's edge-case table, plus the project rules Alex set on 2026-12-21.
import { describe, expect, it } from 'vitest';
import { apply, clone, legalMovesExhaustive as legal, legalMoves as legalFast, makeRules, newGame, Rng, score, scoreDetail, parseCard } from '../src/index.ts';
import { c, ofCard, position, sameCards } from './helpers.ts';

describe('rulings from the rules document', () => {
  it('on an empty table the only legal move is a discard (R17), or an announced build (khasino)', () => {
    const s = newGame(makeRules('khasino:declareBuild=0'), new Rng(1));
    const moves = legal(s);
    expect(moves.length).toBe(10);
    expect(moves.every((m) => m.type === 'discard')).toBe(true);
  });

  it('loose 6 4 3 A and a 10 played: 6+4 or 6+3+A, both maximal (R8)', () => {
    const s = position({ me: '10S 2C', loose: '6H 4H 3D AC' });
    const caps = ofCard(legal(s), '10S').filter((m) => m.type === 'capture');
    expect(caps.length).toBe(2);
    expect(caps.some((m) => sameCards(m.take, '6H 4H'))).toBe(true);
    expect(caps.some((m) => sameCards(m.take, '6H 3D AC'))).toBe(true);
  });

  it('loose 9 5 4 and a 9-build: the 9 takes all of it (R8)', () => {
    const s = position({ me: '9S 2C', loose: '9H 5D 4C', builds: [{ value: 9, owner: 1, cards: '6C 3C' }] });
    const moves = ofCard(legal(s), '9S');
    expect(moves.length).toBe(1);
    expect(moves[0].type).toBe('capture');
    expect(sameCards(moves[0].take, '9H 5D 4C')).toBe(true);
  });

  it('a 5-build and a loose 4: a 9 does not capture, a build never joins a sum (R7)', () => {
    const s = position({ me: '9S 2C', loose: '4C', builds: [{ value: 5, owner: 1, cards: '3C 2D' }] });
    expect(ofCard(legal(s), '9S').some((m) => m.type === 'capture')).toBe(false);
  });

  it('a 9 cannot be discarded while an opponent owns a 9-build (R8)', () => {
    const s = position({ me: '9S AC', builds: [{ value: 9, owner: 1, cards: '6C 3C' }] });
    const nines = ofCard(legal(s), '9S');
    expect(nines.some((m) => m.type === 'discard')).toBe(false);
    expect(nines.some((m) => m.type === 'capture')).toBe(true);
  });

  it('owner of a 9-build with one 9 and a 3, loose 3: the 3 captures, the 9 only captures the build (R16)', () => {
    const s = position({ me: '9S 3H', loose: '3D', builds: [{ value: 9, owner: 0, cards: '6C 3C' }] });
    const moves = legal(s);
    expect(ofCard(moves, '3H').some((m) => m.type === 'capture' && sameCards(m.take, '3D'))).toBe(true);
    const nines = ofCard(moves, '9S');
    expect(nines.every((m) => m.type === 'capture')).toBe(true);
  });

  it('first deal: a build owner whose other cards cannot capture or join must capture the build (R17)', () => {
    const s = position({ me: '9S 7H', loose: '', builds: [{ value: 9, owner: 0, cards: '6C 3C' }], deal: 1 });
    const moves = legal(s);
    expect(moves.length).toBe(1);
    expect(moves[0].type).toBe('capture');
    expect(moves[0].card).toBe(c('9S'));
  });

  it('last card of a deal while owning a build captures it (R16)', () => {
    const s = position({ me: '9S', builds: [{ value: 9, owner: 0, cards: '6C 3C' }], deal: 1 });
    const moves = legal(s);
    expect(moves.length).toBe(1);
    expect(moves[0].type).toBe('capture');
  });

  it('take over: opponent owns 4+3 as a 7, an ace on it makes an 8 owned by the player (R13)', () => {
    const s = position({ me: 'AS 8H', builds: [{ value: 7, owner: 1, cards: '4C 3C' }] });
    const t = ofCard(legal(s), 'AS').filter((m) => m.type === 'takeover');
    expect(t.length).toBe(1);
    expect(t[0].value).toBe(8);
    apply(s, t[0]);
    expect(s.builds[0]).toMatchObject({ value: 8, owner: 0, sets: 1 });
  });

  it('take over onto a value equal to your own build merges the two (R12, R13)', () => {
    const s = position({ me: 'AS 8H', builds: [{ value: 7, owner: 1, cards: '4C 3C' }, { value: 8, owner: 0, cards: '5D 3D' }] });
    const t = ofCard(legal(s), 'AS').filter((m) => m.type === 'takeover');
    expect(t.length).toBe(1);
    apply(s, t[0]);
    expect(s.builds.length).toBe(1);
    expect(s.builds[0]).toMatchObject({ value: 8, owner: 0, sets: 2 });
    expect(s.builds[0].cards.length).toBe(5);
  });

  it('an augmented build cannot be taken over (R13)', () => {
    const s = position({ me: 'AS 8H', builds: [{ value: 7, owner: 1, cards: '4C 3C 7D', sets: 2 }] });
    expect(legal(s).some((m) => m.type === 'takeover')).toBe(false);
  });

  it('you can never raise your own build (R13, Alex)', () => {
    const s = position({ me: 'AS 8H 7C', builds: [{ value: 7, owner: 0, cards: '4C 3C' }] });
    expect(legal(s).some((m) => m.type === 'takeover')).toBe(false);
    expect(legal(s).some((m) => m.type === 'build' && m.value !== 7)).toBe(false);
  });

  it('capturing a 9-build, loose 4 and 7, pile 2 under 5: takes 4 + stolen 5, then 7 + uncovered 2 (R15)', () => {
    const s = position({ me: '9S 2C', loose: '4C 7D', builds: [{ value: 9, owner: 1, cards: '6C 3C' }], piles: ['', '2H 5H'] });
    const caps = ofCard(legal(s), '9S');
    const full = caps.find((m) => m.steals.length === 2);
    expect(full).toBeDefined();
    expect(full!.steals).toEqual([c('5H'), c('2H')]);
    expect(sameCards(full!.take, '4C 7D')).toBe(true);
  });

  it('owning an 8-build, pile 5 under 8: no stealing the lone 8 to reach the 5 and build 5+3 (R15)', () => {
    const s = position({ me: '3S 8C', builds: [{ value: 8, owner: 0, cards: '6C 2C' }], piles: ['', '5H 8H'] });
    const moves = legal(s);
    expect(moves.some((m) => m.steals.includes(c('5H')) || m.preSteals.includes(c('5H')))).toBe(false);
  });

  it('a lone stolen card can still join your own build when a hand card joins too (R15)', () => {
    const s = position({ me: '8S 8C', loose: '5D 3D', builds: [{ value: 8, owner: 0, cards: '6C 2C' }], piles: ['', '8H'] });
    const b = legal(s).filter((m) => m.type === 'build' && m.steals.includes(c('8H')));
    expect(b.length).toBeGreaterThan(0);
  });

  it('Khasino (Alex, 15:30Z): no 10 on the table, so 10 cannot take 3 + 6 + a stolen ace; with stealNoBase=1 it can', () => {
    const k = position({ me: '10S 9C', loose: '3D 6C 8H', piles: ['2D', 'AS AH'] });
    expect(ofCard(legal(k), '10S').some((x) => x.steals.length > 0)).toBe(false);
    const on = position({ me: '10S 9C', loose: '3D 6C 8H', piles: ['2D', 'AS AH'], rules: 'khasino:stealNoBase=1' });
    const m = ofCard(legal(on), '10S').find((x) => x.type === 'capture');
    expect(m && sameCards(m.take, '3D 6C') && sameCards(m.steals, 'AH')).toBe(true);
    const p = position({ me: '9S 2C', loose: '4C', piles: ['', '5H'], rules: 'pagat' });
    expect(ofCard(legal(p), '9S').some((x) => x.type === 'capture' && x.steals.length === 1)).toBe(true);
  });

  it('stealNoBase: a lone stolen card is never captured (no 9 on the table, pile shows a 9)', () => {
    const s = position({ me: '9S 2C', loose: '4C', piles: ['', '9H'], rules: 'khasino:stealNoBase=1' });
    expect(legal(s).some((m) => m.type === 'capture' && m.steals.length > 0)).toBe(false);
  });

  it('stealNoBase: chained steals, each with loose cards (5 with 4, then 6 with 3)', () => {
    const s = position({ me: '9S 2C', loose: '4C 3D', piles: ['', '10H 6H 5H'], rules: 'khasino:stealNoBase=1' });
    const m = ofCard(legal(s), '9S').find((x) => x.steals.length === 2);
    expect(m && sameCards(m.take, '4C 3D') && sameCards(m.steals, '5H 6H')).toBe(true);
  });

  it('with a base, a stolen card combines with loose cards into a capture (R15)', () => {
    const s = position({ me: '9S 2C', loose: '4C 9D', piles: ['', '5H'] });
    const m = ofCard(legal(s), '9S').find((x) => x.steals.length === 1);
    expect(m).toBeDefined();
    expect(sameCards(m!.take, '4C 9D')).toBe(true);
  });

  it('Alex 2026-12-24: no stolen card in a take-over, only the card played and loose cards of the new value', () => {
    // Their 7 + my 2 + the stolen ace = 10: forbidden.
    const s = position({ me: '2C 10S 4S', loose: '10C', builds: [{ value: 7, owner: 1, cards: '3H 4D' }], piles: ['9C', '5D AH'] });
    // Their 7 + my 2 = 9 with the 9 on the table: allowed. The stolen 9, or the stolen 5 with the loose 4, cannot join.
    const t = position({ me: '2C 9S', loose: '9C 4D', builds: [{ value: 7, owner: 1, cards: '3H 4H' }], piles: ['', '5D'] });
    const u = position({ me: '2C 9S', loose: '9C', builds: [{ value: 7, owner: 1, cards: '3H 4H' }], piles: ['', '9D'] });
    for (const gen of [legal, legalFast]) {
      expect(gen(s).some((m) => m.type === 'takeover')).toBe(false);
      for (const x of [t, u]) {
        const tk = gen(x).filter((m) => m.type === 'takeover');
        expect(tk.some((m) => m.value === 9 && sameCards(m.take, '9C'))).toBe(true);
        expect(tk.every((m) => m.steals.length === 0 && m.preSteals.length === 0)).toBe(true);
      }
    }
  });

  it("option takeoverStealNeedsJoin off: take-over with a stolen card and a table set, their 7 + my 2 + stolen ace = 10, with the 10 on the table", () => {
    const s = position({ me: '2C 10S 4S', loose: '10C', builds: [{ value: 7, owner: 1, cards: '3H 4D' }], piles: ['9C', '5D AH'], rules: 'khasino:takeoverStealNeedsJoin=0' });
    const ms = ofCard(legal(s), '2C').filter((m) => m.type === 'takeover');
    const full = ms.find((m) => m.value === 10 && sameCards(m.steals, 'AH') && sameCards(m.take, '10C'));
    expect(full).toBeDefined();
    expect(ms.some((m) => m.value === 10 && sameCards(m.steals, 'AH') && m.take.length === 0)).toBe(true);
    expect(ms.some((m) => m.value === 9 && m.steals.length === 0)).toBe(false); // no 9 in hand
    const after = clone(s);
    apply(after, full!);
    expect(after.builds.length).toBe(1);
    const b = after.builds[0];
    expect(b.value).toBe(10);
    expect(b.owner).toBe(0);
    expect(b.sets).toBe(2); // locked
    expect(sameCards(b.cards, '3H 4D 2C AH 10C')).toBe(true);
    expect(after.loose.length).toBe(0);
    expect(sameCards(after.piles[1], '5D')).toBe(true);
    // Pagat keeps the plain take-over.
    const p = position({ me: '2C 10S 4S', loose: '10C', builds: [{ value: 7, owner: 1, cards: '3H 4D' }], piles: ['9C', '5D AH'], rules: 'pagat' });
    expect(ofCard(legal(p), '2C').some((m) => m.type === 'takeover' && (m.steals.length || m.take.length))).toBe(false);
  });

  it('take-over with a stolen card needs the card of the new value in hand', () => {
    const s = position({ me: '2C 9S', loose: '', builds: [{ value: 7, owner: 1, cards: '3H 4D' }], piles: ['', 'AH'] });
    expect(legal(s).some((m) => m.type === 'takeover' && m.steals.length > 0)).toBe(false);
    expect(legal(s).some((m) => m.type === 'takeover' && m.value === 9)).toBe(true);
  });

  it("Alex 21:40Z: no steal when creating a build, even with a base (15:58Z option kept, off by default)", () => {
    const off = position({ me: '10H 9C 2C AS 3C 5D 3S 8D', loose: '5H', piles: ['', '4H 4C 2H 2D'] });
    expect(legal(off).some((x) => x.type === 'build' && x.steals.length > 0)).toBe(false);
    expect(legalFast(off).some((x) => x.type === 'build' && x.steals.length > 0)).toBe(false);
    const s = position({ me: '10H 9C 2C AS 3C 5D 3S 8D', loose: '5H', piles: ['', '4H 4C 2H 2D'], rules: 'khasino:stealOnCreateWithBase=1' });
    const m = ofCard(legal(s), '3S').find((x) => x.type === 'build' && x.value === 5 && x.steals.length === 1);
    expect(m && sameCards(m.take, '5H') && sameCards(m.steals, '2D') && m.sets === 2).toBe(true);
    const after = clone(s);
    apply(after, m!);
    expect(after.builds[0].owner).toBe(0);
    expect(sameCards(after.builds[0].cards, '3S 5H 2D')).toBe(true);
    // Without the base the steal stays out of a new build, and Pagat keeps it out too.
    const noBase = position({ me: '10H 9C 3S 5D', loose: '4H', piles: ['', '2D'] });
    expect(legal(noBase).some((x) => x.type === 'build' && x.steals.length > 0)).toBe(false);
    const p = position({ me: '10H 9C 2C AS 3C 5D 3S 8D', loose: '5H', piles: ['', '4H 4C 2H 2D'], rules: 'pagat' });
    expect(legal(p).some((x) => x.type === 'build' && x.steals.length > 0)).toBe(false);
  });

  it("Alex 2026-12-22 16:37Z: laying a 9 you may announce a 9-build, then add your 2 + a stolen 7 to it", () => {
    const s = position({ me: '9C 9D 2C', loose: '4S', piles: ['', '7D'] });
    for (const gen of [legal, legalFast]) {
      const d = ofCard(gen(s), '9C').find((x) => x.type === 'build' && x.take.length === 0);
      expect(d && d.value === 9 && d.steals.length === 0 && d.sets === 1).toBe(true);
    }
    // No announcement without another card of that value in hand, and never with a steal.
    expect(ofCard(legal(s), '2C').some((x) => x.type === 'build' && x.take.length === 0)).toBe(false);
    const one = position({ me: '9C 2C', loose: '4S', piles: ['', '7D'] });
    expect(legal(one).some((x) => x.type === 'build' && x.take.length === 0)).toBe(false);
    const decl = ofCard(legal(s), '9C').find((x) => x.type === 'build' && x.take.length === 0)!;
    apply(s, decl);
    expect(s.builds).toEqual([{ value: 9, owner: 0, cards: [c('9C')], sets: 1 }]);
    expect(s.loose).toEqual([c('4S')]);
    s.toMove = 0;
    const add = ofCard(legal(s), '2C').find((x) => x.type === 'build' && sameCards(x.steals, '7D'));
    expect(add).toBeDefined();
    expect(ofCard(legalFast(s), '2C').some((x) => x.type === 'build' && sameCards(x.steals, '7D'))).toBe(true);
    apply(s, add!);
    expect(s.builds[0].cards).toEqual([c('9C'), c('7D'), c('2C')]);
    expect(s.builds[0].sets).toBe(2);
    // Pagat: a lone card is only a discard.
    const p = position({ me: '9C 9D 2C', loose: '4S', piles: ['', '7D'], rules: 'pagat' });
    expect(legal(p).some((x) => x.type === 'build' && x.take.length === 0)).toBe(false);
    expect(legalFast(p).some((x) => x.type === 'build' && x.take.length === 0)).toBe(false);
  });

  it('build cards are kept set by set, high to low (Alex): 8 = 5 + 3, then 6 stolen + 2 reads 5, 3, 6, 2', () => {
    const s = position({ me: '3S 2C 8H 8D', loose: '5C', piles: ['', '6H'] });
    const b1 = ofCard(legal(s), '3S').find((x) => x.type === 'build' && x.value === 8 && x.steals.length === 0)!;
    apply(s, b1);
    expect(s.builds[0].cards).toEqual([c('5C'), c('3S')]);
    s.toMove = 0;
    const b2 = ofCard(legal(s), '2C').find((x) => x.type === 'build' && sameCards(x.steals, '6H'))!;
    expect(b2).toBeDefined();
    apply(s, b2);
    expect(s.builds[0].cards).toEqual([c('5C'), c('3S'), c('6H'), c('2C')]);
  });

  it('khasino piles keep the order (Alex 16:23Z): the build as it stood, then table sets, then the capturing card on top', () => {
    const s = position({ me: '8H 2D', loose: '6C 2C', builds: [{ value: 8, owner: 1, cards: '5S 3H 6D 2H', sets: 2 }], piles: ['9C', ''] });
    const m = ofCard(legal(s), '8H').find((x) => x.type === 'capture')!;
    apply(s, m);
    expect(s.piles[0]).toEqual([c('9C'), c('5S'), c('3H'), c('6D'), c('2H'), c('6C'), c('2C'), c('8H')]);
    const p = position({ me: '8H 2D', loose: '6C 2C', builds: [{ value: 8, owner: 1, cards: '5S 3H 6D 2H', sets: 2 }], piles: ['9C', ''], rules: 'pagat' });
    apply(p, ofCard(legal(p), '8H').find((x) => x.type === 'capture')!);
    expect([c('2H'), c('2C')]).toContain(p.piles[0][p.piles[0].length - 1]); // pagat: a lowest card on top
  });

  it('a stolen card cannot start a new build (Alex)', () => {
    const s = position({ me: '3S 8C', loose: '', piles: ['', '5H'] });
    expect(legal(s).some((m) => m.steals.length > 0 || m.preSteals.length > 0)).toBe(false);
  });

  it('the top card of your own pile is never stolen', () => {
    const s = position({ me: '9S 2C', loose: '4C 9D', piles: ['5H', ''] });
    expect(legal(s).some((m) => m.steals.length > 0)).toBe(false);
  });

  it('table sets: loose cards can move into your own build while the card captures elsewhere (R6, R14)', () => {
    const s = position({ me: '4S 8C', loose: '4D 5H 3H', builds: [{ value: 8, owner: 0, cards: '6C 2C' }] });
    const m = ofCard(legal(s), '4S').find((x) => x.type === 'capture' && x.preValue === 8);
    expect(m).toBeDefined();
    expect(sameCards(m!.pre, '5H 3H')).toBe(true);
    expect(sameCards(m!.take, '4D')).toBe(true);
  });

  it('table sets can come before a take over onto the same value (R6, R13)', () => {
    const s = position({ me: 'AS 8H', loose: '5D 3D', builds: [{ value: 7, owner: 1, cards: '4C 3C' }] });
    const t = ofCard(legal(s), 'AS').find((m) => m.type === 'takeover' && m.preValue === 8);
    expect(t).toBeDefined();
    apply(s, t!);
    expect(s.builds.length).toBe(1);
    expect(s.builds[0]).toMatchObject({ value: 8, owner: 0, sets: 2 });
    expect(s.loose.length).toBe(0);
  });

  it('piles: lowest card on top, and among equal ranks the spade goes deeper (R9)', () => {
    const s = position({ me: 'AH 2C', loose: 'AS' });
    const m = ofCard(legal(s), 'AH').find((x) => x.type === 'capture')!;
    apply(s, m);
    expect(s.piles[0][s.piles[0].length - 1]).toBe(c('AH'));
  });

  it('a capture must take everything it can: a 5 cannot leave 2+3 behind (R8)', () => {
    const s = position({ me: '5S 2C', loose: '5D 2H 3H' });
    const caps = ofCard(legal(s), '5S');
    expect(caps.length).toBe(1);
    expect(sameCards(caps[0].take, '5D 2H 3H')).toBe(true);
  });
});

describe('scoring (R19)', () => {
  it('Khasino awards exactly 11 points a game, ties split', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = newGame(makeRules(), new Rng(seed));
      const rng = new Rng(seed * 7);
      while (!s.done) apply(s, rng.pick(legal(s)));
      const p = score(s);
      expect(p[0] + p[1]).toBe(11);
    }
  });

  it('Pagat spades: 5 or more scores 1, so 10 points a deal, 11 when spades split 5-5', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const s = newGame(makeRules('pagat'), new Rng(seed));
      const rng = new Rng(seed * 11);
      while (!s.done) apply(s, rng.pick(legal(s)));
      const d = scoreDetail(s);
      expect(d.points[0] + d.points[1]).toBe(d.spades[0] === 5 ? 11 : 10);
    }
  });
});

describe('who opens a deal', () => {
  const openers = (rules: string, players: 2 | 3 | 4 = 2) => {
    const s = newGame(makeRules(rules), new Rng(4), players);
    const out = [s.toMove];
    const played = s.hands.map(() => 0);
    while (!s.done) {
      const deal = s.deal;
      played[s.toMove]++;
      apply(s, legal(s)[0]);
      if (s.deal !== deal) out.push(s.toMove);
    }
    return { out, played };
  };

  it('Alex 2026-12-24: with two players, the other one opens the second deal', () => {
    for (const rules of ['khasino', 'pagat']) expect(openers(rules)).toEqual({ out: [0, 1], played: [20, 20] });
    expect(openers('khasino:dealsAlternate=0').out).toEqual([0, 0]);
  });

  it('nothing changes with three and four players, who only play one deal', () => {
    expect(openers('khasino', 3)).toEqual({ out: [0], played: [13, 13, 13] });
    expect(openers('khasino', 4)).toEqual({ out: [0], played: [10, 10, 10, 10] });
  });
});

describe('invariants over random games', () => {
  it('40 cards conserved, a legal move always exists, no build crosses a deal, moves apply cleanly', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = newGame(makeRules(seed % 3 === 0 ? 'pagat' : 'khasino'), new Rng(seed));
      const rng = new Rng(seed * 13 + 1);
      let deal = s.deal;
      while (!s.done) {
        const moves = legal(s);
        expect(moves.length).toBeGreaterThan(0);
        apply(s, rng.pick(moves));
        if (s.deal !== deal) {
          expect(s.builds.length).toBe(0);
          deal = s.deal;
        }
        const all = [...s.hands.flat(), ...s.stock, ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles.flat()];
        expect(new Set(all).size).toBe(40);
        expect(all.length).toBe(40);
        // R12 and R16
        expect(new Set(s.builds.map((b) => b.owner)).size).toBe(s.builds.length);
        expect(new Set(s.builds.map((b) => b.value)).size).toBe(s.builds.length);
        for (const b of s.builds) {
          expect(b.cards.reduce((t, x) => t + (x % 10) + 1, 0)).toBe(b.value * b.sets);
          expect(s.hands[b.owner].some((x) => (x % 10) + 1 === b.value)).toBe(true);
        }
      }
      expect(s.builds.length).toBe(0);
    }
  });

  it('parseCard round trip', () => {
    expect(parseCard('10D')).toBe(29);
    expect(parseCard('2♠')).toBe(1);
  });
});
