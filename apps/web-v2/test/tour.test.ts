// The turn composer against the engine: every legal move can be composed, and nothing else can be confirmed.
import { describe, expect, it } from 'vitest';
import { Rng, apply, cardName, clone, dealFromDeck, exactMoveKey, fullDeck, legalMovesExhaustive, makeRules, mix, parseCards, type Move, type State } from '@kassino/engine';
import { buttonFaces, composing } from '../src/jeu/phrase.ts';
import { EMPTY, buttonsFor, prepare, read, touchHand, touchItem, turnOf, type Position, type Turn } from '../src/jeu/tour.ts';
import { TEXTS } from '../src/textes.ts';

const GAMES = 260;

/** Positions of simulated two-player games. The players build and steal more than chance would, for rich tables. */
function* positions(preset: string, games: number, seed: number): Generator<State> {
  for (let g = 0; g < games; g++) {
    const rng = new Rng(mix(seed, g));
    const s = dealFromDeck(makeRules(preset), rng.shuffle(fullDeck()), 2);
    while (!s.done) {
      yield s;
      const moves = legalMovesExhaustive(s);
      const rich = moves.filter((m) => m.type === 'build' || m.type === 'takeover' || m.steals.length > 0);
      const pick = rich.length && rng.float() < 0.6 ? rng.pick(rich) : rng.pick(moves);
      apply(s, pick);
    }
  }
}

/** Every move the buttons can lead to, however many questions they ask. */
function reachable(options: Move[], path: string[] = []): Set<Move> {
  const out = new Set<Move>();
  const row = buttonsFor(options, path);
  expect(row.length).toBeLessThanOrEqual(3);
  for (const b of row) {
    if (b.kind === 'play') out.add(b.move);
    else for (const m of reachable(options, [...path, b.key])) out.add(m);
  }
  return out;
}

/** Touches the hand card and the items of a move in a random order; pile cards from the top down. */
function compose(p: Position, m: Move, rng: Rng): Turn {
  const steps: string[] = rng.shuffle(['H', ...p.items.get(m)!]);
  const depth = (k: string) => {
    const c = Number(k.slice(2));
    const pile = p.s.piles.find((x) => x.includes(c))!;
    return pile.length - pile.indexOf(c);
  };
  const piles = steps.filter((k) => k[0] === 'P').sort((a, b) => depth(a) - depth(b));
  let t = EMPTY;
  for (const k of steps) {
    const key = k[0] === 'P' ? piles.shift()! : k;
    const a = key === 'H' ? touchHand(p, t, m.card) : touchItem(p, t, key);
    if (a.refusal) throw new Error(`refused ${key} of ${exactMoveKey(m)}: ${a.refusal.why}`);
    t = a.turn;
  }
  return t;
}

describe.each([['khasino', GAMES], ['pagat', 60]] as const)('turn composer, %s rules', (preset, games) => {
  it('composes every legal move, in any order, and confirms only legal moves', () => {
    const rng = new Rng(7);
    let seen = 0;
    let composed = 0;
    for (const s of positions(preset, games, 11)) {
      seen++;
      const p = prepare(s);
      const legal = new Set(legalMovesExhaustive(s).map(exactMoveKey));
      for (const m of p.moves) {
        expect(read(p, turnOf(p, m)).options).toContain(m);
        const v = read(p, compose(p, m, rng));
        const can = reachable(v.options);
        expect(can.has(m)).toBe(true);
        for (const x of can) expect(legal.has(exactMoveKey(x))).toBe(true);
        composed++;
      }
    }
    expect(seen).toBeGreaterThan(games * 39);
    expect(composed).toBeGreaterThan(seen);
  }, 120_000);

  it('never confirms an illegal move after random touches, and always answers', () => {
    const rng = new Rng(21);
    for (const s of positions(preset, Math.round(games / 4), 23)) {
      const p = prepare(s);
      const legal = new Set(p.moves.map(exactMoveKey));
      const before = JSON.stringify(s);
      const pile = s.piles[1 - s.toMove];
      let t = EMPTY;
      for (let i = 0; i < 8; i++) {
        const keys = [...s.loose.map((c) => `L:${c}`), ...s.builds.map((b) => `B:${b.value}`)];
        const top = pile.filter((c) => !t.touched.includes(`P:${c}`)).pop();
        if (top !== undefined) keys.push(`P:${top}`);
        const hand = rng.float() < 0.4 || !keys.length;
        const card = rng.pick(s.hands[s.toMove]);
        const a = hand ? touchHand(p, t, card) : touchItem(p, t, rng.pick(keys));
        // Every touch does something the screen can show: a new turn, a refusal or a pulse.
        expect(a.turn !== t || a.refusal !== undefined || a.pulse !== undefined).toBe(true);
        if (a.refusal) expect(a.turn).toBe(t);
        t = a.turn;
        const v = read(p, t);
        if (t.card !== null || t.touched.length) expect(v.pool.length).toBeGreaterThan(0);
        for (const m of reachable(v.options)) {
          expect(legal.has(exactMoveKey(m))).toBe(true);
          expect(m.card).toBe(t.card);
          for (const k of t.touched) expect(p.items.get(m)!.has(k)).toBe(true);
        }
      }
      expect(JSON.stringify(s)).toBe(before);
    }
  }, 60_000);
});

