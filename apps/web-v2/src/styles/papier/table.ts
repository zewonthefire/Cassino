// The little theatre seen from your chair: the curtain, the table, a thick sheet, and the play area, a window cut in it.
// Three tables to choose from; their colours are in variables.css, their materials here.
import type { TableLook } from '../../jeu/tables.ts';
import type { Geometrie, Pose } from '../../jeu/plan.ts';
import type { Boite } from '../contrat.ts';
import { bordure, melange } from './feuille.ts';

/** A thing cut out of paper: its shadow, its thickness, its sheet, a thread of light. */
const decoupe = (d: string, c: string, o: { ombre?: boolean; clair?: number } = {}) => `${o.ombre === false ? '' : `<path d="${d}" fill="#1B0B14" opacity=".32" transform="translate(2.5 4.5)"/>`}<path d="${d}" fill="${melange(c, '#2A0A1C', 0.42)}" transform="translate(.7 1.8)"/><path d="${d}" fill="${c}"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity="${o.clair ?? 0.3}" stroke-width="1.200"/>`;
/** What each table is made of. `motif` fills the sheet of the table; `plateau` is drawn in the play area, very low in
    contrast, under the cards. */
interface Matiere {
  motif: (x: number, y: number) => string;
  plateau: (z: Boite & { x: number; y: number }) => string;
  objets?: (o: Geometrie['objets']) => string;
}
const MATIERES: Record<TableLook, Matiere> = {
  grenadine: { // a grenadine sheet and nothing else: the house of a theatre
    motif: (x, y) => `<pattern id="motif-table" width="60" height="60" patternUnits="userSpaceOnUse" x="${x}" y="${y}"><path d="M6 14l9 3M34 8l7-4M50 30l6 5M18 42l8-2M40 52l7 3" stroke="var(--table-motif)" stroke-width="1.200" stroke-linecap="round" opacity=".06"/></pattern>`,
    plateau: () => '',
  },
  vert: { // a green mat: mahogany inlay, fans cut in the green paper
    motif: (x, y) => `<pattern id="motif-table" width="44" height="44" patternUnits="userSpaceOnUse" x="${x}" y="${y}"><path d="M22 2L42 22 22 42 2 22Z" fill="var(--table-motif)" opacity=".045"/><path d="M22 2L42 22 22 42 2 22Z" fill="none" stroke="var(--table-motif)" stroke-width="1.200" opacity=".15"/></pattern>`,
    plateau: ({ x, y, w, h }) => { const r = Math.min(w, h) * 0.3, ev = (cx: number, cy: number, a: number) => `<g transform="translate(${cx} ${cy}) rotate(${a})">${[1, 0.78, 0.56, 0.34].map((k, i) => `<path d="M0 0H${r * k}A${r * k} ${r * k} 0 0 1 0 ${r * k}Z" fill="${i % 2 ? 'var(--zone)' : 'var(--zone-clair)'}" stroke="var(--zone-bord-haut)" stroke-opacity=".22" stroke-width="1.200"/>`).join('')}</g>`; return `<g opacity=".8">${ev(x, y, 0)}${ev(x + w, y, 90)}${ev(x + w, y + h, 180)}${ev(x, y + h, 270)}</g>`; },
  },
  ancienne: { // brown cardboard planks, a stitched blue paper mat, a glass and an ashtray
    motif: (x, y) => `<pattern id="motif-table" width="250" height="112" patternUnits="userSpaceOnUse" x="${x}" y="${y}"><path d="M0 56h250v56H0z" fill="#FFDDB0" opacity=".06"/><path d="M0 2.5h250M0 58.5h250M178 2v55M66 58v54" stroke="#FFE3BC" stroke-width="1.200" opacity=".22"/><path d="M0 0h250M0 56h250M176 0v56M64 56v56" stroke="#25120A" stroke-width="2.600" opacity=".62"/><path d="M20 20q50-6 96 0M126 37q24 4 44 0M196 26q26-5 44 0M10 82q22 5 46 0M90 76q60 7 130-1M100 95q30-4 70 1" fill="none" stroke="#25120A" stroke-width="1.500" stroke-linecap="round" opacity=".24"/><path d="M169 9v.1M183 9v.1M169 47v.1M183 47v.1M57 65v.1M71 65v.1M57 103v.1M71 103v.1" stroke="#1C0E07" stroke-width="4" stroke-linecap="round" opacity=".6"/></pattern>`,
    plateau: ({ x, y, w, h }) => `<pattern id="p-toile" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9L9 0" stroke="#EAF4F2" stroke-width="1.100" opacity=".07"/></pattern><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#p-toile)"/><rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" rx="9" fill="none" stroke="var(--zone-bord-haut)" stroke-width="1.800" stroke-linecap="round" stroke-dasharray="7 6" opacity=".34"/>`,
    objets: (o) => `<g data-objet="verre">${VERRE(o.verre)}</g><g data-objet="cendrier">${CENDRIER(o.cendrier)}</g>`,
  },
};
export const motif = (choix: TableLook, x: number, y: number) => MATIERES[choix].motif(x, y);
/** `y` is their foot. */
const pose = ({ x, y, s }: Pose, h: number, d: string) => `<g transform="translate(${x} ${y - h * s}) scale(${s})">${d}</g>`;
/** A mug on its cardboard mat, with no name on it. The beer is amber: bright yellow stays for what you can do. */
const VERRE = (p: Pose) => pose(p, 78, `${decoupe('M2 69a26 7.5 0 1 1 52 0a26 7.5 0 1 1-52 0Z', '#C7A27C')}<ellipse cx="28" cy="68.500" rx="20" ry="4.800" fill="none" stroke="#8A6242" stroke-width="1.500" opacity=".7"/>${decoupe('M42 26H49Q59 26 59 37V45Q59 56 49 56H42V49H47Q51.500 49 51.5 44V38Q51.500 33 47 33H42Z', '#EBD9BE')}${decoupe('M8 20H46L44 66Q43.500 71 38 71H16Q10.500 71 10 66Z', '#B87429', { clair: 0.45 })}<path d="M10.500 20H20L20.500 70H16Q11 70 10.7 66Z" fill="#D69343"/><path d="M28 32v29M36.500 32v29" stroke="#8E5519" stroke-width="3" stroke-linecap="round" opacity=".55"/>${decoupe('M7 23Q2 12 13 10.5Q17 1.5 27 4.5Q36 .5 40 8.5Q50 8.5 47.5 20.5Q46.500 25.5 41 24.5Q39 31.5 35 26.5Q31 31.5 27 26.5Q22 30.5 18 25.5Q10 28.5 7 23Z', '#FFF6E8', { clair: 0 })}`);
const CENDRIER = (p: Pose) => pose(p, 44, `${decoupe('M2 25Q2 41 35 41T68 25Z', '#6E8389')}${decoupe('M2 24a33 11 0 1 1 66 0a33 11 0 1 1-66 0Z', '#9FB4B8', { ombre: false, clair: 0.5 })}<ellipse cx="35" cy="24.500" rx="25" ry="7.500" fill="#39464B"/><path d="M22 27q8-4 17 0 6 2 10-1-5 5-14 5t-13-4z" fill="#8C8580"/><path d="M61.500 14L35 24" stroke="#2A0A1C" stroke-opacity=".35" stroke-width="6" stroke-linecap="round"/><path d="M61 13L35 23" stroke="#FFF6E8" stroke-width="5.500" stroke-linecap="round"/><path d="M61 13l-8 3" stroke="#C9803F" stroke-width="5.500" stroke-linecap="round"/><path d="M35 23l1-.4" stroke="#C9472F" stroke-width="5.500" stroke-linecap="round"/><path d="M33 17q-5-5 0-9t0-8" fill="none" stroke="#FFF6E8" stroke-width="2.600" stroke-linecap="round" opacity=".4"/>`);
/** The curtain, held back on each side. `B`: the far edge of the table. */
function rideau(W: number, B: number, h: number) {
  const c = W / 2, cote = (s: number) => {
    const x = (v: number) => (s > 0 ? v : W - v).toFixed(1), a = c - 40, id = s > 0 ? 'p-pan-g' : 'p-pan-d';
    const bord = `M${x(-4)} -4H${x(a)}C${x(a - 26)} ${B * 0.42} ${x(a * 0.5)} ${B * 0.66} ${x(a * 0.27)} ${B * 0.86}C${x(a * 0.16)} ${B * 1.02} ${x(16)} ${h - 16} ${x(-4)} ${h}Z`;
    const pli = (k: number) => `M${x(a * k)} -4C${x(a * k - 14)} ${B * 0.4} ${x(a * k * 0.52)} ${B * 0.62} ${x(a * k * 0.2)} ${B * 0.84}S${x(-20)} ${h - 30 + 40 * k} ${x(-40)} ${h}`;
    return `<clipPath id="${id}"><path d="${bord}"/></clipPath><path d="${bord}" fill="#1E0815" opacity=".35" transform="translate(2 6)"/><path d="${bord}" fill="var(--table-bas)" transform="translate(${s} 2)"/><path d="${bord}" fill="var(--piece-milieu)"/><g clip-path="url(#${id})" fill="none" stroke-width="${W > 900 ? 16 : 7}" stroke="var(--piece-haut)">${[0.88, 0.62, 0.36].map((k) => `<path d="${pli(k)}"/>`).join('')}</g>`;
  };
  return cote(1) + cote(-1);
}
export function decor(g: Geometrie, choix: TableLook) {
  const { W, H, grand } = g, { y: bordY, x1: loin, x2: pres, epaule, bas, r: rb } = g.table;
  /** Computer: a trapezium with round corners, wider on your side. */
  const coins = (e: number, dy: number) => { const p: [number, number, number][] = [[loin - e, bordY - e * 0.5 + dy, 74], [W - loin + e, bordY - e * 0.5 + dy, 74], [W - pres + e, epaule + dy, 110], [W - pres + e, bas + e + dy, rb], [pres - e, bas + e + dy, rb], [pres - e, epaule + dy, 110]]; return bordure(p, false); };
  /** Phone: the end of a table, down to the bottom of the screen. */
  const table = (e: number, dy = 0) => { if (grand) return coins(e, dy); const t = bordY - e * 0.4 + dy, x1 = loin - e, x2 = pres - e, r = 46; return `M${W / 2} ${t}H${W - x1 - r}Q${W - x1 + 2} ${t} ${W - x1 + r * 0.26} ${t + r * 0.9}L${W - x2 - 3} ${epaule}Q${W - x2} ${epaule + 26} ${W - x2} ${epaule + 60}V${bas - rb + 4 + dy}Q${W - x2} ${bas + e + dy} ${W - x2 - rb} ${bas + e + dy}H${x2 + rb}Q${x2} ${bas + e + dy} ${x2} ${bas - rb + 4 + dy}V${epaule + 60}Q${x2} ${epaule + 26} ${x2 + 3} ${epaule}L${x1 - r * 0.26} ${t + r * 0.9}Q${x1 - 2} ${t} ${x1 + r} ${t}Z`; };
  const T = table(0), dim = `width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"`;
  return `<div class="decor salle" style="width:${W}px;height:${H}px"><svg ${dim}>${rideau(W, Math.max(60, bordY), Math.max(60, bordY) + g.L(30, 74, 210))}
<path d="${T}" fill="#1E0815" opacity=".18" transform="translate(4 11)" stroke="#1E0815" stroke-width="8" stroke-linejoin="round"/><path d="${T}" fill="#1E0815" opacity=".25" transform="translate(2 8)"/><path d="${T}" fill="var(--table-tranche)" transform="translate(.8 4.5)"/><path d="${T}" fill="var(--table-bas)" transform="translate(.4 2)"/></svg>
<div class="nappe" style="clip-path:path('${T}');--sombre:${g.phrase.y - 4}px"></div>
<svg ${dim}><defs>${motif(choix, W / 2, bordY)}</defs><clipPath id="p-dansTable"><path d="${T}"/></clipPath><path d="${T}" fill="url(#motif-table)"/><path d="${T}" clip-path="url(#p-dansTable)" fill="none" stroke="var(--table-lisere)" stroke-opacity=".6" stroke-width="2.600" transform="translate(.6 1.3)"/></svg></div>`;
}
/** The play area: a cut edge, light and sharp, and the shadow of the table on the sheet below. There even when empty. */
export function plateau(g: Geometrie, choix: TableLook) {
  const { W, H, k, zone: z } = g, e = 4 + k, r = 15 + 4 * k, m = MATIERES[choix], tour = (d: number, r: number) => bordure([[z.x + d, z.y + d + 0.7], [z.x + z.w - d - 0.6, z.y + d], [z.x + z.w - d, z.y + z.h - d - 0.6], [z.x + d + 0.7, z.y + z.h - d]], false, r * 1.35), dedans = tour(e, r - 3), dehors = tour(0, r), dim = `width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"`;
  return `<div class="decor zone" style="width:${W}px;height:${H}px"><svg ${dim}>${m.objets ? m.objets(g.objets) : ''}<path d="${dehors}" fill="#2A0716" opacity=".3" transform="translate(2 5)"/><path d="${dehors}" fill="var(--zone-bord-tranche)" transform="translate(.6 2.5)"/><path d="${dehors}" fill="var(--zone-bord-haut)"/><path d="${dehors}" fill="var(--zone-bord-bas)" transform="translate(.7 1.2)"/></svg><div class="creux-zone" style="clip-path:path('${dedans}');--milieu:${z.x + z.w / 2}px ${z.y + z.h * 0.45}px;--tour:${z.w * 0.62}px"></div>
<svg ${dim}><clipPath id="p-dansZone"><path d="${dedans}"/></clipPath><g clip-path="url(#p-dansZone)">${m.plateau({ x: z.x + e, y: z.y + e, w: z.w - 2 * e, h: z.h - 2 * e })}</g><g clip-path="url(#p-dansZone)" fill="none" stroke="var(--zone-trait)"><path d="${dedans}" stroke-opacity=".28" stroke-width="17" transform="translate(2 4)"/><path d="${dedans}" stroke-opacity=".45" stroke-width="7" transform="translate(1 2)"/></g></svg></div>`;
}
/** The hint: a spotlight hanging above the stage. */
export const LAMPE = (() => {
  const p = (d: string, c: string, o: { sans?: boolean } = {}) => `<path d="${d}" fill="${melange(c, '#2A0A1C', 0.4)}" transform="translate(.8 2.2)"/><path d="${d}" fill="${c}"/>${o.sans ? '' : `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".32" stroke-width="1.300"/>`}`;
  return `<svg viewBox="0 0 100 74" aria-hidden="true"><path d="M50-60V8" stroke="#1E0815" stroke-width="4"/>${p('M44 2H56V13H44Z', '#8D7098')}
${p('M22 20Q50 2 78 20L73 25Q50 11 27 25Z', '#8D7098')}${p('M32 15Q50 9 68 15L75 43H25Z', '#6C4BA8')}${p('M20 42Q50 35 80 42L83 52Q50 46 17 52Z', '#573A8E')}
<path d="M17 52Q50 45 83 52Q76 63 50 64Q24 63 17 52Z" fill="#C9A894"/><path d="M20 52.5Q50 47 80 52.5Q73 61 50 62Q27 61 20 52.5Z" fill="#FFF6E8"/><path d="M36 21Q50 17 64 21M34 28Q50 24 66 28" fill="none" stroke="#3E2570" stroke-width="2.600" stroke-linecap="round"/></svg>`;
})();
/** A small table, in its own colours thanks to `data-table` on the element. */
export const vignetteTable = (nom: TableLook) => `<svg viewBox="0 0 104 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="104" height="60" fill="var(--piece-milieu)"/><path d="M0 0h40Q34 18 0 30zM104 0H64q6 18 40 30z" fill="var(--piece-haut)"/><path d="M22 12h60q8 0 11 8l10 42H1l10-42q3-8 11-8z" fill="var(--table-tranche)" transform="translate(.5 2)"/><path d="M22 12h60q8 0 11 8l10 42H1l10-42q3-8 11-8z" fill="var(--table)"/>${nom === 'grenadine' ? '' : nom === 'vert' ? '<path d="M14 20l10 10-10 10M90 20L80 30l10 10M4 42l8 8-8 8M100 42l-8 8 8 8" fill="none" stroke="var(--table-motif)" stroke-width="1.500" opacity=".45"/>' : '<path d="M11 23h82M7 36h90M4 49h96M40 12v11M66 23v13M34 36v13" stroke="#25120A" stroke-width="1.800" opacity=".7"/>'}<rect x="24" y="24" width="56" height="28" rx="5" fill="var(--zone-bord-haut)"/><rect x="26.500" y="26.500" width="51" height="23" rx="3" fill="var(--zone)"/><path d="M26.500 29.5q0-3 3-3h45q3 0 3 3v2h-51z" fill="var(--zone-trait)" opacity=".4"/>${nom === 'vert' ? '<path d="M26.500 49.5v-9a9 9 0 0 1 9 9zM77.500 49.5v-9a9 9 0 0 0-9 9z" fill="var(--zone-clair)"/>' : ''}<g fill="#2A0716" opacity=".4"><rect x="36" y="32.500" width="9.500" height="13" rx="1.500"/><rect x="48.500" y="32.500" width="9.500" height="13" rx="1.500"/><rect x="61" y="32.500" width="9.500" height="13" rx="1.500"/></g><g fill="var(--papier)"><rect x="35" y="31" width="9.500" height="13" rx="1.500"/><rect x="47.500" y="31" width="9.500" height="13" rx="1.500"/><rect x="60" y="31" width="9.500" height="13" rx="1.500"/></g>${nom === 'ancienne' ? '<path d="M86 33h9l-1 13h-7z" fill="#B87429"/><path d="M85 34q-1-5 5-5t6 5z" fill="#FFF6E8"/>' : ''}</svg>`;
