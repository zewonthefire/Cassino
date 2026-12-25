// Where everything lies, at every size and for every number of players: nothing outside, nothing over anything, targets
// large enough for a finger. Without a browser; essais/mise-en-page.mjs then checks what the browser makes of it.
import { describe, expect, it } from 'vitest';
import type { Place } from '../src/jeu/convives.ts';
import { ajuster, cadre, geometrie, meets, menue, placeDe, placesPour, rond, type Box, type Geometrie, type Occupe } from '../src/jeu/plan.ts';
import { CH, CW } from '../src/styles/contrat.ts';

// The windows of essais/mise-en-page.mjs, and a tablet.
const WINDOWS = [[360, 560], [360, 640], [390, 610], [390, 664], [390, 844], [412, 915], [768, 1024], [1024, 640], [1280, 610], [1280, 800], [1440, 900]] as const;
const cases = WINDOWS.flatMap(([w, h]) => [2, 3, 4].map((n) => [w, h, n] as const));
const others = (g: Geometrie) => g.sieges;
const box = (c: { x: number; y: number; s: number; h?: number }): Box => ({ x: c.x, y: c.y, w: CW * c.s, h: (c.h ?? CH) * c.s });
const within = (b: Box, z: Box, air = 0) => b.x >= z.x - air && b.y >= z.y - air && b.x + b.w <= z.x + z.w + air && b.y + b.h <= z.y + z.h + air;

