// The three looks on the three tables: everything that must be read or recognised stays readable on each. The colours
// are read from each look's own variables.css. 3:1 for a shape, 4.5:1 for text (WCAG 2.2, 1.4.11 and 1.4.3), 7:1 for
// the rank of a card. What is not one flat colour is measured at its bounds: both ends of a gradient, and what lies
// under something see-through at its lightest and at its darkest.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '@kassino/bots';
import { personaOf } from '../src/jeu/personnages.ts';
import { TABLES, knownTable, type TableLook } from '../src/jeu/tables.ts';
import { STYLES, type StyleNom } from '../src/styles/contrat.ts';

type Rgba = [number, number, number, number];
const parse = (x: string): Rgba | null => {
  const hex = /^#([0-9a-f]{6})$/i.exec(x);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const f = /^(?:rgba?\()?([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)?$/.exec(x);
  return f && (f.slice(1).map((n) => (n === undefined ? 1 : Number(n))) as Rgba);
};
/** `top` seen through, over `ground`; `alpha` when the colour itself says nothing about it. */
const over = (top: Rgba, ground: Rgba, alpha = top[3]): Rgba => [0, 1, 2].map((i) => top[i] * alpha + ground[i] * (1 - alpha)).concat(1) as Rgba;
const light = ([r, g, b]: Rgba) => {
  const [x, y, z] = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
};
const contrast = (a: Rgba, b: Rgba) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** How light it looks, 0 to 100 (CIE L*), to eyes that do not tell red from green (deuteranopia, Machado 2009). */
const lightness = (c: Rgba) => {
  const [r, g, b] = c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const seen = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]].map(([x, y, z]) => Math.min(1, Math.max(0, x * r + y * g + z * b)));
  const y = 0.2126 * seen[0] + 0.7152 * seen[1] + 0.0722 * seen[2];
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
};

/** The variables of a look on a table: those of the look, then what the table changes. */
function colours(style: StyleNom, table: TableLook) {
  const css = readFileSync(new URL(`../src/styles/${style}/variables.css`, import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  const vars: Record<string, string> = {};
  for (const [, selectors, block] of css.matchAll(/([^{}]*)\{([^}]*)\}/g))
    if (selectors.split(',').some((x) => x.includes(`[data-style='${style}']`) && (!x.includes('[data-table=') || x.includes(`[data-table='${table}']`))))
      for (const [, name, value] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars[name] = value.trim();
  return (name: string): Rgba => {
    const value = vars[name];
    const same = value && /^var\(--([\w-]+)\)$/.exec(value);
    const c = same ? colours(style, table)(same[1]) : value && parse(value);
    if (!c) throw new Error(`${style}, ${table}: --${name} is ${value ?? 'missing'}`);
    return c;
  };
}

const looks = STYLES.flatMap((s) => TABLES.map((t) => [s, t] as const));
describe.each(looks)('%s, table %s', (style, table) => {
  const c = colours(style, table);
  const all = (...names: string[]) => names.map(c);
  const at = (least: number, what: string, fronts: Rgba[], grounds: Rgba[]) =>
    it(`${what}: ${least}:1`, () => {
      for (const f of fronts) for (const g of grounds) expect(contrast(f, g), `${f} on ${g}`).toBeGreaterThanOrEqual(least);
    });
  const zone = all('zone-clair', 'zone', 'zone-sombre');
  const cloth = all('table', 'table-bas');
  const room = all('piece', 'piece-haut', 'piece-milieu');
  const people = ['moi', ...LEVELS.map((l) => personaOf(l).drawing), 'bis'];

  at(7, 'the rank of a card, black', all('encre'), all('papier', 'papier-haut'));
  at(7, 'the rank of a card, red', all('rouge'), all('papier', 'papier-haut'));
  at(4.5, 'its big suit, lower on the card, where the paper is darker', all('encre', 'rouge'), all('papier-bas'));
  at(7, 'the rank of a card in the half-light', all('encre-eteinte', 'rouge-eteint'), all('papier-eteint'));
  at(3, 'a card on the board, and in your hand', all('papier', 'papier-bas', 'papier-eteint'), [...zone, ...cloth]);

  at(3, 'the frame of what can be touched and of what is chosen', all('action'), zone);
  at(3, 'the tick inside its ring, the tab around its card', all('action'), all('encre'));
  at(4.5, 'Confirm', all('encre'), all('action-haut', 'action-bas'));
  at(4.5, 'Confirm with nothing to do yet', all('eteint-texte'), all('eteint'));
  at(3, 'the star of a point', all('points'), all('points-fond'));

  // The rim is a light band between two dark sides. Seen from the cloth or from the board, it shows the area even empty.
  at(3, 'the rim of the board', all('zone-bord-haut', 'zone-bord-bas'), [c('zone'), c('zone-sombre'), ...cloth]);
  // Under the lamp, the board and the table have nearly the same hue: only how light they are sets them apart for a colour-blind person.
  if (style === 'lampe')
    it('the board is lighter than the table around it, colour-blind or not: 12 points of lightness, 8 at its edge', () => {
      for (const g of cloth) {
        expect(lightness(c('zone')) - lightness(g), `zone on ${g}`).toBeGreaterThanOrEqual(12);
        expect(lightness(c('zone-sombre')) - lightness(g), `its edge on ${g}`).toBeGreaterThanOrEqual(8);
      }
    });

  // In the paper theatre it is the other way round, a hollow in the table: darkest where it meets the table.
  if (style === 'papier')
    it('the board is darker than the table around it, colour-blind or not: 12 points of lightness at its edge, 8 inside', () => {
      for (const g of cloth) {
        expect(lightness(g) - lightness(c('zone-sombre')), `its edge on ${g}`).toBeGreaterThanOrEqual(12);
        expect(lightness(g) - lightness(c('zone')), `zone on ${g}`).toBeGreaterThanOrEqual(8);
      }
    });

  at(4.5, 'a count or a value on the colour of each person', all('encre'), all(...people));
  at(3, 'the colour of each person: their case on the cloth, their build on the board', all(...people), [...zone, ...cloth]);

  // The sentence lies where the cloth is already at its darkest (each look's table.ts, the last stop of the cloth), and
  // the light under it never goes past 24 % (jeu/plan.ts, `lumieres`; composants/Fond.tsx, LUEUR).
  const lit = [c('table-bas'), over(c('lueur'), c('table-bas'), 0.24)];
  at(4.5, 'the sentence', all('papier'), lit);
  at(4.5, 'quiet text on the table', all('doux'), cloth);
  at(4.5, 'text on the room, quiet or not', all('sur-piece', 'sur-piece-doux'), room);
  // Around the game. What is really drawn under each word of a page is measured by essais/contrastes.mjs.
  at(4.5, 'words on a panel of a page', all('sur-panneau', 'sur-panneau-doux'), room.map((x) => over(c('panneau'), x)));
  at(4.5, 'quiet words on a sheet, and on a row set in it', all('encre-douce', 'encre', 'rouge'), all('papier', 'papier-creux'));
  at(4.5, 'the main button while a level is on its way', all('encre'), all('attente', 'attente-clair'));
  // Labels are see-through: at worst they lie over the round light behind a face, at its strongest (95 %).
  const bright = [...room, ...cloth].map((x) => over(c('lumiere'), x, 0.95));
  at(4.5, 'a name, a trace', all('sur-etiquette'), [...room, ...cloth, ...bright].map((x) => over(c('etiquette'), x)));
});

it('a table this version does not know is the first one', () => {
  expect([knownTable('vert'), knownTable('marbre'), knownTable(undefined)]).toEqual(['vert', 'grenadine', 'grenadine']);
});
