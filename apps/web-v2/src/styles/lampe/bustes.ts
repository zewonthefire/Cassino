// The six players from the waist up, leaning on the table. Drawn for Cassino 40, after "La tablée".
// Four moods: none (at rest), `joue` (eyes on the cards), `content`, `aie` (upset). Frame 120 x 112; the edge of the
// table is near y = 92. The lamp hangs over the middle of the table: who sits across is lit from the front, the
// others from the side of the table.
import { eventail, type Cle, type Humeur } from '../contrat.ts';

const ENCRE = '#3A1F2C', PAPIER = '#FFF8EC';
let suite = 0;
const trait = (d: string, e = 3, c = ENCRE) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${e}" stroke-linecap="round" stroke-linejoin="round"/>`;
const chaise = (x: number, w: number) => `<path d="M${x} 112V70q0-20 20-20h${w - 40}q20 0 20 20v42z" fill="#6E4531"/><path d="M${x + 6} 112V72q0-15 15-15h${w - 42}q15 0 15 15v40z" fill="#5A3627"/>`;
/** Backs of cards held in a hand. */
const main = (n: number, x: number, y: number, r: number, peau: string, ombre: string) => `<g transform="translate(${x} ${y}) rotate(${r})">${eventail(n, 13).map((a) => `<g transform="rotate(${a} 0 16)"><rect x="-8" y="-14" width="16" height="23" rx="3" fill="${PAPIER}"/><rect x="-6" y="-12" width="12" height="19" rx="1.800" fill="#2F5566"/></g>`).join('')}
<path d="M-12 11q-1-9 7-9 3-3 7 0 9-1 10 8 0 11-12 11T-12 11z" fill="${peau}"/><path d="M-4 3q-1 5 1 8M3 3q0 4 1 7" fill="none" stroke="${ombre}" stroke-width="1.800" stroke-linecap="round"/></g>`;

function virgule(h: Humeur) {
  const p = '#CDB9EC', o = '#AC92DA', ch = '#5E3C9A', cl = '#7A55B8', v = '#3F6D78', vo = '#30545F', id = `v${++suite}`;
  const oeil = (x: number) => `<circle cx="${x}" cy="49" r="11" fill="${PAPIER}"/>`;
  const yy = h === 'joue' ? 54.500 : h === 'content' ? 50 : h === 'aie' ? 49 : 52;
  return `${chaise(18, 84)}
<path d="M10 112c0-20 12-28 36-31h28c24 3 36 11 36 31z" fill="${v}"/>
<path d="M50 70h20v14q-10 9-20 0z" fill="${o}"/><path d="M43 80l17 15 17-15 6 5-14 27H51L37 85z" fill="${PAPIER}"/>
<path d="M27 50C23 18 41 6 60 6s37 12 33 44l-3 21q-1 4-6 4H36q-5 0-6-4z" fill="${ch}"/>
<clipPath id="${id}"><rect x="34" y="20" width="52" height="60" rx="22"/></clipPath>
<g clip-path="url(#${id})"><path d="M34 20h52v60H34z" fill="${p}"/><path d="M34 20h52v14q-26 10-52 0z" fill="${o}" opacity=".7"/><path d="M34 20h7q-4 30 7 60H34zM86 20h-7q4 30-7 60h14z" fill="${o}" opacity=".55"/></g>
<path d="M32 44C31 22 44 13 58 13c1 13-9 24-26 31z" fill="${ch}"/><path d="M58 13c19-2 31 10 30 31-15-4-28-14-30-31z" fill="${ch}"/><path d="M40 27q7-9 15-10M66 18q10 3 15 12" fill="none" stroke="${cl}" stroke-width="3" stroke-linecap="round"/>
${oeil(47)}${oeil(73)}<g fill="${ENCRE}"><circle cx="48" cy="${yy}" r="4.200"/><circle cx="72" cy="${yy}" r="4.200"/></g><g fill="#fff"><circle cx="49.500" cy="${yy - 1.600}" r="1.300"/><circle cx="73.500" cy="${yy - 1.600}" r="1.300"/></g>
<g class="paupiere"><circle cx="47" cy="49" r="10.500" fill="${p}"/><circle cx="73" cy="49" r="10.500" fill="${p}"/>${trait('M40 51q7 5 14 0M66 51q7 5 14 0', 2.600)}</g>
<circle cx="47" cy="49" r="11" fill="none" stroke="${ENCRE}" stroke-width="3"/><circle cx="73" cy="49" r="11" fill="none" stroke="${ENCRE}" stroke-width="3"/>${trait('M58 47q2-2 4 0', 2.800)}
${h === 'content' ? trait('M50 68q10 9 20 0', 3) : h === 'joue' ? trait('M55 70h10', 3) : h === 'aie' ? `${trait('M51 72q5-5 9-2t9-2', 3)}${trait('M38 35q6-5 13-3M69 32q7-2 13 3', 2.800)}` : trait('M53 70q7 3 14 0', 3)}
<path d="M60 88l-12-7q-3 7 0 14zM60 88l12-7q3 7 0 14z" fill="#C2473B"/><rect x="56.500" y="84" width="7" height="8" rx="3" fill="#97332B"/>
<path d="M6 104q0-13 13-13l33 3q8 1 8 9t-8 9H14q-8 0-8-8z" fill="${v}"/><path d="M7 108q6 4 14 4h31q7 0 8-7-4 3-10 3z" fill="${vo}"/>
<path d="M114 104q0-13-13-13l-27 3q-8 1-8 9t8 9h32q8 0 8-8z" fill="${v}"/><path d="M113 108q-6 4-14 4H74q-7 0-8-7 4 3 10 3z" fill="${vo}"/>`;
}

