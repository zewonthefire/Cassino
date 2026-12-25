// The turn composer against the engine: every legal move can be composed, and nothing else can be confirmed.
import { describe, expect, it } from 'vitest';
import { RANK, Rng, apply, cardName, clone, dealFromDeck, exactMoveKey, fullDeck, legalMovesExhaustive, makeRules, mix, opponentsOf, parseCards, type Move, type Preset, type State } from '@kassino/engine';
import { factsFor, factsOf } from '../src/jeu/regles.ts';
import { lossesOf } from '../src/jeu/partie.ts';
import { buttonFaces, composing } from '../src/jeu/phrase.ts';
import { loadPosition, scripted } from '../src/jeu/positions.ts';
import { EMPTY, buttonsFor, prepare, read, touchHand, touchItem, turnOf, unfinished, whyOf, type Answer, type Position, type Refusal, type Turn } from '../src/jeu/tour.ts';
import { REFUSAL_WORDS, TEXTS, wordCount } from '../src/textes.ts';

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
    expect(refused(table({ hand: '9D 2C', loose: '9S', pile: '4D 5H' }), '9D', ['P:5H'])).toEqual({ why: 'steal', text: '5♥ seul ne fait pas 9.' });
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
  it('the partner’s build, added up to without the card that takes it', () => {
    // 3♦, 4♠ and an ace make the 8 of Virgule bis, and there is no 8 in the hand.
    for (const keys of [['L:4S', 'L:AH', 'B:8'], ['L:AH', 'L:4S', 'B:8']]) {
      const { s } = loadPosition('quatre-constructions')!;
      const r = refused(s, '3D', keys);
      expect(r).toMatchObject({ why: 'partnerNeeds', text: 'Il te faut un 8 en main.' });
    }
  });
});

/** The same, from a test position, with everything that is said. */
function told(position: string, keys: string[], lang: 'fr' | 'en' = 'fr') {
  const { s } = loadPosition(position)!;
  const p = prepare(s);
  let a: Answer = { turn: EMPTY };
  for (const k of keys) a = k[0] === 'H' ? touchHand(p, a.turn, card(k.slice(2))) : touchItem(p, a.turn, k[0] === 'B' ? k : `${k[0]}:${card(k.slice(2))}`);
  const names = { me: 0, of: () => 'Virgule' };
  const v = read(p, a.turn);
  return { done: [...v.done].sort(), options: v.options.length, said: a.refusal ? TEXTS[lang].refuse(s, a.refusal, names) : composing(p, a.turn, v, TEXTS[lang], names, { help: false }) };
}

