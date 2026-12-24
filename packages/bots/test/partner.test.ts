// Four players: the computer lets its partner build (Alex, 2026-12-24: "two 10s are out, he has one, I started a build of 10, he takes it").
import { describe, expect, it } from 'vitest';
import { apply, legalMoves, makeRules, newGame, parseCard, Rng, RANK, teamOf, type Move, type State } from '../../engine/src/index.ts';
import { leavePartnerBuild, makeBot, parseSpec } from '../src/bots.ts';
import { partnerBuildRisk } from '../src/features.ts';

const cards = (t: string) => (t.trim() ? t.trim().split(/\s+/).map(parseCard) : []);

/** Seat 0 to play; seat 2 is the partner and owns the build. */
function table(p: { hands: string[]; loose?: string; piles?: string[]; build: { value: number; cards: string; sets?: number } }): State {
  return {
    rules: makeRules('khasino'),
    hands: p.hands.map(cards),
    stock: [],
    loose: cards(p.loose ?? ''),
    builds: [{ value: p.build.value, owner: 2, cards: cards(p.build.cards), sets: p.build.sets ?? 1 }],
    piles: p.hands.map((_, i) => cards(p.piles?.[i] ?? '')),
    deal: 1, toMove: 0, lastCapturer: -1, done: false, ply: 20, teams: [0, 1, 0, 1],
  };
}

const takes = (s: State, m: Move) => m.type === 'capture' && s.builds.some((b) => b.value === m.value && b.owner !== s.toMove && teamOf(s, b.owner) === teamOf(s, s.toMove));

const LEVELS = ['rookie', 'casual', 'regular', 'sharp:worlds=4,top=4'];

// Two 10s already played, one in my hand, the last one with the partner who started the build.
const safe = () => table({
  hands: ['10S 4H 2C', '3C 7D 5D', '10D 6C AH', '9C 8H 2D'],
  loose: '6S',
  piles: ['', '10H 5H', '', '10C 9D'],
  build: { value: 10, cards: '7H 3H' },
});

describe('the partner has a build', () => {
  it('no opponent can hold its value: every level leaves it', () => {
    const s = safe();
    expect(partnerBuildRisk(s, 0, 2, 10)).toBe(0);
    expect(legalMoves(s).some((m) => takes(s, m))).toBe(true);
    for (const level of LEVELS) {
      const bot = makeBot(parseSpec(level));
      for (let i = 0; i < 20; i++) expect(takes(s, bot.choose(s, 0, new Rng(i))), level).toBe(false);
    }
  });

  it('an opponent may hold its value: taking it stays possible', () => {
    const s = safe();
    s.piles[1] = cards('5H');
    s.hands[1] = cards('3C 10H 5D');
    expect(partnerBuildRisk(s, 0, 2, 10)).toBeGreaterThan(0);
    expect(leavePartnerBuild(s, legalMoves(s)).some((m) => takes(s, m))).toBe(true);
  });

  it('a single set below 10 can still be taken over: taking it stays possible', () => {
    const one = table({ hands: ['8S 4H 2C', '3C 7D 5D', '8D 6C AH', '9C 10S 2D'], piles: ['', '8H 5H', '', '8C 9D'], build: { value: 8, cards: '5S 3H' } });
    expect(leavePartnerBuild(one, legalMoves(one)).some((m) => takes(one, m))).toBe(true);
    const two = { ...one, builds: [{ value: 8, owner: 2, cards: cards('5S 3H 7H AS'), sets: 2 }] };
    expect(leavePartnerBuild(two, legalMoves(two)).some((m) => takes(two, m))).toBe(false);
  });

  it('nothing else to play: the capture stays', () => {
    const s = safe();
    const only = legalMoves(s).filter((m) => takes(s, m));
    expect(leavePartnerBuild(s, only)).toEqual(only);
  });

  it('whole games: the regular level never takes such a build', () => {
    const bot = makeBot(parseSpec('regular'));
    let seen = 0;
    for (let g = 0; g < 60; g++) {
      const s = newGame(makeRules('khasino'), new Rng(g), 4);
      while (!s.done) {
        const m = bot.choose(s, s.toMove, new Rng(g));
        const pb = s.builds.find((b) => b.owner !== s.toMove && teamOf(s, b.owner) === teamOf(s, s.toMove));
        const free = legalMoves(s).some((o) => !takes(s, o)); // otherwise the capture is forced
        if (pb && free && s.hands[s.toMove].some((c) => RANK[c] === pb.value) && (pb.sets > 1 || pb.value === 10) && partnerBuildRisk(s, s.toMove, pb.owner, pb.value) === 0) {
          seen++;
          expect(takes(s, m)).toBe(false);
        }
        apply(s, m);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });
});