function gourmand(h: Humeur) {
  const p = '#9CD0E2', o = '#74B3CB', b = '#E8704E', bo = '#C4533A', id = `g${++suite}`;
  const bouche = h === 'aie' ? trait('M36 75q9-8 19-1', 3.200) : h === 'joue' ? trait('M36 70q9 7 19-1', 3.200)
    : `<path d="M25 64q21 5 42 0-1 18-20 18-20 0-22-18z" fill="${ENCRE}"/><path d="M28 65.500q18 3.500 36 0l-1.500 5.500q-16 3-33 0z" fill="${PAPIER}"/><path d="M36 79q9-6 20 0-9 4.500-20 0z" fill="#D8604F"/>`;
  const yeux = h === 'aie' || h === 'joue' ? `<circle cx="33" cy="54" r="7.500" fill="${PAPIER}"/><circle cx="59" cy="54" r="7.500" fill="${PAPIER}"/><circle cx="${h === 'aie' ? 30 : 34}" cy="${h === 'aie' ? 55 : 57}" r="4" fill="${ENCRE}"/><circle cx="${h === 'aie' ? 56 : 60}" cy="${h === 'aie' ? 55 : 57}" r="4" fill="${ENCRE}"/>${h === 'aie' ? trait('M24 45q5-5 11-3M55 42q7-2 11 3', 2.800) : ''}`
    : h === 'content' ? `<circle cx="33" cy="53" r="8.500" fill="${PAPIER}"/><circle cx="59" cy="53" r="8.500" fill="${PAPIER}"/><circle cx="34" cy="52" r="5" fill="${ENCRE}"/><circle cx="60" cy="52" r="5" fill="${ENCRE}"/><circle cx="36" cy="50" r="1.900" fill="#fff"/><circle cx="62" cy="50" r="1.900" fill="#fff"/>`
    : trait('M26 55q6-8 13 0', 3.400) + trait('M52 55q6-8 13 0', 3.400);
  return `${chaise(24, 84)}
<path d="M8 112c1-20 14-29 40-31h20c28 2 42 12 44 31z" fill="${PAPIER}"/><path d="M14 95h94M10 104h102" stroke="${b}" stroke-width="5"/>
<path d="M46 72h24v13q-12 8-24 0z" fill="${o}"/>
<clipPath id="${id}"><rect x="16" y="24" width="74" height="62" rx="29"/></clipPath>
<g clip-path="url(#${id})"><path d="M16 24h74v62H16z" fill="${p}"/><path d="M90 24v62H52q28-8 26-34-1-14-4-20z" fill="${o}"/><path d="M16 38q30-8 74 6V24H16z" fill="${o}" opacity=".7"/></g>
<circle cx="84" cy="61" r="6.500" fill="${o}"/>
<path d="M15 45Q14 12 52 10q40-1 41 36-20-8-40-8-22 0-38 7z" fill="${b}"/><path d="M93 46Q92 16 62 11q17 11 18 30z" fill="${bo}"/><path d="M44 11q0-7 8-7t8 7z" fill="${bo}"/><path d="M20 38q3-19 22-24" fill="none" stroke="#FF9E73" stroke-width="4" stroke-linecap="round"/>
<path d="M11 45q20-14 48-12 22 1 36 9 4 3 2 7-1 4-5 3-20-7-38-7-20 0-36 8-5 2-8-1-3-4 1-7z" fill="${b}"/><path d="M15 53q18-9 40-9 18 0 37 7-1 3-4 2-18-5-34-5-19 0-34 7-3 1-5-2z" fill="${bo}" opacity=".8"/>
${yeux}<ellipse cx="22" cy="66" rx="4" ry="3" fill="#F0A48F" opacity=".75"/><ellipse cx="73" cy="66" rx="4.500" ry="3" fill="#E88F80" opacity=".6"/>${bouche}
<path d="M4 105q0-10 11-11l40 2q8 1 8 8t-8 8H12q-8 0-8-7z" fill="${PAPIER}"/><path d="M40 95.500v16M29 95v17" stroke="${b}" stroke-width="5"/><path d="M4 106q3 6 10 6h41q6 0 8-5-4 2-9 2z" fill="#D9C3AE" opacity=".7"/>
<path d="M112 104q-1-11-13-10l-24 3q-8 1-8 8t8 7h30q8 0 7-8z" fill="${PAPIER}"/><path d="M88 95.500v16M99 94.500v17" stroke="${b}" stroke-width="5"/>`;
}