describe('what the reviewers of cycle 3 found', () => {
  it('a card chosen first: what to touch is named, and that touch does it', () => {
    let named = 0;
    for (const position of ['repos', 'trois-joueurs', 'quatre-joueurs', 'deux-coups', 'vol']) {
      const p = prepare(loadPosition(position)!.s);
      for (const card of p.s.hands[p.s.toMove]) {
        const { turn } = touchHand(p, EMPTY, card);
        const [said] = composing(p, turn, read(p, turn), TEXTS.en, { me: p.s.toMove, of: () => 'Ada' }, { help: true });
        for (const [, on, what] of said.matchAll(/(?:tap|, or) (\S+|(?:the|your) \d+) (to take it|to build \d+|to raise it to \d+)/g)) {
          named++;
          const build = /^(?:the|your) (\d+)$/.exec(on);
          const key = build ? `B:${build[1]}` : `L:${p.s.loose.find((c) => cardName(c) === on)}`;
          const a = touchItem(p, turn, key);
          expect(a.refusal, `${position}: ${said}`).toBeUndefined();
          const after = read(p, a.turn);
          // A capture may have to take more: then the next card is asked for.
          expect((what === 'to take it' ? after.pool : after.options).some((m) => (what === 'to take it' ? m.type === 'capture' : what.startsWith('to build') ? m.type === 'build' && what.endsWith(` ${m.value}`) : m.type === 'takeover' && what.endsWith(` ${m.value}`))), `${position}: ${said}`).toBe(true);
        }
      }
    }
    expect(named).toBeGreaterThan(5);
  });
  it('a second steal is refused: only the move still ticked is named, whole', () => {
    const want = ['2♣ seul ne fait pas 9. Ton 9 prend 9♠ et 3♥ + 6♥ volé.', '2♣ seul ne fait pas 9.'];
    expect(told('vol', ['H:9D', 'L:9S', 'P:6H', 'P:2C']).said).toEqual(want);
    expect(told('repos', ['H:9D', 'L:9S', 'L:3H', 'P:6H', 'P:2C']).said).toEqual(want);
  });
  it('4♣ with 5♦ builds 9: a stolen card cannot go into it', () => {
    expect(told('repos', ['H:4C', 'L:5D', 'P:6H']).said[0]).toMatch(/^Une carte volée ne commence pas une construction\./);
  });
  it('a second step is never ticked on its own', () => {
    expect(told('repos', ['H:9D', 'L:9S', 'L:5D'])).toMatchObject({ options: 0, done: [`L:${card('5D')}`, `L:${card('9S')}`].sort() });
    expect(told('repos', ['H:9D', 'L:9S', 'L:5D', 'L:3H']).said[0]).toBe('Tu construis 8 avec 5♦ + 3♥, puis 9♦ prend 9♠.');
  });
  it('2♦ dropped on 9♠: the sum, and what the 9♠ does', () => {
    expect(told('repos', ['H:2D', 'L:9S']).said[0]).toBe('7 + 2 = 9 : tu reprends le 7 de Virgule avec 2♦, et 9♠ s’y ajoute.');
    expect(told('repos', ['H:2D', 'L:9S'], 'en').said[0]).toBe('7 + 2 = 9: you take over Virgule’s 7 with 2♦, and 9♠ joins it.');
  });
  it('a card that only wants a second build hears so, not that it cannot be laid', () => {
    const s = table({ hand: '4S 9H 7C', loose: '3D', mine: [9, '9D'] });
    s.deal = 1;
    const r = touchHand(prepare(s), EMPTY, card('4S')).refusal!;
    expect(TEXTS.fr.refuse(s, r, { me: 0, of: () => 'Virgule' })).toEqual(['Une seule construction à la fois : prends d’abord ton 9.']);
  });
  it('“+” only adds up: what was stolen is a list, after the build taken and its card', () => {
    const { s, answers } = loadPosition('reprise-subie')!;
    const m = scripted(s, answers[0])!;
    const losses = lossesOf({ before: s, move: m, seat: 1 }, 0);
    const names = { me: 0, of: () => 'Virgule' };
    expect(TEXTS.fr.yourTurnAfter(s, m, names, losses)).toContain('Virgule a pris ton 9 avec 9♥ et volé 6♥ et 7♣. À toi.');
    expect(TEXTS.en.yourTurnAfter(s, m, names, losses)).toContain('Virgule took your 9 with 9♥ and stole 6♥ and 7♣. Your turn.');
  });
  it('the hint says why in four words, and the risk', () => {
    const { s } = loadPosition('repos')!;
    const p = prepare(s);
    const build = p.moves.find((m) => m.type === 'build' && m.value === 9 && !m.preValue && m.take.length)!;
    expect(whyOf(p, build)).toEqual({ reason: { kind: 'keeps', card: card('9D') }, risk: { kind: 'card', value: 9 } });
    expect(TEXTS.fr.advice(s, build, { me: 0, of: () => 'Virgule' }, whyOf(p, build))[0]).toMatch(/Ton 9♦ le prendra\. Risque : un autre 9\.$/);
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
                // By itself. With the top of another pile it may well go.
                expect(p.moves.some((m) => m.card === c && m.steals.length === 1 && m.steals[0] === top && !m.take.length && m.type === 'capture')).toBe(false);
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

  it('steals as long as each card makes the value, but never an uncovered card with another stolen one', () => {
    const touchAll = (s: State, card: string, keys: string[]) => {
      const p = prepare(s);
      let t = touchHand(p, EMPTY, parseCards(card)![0]).turn;
      for (const k of keys) {
        const r = touchItem(p, t, `${k[0]}:${parseCards(k.slice(2))![0]}`);
        if (r.refusal) return r.refusal;
        t = r.turn;
      }
      return read(p, t);
    };
    const chain = touchAll(loadPosition('vols-en-chaine')!.s, '9D', ['L:9S', 'P:5H', 'L:4H', 'P:9C', 'P:6S', 'L:3C']);
    expect('options' in chain && chain.options.map((m) => m.steals.length)).toEqual([3]);
    const three = touchAll(loadPosition('vols-a-trois')!.s, '9D', ['L:9S', 'P:5H', 'P:4C', 'P:9C', 'P:6D', 'L:3H']);
    expect('options' in three && three.options.map((m) => m.steals.length)).toEqual([4]);
    // 5♥ goes with 4♥, 6♦ waits for one of the loose 3s; the 3♠ uncovered under 5♥ would make 9 with that 6♦, and may not.
    const s = loadPosition('vols-a-trois')!.s;
    const c = (text: string) => parseCards(text)!;
    s.loose = c('9S 3H 3C 4H');
    s.piles = [c('5S 8D'), c('2S 3S 5H'), c('2D 6D')];
    s.hands = [c('9D 2C 3D 7H 10S'), c('AS AH AD'), c('10H 10D 10C')];
    const r = touchAll(s, '9D', ['L:9S', 'P:5H', 'L:4H', 'P:6D', 'P:3S']);
    expect('why' in r && r).toMatchObject({ why: 'stealHidden', top: c('3S')[0] });
    for (const lang of ['fr', 'en'] as const) for (const line of TEXTS[lang].refuse(s, { ...(r as Refusal), way: null }, { me: 0, of: () => 'Virgule' })) expect(wordCount(line)).toBeLessThanOrEqual(REFUSAL_WORDS);
  });

  it('hardly ever falls back on the vague reason', () => {
    const all = Object.values(TOLD).reduce((a, b) => a + b, 0);
    expect((TOLD.together ?? 0) / all).toBeLessThan(0.05);
  });

  it('the Rules sheet follows the options of the engine', () => {
    const steal = (rules: string) => TEXTS.fr.rulesList(factsOf(makeRules(rules)), 2).find((x) => x.title === 'Voler')!.text;
    expect(steal('khasino')).toContain('seul ou avec la table');
    expect(TEXTS.fr.rulesList(factsFor('khasino'), 3).find((x) => x.title === 'Voler')!.text).toContain('d’un autre tas adverse');
    expect(steal('khasino:stealFromView=0')).toContain('Un vol combiné');
    expect(steal('pagat')).toContain('directement');
    expect(steal('khasino:stealOnCreate=1')).toContain('en commencer une');
    expect(steal('khasino:stealOnCreate=1')).not.toContain('ni en commencer');
    expect(steal('khasino:stealChain=none')).toContain('Une seule carte volée par tas');
    for (const preset of ['khasino', 'pagat'] as Preset[]) for (const lang of ['fr', 'en'] as const) for (const players of [2, 3, 4] as const) for (const x of TEXTS[lang].rulesList(factsFor(preset), players)) expect(x.text + (x.lines ?? []).join('')).not.toMatch(/undefined|false|true/);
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
            // Drawn as a verb and a small card, never as a bare verb.
            expect(f.drawn).toEqual([expect.stringMatching(/\p{L}$/u), { card: m.card }]);
            expect(f.strong).toBe(p.moves.every((x) => x.card !== m.card || x.type === 'discard'));
          }
        }
      }
    }
    expect(more).toBeGreaterThan(100);
    expect(lays).toBeGreaterThan(100);
  }, 60_000);
});

