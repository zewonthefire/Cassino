// The cards of a build, in the three looks, in every box a build can have: each figure 14 px high at least, whole, beside
// the next one. Without a browser; essais/mise-en-page.mjs then measures the letters really drawn.
import { describe, expect, it } from 'vitest';
import type { Place } from '../src/jeu/convives.ts';
import { ajuster, cadre, geometrie } from '../src/jeu/plan.ts';
import { lire, pointsDe, STYLES, type Bati, type Boite } from '../src/styles/contrat.ts';
import type { Chiffres } from '../src/styles/petites.ts';

type Construction = (b: Bati, z: Boite, serre: boolean, toi: string) => { html: string };
const WINDOWS = [[360, 560], [360, 640], [360, 800], [390, 610], [390, 664], [390, 844], [412, 915], [768, 1024], [1024, 640], [1280, 610], [1280, 800]] as const;
// Narrow figures, tens and aces (the wide ones), points at the corner.
const HANDS = [['4♥', '3♣'], ['10♠', '10♦'], ['5♦', '4♦', '9♣'], ['10♥', '10♠', '10♦'], ['A♥', '9♠', '10♣'], ['6♠', '4♦', '8♥', '2♠'], ['10♥', 'A♠', '9♦', '10♠'], ['7♥', '3♠', '6♦', '4♣', '10♥'], ['5♠', '4♥', '9♦', '6♣', '3♦', '9♥'], ['10♥', '9♠', 'A♦', '8♣', '2♥', '10♦']];

/** Where each figure is in its build, from what the look writes on the page. */
function figures(html: string, cartes: string[], p: Chiffres) {
  return [...html.matchAll(/<span class="petite" style="([^"]+)"/g)].map(([, style], i) => {
    const at = (name: string) => Number(new RegExp(`(?:^|;)${name}:(?:scale\\()?(-?[\\d.]+)`).exec(style)![1]);
    const s = at('transform');
    const { v } = lire(cartes[i]);
    const left = at('left') + at('--fx') * s;
    const top = at('top') + (at('--fy') + at('--rang') * p.dessus) * s;
    return { card: at('left'), left, right: left + (v === '10' ? p.large.dix : v === 'A' ? p.large.as : p.large.chiffre) * at('--rang') * at('--serre') * s, top, high: at('--rang') * p.haut * s };
  });
}

describe.each(STYLES)('the builds of the look %s', (nom) => {
  const load = async () => (await import(`../src/styles/${nom}/construction.ts`)) as { construction: Construction; CHIFFRES: Chiffres };

  it.each(WINDOWS)('%i x %i: every figure is 14 px high, whole, and clear of what hides the top of the cards', async (w, h) => {
    const { construction, CHIFFRES } = await load();
    const f = cadre(w, h);
    let seen = 0;
    for (const n of [2, 3, 4]) {
      const g = geometrie(f.W, f.H, n, f.grand, f.z);
      for (const q of ['moi', ...g.sieges] as Place[])
        for (const cartes of HANDS)
          for (const bloquee of [false, true])
            for (const low of q === 'moi' ? [false, true] : [false]) {
              const box = ajuster(q === 'moi' ? g.rangMoi(low ? 9 : 4) : g.blocs[q], cartes.length, q);
              const { html } = construction({ perso: q === 'moi' ? 'moi' : 'virgule', camp: q === 'moi' ? 'nous' : 'eux', valeur: 10, cartes, bloquee }, box, low, 'Toi');
              const all = figures(html, cartes, CHIFFRES);
              const where = `${n} players, ${q}, ${cartes.join(' ')} in ${box.w.toFixed(0)}x${box.h.toFixed(0)}`;
              const points = cartes.reduce((a, c) => a + pointsDe(c), 0);
              all.forEach((x, i) => {
                seen++;
                expect(x.high * f.z, where).toBeGreaterThanOrEqual(14 * Math.min(1, f.z));
                expect(x.left, where).toBeGreaterThanOrEqual(x.card - 0.1);
                // The next card starts after it; the last one stops before the edge of the build.
                expect(x.right, where).toBeLessThanOrEqual((all[i + 1]?.card ?? box.w) + 0.1);
                expect(x.top + x.high, where).toBeLessThanOrEqual(box.h);
                // The stars stand on the last card, 11 px down; "Toi" on the first one.
                if (points && i === all.length - 1) expect(x.top, where).toBeGreaterThanOrEqual(10);
              });
            }
    }
    expect(seen).toBeGreaterThan(100);
  });

  // Phones between those of the list too: the width left to your build slides with that of the screen.
  it.each([...WINDOWS, [360, 700], [375, 667], [375, 812], [384, 854]] as const)('%i x %i: the cards of your build stay in sight, whole, while you steal others beside it', async (w, h) => {
    const { construction, CHIFFRES } = await load();
    const f = cadre(w, h);
    for (const n of [2, 3, 4]) {
      const g = geometrie(f.W, f.H, n, f.grand, f.z);
      for (const cartes of HANDS) for (const stolen of [1, 2, 3]) {
        const usual = ajuster(g.rangMoi(4), cartes.length, 'moi');
        const box = g.aCote(usual, 4, stolen);
        const seen = (z: Boite) => figures(construction({ perso: 'moi', camp: 'nous', valeur: 10, cartes, bloquee: false }, z, false, 'Toi').html, cartes, CHIFFRES);
        const all = seen(box);
        const where = `${n} players, ${stolen} stolen beside ${cartes.join(' ')} in ${box.w.toFixed(1)}x${box.h.toFixed(0)}, ${usual.w.toFixed(1)} before`;
        expect(all.length, where).toBe(seen(usual).length);
        all.forEach((x, i) => {
          expect(x.high * f.z, where).toBeGreaterThanOrEqual(14 * Math.min(1, f.z));
          expect(x.left, where).toBeGreaterThanOrEqual(x.card - 0.1);
          expect(x.right, where).toBeLessThanOrEqual((all[i + 1]?.card ?? box.w) + 0.1);
        });
      }
    }
  });

  it('one card alone stands against the value', async () => {
    const { construction } = await load();
    const box = { w: 132, h: 63 };
    const at = (cartes: string[]) => Number(/class="petite" style="[^"]*;left:([\d.]+)px/.exec(construction({ perso: 'moi', camp: 'nous', valeur: 6, cartes, bloquee: false }, box, false, 'Toi').html)![1]);
    // Where the first of several cards starts when they fill the box: nothing is further to the left.
    expect(at(['6♥'])).toBeLessThanOrEqual(at(['A♥', '2♣', '3♦']) + 1);
  });
});

it('in the paper theatre, the pocket behind the cards has an edge in the colour of its owner: the inside is as dark as the board', async () => {
  const { construction } = await import('../src/styles/papier/construction.ts');
  for (const camp of ['nous', 'eux'] as const) {
    const { html } = construction({ perso: 'virgule', camp, valeur: 7, cartes: ['4♥', '3♣'], bloquee: false }, { w: 118, h: 58 }, false, 'Toi');
    // The colours themselves are measured on the board by couleurs.test.ts.
    expect([...html.matchAll(/<path class="([\w-]+)"/g)].slice(0, 2).map((x) => x[1])).toEqual(['fond-c', 'tranche-c']);
  }
});