function malice(h: Humeur) {
  const p = '#F79A84', o = '#DC7565', c = '#8C2749', cl = '#AE3D60', cs = '#6E1B3A', r = '#4E3A6E', id = `m${++suite}`;
  const bouche = h === 'content' ? `<path d="M55 67q12 4 24-5-1 14-12 15-9 0-12-10z" fill="${ENCRE}"/><path d="M57.500 68.300q10 2.500 19.500-3.500l-1 3.800q-8 4-17 2.200z" fill="${PAPIER}"/>` : h === 'joue' ? trait('M59 71q8 2 15-2', 3) : h === 'aie' ? trait('M59 72q8-6 16 0', 3) : trait('M57 69q10 6 20-4', 3);
  const mi = h === 'content' ? 1 : 0, bas = h === 'joue' ? 2.500 : 0;
  return `${chaise(12, 84)}
<path d="M8 112c2-19 14-27 42-30h20c26 3 38 12 40 30z" fill="${r}"/>
<path d="M22 46C24 18 40 7 60 7s37 12 40 40l5 36q1 6-5 5-8-2-11-9H33q-3 8-11 9-7 1-6-5z" fill="${c}"/><path d="M22 46l-6 37q-1 6 6 5 8-1 11-9V40z" fill="${cs}"/>
<path d="M50 72h20v13q-10 9-20 0z" fill="${o}"/><path d="M44 82q16 14 32 0l6 3q-20 22-44 0z" fill="#6A5190"/>
<clipPath id="${id}"><path d="M33 34q28-14 58 0l-2 24q-5 25-27 26-23-1-28-26z"/></clipPath>
<g clip-path="url(#${id})"><path d="M30 20h64v66H30z" fill="${p}"/><path d="M30 20h14q-5 34 16 66H30z" fill="${o}"/><path d="M30 20h64v24q-30-8-64 2z" fill="${o}" opacity=".6"/></g>
<path d="M30 44Q34 13 64 13q27 1 30 32-21-2-32-15-10 12-32 14z" fill="${c}"/><path d="M42 30q8-11 21-12" fill="none" stroke="${cl}" stroke-width="3" stroke-linecap="round"/><path d="M74 16q15 7 19 28l3 26" fill="none" stroke="#D65F78" stroke-width="4" stroke-linecap="round"/>
${trait('M42 47q7-5 14-1', 3.200)}${trait(mi ? 'M70 41q8-4 14 3' : 'M70 44q8-4 14 2', 3.200)}
<ellipse cx="51" cy="56" rx="6.500" ry="6.500" fill="${PAPIER}"/><ellipse cx="78" cy="55" rx="6.500" ry="6.500" fill="${PAPIER}"/>
<circle cx="${54 - bas}" cy="${56.500 + bas}" r="3.700" fill="${ENCRE}"/><circle cx="${81 - bas}" cy="${55.500 + bas}" r="3.700" fill="${ENCRE}"/><circle cx="${55 - bas}" cy="${55 + bas}" r="1.200" fill="#fff"/><circle cx="${82 - bas}" cy="${54 + bas}" r="1.200" fill="#fff"/>
<path d="M44 55q7-8 14.500-1l-.5-5-13 0zM71.500 54q6-8 13.500-1l0-5-13 0z" fill="${o}"/>${trait('M44.500 55q7-7 14-1M71.500 54q6-7 13.500-1', 2.400)}
<g class="paupiere"><ellipse cx="51" cy="56" rx="7.200" ry="7.200" fill="${p}"/><ellipse cx="78" cy="55" rx="7.200" ry="7.200" fill="${p}"/>${trait('M45 57q6 5 12 0M72 56q6 5 12 0', 2.600)}</g>
<ellipse cx="85" cy="65" rx="4" ry="3" fill="#FFC0A8" opacity=".8"/>${bouche}
<path d="M40 73l4.500 6.500-4.500 6.500-4.500-6.500z" fill="${PAPIER}"/>
<path d="M116 105q0-10-11-11l-40 2q-8 1-8 8t8 8h43q8 0 8-7z" fill="${r}"/><path d="M116 106q-3 6-10 6H65q-6 0-8-5 4 2 9 2z" fill="#3A2A54"/>
<path d="M8 104q1-11 13-10l24 3q8 1 8 8t-8 7H15q-8 0-7-8z" fill="${r}"/>`;
}