describe('one card of the hand, nothing touched yet', () => {
  const names = { me: 0, of: () => 'Virgule' };
  const hand = (s: State, name: string) => s.hands[0].find((c) => cardName(c) === name)!;

  it('the button stays light while the card can still take: yellow never gets ahead of a capture', () => {
    // Two 2s in hand, one on the table: by itself 2♥ builds 2, but it can take 2♣.
    const s = clone(loadPosition('repos')!.s);
    const [card, other, there] = parseCards('2H 2S 2C');
    s.hands[0] = [card, other, ...s.hands[0].filter((c) => RANK[c] !== 2)];
    s.piles = s.piles.map((x) => x.filter((c) => RANK[c] !== 2));
    s.hands[1] = s.hands[1].filter((c) => RANK[c] !== 2);
    s.loose = [there, ...s.loose];
    const p = prepare(s);
    const turn = touchHand(p, EMPTY, card).turn;
    const view = read(p, turn);
    for (const lang of ['fr', 'en'] as const) {
      const [face, ...more] = buttonFaces(p, turn, view, TEXTS[lang]);
      expect(more).toEqual([]);
      expect(face.label).toMatch(/2$/);
      expect(face.ready).toBe(false);
    }
    expect(composing(p, turn, view, TEXTS.fr, names, { help: true })[1]).toBe('2♥ : touche 2♣ pour prendre.');
    const both = touchItem(p, turn, `L:${there}`).turn;
    expect(buttonFaces(p, both, read(p, both), TEXTS.fr).every((f) => f.ready)).toBe(true);
  });

  it('the sentence only ever asks for something that does something', () => {
    let named = 0;
    for (const s of positions('khasino', 60, 47, 3)) {
      const p = prepare(s);
      for (const card of s.hands[s.toMove]) {
        const { turn, refusal } = touchHand(p, EMPTY, card);
        if (refusal) continue;
        const view = read(p, turn);
        const who = { me: s.toMove, of: () => 'Virgule' };
        for (const help of [true, false]) for (const x of composing(p, turn, view, TEXTS.fr, who, { help })) {
          expect(x).not.toMatch(/la table|undefined/);
          const on = /touche (?:((?:A|\d+)[♠♥♦♣])|(?:le|ton) (\d+))/.exec(x);
          if (!on) continue;
          expect(help).toBe(true);
          named++;
          const key = on[1] ? `L:${s.loose.find((c) => cardName(c) === on[1])}` : `B:${on[2]}`;
          expect(touchItem(p, turn, key).refusal).toBeUndefined();
        }
      }
    }
    expect(named).toBeGreaterThan(500);
  }, 60_000);

  it('a build of the card alone is never "with 1 cards"', () => {
    const { s } = loadPosition('deux-coups')!;
    const p = prepare(s);
    const alone = p.moves.find((m) => m.card === hand(s, '10♣') && m.type === 'build' && !m.take.length && !m.steals.length && !m.preValue)!;
    for (const t of [TEXTS.fr, TEXTS.en]) for (const x of [...t.mine(s, alone, names), ...t.advice(s, alone, names, whyOf(p, alone))]) expect(x).not.toMatch(/ 1 (cartes|cards)/);
  });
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
