// The three looks follow the same contract (src/styles/contrat.ts), and only the chosen one is downloaded.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '@kassino/bots';
import { geometrie } from '../src/jeu/plan.ts';
import { personaOf } from '../src/jeu/personnages.ts';
import { TABLES } from '../src/jeu/tables.ts';
import { STYLES, styleConnu, type Carte, type Humeur, type NomIcone, type Style, type StyleNom } from '../src/styles/contrat.ts';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));
const names = (css: string) => [...new Set([...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))].sort();
const variables = (nom: StyleNom) => names(readFileSync(join(SRC, `styles/${nom}/variables.css`), 'utf8'));

describe.each(STYLES)('the look %s', (nom) => {
  const load = async () => ((await import(`../src/styles/${nom}/index.ts`)) as { default: Style }).default;
  const cards = ['♠', '♥', '♦', '♣'].flatMap((e) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map((v): Carte => v + e));
  const keys = ['moi', ...LEVELS.map((l) => personaOf(l).drawing).flatMap((x) => [x, `${x}-bis`, `${x}-ter`])];
  /** A drawing made of our own strings: nothing missing in it, every tag closed. */
  const sound = (html: string) => {
    expect(html).not.toMatch(/undefined|NaN|\[object|null/);
    const open = (html.match(/<[a-z][^>]*[^/]>|<[a-z]>/gi) ?? []).filter((t) => !/^<(br|img|input)/.test(t)).length;
    expect(html.match(/<\/[a-z]+>/gi)?.length ?? 0, html.slice(0, 200)).toBe(open);
    expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
  };

  it('draws every card, person, build, case and table', async () => {
    const s = await load();
    expect(s.nom).toBe(nom);
    for (const c of cards) for (const h of [undefined, 70]) sound(s.recto(c, h));
    sound(s.verso());
    for (const cle of keys) {
      for (const mood of ['', 'joue', 'content', 'aie'] as Humeur[]) sound(s.perso(cle, mood));
      sound(s.poing(cle));
      // As many cards as they have, down to the empty hand.
      const long = [0, 1, 2, 3, 4, 5].map((n) => s.poing(cle, n));
      long.forEach(sound);
      const card = (long[1].match(/<rect/g) ?? []).length;
      expect(card).toBeGreaterThan(0);
      expect(long.map((x) => (x.match(/<rect/g) ?? []).length)).toEqual([0, 1, 2, 3, 4, 5].map((n) => n * card));
      expect(s.poing(cle)).toBe(long[5]);
      expect(s.buste(cle).poing.length).toBeGreaterThanOrEqual(2);
      for (const camp of ['nous', 'eux'] as const)
        for (const serre of [false, true]) {
          const b = s.construction({ perso: cle, camp, valeur: 10, cartes: ['4♥', '5♣', 'A♦'], bloquee: serre }, { w: 150, h: 60 }, serre, 'Toi');
          sound(b.html);
          // Flights start from these places.
          expect(b.places.map((p) => p.c)).toEqual(['4♥', '5♣', 'A♦']);
          for (const p of b.places) for (const v of [p.x, p.y, p.s]) expect(Number.isFinite(v)).toBe(true);
          sound(s.mini(cle, camp, 7));
        }
    }
    for (const x of ['menu', 'retour', 'croix', 'regles', 'journal', 'indice', 'prends', 'laisse', 'protege', 'aide', 'langue', 'suite', 'compteur', 'son', 'quitter'] as NomIcone[]) sound(s.icone(x));
    for (const x of ['prends', 'laisse', 'protege'] as const) sound(s.bulleAvec(x));
    for (const x of [s.PAQUET, s.COCHE, s.BULLE, s.LAMPE, s.visages()]) sound(x);
    for (const [W, H, wide] of [[360, 560, false], [390, 844, false], [1280, 800, true]] as const)
      for (const n of [2, 3, 4]) {
        const g = geometrie(W, H, n, wide);
        for (const t of TABLES) for (const x of [s.decor(g, t), s.plateau(g, t), s.vignetteTable(t)]) sound(x);
        for (const camp of ['nous', 'eux'] as const) for (const x of [s.etuiDos(g.etui, camp), s.etuiDevant(g.etui, camp), s.jeton(camp)]) sound(x);
      }
  });

  it('gives a value to every variable the first look has', () => {
    expect(variables('lampe').filter((x) => !variables(nom).includes(x))).toEqual([]);
  });

  it('keeps its rules under its own name, and moves nothing but transform and opacity', () => {
    for (const f of files(join(SRC, 'styles', nom)).filter((x) => x.endsWith('.css'))) {
      const css = readFileSync(f, 'utf8').replace(/\/\*[^]*?\*\//g, '');
      let depth = 0;
      let head = '';
      for (const ch of css) {
        if (ch === '{') {
          if (!depth && !/@font-face/.test(head)) for (const x of head.split(',')) expect(x.trim(), f).toMatch(new RegExp(`^\\[data-style='${nom}'\\]|^@`));
          depth++;
          head = '';
        } else if (ch === '}') {
          depth--;
          head = '';
        } else if (ch === ';' && !depth) head = '';
        else if (!depth) head += ch;
      }
      expect(css).not.toMatch(/backdrop-filter|infinite/);
      for (const [, what] of css.matchAll(/transition:\s*([^;}]+)/g)) for (const x of what.split(/,(?![^(]*\))/)) expect(x.trim(), f).toMatch(/^(transform|opacity|none|var\(--)/);
    }
  });
});

it('only the loader asks for a look, one at a time', () => {
  for (const f of files(SRC).filter((x) => /\.tsx?$/.test(x) && !/styles\/(lampe|dimanche|papier)\//.test(x) && !x.endsWith('charger.ts')))
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/(from|import\()\s*'[^']*\/(lampe|dimanche|papier)\//);
  expect(readFileSync(join(SRC, 'styles/charger.ts'), 'utf8')).not.toMatch(/^import [^\n]*(lampe|dimanche|papier)\//m);
});

it('a look this version does not know is the first one', () => {
  expect([styleConnu('papier'), styleConnu('neon'), styleConnu(undefined)]).toEqual(['papier', 'lampe', 'lampe']);
});