function nuage(h: Humeur) {
  const p = '#F9B9D6', o = '#E08DB6', ch = '#8C2F6B', cl = '#B8548F', v = '#3F82A8', vo = '#2F6787', id = `n${++suite}`;
  const oeil = h === 'joue' ? [46, 57, 70, 57] : h === 'aie' ? [47, 55, 73, 55] : [51, 48, 77, 48];
  const yeux = h === 'content' ? trait('M39 53q8-9 16 0', 3.400) + trait('M66 53q8-9 16 0', 3.400)
    : `<circle cx="48" cy="52" r="10" fill="${PAPIER}"/><circle cx="74" cy="52" r="10" fill="${PAPIER}"/><circle cx="${oeil[0]}" cy="${oeil[1]}" r="4.800" fill="${ENCRE}"/><circle cx="${oeil[2]}" cy="${oeil[3]}" r="4.800" fill="${ENCRE}"/><circle cx="${oeil[0] + 1.600}" cy="${oeil[1] - 1.700}" r="1.500" fill="#fff"/><circle cx="${oeil[2] + 1.600}" cy="${oeil[3] - 1.700}" r="1.500" fill="#fff"/>${h === 'aie' ? trait('M36 40q6-6 13-4M73 36q7-2 13 4', 2.800) : ''}<g class="paupiere"><circle cx="48" cy="52" r="10.600" fill="${p}"/><circle cx="74" cy="52" r="10.600" fill="${p}"/>${trait('M40 54q8 5 16 0M66 54q8 5 16 0', 2.600)}</g>`;
  const bouche = h === 'content' ? `<path d="M50 66q11 4 22 0 0 13-11 13T50 66z" fill="${ENCRE}"/><path d="M55 75q6-4 12 0-6 4-12 0z" fill="#E0708F"/>` : h === 'aie' ? trait('M52 74q4-5 8-1t9-1', 3) : h === 'joue' ? `${trait('M53 70q8 5 15 0', 3)}<path d="M62 72.500q5 0 6-2 1 6-3 6-3 0-3-4z" fill="#E0708F"/>` : `<ellipse cx="61" cy="71" rx="4.800" ry="4.200" fill="${ENCRE}"/>`;
  return `${chaise(18, 84)}
<path d="M10 112c0-20 12-28 36-31h28c24 3 36 11 36 31z" fill="${v}"/><path d="M49 70h22v14q-11 9-22 0z" fill="${o}"/><path d="M41 81q19 11 38 0l4 7q-23 14-46 0z" fill="#6FB0D2"/>
<g transform="rotate(-6 60 52)"><circle cx="25" cy="56" r="7.500" fill="${o}"/><circle cx="96" cy="56" r="7.500" fill="${o}"/><circle cx="25.500" cy="56" r="3.600" fill="#C76F9C"/>
<clipPath id="${id}"><rect x="27" y="18" width="67" height="65" rx="32"/></clipPath><g clip-path="url(#${id})"><path d="M27 18h67v65H27z" fill="${p}"/><path d="M27 18h67v26q-34-12-67 0z" fill="${o}" opacity=".6"/><path d="M94 18v65H60q32-14 28-52z" fill="${o}" opacity=".6"/></g>
<ellipse cx="36" cy="66" rx="5" ry="3.600" fill="#F08BB6"/><ellipse cx="85" cy="66" rx="5" ry="3.600" fill="#EC83AF"/>${yeux}${bouche}
<path d="M27 47a11 11 0 0 1-1-20 13 13 0 0 1 15-14 14 14 0 0 1 22-6 13 13 0 0 1 20 5 12 12 0 0 1 14 14 11 11 0 0 1 0 21q-5-7-12-7a9 9 0 0 1-15-3 9 9 0 0 1-15 0 9 9 0 0 1-15 3q-7 0-13 7z" fill="${ch}"/><path d="M34 27a9 9 0 0 1 11-7M52 16a10 10 0 0 1 13-3" fill="none" stroke="${cl}" stroke-width="3.500" stroke-linecap="round"/></g>
<path d="M6 104q0-13 13-13l33 3q8 1 8 9t-8 9H14q-8 0-8-8z" fill="${v}"/><path d="M7 108q6 4 14 4h31q7 0 8-7-4 3-10 3z" fill="${vo}"/>
<path d="M114 104q0-13-13-13l-27 3q-8 1-8 9t8 9h32q8 0 8-8z" fill="${v}"/><path d="M113 108q-6 4-14 4H74q-7 0-8-7 4 3 10 3z" fill="${vo}"/>`;
}

