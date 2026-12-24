// The turn composer against the engine: every legal move can be composed, and nothing else can be confirmed.
import { describe, expect, it } from 'vitest';
import { RANK, Rng, apply, cardName, clone, dealFromDeck, exactMoveKey, fullDeck, legalMovesExhaustive, makeRules, mix, opponentsOf, parseCards, type Move, type Preset, type State } from '@kassino/engine';
import { buttonFaces, composing } from '../src/jeu/phrase.ts';
import { factsFor, factsOf } from '../src/jeu/regles.ts';
import { EMPTY, buttonsFor, prepare, read, touchHand, touchItem, turnOf, unfinished, type Position, type Refusal, type Turn } from '../src/jeu/tour.ts';
import { TEXTS } from '../src/textes.ts';

const GAMES = 260;

/** Positions of simulated games. The players build and steal more than chance would, for rich tables. */
function* positions(preset: string, games: number, seed: number, players: 2 | 3 | 4 = 2): Generator<State> {
  for (let g = 0; g < games; g++) {
    const rng = new Rng(mix(seed, g));
    const s = dealFromDeck(makeRules(preset), rng.shuffle(fullDeck()), players);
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

describe.each([['khasino', 2, GAMES], ['pagat', 2, 60], ['khasino', 3, 50], ['pagat', 3, 25], ['khasino', 4, 50], ['pagat', 4, 25]] as const)('turn composer, %s rules, %i players', (preset, players, games) => {
  it('composes every legal move, in any order, and confirms only legal moves', () => {
    const rng = new Rng(7);
    let seen = 0;
    let composed = 0;
    for (const s of positions(preset, games, 11, players)) {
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
    expect(seen).toBeGreaterThanOrEqual(games * 39);
    expect(composed).toBeGreaterThan(seen);
  }, 120_000);

  it('never confirms an illegal move after random touches, and always answers', () => {
    const rng = new Rng(21);
    for (const s of positions(preset, Math.round(games / 4), 23, players)) {
      const p = prepare(s);
      const legal = new Set(p.moves.map(exactMoveKey));
      const before = JSON.stringify(s);
      const piles = opponentsOf(s, s.toMove).map((x) => s.piles[x]);
      let t = EMPTY;
      for (let i = 0; i < 8; i++) {
        const keys = [...s.loose.map((c) => `L:${c}`), ...s.builds.map((b) => `B:${b.value}`)];
        for (const pile of piles) {
          const top = pile.filter((c) => !t.touched.includes(`P:${c}`)).pop();
          if (top !== undefined) keys.push(`P:${top}`);
        }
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
    expect(refused(table({ hand: '2D 7C', loose: 'AS 5C 4C' }), '2D', ['L:5C', 'L:AS']).text).toBe('Pour construire 8, garde un 8 en main.');
  });
  it('an ace takes no 8: the sum of three cards is said', () => {
    expect(refused(table({ hand: 'AH 9C', loose: '8D 3C' }), 'AH', ['L:8D', 'L:3C'])).toMatchObject({ why: 'tooHigh', text: '1 + 8 + 3 = 12, trop haut.' });
  });
  it('two builds never share a value, and a locked one never changes', () => {
    const s = table({ hand: '3D 8C 7D', loose: '5C', theirs: [8, '6H 2H'] });
    expect(refused(s, '3D', ['L:5C'])).toMatchObject({ why: 'valueTaken' });
  });
});

describe('a refused steal gives a reason that is true under the rules in use', () => {
  it('sets complete groups aside before adding', () => {
    expect(unfinished([5, 5], 5)).toEqual([]);
    expect(unfinished([6, 4, 3], 10)).toEqual([3]);
    expect(unfinished([1, 2, 3, 9], 5)).toHaveLength(2);
    // An ace only takes aces: every other card is unfinished.
    expect(unfinished([8, 1], 1)).toEqual([8]);
  });

  it('5♣ with the 5♦ it takes: the stolen 6 is what does not fit', () => {
    const r = refused(table({ hand: '5C 9D', loose: '5D', pile: '4D 6H' }), '5C', ['L:5D', 'P:6H']);
    expect(r.why).toBe('steal');
  });

  const TOLD: Partial<Record<Refusal['why'], number>> = {};
  it.each([['khasino', 2, 60], ['pagat', 2, 60], ['khasino', 3, 25], ['pagat', 3, 25], ['khasino', 4, 25], ['pagat', 4, 25]] as const)('%s rules, %i players', (preset, players, games) => {
    let seen = 0;
    for (const s of positions(preset, games, 77, players)) {
      const p = prepare(s);
      const rules = factsOf(s.rules);
      const me = s.toMove;
      const tops = opponentsOf(s, me).flatMap((x) => s.piles[x].slice(-1));
      for (const c of s.hands[me]) {
        for (const before of [[], ...s.loose.map((x) => [`L:${x}`]), ...s.builds.map((b) => [`B:${b.value}`])]) {
          if (touchHand(p, EMPTY, c).refusal) continue;
          const one = before.length ? touchItem(p, touchHand(p, EMPTY, c).turn, before[0]) : touchHand(p, EMPTY, c);
          if (one.refusal) continue;
          for (const top of tops) {
            const r = touchItem(p, one.turn, `P:${top}`).refusal;
            if (!r) continue;
            seen++;
            TOLD[r.why] = (TOLD[r.why] ?? 0) + 1;
            const x = RANK[c];
            const base = s.loose.some((y) => RANK[y] === x) || s.builds.some((b) => b.value === x);
            switch (r.why) {
              case 'steal':
                expect(rules.stealAlone).toBe(false);
                expect(p.moves.some((m) => m.card === c && m.steals.includes(top) && !m.take.length && m.type === 'capture')).toBe(false);
                break;
              case 'stealBase':
                expect(rules.stealBase && !base).toBe(true);
                expect(p.moves.some((m) => m.card === c && m.type === 'capture' && m.steals.length > 0)).toBe(false);
                break;
              case 'stealValue':
                expect(rules.stealAlone && RANK[top] !== x).toBe(true);
                break;
              case 'stealNew':
                expect(rules.stealNew || s.builds.some((b) => b.owner === me)).toBe(false);
                break;
              case 'stealRaise':
                expect(rules.stealRaise).toBe(false);
                break;
              case 'stealSum':
                expect(r.terms.reduce((a, b) => a + b, 0)).not.toBe(x);
                break;
              case 'stealOnce':
                expect(rules.stealNext).toBe(false);
                break;
              default:
                expect(['together']).toContain(r.why);
            }
            for (const lang of ['fr', 'en'] as const) for (const line of TEXTS[lang].refuse(s, r, { me, of: () => 'Virgule' })) expect(line).not.toMatch(/undefined|NaN/);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(300);
  }, 60_000);

  it('hardly ever falls back on the vague reason', () => {
    const all = Object.values(TOLD).reduce((a, b) => a + b, 0);
    expect((TOLD.together ?? 0) / all).toBeLessThan(0.05);
  });

  it('the Rules sheet follows the options of the engine', () => {
    const steal = (rules: string) => TEXTS.fr.rulesList(factsOf(makeRules(rules))).find((x) => x.title === 'Voler')!.text;
    expect(steal('khasino')).toContain('jamais seul');
    expect(steal('pagat')).toContain('directement');
    expect(steal('khasino:stealOnCreate=1')).toContain('ou une nouvelle');
    expect(steal('khasino:stealChain=none')).toContain('Une seule carte volée par tas');
    for (const preset of ['khasino', 'pagat'] as Preset[]) for (const lang of ['fr', 'en'] as const) for (const x of TEXTS[lang].rulesList(factsFor(preset))) expect(x.text + (x.lines ?? []).join('')).not.toMatch(/undefined|false|true/);
    expect(TEXTS.fr.presets.changes(factsFor('pagat'))).toHaveLength(6);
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