describe.each(cases)('%i x %i, %i players', (w, h, n) => {
  const f = cadre(w, h);
  const g = geometrie(f.W, f.H, n, f.grand, f.z);
  const screen = { x: 0, y: 0, w: f.W, h: f.H };
  const seats: Place[] = ['moi', ...others(g)];
  /** On the glass, whatever the game is enlarged by. */
  const px = (x: number) => x * f.z;
  const cases = Object.fromEntries(seats.map((q) => [q, { ...g.etuis[q], w: g.etui.w, h: g.etui.h }])) as Record<Place, Box>;
  const most = n === 2 ? 10 : 8;

  it('the board is in the middle, whole; what each one won is outside, against them', () => {
    expect(within(g.zone, screen)).toBe(true);
    expect(g.zone.x + g.zone.w / 2).toBeCloseTo(f.W / 2);
    for (const q of seats) {
      expect(within(cases[q], screen), q).toBe(true);
      expect(meets(cases[q], g.zone), `the case of ${q} touches the board`).toBe(false);
      for (const p of seats) if (p !== q) expect(meets(cases[q], cases[p]), `the cases of ${p} and ${q}`).toBe(false);
    }
    // The order of play goes to the right: droite on the right, the partner across, gauche on the left.
    if (n > 2) expect(cases.gauche.x + cases.gauche.w).toBeLessThan(cases.droite.x);
    expect(cases.moi.y).toBeGreaterThan(g.zone.y + g.zone.h);
  });

  it('loose cards and builds stay on the board, and never touch each other', () => {
    for (let k = 1; k <= most; k++) {
      const cards = g.libres(placesPour(k)).map(box);
      expect(cards.length).toBeGreaterThanOrEqual(k);
      const rows = [...others(g).map((q) => g.blocs[q]), g.rangMoi(placesPour(k))];
      cards.forEach((a, i) => {
        expect(within(a, g.zone), `card ${i} of ${k}`).toBe(true);
        for (const b of cards.slice(i + 1)) expect(meets(a, b, -0.5), `two of ${k} cards`).toBe(false);
        for (const b of rows) expect(meets(a, b, -0.5), `card ${i} of ${k} and a build`).toBe(false);
      });
      rows.forEach((a, i) => {
        expect(within(a, g.zone)).toBe(true);
        for (const b of rows.slice(i + 1)) expect(meets(a, b)).toBe(false);
      });
    }
  });

  it('a card laid on the board moves no other, up to four', () => {
    const at = (k: number) => g.libres(placesPour(k)).map((p) => `${p.x} ${p.y}`);
    for (const k of [1, 2, 3]) expect(at(k)).toEqual(at(4));
  });

  it('each card has a place of its own, the first four from the middle; it keeps its row when the board makes room', () => {
    for (let k = 4; k <= most; k++) {
      const places = g.libres(k);
      const taken = places.map((_, slot) => placeDe(slot, places));
      expect([...taken].sort((a, b) => a - b), `${k} cards`).toEqual(places.map((_, i) => i));
      expect(taken.slice(0, 4)).toEqual([1, 2, 0, 3]);
      if (k === most) continue;
      const row = (n: number, slot: number) => {
        const all = g.libres(n);
        return all[placeDe(slot, all)].y > all[0].y + 4;
      };
      for (let slot = 0; slot < k; slot++) if (slot < 4) expect(row(k + 1, slot), `card ${slot}, from ${k} to ${k + 1}`).toBe(row(k, slot));
    }
  });

  it('a loose card is whole and has room for a finger, small or not; its rank is 16 px high at least', () => {
    for (let k = 4; k <= most; k++) for (const p of g.libres(k)) {
      expect(px((CW + 2 * p.t) * p.s), `${k} cards, across`).toBeGreaterThanOrEqual(48);
      expect(px(CH * p.s), `${k} cards, down`).toBeGreaterThanOrEqual(43.9);
      // Baloo 2 writes a figure 0.63 as high as its size; the usual drawing has it at 37.
      const small = menue(g, p.s)?.rang ?? null;
      expect(px((small ? parseFloat(small) : 37) * p.s) * 0.63).toBeGreaterThanOrEqual(15.9);
    }
  });

  it('on your own row, what you steal and the card to lay never cover the value of your build, nor a loose card', () => {
    for (let k = 1; k <= most; k++) {
      const all = placesPour(k);
      const free = g.libres(all).map(box);
      const row = ajuster(g.rangMoi(all), 4, 'moi');
      const mine: Occupe = { ...row, tete: row.w > 150 ? 52 : 40 };
      for (const own of [null, mine]) for (const cards of [1, 2, 3]) {
        const laid = g.tonRang(all, cards, own).map(box);
        for (const a of laid) {
          expect(within(a, g.zone, 1), `${cards} on your row, ${k} loose`).toBe(true);
          if (own) expect(a.x, 'over the value').toBeGreaterThanOrEqual(own.x + own.tete - 0.01);
          for (const b of free) expect(meets(a, b, -1), `${cards} on your row over one of ${k} loose cards`).toBe(false);
        }
      }
    }
  });

  it('a build is as wide as its cards, on its owner’s side of the row', () => {
    for (const q of seats) for (const cards of [1, 2, 4, 6, 9]) {
      const row = g.blocs[q];
      const b = ajuster(row, cards, q);
      expect(within(b, row)).toBe(true);
      expect(px(b.h)).toBeGreaterThanOrEqual(43.9);
      if (q === 'gauche') expect(b.x).toBe(row.x);
      if (q === 'droite') expect(b.x + b.w).toBeCloseTo(row.x + row.w);
    }
  });

  it('the whole hand is on the screen, 44 px of each card in sight', () => {
    for (let k = 1; k <= (n === 3 ? 13 : 10); k++) {
      const hand = g.main(k).map(box);
      hand.forEach((a, i) => {
        expect(within(a, screen, 4), `card ${i} of ${k}`).toBe(true);
        const next = hand.find((b, j) => j > i && Math.abs(b.y - a.y) < 12);
        expect(px(Math.min(a.w, next ? next.x - a.x : a.w)), `card ${i} of ${k}, across`).toBeGreaterThanOrEqual(43.9);
        const below = hand.find((b) => b.y > a.y + 20 && b.x < a.x + a.w && b.x + b.w > a.x);
        expect(px(Math.min(a.h, below ? below.y - a.y : a.h)), `card ${i} of ${k}, down`).toBeGreaterThanOrEqual(43.9);
        expect(meets({ ...a, h: 10 }, cases.moi, -2), 'the case hides a card of the hand').toBe(false);
      });
      // Whole cards, 48 px to touch with the space around them; the tallest phone has nothing left to cover.
      const plan = g.main(k);
      for (const p of plan) if (p.rang) expect(px(CW * p.s + 2 * p.t! * p.s), 'to touch, across').toBeGreaterThanOrEqual(46.9);
      // Chosen in the upper row, a card shows whole; those that covered it go down under it, 48 px still in sight.
      for (const p of plan) if (p.couvert) for (const q of plan) if (q.rang === 'bas' && Math.abs(q.x - p.x) < CW * p.s) {
        const top = q.y + p.pousse!;
        expect(px(top - (p.y - p.leve + CH * p.s)), 'under the chosen card').toBeGreaterThanOrEqual(0);
        expect(px(g.H - top), 'left on the screen').toBeGreaterThanOrEqual(47.9);
      }
    }
  });

  it('buttons are 48 px at least and clear of the case, of the sentence and of each other', () => {
    const talk = { ...g.message, w: rond(f.grand), h: rond(f.grand) };
    const menu = { ...g.menu, w: rond(f.grand), h: rond(f.grand) };
    const answers = [1, 2, 3].flatMap(g.reponses);
    for (const b of [...answers, talk, menu, g.indice]) expect(px(Math.min(b.w, b.h))).toBeGreaterThanOrEqual(43.9);
    expect(px(g.valider.h)).toBeGreaterThanOrEqual(f.z < 1 ? 43.9 : 48);
    for (const b of [...answers, talk]) {
      expect(within(b, screen)).toBe(true);
      expect(meets(b, cases.moi), 'over your case').toBe(false);
      expect(meets(b, g.zone), 'over the board').toBe(false);
    }
    // Up to three answers, 8 px apart, and the bubble stays beside them whatever their number.
    for (const m of [1, 2, 3]) {
      const row = [...g.reponses(m), talk];
      expect(row.length).toBe(m + 1);
      row.forEach((a, i) => row.slice(i + 1).forEach((b) => expect(Math.max(b.x - a.x - a.w, a.x - b.x - b.w), `${m} answers`).toBeGreaterThanOrEqual(i < m && b !== talk ? 7.9 : 5.9)));
      // The first one lies in the place of Confirm.
      expect(row[0].x).toBeGreaterThanOrEqual(g.valider.x - 0.01);
    }
    // 12 px between an answer and the cards, the chosen one risen: a slip of the finger plays nothing.
    for (let k = 1; k <= (n === 3 ? 13 : 10); k++) for (const p of g.main(k)) {
      const corner = (Math.sin((Math.abs(p.r) * Math.PI) / 180) * CW * p.s) / 2;
      expect(px(p.y - corner - p.leve - (g.valider.y + g.valider.h)), `${k} cards`).toBeGreaterThanOrEqual(11.9);
    }
    expect(meets(g.phrase, g.zone)).toBe(false);
    expect(meets(g.phrase, cases.moi, -1)).toBe(false);
  });
});

it('the lowest phones differ from the high ones without a jump', () => {
  for (const n of [2, 3, 4]) for (let h = 560; h < 844; h += 4) {
    const [a, b] = [h, h + 4].map((x) => geometrie(375, x, n));
    for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(a.zone[k] - b.zone[k])).toBeLessThan(6);
    expect(CH * a.sp).toBeGreaterThan(50);
  }
});