function legende(h: Humeur) {
  const p = '#9BDACB', o = '#69B5A5', ch = '#F0E6EC', co = '#CDBCCB', v = '#1F5C62', vl = '#2F7A80', id = `l${++suite}`;
  const ouverts = h === 'joue' || h === 'aie', y = h === 'joue' ? 57 : 54.500;
  const yeux = ouverts ? `<ellipse cx="47" cy="54" rx="6.500" ry="5.600" fill="${PAPIER}"/><ellipse cx="73" cy="54" rx="6.500" ry="5.600" fill="${PAPIER}"/><circle cx="47" cy="${y}" r="3.500" fill="${ENCRE}"/><circle cx="73" cy="${y}" r="3.500" fill="${ENCRE}"/><path d="M39.500 53.500q7.500-8 15 0l0-6-15 0zM65.500 53.500q7.500-8 15 0l0-6-15 0z" fill="${o}"/>${trait('M40 53q7-7 14 0M66 53q7-7 14 0', 2.600)}`
    : h === 'content' ? trait('M39 55q8-8 15 0M66 55q8-8 15 0', 3.200) : trait('M39 53q8 6 15 0M66 53q8 6 15 0', 3.200);
  const sourcils = h === 'aie' ? 'M39 41q7-6 15-3M66 42q8-1 14 3' : 'M38 44q7-5 15-2M67 42q8-3 15 2';
  const bouche = h === 'content' ? trait('M49 69q11 9 22 0', 3) : h === 'aie' ? trait('M52 73q8-5 16 0', 3) : trait(h === 'joue' ? 'M54 71h12' : 'M51 70q9 5 18 0', 3);
  return `${chaise(18, 84)}
<path d="M10 112c0-20 12-28 36-31h28c24 3 36 11 36 31z" fill="${v}"/><circle cx="60" cy="10" r="11.500" fill="${ch}"/><path d="M50 14q10 8 20 0" fill="none" stroke="${co}" stroke-width="3" stroke-linecap="round"/>
<path d="M27 62C18 24 38 13 60 13s42 11 33 49q-3 12-10 10V44H37v28q-7 2-10-10z" fill="${ch}"/><path d="M27 62q3 12 10 10V44l-6-6q-7 12-4 24z" fill="${co}"/>
<path d="M50 72h20v13q-10 9-20 0z" fill="${o}"/><path d="M36 82q24 18 48 0l9 6q-33 24-66 0z" fill="${vl}"/><path d="M36 85q24 17 48 0" fill="none" stroke="#8FD0C8" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/>
<clipPath id="${id}"><rect x="33" y="24" width="54" height="58" rx="25"/></clipPath><g clip-path="url(#${id})"><path d="M33 24h54v58H33z" fill="${p}"/><path d="M33 24h54v18q-27-10-54 0z" fill="${o}" opacity=".6"/><path d="M33 24h9q-6 34 14 58H33zM87 24h-7q4 34-10 58h17z" fill="${o}" opacity=".5"/></g>
<path d="M32 46q2-23 28-24 26 1 28 24-8-13-28-14-20 1-28 14z" fill="${ch}"/><path d="M40 30q8-9 20-9M66 17q10 2 16 10" fill="none" stroke="${co}" stroke-width="2.600" stroke-linecap="round"/>
${yeux}${trait(sourcils, 3)}<path d="M37 61l4 2M83 61l-4 2M60 57v8" stroke="#3F9484" stroke-width="2.400" stroke-linecap="round" fill="none"/><ellipse cx="43" cy="67" rx="4.500" ry="3" fill="#F2A79B" opacity=".55"/><ellipse cx="77" cy="67" rx="4.500" ry="3" fill="#F2A79B" opacity=".55"/>${bouche}
<circle cx="32" cy="70" r="4" fill="#F0C979"/><circle cx="88" cy="70" r="4" fill="#F0C979"/>
<path d="M6 104q0-13 13-13l33 3q8 1 8 9t-8 9H14q-8 0-8-8z" fill="${v}"/><path d="M7 108q6 4 14 4h31q7 0 8-7-4 3-10 3z" fill="#174449"/>
<path d="M114 104q0-13-13-13l-27 3q-8 1-8 9t8 9h32q8 0 8-8z" fill="${v}"/><path d="M113 108q-6 4-14 4H74q-7 0-8-7 4 3 10 3z" fill="#174449"/>`;
}

