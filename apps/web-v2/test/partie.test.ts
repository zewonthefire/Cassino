// Games around the engine: saving, what is drawn, the table's layout, the prepared positions, the words.
import { describe, expect, it } from 'vitest';
import { LEVELS, type Order } from '@kassino/bots';
import { Rng, cardName, exactMoveKey, legalMovesExhaustive, mix, parseCards, score, teamOf, type State } from '@kassino/engine';
import { givenOf, harm, newGame, nextSlot, justAfter, lossesOf, nextSeat, openerOf, places, playOn, playedElsewhere, restore, rewind, resultOf, roundOf, saidTo, seatAfter, seated, showFirst, showNext, sinceMine, type Game, type Result, type Shown } from '../src/jeu/partie.ts';
import { guestsAt, personGuest, placeOf, placesOf, sameNames, seatAt, tableOf, usualAt, type Place, type Players } from '../src/jeu/convives.ts';
import { cleanName, recordKey } from '../src/jeu/memoire.ts';
import { linesOf, peopleOf, repliesOf, type ReplyKind } from '../src/jeu/personnages.ts';
import { POSITION_NAMES, flaws, loadPosition, scripted } from '../src/jeu/positions.ts';
import { factsFor } from '../src/jeu/regles.ts';
import { EMPTY, cardsOf as wonBy, prepare, touchHand, touchItem, whyOf } from '../src/jeu/tour.ts';
import { voices } from '../src/jeu/voix.ts';
import { REFUSAL_WORDS, TEXTS, wordCount } from '../src/textes.ts';

/** Whole games with random moves, builds and steals more often than chance. `crowd`: cards are laid whenever they can be. */
function* games(n: number, seed: number, crowd = false, players: Players = 2): Generator<Game> {
  for (let i = 0; i < n; i++) {
    const rng = new Rng(mix(seed, i));
    let g = newGame({ level: 'regular', players, seed: mix(seed, i, 1), seat: i % players });
    yield g;
    while (!g.s.done) {
      const moves = legalMovesExhaustive(g.s);
      const rich = moves.filter((m) => crowd ? m.type === 'discard' : m.type === 'build' || m.type === 'takeover' || m.steals.length > 0);
      g = playOn(g, rich.length && rng.float() < (crowd ? 1 : 0.6) ? rng.pick(rich) : rng.pick(moves));
      yield g;
    }
  }
}
const cardsOf = (s: State) => [...s.hands.flat(), ...s.stock, ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles.flat()];

describe('saving', () => {
  it('replays a saved game to the same state and the same table', () => {
    for (const g of [...games(30, 3), ...games(8, 3, false, 3), ...games(8, 3, false, 4)]) {
      if (g.log.length % 7) continue;
      const again = restore(JSON.parse(JSON.stringify(g.saved)));
      expect(again.s).toEqual(g.s);
      expect(again.shown).toEqual(g.shown);
      expect(again.log.length).toBe(g.log.length);
    }
  });

  it('refuses a saved move that is not legal', () => {
    const g = newGame({ level: 'regular', seed: 5, seat: 0 });
    const m = legalMovesExhaustive(g.s)[0];
    const other = g.s.hands[1][0];
    expect(() => restore({ ...g.saved, moves: [{ ...m, card: other }] })).toThrow(/illegal/);
  });
});

describe('what is drawn', () => {
  it('never moves a loose card, and shows each once', () => {
    let last: Game | null = null;
    for (const g of [...games(30, 4), ...games(10, 4, false, 3), ...games(10, 4, false, 4)]) {
      const on = g.shown.slots.filter((c) => c !== null);
      expect(on.slice().sort()).toEqual(g.s.loose.slice().sort());
      if (last && g.log.length === last.log.length + 1) {
        for (const c of g.s.loose) if (last.s.loose.includes(c)) expect(g.shown.slots.indexOf(c)).toBe(last.shown.slots.indexOf(c));
        const m = g.log[g.log.length - 1].move;
        if (m.type === 'discard' && !g.s.done) expect(g.shown.slots.indexOf(m.card)).toBe(nextSlot(last.shown, m.pre));
      }
      last = g;
    }
  });

  it('shows the state right after a move: no new cards, nothing picked up yet', () => {
    for (const g of [...games(30, 5), ...games(10, 5, false, 3), ...games(10, 5, false, 4)]) {
      const e = g.log[g.log.length - 1];
      if (!e) continue;
      const mid = justAfter(e.before, e.move);
      expect(cardsOf(mid).length).toBe(40);
      expect(mid.deal).toBe(e.before.deal);
      if (g.s.deal === e.before.deal && !g.s.done) {
        expect(mid.loose).toEqual(g.s.loose);
        expect(mid.piles).toEqual(g.s.piles);
      }
      if (e.move.type === 'discard') expect(mid.loose).toContain(e.move.card);
      expect(showNext(g.shown, mid).slots.length).toBeGreaterThanOrEqual(0);
    }
  });

  it('a card played leaves its hole while the move is told, then the hand closes up', () => {
    let closed = 0;
    for (const g of games(20, 6)) {
      const hand = g.s.hands[g.saved.seat];
      const last = g.log.at(-1);
      // Nothing known of the turn before, as after a resume: no hole.
      expect(places(g, g.s)).toHaveLength(hand.length);
      if (last?.seat !== g.saved.seat || last.before.deal !== g.s.deal || g.s.done) continue;
      const row = last.before.hands[g.saved.seat];
      const now = places(g, g.s, row);
      expect(now.length).toBe(row.length);
      expect(now.indexOf(null)).toBe(places(g, last.before, row).indexOf(last.move.card));
      expect(places(g, g.s, hand)).toEqual(now.filter((c) => c !== null));
      closed++;
    }
    expect(closed).toBeGreaterThan(200);
  });
});

