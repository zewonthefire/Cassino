// The six players from the waist up, cut out of overlapping sheets, with the cream paper left around them. Drawn for
// Cassino 40. Everybody faces us and nobody is ever mirrored: the light always comes from the top left.
// Drawn in a 100 x 124 frame, head near y = 50; `perso` places it in the common 120 x 112.
import { eventail, type Cle, type Humeur } from '../contrat.ts';
import { melange } from './feuille.ts';

const PAPIER = '#FFF6E8', TRAIT = '#4A1F38';
let suite = 0;
/** While somebody is drawn, the outline of each piece is kept for the cream edge around them, by place. */
let contours: Record<string, string> = {};
let repere = '';

/** The papers cut in the colour of the skin are variables: everybody is drawn once, and their doubles wear another skin. */
const [PEAU, OREILLE, COU, OMBRE] = ['var(--p0)', 'var(--p1)', 'var(--p2)', 'var(--p3)'];
const bordDe = (teinte: string) => (teinte.startsWith('var') ? teinte.replace(')', 'b)') : melange(teinte, '#3A1430', 0.3));
const clairDe = (teinte: string) => (teinte.startsWith('var') ? teinte.replace(')', 'c)') : melange(teinte, '#FFFFFF', 0.5));
const tons = (peau: string) =>
  [0, 0.18, 0.22, 0.34].map((k, i) => {
    const t = melange(peau, '#6A2A55', k);
    return `--p${i}:${t};--p${i}b:${melange(t, '#3A1430', 0.3)};--p${i}c:${melange(t, '#FFFFFF', 0.5)}`;
  }).join(';');