function enigme(h: Humeur) {
  const p = '#D3E294', o = '#A9BB66', ch = '#56652A', cl = '#7E9044', v = '#47398A', vo = '#352A68', id = `e${++suite}`;
  const [dx, dy] = h === 'joue' ? [0, 4] : h === 'content' ? [2, -1] : h === 'aie' ? [-2, 2] : [1, 0];
  const sourcil = h === 'aie' ? 'M35 43q8 0 14 5' : h === 'content' ? 'M34 40q8-7 16-1' : 'M35 45q8-5 15-1';
  const bouche = h === 'content' ? `<path d="M46 68q13 5 25-3-1 13-12 14-9 0-13-11z" fill="${ENCRE}"/><path d="M48.500 69q10 2.500 20-2l-1 3.500q-9 4-17.500 1.500z" fill="${PAPIER}"/>` : h === 'aie' ? trait('M50 75q8-7 17-1', 3) : trait(h === 'joue' ? 'M52 72q7-3 14 1' : 'M49 71q10 5 18-4', 3);
  return `${chaise(18, 84)}
<path d="M10 112c0-20 12-28 36-31h28c24 3 36 11 36 31z" fill="${v}"/><path d="M49 72h22v13q-11 9-22 0z" fill="${o}"/><path d="M40 80q20 12 40 0l5 8q-25 15-50 0z" fill="#C2473B"/><path d="M70 88l12 3-4 17-11-2z" fill="#A63A30"/>
<circle cx="29" cy="56" r="7" fill="${o}"/><circle cx="91" cy="56" r="7" fill="${o}"/>
<clipPath id="${id}"><path d="M31 46q0-28 29-28t29 28v9q0 27-29 29-29-2-29-29z"/></clipPath><g clip-path="url(#${id})"><path d="M30 16h60v70H30z" fill="${p}"/><path d="M30 16h60v28q-30-10-60 2z" fill="${o}" opacity=".6"/><path d="M30 16h10q-6 40 18 70H30z" fill="${o}" opacity=".55"/></g>
<path d="M30 47Q28 16 60 16t30 31q-6-9-17-10-24-2-43 10z" fill="${ch}"/><path d="M60 20q-1-6 5-7 6-1 5.500-5-1-3.500-5.500-3-4 .5-4.500 4" fill="none" stroke="${ch}" stroke-width="5.500" stroke-linecap="round"/><path d="M40 28q8-7 18-7" fill="none" stroke="${cl}" stroke-width="3" stroke-linecap="round"/>
<ellipse cx="45" cy="56" rx="7" ry="6.800" fill="${PAPIER}"/><circle cx="${45 + dx}" cy="${56 + dy * 0.7}" r="3.700" fill="${ENCRE}"/><circle cx="${46 + dx}" cy="${54.500 + dy * 0.7}" r="1.200" fill="#fff"/>
<circle cx="74" cy="55" r="11" fill="${PAPIER}"/><circle cx="${74 + dx}" cy="${55 + dy}" r="4.800" fill="${ENCRE}"/><circle cx="${75.600 + dx}" cy="${53.300 + dy}" r="1.500" fill="#fff"/>
<g class="paupiere"><ellipse cx="45" cy="56" rx="7.600" ry="7.400" fill="${p}"/><circle cx="74" cy="55" r="10.500" fill="${p}"/>${trait('M39 57q6 4 12 0M66 56q8 5 16 0', 2.600)}</g>
<circle cx="74" cy="55" r="11.500" fill="none" stroke="#E3B04B" stroke-width="3.200"/><path d="M85 59q6 12 1 26" fill="none" stroke="#E3B04B" stroke-width="1.800"/>${trait(sourcil, 3)}
<ellipse cx="40" cy="67" rx="4" ry="2.800" fill="#EFA788" opacity=".6"/>${bouche}
<path d="M6 104q0-13 13-13l33 3q8 1 8 9t-8 9H14q-8 0-8-8z" fill="${v}"/><path d="M7 108q6 4 14 4h31q7 0 8-7-4 3-10 3z" fill="${vo}"/>
<path d="M114 104q0-13-13-13l-27 3q-8 1-8 9t8 9h32q8 0 8-8z" fill="${v}"/><path d="M113 108q-6 4-14 4H74q-7 0-8-7 4 3 10 3z" fill="${vo}"/>`;
}