describe('around the table', () => {
  it('goes to the right, with the partner across', () => {
    for (const n of [2, 3, 4] as Players[]) {
      for (let me = 0; me < n; me++) {
        expect(Array.from({ length: n }, (_, i) => placeOf((me + i) % n, me, n))).toEqual(placesOf(n));
        for (let x = 0; x < n; x++) expect(seatAt(placeOf(x, me, n), me, n)).toBe(x);
        if (n < 3) continue;
        expect(placeOf((me + 1) % n, me, n)).toBe('droite');
        const t = tableOf(newGame({ level: 'casual', players: n, seat: me }).saved);
        expect(t.partner).toBe(n === 4 ? (me + 2) % 4 : null);
      }
    }
  });

  it('gives the same level twice another name and another colour', () => {
    for (const levels of [['rookie', 'rookie', 'rookie'], ['casual', 'sharp', 'casual'], ['sharp', 'casual', 'sharp'], ['deep', 'deep', 'master']]) {
      const places: Place[] = ['droite', 'face', 'gauche'];
      const guests = guestsAt(4, (p) => levels[places.indexOf(p)]);
      expect(guests.map((g) => g.level)).toEqual(levels);
      expect(new Set(guests.map((g) => g.cle)).size).toBe(3);
      expect(new Set(guests.map((g) => g.name.fr)).size).toBe(3);
      expect(new Set(guests.map((g) => g.name.en)).size).toBe(3);
    }
    expect(guestsAt(3, () => 'regular').map((g) => g.name)).toEqual([{ fr: 'Virgule', en: 'Digit' }, { fr: 'Tiret', en: 'Dash' }]);
    // Everybody the game can name: a name belongs to one level only, and none is long enough to be cut beside a face.
    for (const lang of ['fr', 'en'] as const) {
      const all = LEVELS.flatMap((l) => peopleOf(l).map((x) => x[lang]));
      expect(new Set(all).size).toBe(3 * LEVELS.length);
      for (const name of all) expect(name).toMatch(/^\p{L}{4,8}$/u);
    }
  });

  it('sends another of the three people of a level at each game, always with the same face, never two of one colour', () => {
    const colour = (cle: string) => (cle.endsWith('-bis') ? 'bis' : cle === 'malice-ter' ? 'gourmand' : cle.endsWith('-ter') ? 'malice' : cle);
    const faces = new Map<string, string>();
    for (const a of LEVELS) {
      expect([0, 1, 2].map((turn) => guestsAt(2, () => a, turn)[0].name)).toEqual(peopleOf(a));
      for (const b of LEVELS) for (const c of LEVELS) for (const turn of [0, 1, 2]) {
        const guests = guestsAt(4, (p) => ({ droite: a, face: b, gauche: c })[p as 'face'], turn);
        expect(new Set(guests.map((g) => colour(g.cle))).size).toBe(3);
        for (const g of guests) {
          expect(peopleOf(g.level)).toContainEqual(g.name);
          expect(faces.get(g.name.fr) ?? g.cle).toBe(g.cle);
          faces.set(g.name.fr, g.cle);
        }
      }
    }
    // Kept with the game: whoever resumes it finds the same people.
    const g = newGame({ level: 'regular', players: 3, seat: 0, turn: 1 });
    expect(tableOf(restore(JSON.parse(JSON.stringify(g.saved))).saved).guests.map((x) => x?.name.fr)).toEqual([undefined, 'Tiret', 'Crayon']);
  });

  it('two people on one phone: names, the move before, and who leads next', () => {
    const people = [{ n: 1 as const, name: 'Naledi' }, { n: 2 as const, name: '' }];
    let g = newGame({ level: '', people, seat: 0, seed: 8 });
    expect(g.saved.levels).toEqual(['', '']);
    expect(tableOf(g.saved).guests[1]?.name).toEqual({ fr: 'Joueur 2', en: 'Player 2' });
    expect(tableOf({ ...g.saved, seat: 1 }).guests[0]?.name.fr).toBe('Naledi');
    while (!g.s.done) {
      const before = g;
      g = playOn(g, legalMovesExhaustive(g.s)[0]);
      expect(rewind(g).s).toEqual(before.s);
      expect(rewind(g).shown).toEqual(before.shown);
    }
    expect(voices(g.log, 0, g.saved.levels).every((v) => !v.line && !v.cry && !v.slap)).toBe(true);
    // Whoever won, the other one opens the next game, and the one after goes back to the first.
    const second = newGame({ level: '', people: seated(people, openerOf(g.saved)), seat: 0 });
    expect(second.saved.people!.map((p) => p.n)).toEqual([2, 1]);
    expect(seated(second.saved.people!, openerOf(second.saved)).map((p) => p.n)).toEqual([1, 2]);
    expect(seated(people, null)).toEqual(people);
    expect(['  Léa  Marie-Louise', 'A♠ <b>', 7].map(cleanName)).toEqual(['Léa Marie-Lo', 'A b', '']);
  });

  it('a sentence counts the cards won as the case does: the one played too', () => {
    let seen = 0;
    for (const g of [...games(60, 31), ...games(20, 32, true), ...games(20, 33, false, 4)]) {
      const e = g.log.at(-1);
      if (e?.move.type !== 'capture') continue;
      const names = { me: (e.seat + 1) % g.saved.players, of: () => 'Virgule' };
      for (const lang of ['fr', 'en'] as const) for (const x of [...TEXTS[lang].theirs(e.before, e.move, names), ...TEXTS[lang].did(e.before, e.move, names)]) {
        const all = /(?:gagne|gagné|wins|won) (\d+)/.exec(x);
        if (all) expect(Number(all[1]), x).toBe(justAfter(e.before, e.move).piles[e.seat].length - e.before.piles[e.seat].length);
        // Counted without it, the number would not be the one that shows on the case.
        if (!e.move.preValue) expect(x).not.toMatch(/(prend|pris|takes|took) \d+ (cartes?|cards?) (avec|with)/);
        if (all) seen++;
      }
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('two players: the other one opens the second deal, then the next game', () => {
    let g = newGame({ level: 'regular', seed: 5, seat: 0 });
    while (g.s.deal === 1) g = playOn(g, legalMovesExhaustive(g.s)[0]);
    expect(g.log.length).toBe(20);
    expect([g.log[0].seat, g.log[19].seat, g.s.toMove]).toEqual([0, 1, 1]);
    g = playOn(g, legalMovesExhaustive(g.s)[0]);
    // Two moves in a row: both are told again to whoever was waiting.
    expect([sinceMine(g, 0), sinceMine(g, 1)]).toEqual([2, 0]);
    expect(roundOf(g.log, 0)).toEqual(g.log.slice(-2));
    expect(rewind(g, 2).s).toEqual(g.log[19].before);
    expect(restore(JSON.parse(JSON.stringify(g.saved))).s).toEqual(g.s);
    expect(seatAfter(openerOf(g.saved))).toBe(1);
    expect(seatAfter(1)).toBe(0);
    expect(seatAfter(null)).toBeUndefined();
  });

  it('a game saved in its second deal before the opener changed is still there, and ends as it began', () => {
    const { alternate, ...before } = newGame({ level: 'regular', seed: 5, seat: 0 }).saved;
    expect(alternate).toBe(true);
    let g = restore({ ...before, alternate: false });
    const old = (n: number) => {
      while (g.log.length < n) g = playOn(g, legalMovesExhaustive(g.s)[0]);
      const { alternate: _, ...saved } = g.saved;
      return saved;
    };
    // Still in the first deal: today's rule. In the second one: the same player opened both, down to a move taken back.
    expect(restore(old(19)).saved.alternate).toBe(true);
    const at = restore(old(25));
    expect(at.s).toEqual(g.s);
    expect(at.log[20].seat).toBe(0);
    expect(rewind(at, 6).saved.alternate).toBe(false);
  });

  it('keeps one record per table, whichever side the opponents sit on', () => {
    const at = (droite: string, gauche: string, face = 'rookie') => (p: Place) => ({ droite, gauche, face, moi: '' })[p];
    expect(recordKey(3, at('casual', 'sharp'))).toBe(recordKey(3, at('sharp', 'casual')));
    expect(recordKey(4, at('casual', 'sharp'))).not.toBe(recordKey(4, at('casual', 'sharp', 'deep')));
    expect(new Set([recordKey(2, () => 'casual'), recordKey(3, () => 'casual'), recordKey(4, () => 'casual')]).size).toBe(3);
  });

  it('remembers everything lost since the last turn, and counts the end like the engine', () => {
    let two = 0;
    for (const players of [3, 4] as Players[]) {
      for (const g of games(40, 60 + players, false, players)) {
        const me = g.saved.seat;
        if (g.s.done) {
          const r = resultOf(g);
          const points = score(g.s);
          expect(r.mine).toBe(points[me]);
          expect(r.won).toBe(points.every((x, seat) => teamOf(g.s, seat) === teamOf(g.s, me) || x < points[me]));
          expect(nextSeat(g)).toBeGreaterThanOrEqual(0);
          expect(nextSeat(g)).toBeLessThan(players);
          continue;
        }
        if (g.s.toMove !== me) continue;
        const since = roundOf(g.log, me);
        expect(since.length).toBeLessThan(players);
        const lost = since.flatMap((e) => lossesOf(e, me));
        const mark = g.log.map((e) => e.seat === me).lastIndexOf(true);
        if (mark < 0) continue;
        // My build is gone from the table exactly when a loss says so, or when my partner took it for us.
        const mine = justAfter(g.log[mark].before, g.log[mark].move).builds.find((b) => b.owner === me);
        const still = g.s.builds.some((b) => b.owner === me);
        const saved = since.some((e) => teamOf(g.s, e.seat) === teamOf(g.s, me) && e.move.type === 'capture' && e.move.value === mine?.value);
        if (mine) expect(still || saved || lost.some((l) => l.from === me && l.build === mine.value)).toBe(true);
        if (lost.length > 1) two++;
      }
    }
    expect(two).toBeGreaterThan(20);
  });
});

describe('prepared positions', () => {
  it.each(POSITION_NAMES)('%s is a possible table, and its touches are accepted', (name) => {
    const p = loadPosition(name)!;
    expect(flaws(p.s)).toEqual([]);
    const pos = prepare(p.s);
    let t = EMPTY;
    let refused = false;
    if (p.levels) expect(p.levels.length).toBe(p.s.hands.length);
    for (const k of p.touches) {
      const a = k[0] === 'H' ? touchHand(pos, t, Number(k.slice(2))) : touchItem(pos, t, k);
      refused = !!a.refusal;
      t = a.turn;
    }
    expect(refused).toBe(name === 'refus');
    if (name === 'reprise-subie') expect(pos.moves.some(p.answers[0])).toBe(true);
  });
});

describe('words', () => {
  it('refuses in fifteen words at most in both languages', () => {
    const rng = new Rng(9);
    const seen = new Set<string>();
    for (const g of games(40, 8)) {
      if (g.s.done) continue;
      const p = prepare(g.s);
      for (let i = 0; i < 6; i++) {
        const card = rng.pick(g.s.hands[g.s.toMove]);
        const one = touchHand(p, EMPTY, card);
        const keys = [...g.s.loose.map((c) => `L:${c}`), ...g.s.builds.map((b) => `B:${b.value}`)];
        let a = one;
        for (let k = 0; k < 3 && keys.length && !a.refusal; k++) a = touchItem(p, a.turn, rng.pick(keys));
        if (!a.refusal) continue;
        seen.add(a.refusal.why);
        for (const lang of ['fr', 'en'] as const) {
          for (const line of TEXTS[lang].refuse(g.s, a.refusal, { me: 0, of: () => 'Virgule' })) {
            expect(line).not.toMatch(/undefined|NaN/);
            expect(wordCount(line), line).toBeLessThanOrEqual(REFUSAL_WORDS);
          }
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it('tells every move in full sentences, never with a hole', () => {
    let i = 0;
    for (const g of [...games(40, 10), ...games(15, 10, false, 3), ...games(15, 10, false, 4)]) {
      const e = g.log[g.log.length - 1];
      i++;
      if (!e) continue;
      for (const lang of ['fr', 'en'] as const) {
        const t = TEXTS[lang];
        const n = g.saved.players;
        const me = (e.seat + 1 + (i % (n - 1))) % n;
        const names = { me, of: (x: number) => ['Virgule', 'Brume', 'Malice', 'Gourmand'][x] };
        const losses = lossesOf(e, me);
        for (const l of losses) if (l.build !== undefined || l.cards.length) expect(teamOf(e.before, l.from)).not.toBe(teamOf(e.before, e.seat));
        for (const line of [...t.yourTurnAfter(e.before, e.move, names, losses, ([undefined, 'idle', 'first'] as const)[i % 3]), ...t.advice(e.before, e.move, names, whyOf(prepare(e.before), e.move)), ...t.mine(e.before, e.move, { ...names, me: e.seat }), ...t.theirs(e.before, e.move, names), t.bubble(e.before, e.move, names)]) {
          expect(line).toMatch(/[.!]$/);
          expect(line, exactMoveKey(e.move)).not.toMatch(/undefined|NaN|\b0 (cartes?|cards?)\b|\b1 (cartes|cards)\b| (build|construit|construis) 0/);
        }
      }
    }
  });

  it('speaks a few times in a game, only with lines the character has', () => {
    let lines = 0;
    let n = 0;
    for (const g of [...games(30, 12), ...games(15, 12, false, 3), ...games(15, 12, false, 4)]) {
      if (!g.s.done) continue;
      n++;
      const v = voices(g.log, g.saved.seat, g.saved.levels);
      expect(v.length).toBe(g.log.length);
      for (const x of v) {
        if (!x.line) continue;
        lines++;
        // A partner never teases.
        expect(teamOf(g.s, x.line.seat)).not.toBe(teamOf(g.s, g.saved.seat));
        for (const lang of ['fr', 'en'] as const) expect(linesOf('regular', lang, x.line.kind)[x.line.pick]).toBeTruthy();
      }
    }
    expect(n).toBe(60);
    expect(lines).toBeLessThanOrEqual(3 * n);
  });
});

describe('what the reviewers of cycle 4 found', () => {
  const NAMES = ['Virgule', 'Brume', 'Malice', 'Gourmand'];
  const result = (mine: number, a: number, b: number): Result => {
    const best = Math.max(mine, a, b);
    return { mine, theirs: Math.max(a, b), rank: 1 + [a, b].filter((x) => x > mine).length, tied: [a, b].includes(mine), won: mine > Math.max(a, b), first: [mine, a, b].flatMap((x, i) => (x === best ? [i] : [])) };
  };

  it('three players: two leaders level are both named, and a gap is never read as a score', () => {
    const { fr, en } = TEXTS;
    const both = ['Tiret', 'Virgule'];
    expect(fr.verdict(result(0, 4, 4), 3, both)).toBe('Égalité en tête : Tiret et Virgule, 4 points');
    expect(en.verdict(result(0, 4, 4), 3, ['Dash', 'Digit'])).toBe('Level at the top: Dash and Digit, 4 points');
    expect(fr.rank(result(0, 4, 4), both)).toBe('Troisième : tu as 0 point, les premiers en ont 4.');
    expect(fr.rank(result(0, 7, 0), ['Virgule'])).toBe('Deuxième à égalité : tu as 0 point, le premier en a 7.');
    expect(en.rank(result(3, 4, 0), ['Digit'])).toBe('Second: you have 3 points, the winner has 4.');
    expect(fr.verdict(result(3, 3, 1), 3, ['Virgule'])).toBe('Égalité en tête, 3 points');
    expect(fr.rank(result(3, 3, 1), ['Virgule'])).toBe('Tu es à égalité avec Virgule.');
    expect(fr.verdict(result(5, 1, 1), 3, [])).toBe('Tu gagnes avec 5 points');
    expect(fr.verdict(result(4, 4, 4), 4, [])).toBe('Égalité, 4 partout');
  });

  it('with three or four players, every wording of a steal says who is robbed', () => {
    let seen = 0;
    for (const g of [...games(25, 21, false, 3), ...games(25, 21, false, 4)]) {
      const e = g.log[g.log.length - 1];
      const taken = e ? [...e.move.preSteals, ...e.move.steals] : [];
      if (!taken.length) continue;
      seen++;
      const { seat, before, move } = e;
      const robbed = [...new Set(taken.map((c) => before.piles.findIndex((x) => x.includes(c))))];
      for (const lang of ['fr', 'en'] as const) {
        const t = TEXTS[lang];
        for (let me = 0; me < g.saved.players; me++) {
          const names = { me, of: (x: number) => NAMES[x] };
          const said = me === seat ? t.mine(before, move, names) : [...t.theirs(before, move, names), ...t.yourTurnAfter(before, move, names, lossesOf(e, me)).slice(0, 3)];
          for (const line of said) for (const x of robbed) expect(line).toMatch(x === me ? /de ton tas|t’a volé|te vole|your pile|from you\b/ : new RegExp(NAMES[x]));
          for (const line of said) expect(line).not.toMatch(/ à (?:Virgule|Brume|Malice|Gourmand) à (?:son|ton) |Tu vole /);
        }
      }
    }
    expect(seen).toBeGreaterThan(150);
  });

  it('your turn opens on what your side lost: a stolen card is said to be yours, and your partner’s are theirs by name', () => {
    const seen = { mine: 0, both: 0 };
    for (const g of [...games(25, 21, false, 3), ...games(60, 21, false, 4)]) {
      const e = g.log.at(-1);
      if (!e) continue;
      for (let me = 0; me < g.saved.players; me++) {
        const robbed = lossesOf(e, me).filter((l) => l.cards.length);
        if (!robbed.length) continue;
        if (robbed.some((l) => l.from === me)) seen[robbed.length > 1 ? 'both' : 'mine']++;
        // Every wording, down to the shortest: a phone often has no room for another one.
        for (const lang of ['fr', 'en'] as const) for (const how of [undefined, 'idle', 'first'] as const) {
          for (const line of TEXTS[lang].yourTurnAfter(e.before, e.move, { me, of: (x) => NAMES[x] }, lossesOf(e, me), how)) {
            for (const l of robbed) expect(line).toMatch(l.from === me ? /de ton tas|t’a volé|your pile|from you\b/ : new RegExp(NAMES[l.from]));
            expect(line).not.toMatch(/ a t’a | a volé t’a |volé à toi/);
          }
        }
      }
    }
    expect(seen.mine).toBeGreaterThan(100);
    expect(seen.both).toBeGreaterThan(20);
    // The table of the reviewers: 10♠ takes 10♥ from you and 10♦ from your partner.
    const { s, answers } = loadPosition('vol-aux-deux')!;
    const m = scripted(s, answers[0])!;
    const said = (lang: 'fr' | 'en') => TEXTS[lang].yourTurnAfter(s, m, { me: 0, of: (x) => NAMES[x] }, lossesOf({ before: s, move: m, seat: 1 }, 0)).at(-1);
    expect(said('fr')).toBe('Brume t’a volé 10♥ et volé 10♦ à Malice avec 10♠.');
    expect(said('en')).toBe('Brume stole 10♥ from you and stole 10♦ from Malice with 10♠.');
  });

  it('the shortest sentence of a build that grows never says that one begins', () => {
    for (const g of games(25, 22, false, 4)) {
      const e = g.log[g.log.length - 1];
      if (!e || (e.move.type !== 'build' && e.move.type !== 'takeover')) continue;
      const joined = e.before.builds.find((b) => b.value === e.move.value);
      if (!joined) continue;
      const names = { me: e.seat, of: (x: number) => NAMES[x] };
      expect(TEXTS.en.theirs(e.before, e.move, { ...names, me: (e.seat + 1) % 4 }).at(-1)).not.toMatch(/ builds |their \d+ now/);
      const mine = TEXTS.fr.mine(e.before, e.move, names).at(-1)!;
      expect(mine).not.toMatch(/Tu construis|c’est ton/);
      if (joined.owner !== e.seat) expect(mine).toContain(`le ${joined.value} de ${NAMES[joined.owner]}`);
    }
  });

  it('what one player lost in a round is said in two short lines, build after build', () => {
    // Two lines at most, the name on the second one.
    expect(TEXTS.fr.taken([{ by: 1, from: 0, build: 9, cards: [14] }], 'Malice', true)).toEqual(['Ton 9', ', pris', 'par Malice']);
    expect(TEXTS.fr.taken([{ by: 2, from: 0, build: 10, cards: [], ours: true }], 'Gourmand', true)).toEqual(['Ton 10', ', pris par Gourmand', 'pour vous deux']);
    expect(TEXTS.en.taken([{ by: 1, from: 2, build: 4, raised: true, cards: [] }], 'Malice', false)).toEqual(['Their 4', ', raised', 'by Malice']);
    // Two of them in a round: one print for both; whoever took each has it written beside them.
    const two = [{ by: 1, from: 2, build: 4, raised: true, cards: [5] }, { by: 3, from: 2, build: 8, cards: [15] }];
    expect(TEXTS.fr.taken(two, 'Malice', false)).toEqual(['Ses 4 et 8', '', 'perdus']);
    expect(TEXTS.en.taken([two[0], { ...two[1], build: 4 }], 'Malice', false)).toEqual(['Their two 4s', '', 'are gone']);
  });

  it('two people: an emoji is one letter, and the same name twice is noticed', () => {
    expect(personGuest({ n: 1, name: '🦁 Leo' }).initiale).toBe('🦁');
    expect(personGuest({ n: 1, name: 'élodie' }).initiale).toBe('É');
    expect(sameNames({ n: 1, name: 'Ana' }, { n: 2, name: 'ana' })).toBe(true);
    expect(sameNames({ n: 1, name: 'Joueur 2' }, { n: 2, name: '' })).toBe(true);
    expect(sameNames({ n: 1, name: '' }, { n: 2, name: '' })).toBe(false);
  });

  it('a game played further in another tab is not written over', () => {
    const [first, ...rest] = [...games(1, 23)];
    const [one, two] = [rest[0], rest[2]];
    expect(playedElsewhere(two.saved, one)).toBe(true);
    expect(playedElsewhere(one.saved, two)).toBe(false);
    expect(playedElsewhere(null, two)).toBe(true);
    expect(playedElsewhere(null, first)).toBe(false);
  });

  it('a partner never teases, and the rules begin with the game in progress', () => {
    const kinds: ReplyKind[] = ['hello', 'wellPlayed', 'haibo', 'eish', 'ebanah', 'hurry', 'hurryYou'];
    for (const lang of ['fr', 'en'] as const) for (const k of kinds) expect(repliesOf('sharp', lang, k, true)).toEqual(repliesOf('rookie', lang, k, true));
    expect(repliesOf('sharp', 'fr', 'eish', true)).not.toContain('Pauvre de toi.');
    const facts = factsFor('khasino');
    expect(TEXTS.fr.rulesList(facts, 3)[0].text).toContain('13 cartes chacun');
    expect(TEXTS.fr.rulesList(facts, 3).flatMap((x) => x.lines ?? [])).not.toContain('Plus de cartes : 2 points.');
    expect(TEXTS.fr.rulesList(facts, 4)[0].text).toContain('ton partenaire est en face');
    expect(TEXTS.fr.rulesList(facts, 2)[0].text).toContain('deux fois');
  });
});

describe('following a game with several others (cycle 5)', () => {
  const NAMES = ['Virgule', 'Brume', 'Malice', 'Gourmand'];
  const names = (g: Game) => ({ me: g.saved.seat, of: (x: number) => NAMES[x] });

  it('a move of the round starts with its verb, and never says who holds what now', () => {
    let long = 0;
    for (const g of [...games(8, 61, false, 4), ...games(20, 61, true, 4)]) {
      const e = g.log.at(-1);
      if (!e || e.seat === g.saved.seat) continue;
      const fr = TEXTS.fr.did(e.before, e.move, names(g));
      const en = TEXTS.en.did(e.before, e.move, names(g));
      for (const x of fr) expect(x).toMatch(/^a (posé|pris|gagné|construit|ajouté|agrandi|repris) .*\.$/);
      for (const x of en) expect(x).toMatch(/^(laid|took|won|built|added|grew) .*\.$/);
      expect([...fr, ...en].join()).not.toMatch(/c’est son|C’est son|rejoint|now/);
      if (fr.some((x) => /\+\d/.test(x))) long++;
    }
    expect(long).toBeGreaterThan(0);
  });

  it('the few words beside whoever played tell everything your side lost, and count cards as the case does', () => {
    let [both, partners, counted] = [0, 0, 0];
    for (const g of [...games(100, 71, false, 4), ...games(40, 72, true, 4)]) {
      const e = g.log.at(-1);
      if (!e || e.seat === g.saved.seat) continue;
      const me = g.saved.seat;
      const lost = lossesOf(e, me);
      const cards = lost.flatMap((l) => l.cards);
      const build = lost.find((l) => l.build !== undefined);
      const won = wonBy(e.before, e.move).length;
      for (const lang of ['fr', 'en'] as const) {
        const pieces = TEXTS[lang].trace(e.before, e.move, names(g));
        const words = pieces.map((x) => (typeof x === 'string' ? x : 'long' in x ? x.long : '')).join(' ');
        if (build) expect(pieces).toContainEqual({ build: build.build, seat: build.from });
        // Each card by itself, or how many of them.
        if (cards.length) expect(cards.every((c) => pieces.some((x) => typeof x === 'object' && 'card' in x && x.card === c)) || new RegExp(`\\b${cards.length}\\b`).test(words)).toBe(true);
        if (build && cards.length) both++;
        // Whose: the person's own, or their side's, never one for the other.
        const mine = lost.some((l) => l.from === me && (l === build || !build));
        if (build && build.from !== me) {
          partners++;
          expect(words).toMatch(lang === 'fr' ? /votre/ : /your team’s/);
        } else if (mine && lost.length === 1) expect(words).not.toMatch(/votre|vous|team/);
        if (!lost.length && e.move.type === 'capture' && /^(a pris|took) \d/.test(words)) {
          counted++;
          expect(words).toBe(lang === 'fr' ? `a pris ${won} cartes` : `took ${won} cards`);
        }
      }
    }
    expect(both).toBeGreaterThan(10);
    expect(partners).toBeGreaterThan(10);
    expect(counted).toBeGreaterThan(10);
  });

  it('your turn opens on what just happened, and the very first game still says to touch a card', () => {
    const { s, answers } = loadPosition('reprise-montee')!;
    const m = scripted(s, answers[0])!;
    const who = { me: 0, of: () => 'Virgule' };
    const said = (how?: 'idle' | 'first') => TEXTS.fr.yourTurnAfter(s, m, who, lossesOf({ before: s, move: m, seat: 1 }, 0), how);
    expect(said()).toContain('Virgule a repris ton 7 avec 3♣. À toi.');
    // No room for « À toi. »: it goes, what happened stays.
    expect(said().at(-1)).toBe('Virgule a repris ton 7 avec 3♣.');
    expect(said('first')[0]).toMatch(/À toi\. Touche une carte\.$/);
    // Then « Touche une carte » goes, and never what happened: not even in the very first game.
    expect(said('first')).toContain('Virgule a repris ton 7 avec 3♣. À toi.');
    expect(said('first').at(-1)).toBe('Virgule a repris ton 7 avec 3♣.');
    for (const how of [undefined, 'idle', 'first'] as const) for (const x of said(how)) expect(x).toMatch(/^Virgule /);
  });

  it('every wording of a big move is true: what was stolen, the step before, and how many cards', () => {
    const seen = { more: 0, stolen: 0, step: 0, among: 0, pair: 0 };
    for (const g of [...games(40, 71, false, 3), ...games(40, 72, false, 4), ...games(15, 73, true, 3), ...games(15, 74, true, 4)]) {
      const e = g.log.at(-1);
      // A lone card laid or taken has nothing to get wrong: only the moves with something to sum up.
      if (!e || e.move.take.length + e.move.steals.length + e.move.preValue < 2) continue;
      const { before, move: m, seat } = e;
      const taken = [...m.preSteals, ...m.steals];
      const robbed = [...new Set(taken.map((c) => before.piles.findIndex((x) => x.includes(c))))];
      for (let me = 0; me < g.saved.players; me++) {
        if (me === seat) continue;
        for (const lang of ['fr', 'en'] as const) {
          const lines = TEXTS[lang].did(before, m, { me, of: (x) => NAMES[x] });
          for (const x of lines) {
            expect(x).not.toMatch(/ 1 cartes| 1 cards|undefined|NaN/);
            if (taken.length) {
              seen.stolen++;
              expect(x).toMatch(/vol[ée]|tas|stole|pile/);
              if (robbed.includes(me)) expect(x).toMatch(/de ton tas|t’a volé|à toi|your pile|from you\b/);
              else if (robbed.length === 1) expect(x).toContain(NAMES[robbed[0]]);
              else expect(x).not.toMatch(/ton tas|à toi|from you\b/);
              // Everybody robbed is named, however short the line.
              for (const v of robbed) expect(x).toMatch(v === me ? /ton tas|t’a volé|à toi|your pile|from (.* and )?you\b/ : new RegExp(NAMES[v]));
              // "8♥ and 8♦ from your pile" would say that both were: only stolen cards stand together before that.
              const pair = /(?<!\+ )((?:A|10|[2-9])[♠♥♦♣]) (?:et|and) (?:A|10|[2-9])[♠♥♦♣] (?:de ton tas|du tas|volé à|from)/.exec(x);
              if (pair) {
                seen.pair++;
                expect(taken.map(cardName)).toContain(pair[1]);
              }
            } else expect(x).not.toMatch(/vol[ée]|stole/);
            if (m.preValue) {
              seen.step++;
              // Two verbs: the build first, then the card.
              expect(x).toMatch(/^(a (agrandi|construit|ajouté)|grew|built|added) .*(puis| et |,|then| and )/);
              expect(x).toContain(String(m.preValue));
            }
            const more = /^(.*) \+(\d+)( avec| with|\.)/.exec(x);
            if (more) {
              seen.more++;
              expect(m.preValue + m.steals.length).toBe(0);
              const listed = more[1].match(/(A|10|[2-9])[♠♥♦♣]/g)!.map((c) => parseCards(c.replace('♠', 'S').replace('♥', 'H').replace('♦', 'D').replace('♣', 'C'))![0]);
              const all = m.type === 'build' ? [m.card, ...m.take] : m.take;
              for (const c of listed) expect(all).toContain(c);
              expect(listed.length + Number(more[2])).toBe(all.length);
            }
            const among = /(?:gagné|won) (\d+) (?:cartes?|cards?) (?:avec|with) [^,]*, (dont|including|\d+ stolen)/.exec(x);
            if (among) {
              seen.among++;
              expect(Number(among[1])).toBe(wonBy(before, m).length);
            }
          }
        }
      }
    }
    const { pair, ...often } = seen;
    for (const n of Object.values(often)) expect(n).toBeGreaterThan(5);
    expect(pair).toBeGreaterThan(0);
  });

  it('the build your partner takes is said, and costs nothing', () => {
    let seen = 0;
    for (const g of games(30, 62, false, 4)) {
      const e = g.log.at(-1);
      if (!e) continue;
      const given = givenOf(e, g.saved.seat);
      if (!given.length) continue;
      seen++;
      expect(e.seat).toBe((g.saved.seat + 2) % 4);
      expect(lossesOf(e, g.saved.seat)).toEqual([]);
      expect(harm(e, g.saved.seat)).toBe(0);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('three different characters unless chosen, never the level on trial', () => {
    for (const level of LEVELS) for (const players of [3, 4] as const) {
      const around = placesOf(players).slice(1).map((p) => usualAt(level, p));
      expect(new Set(around).size).toBe(players - 1);
      expect(usualAt(level, 'droite')).toBe(level);
      expect(around.slice(1)).not.toContain('deep');
    }
  });

  it('an order to the partner follows the game: it ends when it is done, and survives a reload', () => {
    const with_ = (g: Game, order: Order) => ({ ...g, saved: { ...g.saved, order } });
    const seen = new Set<string>();
    for (const g of games(12, 63, false, 4)) {
      if (g.s.done) continue;
      const me = g.saved.seat;
      const move = legalMovesExhaustive(g.s)[0];
      const mate = g.s.toMove === (me + 2) % 4;
      for (const order of ['leave', 'take', 'protect'] as const) {
        const after = playOn(with_(g, order), move);
        const kept = !after.s.done && (order === 'protect' || (order === 'take' ? !mate : after.s.builds.some((b) => b.owner === me)));
        expect(saidTo(after)).toEqual(kept ? { order, by: me } : undefined);
        expect(restore(after.saved).saved.order).toBe(after.saved.order);
        seen.add(`${order}${kept}`);
      }
    }
    expect(seen.size).toBe(6);
  });
});