const card = (text: string) => parseCards(text)[0];
/** A second-deal table with these cards; whatever else is needed lies in the opponent's hand. */
function table(o: { hand: string; loose: string; mine?: [number, string]; theirs?: [number, string]; pile?: string }): State {
  const s = clone(positions('khasino', 1, 5).next().value as State);
  const all = (t = '') => (t ? parseCards(t) : []);
  s.hands = [all(o.hand), []];
  s.loose = all(o.loose);
  s.builds = [o.mine && { value: o.mine[0], owner: 0, cards: all(o.mine[1]), sets: 1 }, o.theirs && { value: o.theirs[0], owner: 1, cards: all(o.theirs[1]), sets: 1 }].filter((b) => !!b);
  s.piles = [[], all(o.pile)];
  s.stock = [];
  s.deal = 2;
  s.toMove = 0;
  const used = [...s.hands[0], ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles[1]];
  s.hands[1] = fullDeck().filter((c) => !used.includes(c)).slice(0, 8);
  return s;
}
/** The first answer that is a refusal, touching the cards in this order. */
function refused(s: State, hand: string, keys: string[]) {
  const p = prepare(s);
  let a = touchHand(p, EMPTY, card(hand));
  for (const k of keys) {
    if (a.refusal) break;
    a = touchItem(p, a.turn, k[0] === 'B' ? k : `${k[0]}:${card(k.slice(2))}`);
  }
  expect(a.refusal).toBeDefined();
  return { why: a.refusal!.why, text: TEXTS.fr.refuse(s, a.refusal!, { me: 0, of: () => 'Virgule' }).at(-1) };
}

describe('the reason of a refusal is the rule that forbids it', () => {
  it('a pile card with nothing else', () => {
    expect(refused(table({ hand: '9D 2C', loose: '9S', pile: '4D 5H' }), '9D', ['P:5H'])).toEqual({ why: 'steal', text: 'On ne vole pas une carte seule.' });
  });
  it('a capture with no card of its value on the table', () => {
    expect(refused(table({ hand: '9D 2C', loose: '4S 7C', pile: '4D 5H' }), '9D', ['L:4S', 'P:5H'])).toMatchObject({ why: expect.stringMatching(/stealBase|tooHigh/) });
    expect(refused(table({ hand: '9D 2C', loose: '4S 7C', pile: '4D 5H' }), '9D', ['P:5H', 'L:4S'])).toMatchObject({ why: 'steal' });
  });
  it('a stolen card in a new build', () => {
    expect(refused(table({ hand: '3D 9C', loose: 'AS 2C', pile: '4D 5H' }), '3D', ['L:AS', 'P:5H'])).toMatchObject({ why: 'stealNew', text: 'Une carte volée ne commence pas une construction.' });
  });
  it('the sum counts every card touched', () => {
    expect(refused(table({ hand: '2D 7C', loose: 'AS 5C 4C' }), '2D', ['L:5C', 'L:AS']).text).toBe('Construire 8 demande un 8 en main.');
  });
  it('two builds never share a value, and a locked one never changes', () => {
    const s = table({ hand: '3D 8C 7D', loose: '5C', theirs: [8, '6H 2H'] });
    expect(refused(s, '3D', ['L:5C'])).toMatchObject({ why: 'valueTaken' });
  });
});

describe('sentences and buttons', () => {
  it('always say what else is lit, name a card that is laid, and keep yellow for the rest', () => {
    const names = { me: 0, of: () => 'Virgule' };
    let more = 0;
    let lays = 0;
    for (const s of positions('khasino', 40, 31)) {
      const p = prepare(s);
      for (const m of p.moves) {
        const turn = turnOf(p, m);
        const v = read(p, turn);
        for (const lang of ['fr', 'en'] as const) {
          const t = TEXTS[lang];
          const said = composing(p, turn, v, t, names, { help: true });
          for (const x of said) expect(x).not.toMatch(/: \.|undefined|NaN| {2}/);
          if (v.bigger && v.options.length === 1 && v.possible.size) {
            more++;
            // What is lit only because of a step before is in every wording.
            const pre = [...v.possible].filter((k) => !p.moves.some((x) => x.card === m.card && !x.preValue && p.items.get(x)!.has(k)));
            if (pre.length && turn.touched.length) for (const x of said) expect(x).toMatch(/Possible|could first|Also/);
          }
          for (const f of buttonFaces(p, turn, v, t, true)) {
            if (f.button.kind !== 'play') continue;
            expect(f.label).not.toBe(t.confirm);
            if (f.button.move.type !== 'discard') continue;
            lays++;
            expect(f.label).toContain(cardName(f.button.move.card));
            expect(f.strong).toBe(false);
          }
          for (const f of buttonFaces(p, turn, v, t)) {
            if (f.button.kind !== 'play' || f.button.move.type !== 'discard') continue;
            expect(f.label).toContain(cardName(f.button.move.card));
            expect(f.strong).toBe(p.moves.every((x) => x.card !== m.card || x.type === 'discard'));
          }
        }
      }
    }
    expect(more).toBeGreaterThan(100);
    expect(lays).toBeGreaterThan(100);
  }, 60_000);
});

describe('steps', () => {
  it('replaces the hand card and cancels on a second touch', () => {
    const s = clone(positions('khasino', 1, 5).next().value as State);
    const p = prepare(s);
    const [a, b] = s.hands[0];
    const one = touchHand(p, EMPTY, a).turn;
    expect(one.card).toBe(a);
    const two = touchHand(p, one, b).turn;
    expect(two.card).toBe(b);
    expect(touchHand(p, two, b).turn).toEqual(EMPTY);
  });
});
