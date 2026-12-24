// The three tables: everything that must be read or recognised stays readable on each. The colours are read
// from style.css itself. 3:1 for a shape, 4.5:1 for text (WCAG 2.2, 1.4.11 and 1.4.3).
import { readFileSync } from 'node:fs';
import { LEVELS } from '@kassino/bots';
import { describe, expect, it } from 'vitest';
import { SPARE_COLOURS } from '../src/jeu/convives.ts';
import { personaOf } from '../src/jeu/personnages.ts';
import { TABLES, knownTable } from '../src/jeu/tables.ts';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const colours = (block: string) => Object.fromEntries([...block.matchAll(/--([a-z]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const common = colours(/:root \{([^}]*)\}/.exec(css)![1]);

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe.each(TABLES)('table %s', (name) => {
  const c = { ...common, ...colours(new RegExp(`\\[data-table='${name}'\\] \\{([^}]*)\\}`).exec(css)![1]) };
  // The top has a middle tone, a light one and a dark one: each may be under a sign.
  const tops = [c.table, c.clair, c.relief];
  const at = (least: number, what: string, colour: string, grounds: string[]) => it(`${what}: ${least}:1`, () => grounds.forEach((g) => expect(contrast(colour, g), `${colour} on ${g}`).toBeGreaterThanOrEqual(least)));

  at(3, 'the yellow dashes and the ring of the tick', c.jaune, [...tops, c.piece]);
  at(3, 'the tick inside its ring', c.jaune, [c.encre]);
  at(3, 'your side: cards, builds, the button that talks', c.papier, [...tops, c.piece]);
  for (const level of LEVELS) at(3, `their side: ${personaOf(level).name.en}`, personaOf(level).colour.toLowerCase(), tops);
  for (const colour of SPARE_COLOURS) at(3, `their side, a character already seated: ${colour}`, colour.toLowerCase(), tops);
  at(3, 'empty places: piles and hand', c.trait, [c.piece, c.creux]);
  at(3, 'the place of a build just taken', c.doux, tops);
  at(4.5, 'the sentence, and text on the table', c.papier, [c.piece, ...tops]);
  at(4.5, 'quiet text', c.doux, [c.piece]);
});

it('a table this version does not know is the first one', () => {
  expect([knownTable('vert'), knownTable('marbre'), knownTable(undefined)]).toEqual(['vert', 'grenadine', 'grenadine']);
});