/** A piece of paper: its shadow, its thickness, the edge the light touches, its face. `dedans`: a shade that falls on it. */
function papier(d: string, teinte: string, o: { ombre?: number; dedans?: string } = {}) {
  const { ombre = 0.2, dedans } = o;
  contours[repere] = (contours[repere] ?? '') + d;
  const id = dedans && `p-${++suite}`;
  return (ombre ? `<path d="${d}" fill="#2A0A1C" opacity="${ombre}" transform="translate(1.3 2.4)"/>` : '') +
    `<path d="${d}" fill="${bordDe(teinte)}" transform="translate(.9 1.7)"/><path d="${d}" fill="${clairDe(teinte)}"/><path d="${d}" fill="${teinte}" transform="translate(.5 .8)"/>` +
    (dedans ? `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${dedans}</g>` : '');
}
const trait = (d: string, w = 2.7, c = TRAIT) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rond = (x: number, y: number, r: number, f: string, o = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${o}/>`;

/** Skin, then clothes. */
const PERSOS: Record<string, readonly [string, string]> = {
  gourmand: ['#9CD0E2', '#D9694A'], virgule: ['#CDB9EC', '#5A3C92'], malice: ['#F79A84', '#7A1F45'],
  nuage: ['#F5B0CF', '#35789C'], legende: ['#98D5C6', '#1F5C62'], enigme: ['#D9DC88', '#47398A'],
};
/** `virgule-bis`, `virgule-ter`: the same person in another paper, the colour of their box and medallion. */
const PEAUX: Record<string, string> = { bis: '#E3E2EA', ter: '#F79A84', 'malice-ter': '#9CD0E2' };
const peauDe = (cle: Cle) => PEAUX[cle] ?? PEAUX[cle.split('-')[1]] ?? PERSOS[cle.split('-')[0]][0];
/** A fan of cards in hand, seen from the back. */
function cartes(n: number, cx: number, cy: number) {
  let g = '';
  for (const a of eventail(n, 15)) g += `<g transform="rotate(${a} ${cx} ${cy + 26})"><rect x="${cx - 9.5}" y="${cy - 15}" width="19" height="29" rx="3" fill="#A07A70" transform="translate(.5 .9)"/><rect x="${cx - 9.5}" y="${cy - 15}" width="19" height="29" rx="3" fill="${PAPIER}"/><rect x="${cx - 7.6}" y="${cy - 13}" width="15.2" height="25" rx="1.8" fill="#5C3A6B"/><path d="M${cx} ${cy - 11}l4 10-4 10-4-10z" fill="#8D7098"/></g>`;
  return g;
}
/** Virgule's head is narrow: a little larger, around the chin. */
const GRAND: Record<string, string> = { virgule: 'matrix(1.06 0 0 1.06 -3 -5)' };
/** Everybody: the body and the forearms resting on the table, the head apart, the hands apart. `serre`: how much the arms are raised. */
function decouper(qui: string, serre: number) {
  contours = {};
  repere = '';
  const habit = PERSOS[qui][1];
  const mg = 'M-8 117C-10 104-4 94 7 93C20 93 33 101 42 107C46 110 45 118 39 120C24 125 6 125-3 122.5C-6 121.5-8 120-8 117Z';
  const md = 'M108 117C110 104 104 94 93 93C80 93 67 101 58 107C54 110 55 118 61 120C76 125 94 125 103 122.5C106 121.5 108 120 108 117Z';
  const mainG = 'M32 105C37 101 46 102 48.5 107C50.500 113 46 119 39 119C32 119 27 110 32 105Z', mainD = 'M68 105C63 101 54 102 51.5 107C49.500 113 54 119 61 119C68 119 73 110 68 105Z';
  const T = (({ gourmand: 'M-4 118C-4 92 14 84 34 82H66C86 84 104 92 104 118Z', virgule: 'M2 118C2 94 18 87 36 84H64C82 87 98 94 98 118Z', malice: 'M0 118C1 95 16 88 35 84H65C84 88 99 95 100 118Z' } as Record<string, string>)[qui] ?? 'M0 118C0 94 16 87 35 84H65C84 87 100 94 100 118Z').replace(/118/g, String(118 - serre));
  const cou = 'M40 72H60V88C54 94 46 94 40 88Z';
  let tronc = papier(T, habit, { ombre: 0 }), tete = '', cheveuxAr = '';
  if (qui === 'gourmand') {
    tronc += papier('M36 81C42 88 58 88 64 81L69 86C60 97 40 97 31 86Z', melange(habit, '#FFFFFF', 0.2));
    tete = papier('M14 52C14 34 26 26 40 26H60C74 26 86 34 86 52V56C86 72 76 82 60 82H40C24 82 14 72 14 56Z', PEAU, { dedans: `<path d="M8 40Q40 28 92 40V46Q50 38 8 54Z" fill="${OMBRE}" opacity=".5"/>` }) +
      papier('M13 44C12 24 28 13 50 13C72 13 88 24 87 44C76 39 62 37 50 37C38 37 24 39 13 44Z', habit) +
      papier('M10 45C22 34 44 31 60 33C68 34 73 37 71 41C52 38 34 41 18 50C12 52 7 49 10 45Z', melange(habit, '#7A1F1A', 0.3)) + rond(50, 13.5, 3.4, melange(habit, '#7A1F1A', 0.3));
  }
  if (qui === 'virgule') {
    tronc += papier('M36 84L50 98L64 84L70 88L56 112H44L30 88Z', PAPIER, { ombre: 0.14 }) + papier('M50 95L38 88.5C36 88 35.5 89 35.5 90V101C35.500 102.5 36.5 103 38 102.3L50 97L62 102.3C63.500 103 64.5 102.5 64.5 101V90C64.500 89 64 88 62 88.5Z', '#D9694A');
    repere = GRAND.virgule;
    cheveuxAr = papier('M22 52C17 18 33 9 51 9C71 9 84 20 79 52C78 60 77 65 76 69C60 74 38 74 24 69C23 64 22 58 22 52Z', '#5A3C92');
    tete = papier('M27 40C27 29 35 22 45 22H55C66 22 73 29 73 40V62C73 75 64 83 50 83C36 83 27 75 27 62Z', PEAU, { dedans: `<path d="M20 34Q42 40 50 26Q60 42 80 40V46Q58 46 51 33Q42 46 20 46Z" fill="${OMBRE}" opacity=".5"/>` }) +
      papier('M25 42C24 24 34 15 49 14.5C66 13 76 22 76 39C64 40 55 35 50 25C45 35 37 40 25 42Z', '#6C4BA8');
  }
  if (qui === 'malice') {
    tronc += papier('M34 85L50 104L66 85L72 88L56 113H44L28 88Z', melange(habit, '#F79A84', 0.36));
    cheveuxAr = papier('M17 34C23 14 36 7 50 7C65 7 77 14 83 34C85 48 88 62 96 77C86 80 77 76 73 66H27C23 76 14 80 4 77C12 62 15 48 17 34Z', '#6E1B40');
    tete = papier('M23 40C24 30 34 25 50 25C66 25 76 30 77 40L75 58C72 76 62 84 50 84C38 84 28 76 25 58Z', PEAU, { dedans: `<path d="M18 36Q44 40 51 27Q62 42 84 42V47Q60 48 52 34Q44 46 18 46Z" fill="${OMBRE}" opacity=".5"/>` }) +
      papier('M20 38C22 20 35 11 52 11C70 11 80 21 81 40C68 41 58 36 51 27C45 36 34 41 20 43C19 42 20 40 20 38Z', '#8A2650');
  }
  if (qui === 'nuage') {
    tronc += papier('M33 81C42 90 58 90 67 81L73 88C60 101 40 101 27 88Z', '#7DB9DA');
    cheveuxAr = papier('M9 57a8.500 8.5 0 1 1 17 0a8.500 8.5 0 1 1-17 0Z', OREILLE) + papier('M74 57a8.500 8.5 0 1 1 17 0a8.500 8.5 0 1 1-17 0Z', OREILLE);
    tete = papier('M17 53C17 34 31 24 50 24C69 24 83 34 83 53C83 72 69 84 50 84C31 84 17 72 17 53Z', PEAU, { dedans: `<path d="M10 36Q50 24 90 36V46Q74 44 71 45Q50 40 30 45Q24 44 10 52Z" fill="${OMBRE}" opacity=".5"/>` }) +
      papier('M18 46A10 10 0 0 1 14 27A12 12 0 0 1 28 13A13 13 0 0 1 49 7A13 13 0 0 1 71 12A12 12 0 0 1 86 27A10 10 0 0 1 82 46Q78 40 71 40.5A9 9 0 0 1 57 37A9 9 0 0 1 43 37A9 9 0 0 1 29 40.5Q22 40 18 46Z', '#8C2F6B');
  }
  if (qui === 'legende') {
    cheveuxAr = papier('M39.500 13a10.500 10.5 0 1 1 21 0a10.500 10.5 0 1 1-21 0Z', '#D9C8D9') + papier('M21 64C12 28 29 14 50 14C71 14 88 28 79 64C77 74 70 76 67 72H33C30 76 23 74 21 64Z', '#C9B5CB');
    tronc += papier('M27 84C40 95 60 95 73 84L83 91C66 107 34 107 17 91Z', '#3B8A8C');
    tete = papier('M25 46C25 32 35 25 50 25C65 25 75 32 75 46V60C75 76 64 84 50 84C36 84 25 76 25 60Z', PEAU, { dedans: `<path d="M18 38Q50 24 82 38V50Q66 38 50 38Q34 38 18 50Z" fill="${OMBRE}" opacity=".5"/>` }) +
      papier('M23 47C23 28 34 19 50 19C66 19 77 28 77 47C70 37 61 33 50 33C39 33 30 37 23 47Z', '#E9DDE8') + rond(23.5, 71, 3.8, '#D9A441') + rond(76.5, 71, 3.8, '#D9A441');
  }
  if (qui === 'enigme') {
    tronc += papier('M30 82C42 92 58 92 70 82L75 89C60 102 40 102 25 89Z', '#C2473B') + papier('M60 90L71 93L67 110L57 108Z', '#A63A30', { ombre: 0.14 });
    cheveuxAr = papier('M12.500 57a7.500 7.5 0 1 1 15 0a7.500 7.5 0 1 1-15 0Z', OREILLE) + papier('M72.500 57a7.500 7.5 0 1 1 15 0a7.500 7.5 0 1 1-15 0Z', OREILLE);
    tete = papier('M21 48C21 31 33 23 50 23C67 23 79 31 79 48V56C79 74 67 84 50 84C33 84 21 74 21 56Z', PEAU, { dedans: `<path d="M14 44Q40 32 86 42V49Q50 38 14 54Z" fill="${OMBRE}" opacity=".5"/>` }) +
      papier('M19 49C16 29 29 18 47 17C44 10 52 10 53 7C54 4 49.5 4 48.5 7L44 5.5C45 0 53-1 56.5 3C60 8 54 12 55 16.5C72 18 83 29 81 49C75 41 66 39 56 38.5C40 37.5 28 41 19 49Z', '#56652A');
  }
  repere = `translate(0 ${-serre})`;
  const manches = `<g transform="${repere}">${papier(mg, melange(habit, '#FFFFFF', 0.08)) + papier(md, melange(habit, '#FFFFFF', 0.08))}</g>`;
  const mains = papier(mainG, PEAU) + papier(mainD, PEAU) + trait('M37.500 107.5q5 1 8.5 3M36.500 112q4 1 7 2.500', 1.3, OMBRE) + trait('M62.500 107.5q-5 1-8.5 3M63.500 112q-4 1-7 2.500', 1.3, OMBRE);
  const tours = Object.entries(contours);
  const r = { tronc: tronc + papier(cou, COU, { ombre: 0.16 }), manches, mains, tete: surTete(qui, cheveuxAr + tete) };
  const tour = (k: number, o: string) => `<g ${o} stroke-width="${k}" stroke-linejoin="round">${tours.map(([place, d]) => `<path d="${d}"${place && ` transform="${place}"`}/>`).join('')}</g>`;
  /** The cream paper left around the cutting. */
  const lisere = tour(6, `fill="#2A0716" stroke="#2A0716" opacity=".3" transform="translate(2.5 4)"`) + tour(6, `fill="#C9A894" stroke="#C9A894" transform="translate(.6 1.3)"`) + tour(5, `fill="${PAPIER}" stroke="${PAPIER}"`);
  return { ...r, lisere };
}
/** Moods: none (at rest), `joue` (eyes on the cards), `content`, `aie` (loses something). Only the features change. */
function traits(qui: string, h: Humeur) {
  const oeil = (x: number, y: number, r = 3.7) => rond(x, y, r, TRAIT) + rond(x - 1.2, y - 1.4, 1.15, '#fff');
  const joues = (c: string, x1: number, x2: number, y = 65, o = 0.75) => rond(x1, y, 4.8, c, `opacity="${o}"`) + rond(x2, y, 4.8, c, `opacity="${o}"`);
  const rire = (x1: number, x2: number, y: number, b: number) => { const m = (x1 + x2) / 2, w = x2 - x1; return `<path d="M${x1} ${y}Q${m} ${y + 4} ${x2} ${y}Q${x2 - w * 0.08} ${b} ${m} ${b}Q${x1 + w * 0.08} ${b} ${x1} ${y}Z" fill="${TRAIT}"/><path d="M${x1 + 2.500} ${y + 1.300}Q${m} ${y + 4.700} ${x2 - 2.500} ${y + 1.300}L${x2 - 4} ${y + 5}Q${m} ${y + 7.500} ${x1 + 4} ${y + 5}Z" fill="${PAPIER}"/>`; };
  if (qui === 'gourmand') return joues('#F2A79A', 24, 76) + (
    h === 'content' ? trait('M28 56q6.500-8 13 0', 3) + trait('M59 56q6.500-8 13 0', 3) + `<path d="M28 62.5C28 61.5 29 61 30 61H70C71 61 72 61.5 72 62.5C70 74 62 80 50 80S30 74 28 62.5Z" fill="${TRAIT}"/><path d="M32 61H68L66.500 66H33.500Z" fill="${PAPIER}"/><path d="M39 76.5C42 71.5 58 71.5 61 76.5C58 79 54 80 50 80S42 79 39 76.5Z" fill="#E77A6C"/>`
    : h === 'aie' ? oeil(35, 55, 4.2) + oeil(65, 55, 4.2) + trait('M28 47q6-4 11-1', 2.4) + trait('M61 46q6-3 11 1', 2.4) + `<path d="M43 71a7 6 0 1 1 14 0a7 6 0 1 1-14 0Z" fill="${TRAIT}"/>`
    : h === 'joue' ? `<ellipse cx="35" cy="55" rx="7" ry="6.500" fill="${PAPIER}"/><ellipse cx="65" cy="55" rx="7" ry="6.500" fill="${PAPIER}"/>` + rond(36, 57.5, 3.9, TRAIT) + rond(64, 57.5, 3.9, TRAIT) + trait('M40 70q10 6 20 0', 2.9)
    : trait('M29 56q6-7 12 0') + trait('M59 56q6-7 12 0') + trait('M36 66q14 11 28 0', 2.9));
  if (qui === 'virgule') {
    const l = (y: number, dx: number) => `<circle cx="38.500" cy="52" r="10.200" fill="${PAPIER}" stroke="${TRAIT}" stroke-width="2.500"/><circle cx="61.500" cy="52" r="10.200" fill="${PAPIER}" stroke="${TRAIT}" stroke-width="2.500"/>${trait('M48.500 51q1.500-1.8 3 0', 2.4)}${rond(38.5 + dx, y, 3.6, TRAIT)}${rond(61.5 + dx, y, 3.6, TRAIT)}${rond(37.4 + dx, y - 1.3, 1.1, '#fff')}${rond(60.4 + dx, y - 1.3, 1.1, '#fff')}`;
    return h === 'content' ? l(50.5, 0) + trait('M32 37.5q6-4 12-1.5M56 36q6-2.5 12 1.500', 2.4) + trait('M40 69q10 9 20 0', 2.8)
      : h === 'aie' ? l(55.5, 0) + trait('M31 40q6-1 11-4M58 36q5 3 11 4', 2.4) + trait('M43 74q7-6 14 0', 2.8)
      : h === 'joue' ? l(56, 0.5) + trait('M45 71h10', 2.8) : l(53, 0.5) + trait('M44 71.5q6 2 12 0');
  }
  if (qui === 'malice') {
    const yeux = (dx: number, dy: number, r = 5.4) => `<ellipse cx="38" cy="54" rx="6.300" ry="${r}" fill="${PAPIER}"/><ellipse cx="62.500" cy="54" rx="6.300" ry="${r}" fill="${PAPIER}"/>${rond(38 + dx, 54 + dy, 3.2, TRAIT)}${rond(62.5 + dx, 54 + dy, 3.2, TRAIT)}${rond(37 + dx, 52.8 + dy, 1, '#fff')}${rond(61.5 + dx, 52.8 + dy, 1, '#fff')}`;
    return h === 'content' ? yeux(-1.6, 0.8, 4.4) + trait('M30 44q8-2 14 4', 2.9) + trait('M57 47q6-6 14-5', 2.9) + `<path d="M37 66.5C46 71 57 70 65 64.5C63 74 57 78 50 78C43 78 38.5 73.5 37 66.5Z" fill="${TRAIT}"/><path d="M39.500 67.7C47 70.6 56 69.8 62.8 66.2L61.800 69.6C55 72.4 47 72.7 40.8 70.9Z" fill="${PAPIER}"/>`
      : h === 'aie' ? yeux(0, 1.4, 6.6) + trait('M31 42q6-5 13-2', 2.9) + trait('M56 40q7-3 13 2', 2.9) + `<ellipse cx="50" cy="72" rx="4.600" ry="5.400" fill="${TRAIT}"/>`
      : h === 'joue' ? yeux(1, 2.4) + trait('M31 46q6-4 13-1', 2.9) + trait('M56.500 44q7-3 13 2', 2.9) + trait('M43 71q8 2.5 14-1.500', 2.8)
      : yeux(2, 0.4) + trait('M31 46q6-5 13-1', 2.9) + trait('M56.500 43q7-4 13 2', 2.9) + trait('M42 70q9 4.5 16-2.500', 2.8);
  }
  if (qui === 'nuage') {
    const yeux = (dx: number, dy: number) => rond(36, 54, 9, PAPIER) + rond(64, 54, 9, PAPIER) + oeil(36 + dx, 54 + dy, 4.6) + oeil(64 + dx, 54 + dy, 4.6);
    return joues('#EC7FAE', 24, 76, 67) + (h === 'content' ? trait('M28 55q8-9 16 0', 3) + trait('M56 55q8-9 16 0', 3) + rire(39, 61, 65, 79)
      : h === 'aie' ? yeux(0, 1) + trait('M27 43q6-6 12-4M61 39q7-2 12 4', 2.6) + trait('M42 75q4-5 8-1t8-1', 2.8)
      : h === 'joue' ? yeux(-1, 3.6) + trait('M43 70q7 5 14 0', 2.8) : yeux(1.5, -2) + `<ellipse cx="50" cy="71.500" rx="4.400" ry="4" fill="${TRAIT}"/>`);
  }
  if (qui === 'legende') {
    const ouverts = (y: number) => `<ellipse cx="38" cy="54" rx="6.600" ry="5.600" fill="${PAPIER}"/><ellipse cx="62" cy="54" rx="6.600" ry="5.600" fill="${PAPIER}"/>${rond(38, y, 3.4, TRAIT)}${rond(62, y, 3.4, TRAIT)}`, rides = trait('M29 61.5l3.500 1.5M71 61.5l-3.5 1.500', 1.9, '#3F9484');
    return rides + joues('#F2A79B', 35, 65, 67, 0.5) + (h === 'content' ? trait('M31 56q7-8 14 0M55 56q7-8 14 0', 3) + trait('M32 44q6-5 13-2M55 42q7-3 13 2', 2.7) + trait('M40 69q10 9 20 0', 2.8)
      : h === 'aie' ? ouverts(54.5) + trait('M31 44q7-1 13-5M56 39q6 4 13 5', 2.7) + trait('M43 74q7-5 14 0', 2.8)
      : h === 'joue' ? ouverts(56.5) + trait('M32 45q6-4 13-1M55 44q7-3 13 1', 2.7) + trait('M44 71h12', 2.8)
      : trait('M31 54q7 6 14 0M55 54q7 6 14 0', 3) + trait('M32 45q6-5 13-2M55 43q7-3 13 2', 2.7) + trait('M42 70q8 5 16 0', 2.8));
  }
  // enigme: a questioning eyebrow, a monocle.
  const [dx, dy] = h === 'joue' ? [-0.5, 3] : h === 'content' ? [1.5, -0.8] : h === 'aie' ? [-1.5, 1.5] : [1, 0];
  return joues('#EFA788', 30, 71, 68, 0.6) + `<ellipse cx="36" cy="56" rx="6.600" ry="6.200" fill="${PAPIER}"/>` + oeil(36 + dx, 56 + dy * 0.7, 3.5) + rond(64, 55, 10.5, PAPIER) + oeil(64 + dx, 55 + dy, 4.3) + rond(64, 55, 11, 'none', 'stroke="#B98324" stroke-width="3"') + trait('M74 60q5 12 1 24', 1.8, '#B98324')
    + trait(h === 'aie' ? 'M28 44q7 0 13 5' : h === 'content' ? 'M27 42q7-7 15-1' : 'M28 47q7-5 14-1', 2.9)
    + (h === 'content' ? rire(37, 60, 68, 80) : h === 'aie' ? trait('M42 76q7-6 15-1', 2.8) : h === 'joue' ? trait('M43 73.5q7-2.5 13 1', 2.8) : trait('M40 72q9 5 17-3', 2.8));
}
/** Closed eyelids, for a blink. */
function paupieres(cle: Cle) {
  const qui = cle.split('-')[0], ferme = (x1: number, x2: number, y: number, r: number, q = r) => `<ellipse cx="${x1}" cy="${y}" rx="${r}" ry="${q}" fill="${PEAU}"/><ellipse cx="${x2}" cy="${y}" rx="${r}" ry="${q}" fill="${PEAU}"/>${trait(`M${x1 - r * 0.7} ${y + 1.500}q${r * 0.7} 3 ${r * 1.4} 0M${x2 - r * 0.7} ${y + 1.500}q${r * 0.7} 3 ${r * 1.4} 0`, 2.4)}`;
  return ({ virgule: ferme(38.5, 61.5, 52, 9), malice: ferme(38, 62.5, 54, 7, 6), nuage: ferme(36, 64, 54, 9.5), enigme: ferme(36, 64, 55.5, 7.6) } as Record<string, string>)[qui] ?? '';
}

/** Where the drawing starts in the common 120 x 112: left, top, and how much the arms are raised. */
const CADRES: Record<string, readonly [number, number, number]> = {
  nuage: [-10, 2, 6], gourmand: [-10, 5, 4], virgule: [-10, 1, 8], enigme: [-10, -2, 9], malice: [-10, 3, 6], legende: [-10, -1, 9],
};
/** A key this look has a drawing for. */
const connu = (cle: Cle) => (cle.split('-')[0] in CADRES ? cle : 'enigme');
const cadre = (cle: Cle) => CADRES[cle.split('-')[0]];
export const buste = (cle: Cle) => {
  const [x, y, leve] = cadre(connu(cle));
  return { regard: 'face', poing: [50 - x, 101 - leve - y] } as const;
};
const surTete = (cle: Cle, d: string) => { const grand = GRAND[cle.split('-')[0]]; return grand ? `<g transform="${grand}">${d}</g>` : d; };

let decoupes: string | undefined;
/** The busts, cut once for the whole page. `vis-…`: the face at rest, reused by the medallions; in it, `p-corps-…`: without
    the features, reused by every mood. Doubles take the same drawing: only the colours of their skin change (`peauDe`). */
export const visages = () => (decoupes ??= `<svg class="visages" width="0" height="0" aria-hidden="true"><defs>${Object.keys(CADRES).map((c) => {
  const b = decouper(c, cadre(c)[2]);
  return `<g id="vis-${c}"><g id="p-corps-${c}">${b.lisere}${b.tronc}${b.tete}${b.manches}</g>${surTete(c, traits(c, ''))}</g><g id="p-mains-${c}">${b.mains}</g>`;
}).join('')}</defs></svg>`);
/** Somebody's face, close: for a medallion. */
export const portrait = (cle: Cle) => `<svg viewBox="8 8 84 84" style="${tons(peauDe(connu(cle)))}" aria-hidden="true"><use href="#vis-${connu(cle).split('-')[0]}"/></svg>`;
/** The frame of somebody, and the colours of their skin. */
const buste120 = (cl: string, cle: Cle, d: string) => `<svg class="${cl}" viewBox="${cadre(cle)[0]} ${cadre(cle)[1]} 120 112" style="${tons(peauDe(cle))}" aria-hidden="true">${d}</svg>`;
const mains = (cle: Cle) => `<use href="#p-mains-${cle.split('-')[0]}" transform="translate(0 ${-cadre(cle)[2]})"/>`;
/** Their hands and their cards, apart: the fan only comes with the deal. */
export function poing(cle: Cle, n = 5) {
  const c = connu(cle);
  return buste120('poing', c, `<g transform="translate(0 ${-cadre(c)[2]})">${cartes(n, 50, 101)}</g>${mains(c)}`);
}
/** A mood only draws the features again. */
export function perso(cle: Cle, humeur: Humeur) {
  const c = connu(cle), qui = c.split('-')[0];
  return buste120(`buste ${humeur || 'calme'}`, c, `<use href="#p-corps-${qui}"/>${mains(c)}${surTete(c, traits(qui, humeur))}${humeur ? '' : `<g class="paupiere">${surTete(c, paupieres(c))}</g>`}`);
}