type Poing = readonly [x: number, y: number, tour: number, peau: string, ombre: string];
/** Which way each one looks (they are mirrored to face the table), their fist and its cards. */
const BUSTES: Record<string, { regard: 'face' | 'gauche' | 'droite'; dessin: (h: Humeur) => string; poing: Poing }> = {
  virgule: { regard: 'face', dessin: virgule, poing: [84, 95, 5, '#CDB9EC', '#AC92DA'] },
  gourmand: { regard: 'gauche', dessin: gourmand, poing: [52, 95, -6, '#9CD0E2', '#74B3CB'] },
  malice: { regard: 'droite', dessin: malice, poing: [70, 95, 6, '#F79A84', '#DC7565'] },
  nuage: { regard: 'face', dessin: nuage, poing: [82, 95, 6, '#F9B9D6', '#E08DB6'] },
  legende: { regard: 'face', dessin: legende, poing: [38, 95, -5, '#9BDACB', '#69B5A5'] },
  enigme: { regard: 'face', dessin: enigme, poing: [84, 95, 4, '#D3E294', '#A9BB66'] },
};
/** `virgule-bis`, `virgule-ter`: the same drawing with another skin, the colour of their case and medallion. */
export const buste = (cle: Cle) => BUSTES[cle.split('-')[0]] ?? BUSTES.enigme;
const PEAUX: Record<string, readonly [string, string]> = { bis: ['#E3E2EA', '#B2B1C2'], ter: ['#F79A84', '#DC7565'], 'malice-ter': ['#9CD0E2', '#74B3CB'] };
const teindre = (cle: Cle, svg: string) => {
  const peau = PEAUX[cle] ?? PEAUX[cle.split('-')[1]];
  const { poing } = buste(cle);
  return peau ? svg.replaceAll(poing[3], peau[0]).replaceAll(poing[4], peau[1]) : svg;
};
/** The fist and its cards, apart: it only comes with the deal. */
export const poing = (cle: Cle, n = 5) => `<svg class="poing" viewBox="0 0 120 112" aria-hidden="true">${teindre(cle, main(n, ...buste(cle).poing))}</svg>`;
export const perso = (cle: Cle, humeur: Humeur) => `<svg class="buste ${humeur || 'calme'}" viewBox="0 0 120 112" aria-hidden="true"><g>${teindre(cle, buste(cle).dessin(humeur))}</g></svg>`;
export const visages = () => `<svg class="visages" width="0" height="0" aria-hidden="true"><defs>${Object.keys(BUSTES).flatMap((p) => [p, `${p}-bis`, `${p}-ter`]).map((c) => `<g id="vis-${c}">${teindre(c, buste(c).dessin(''))}</g>`).join('')}</defs></svg>`;
