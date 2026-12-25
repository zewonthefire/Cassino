// The six players from the waist up, arms crossed on the Sunday table. Drawn for Cassino 40, after "La tablée".
// Four moods: none (at rest), `joue` (eyes on the cards), `content`, `aie` (upset). Frame 120 x 112; the edge of the
// table is near y = 92. Daylight comes from a window on the left: the shade is on the right.
import { eventail, type Cle, type Humeur } from '../contrat.ts';

type XY = readonly [number, number];
const ENCRE = '#33222B', PAPIER = '#FFFCF5', FAIENCE = '#2C5D86';
let suite = 0;
const trait = (d: string, e = 2.8, c = ENCRE) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${e}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rond = (x: number, y: number, r: number, c: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
/** Two open eyes: white, pupil, and a glint when they shine. */
const yeux = ([x1, y1]: XY, [x2, y2]: XY, r: number, [dx, dy]: XY, p: number, eclat = false) => rond(x1, y1, r, PAPIER) + rond(x2, y2, r, PAPIER) + rond(x1 + dx, y1 + dy, p, ENCRE) + rond(x2 + dx, y2 + dy, p, ENCRE) + (eclat ? rond(x1 + dx + 1.4, y1 + dy - 1.5, p * 0.32, PAPIER) + rond(x2 + dx + 1.4, y2 + dy - 1.5, p * 0.32, PAPIER) : '');
const paume = (x: number, y: number, sens: number, peau: string, ombre: string) => `<g transform="translate(${x} ${y}) scale(${sens} 1)"><path d="M-7-6.500C-1-8.500 6-8 9-5c3 3 3 8-.5 10.200C5 7.500-2 7.500-7 6.500z" fill="${peau}"/>${trait('M4.500-3.300C7-3 9-2 10-.8M4.800.6C7 .8 9 1.500 9.600 2.600', 1.500, ombre)}</g>`;
/** Crossed forearms, resting on the cloth. */
const bras = (manche: string, ombre: string, clair: string, peau: string, ombrePeau: string, poignet: string) => `<path d="M8 107Q60 115 112 107l-2 5H10z" fill="#3A0D1A" opacity=".3"/>
<path d="M13 100C28 92 48 92 74 99" fill="none" stroke="${ombre}" stroke-width="17" stroke-linecap="round"/>${paume(80, 100, 1, peau, ombrePeau)}<path d="M74 91.500l1 15" stroke="${poignet}" stroke-width="4" stroke-linecap="round"/>
<path d="M107 100C92 92 72 93 48 100" fill="none" stroke="${manche}" stroke-width="17" stroke-linecap="round"/><path d="M103 93C90 87 74 88 56 92" fill="none" stroke="${clair}" stroke-width="2" stroke-linecap="round" opacity=".7"/><path d="M47 92.500l1.500 15" stroke="${poignet}" stroke-width="4" stroke-linecap="round"/>${paume(41, 101, -1, peau, ombrePeau)}`;
/** The body, cut straight behind the forearms. */
const torse = (d: string) => { const id = `dt${++suite}`; return `<clipPath id="${id}"><path d="M0-20h120v121H0z"/></clipPath><g clip-path="url(#${id})">${d}</g>`; };
/** Five backs of cards, held by the thumb: the hand is already drawn at the end of the arm. */
const main = (n: number, x: number, y: number, r: number, peau: string, ombre: string) => `<g transform="translate(${x} ${y}) rotate(${r})">${eventail(n, 14).map((a) => `<g transform="rotate(${a} 0 15)"><rect x="-8.500" y="-15" width="17" height="24" rx="2.600" fill="${PAPIER}" stroke="#9C8084" stroke-width=".8"/><rect x="-6.300" y="-12.800" width="12.600" height="19.600" rx="1.400" fill="${FAIENCE}"/><path d="M0-9l2.600 6L0 3l-2.600-6z" fill="${PAPIER}"/></g>`).join('')}<path d="M-9 13q-2-7 4-8 8-1 11 3 3 5-2 8-8 3-13-3z" fill="${peau}"/>${trait('M-3 9q4-1 7 2', 1.500, ombre)}</g>`;

function gourmand(h: Humeur) {
  const visage = {
    '': `${trait('M38 57c3-6 10-6 13 0M69 57c3-6 10-6 13 0', 3)}<path d="M41 64h38c-1 11-9 16-19 16s-18-5-19-16z" fill="${ENCRE}"/><path d="M44 64h32l-1.500 5h-29z" fill="${PAPIER}"/><path d="M50 77c4-4 16-4 20 0-6 4-14 4-20 0z" fill="#E4736A"/>`,
    joue: `${yeux([45, 55], [75, 55], 7.5, [0.5, 2.6], 3.7)}${trait('M36 46.500c3-3 9-4 14-2M70 44.500c5-2 11-1 14 2', 2.8)}${trait('M49 70c6 5 14 5 20-1')}<path d="M60 73.500c3-.3 6-1.200 8-2.600 1.500 4-.5 7.500-3.500 7.500-2.500 0-4.500-2-4.500-4.900z" fill="#E4736A"/>`,
    content: `${yeux([45, 54], [75, 54], 8, [0.8, -0.8], 4.8, true)}${trait('M35 43c3-4 9-6 14-4M71 39c5-2 11 0 14 4', 2.8)}<path d="M40 64h40c0 12-9 18-20 18s-20-6-20-18z" fill="${ENCRE}"/><path d="M43 64h34l-1.500 5h-31z" fill="${PAPIER}"/><path d="M49 78c5-5 17-5 22 0-6 5-16 5-22 0z" fill="#E4736A"/>`,
    aie: `${yeux([45, 55], [75, 55], 7.5, [-1.5, 2], 3.6)}${trait('M36 46c3-4 8-6 13-6M84 46c-3-4-8-6-13-6', 2.8)}${trait('M49 74c4-6 9-7 12-4s7 2 10-2', 3)}<path d="M92 40c4 5 5 8 2.500 10.500-2 1.500-5 .5-5-2.500 0-2.500 1-5 2.500-8z" fill="${PAPIER}"/>`,
  }[h];
  return `${torse(`<path d="M12 112C14 90 28 82 60 80c32 2 46 10 48 32z" fill="#D9603C"/><path d="M60 80c32 2 46 10 48 32H84C84 96 76 86 60 80z" fill="#B94A2C"/>`)}
<path d="M50 74h20v12q-10 7-20 0z" fill="#6AA9C0"/>${rond(23.5, 57, 6, '#77B7CD')}${rond(96.5, 57, 6, '#77B7CD')}<rect x="24" y="24" width="72" height="58" rx="27" fill="#93CFE2"/><path d="M96 51v4c0 15-12 27-27 27H56c22-2 32-16 32-34V30c5 5 8 12 8 21z" fill="#6FB2CA" opacity=".75"/>
<path d="M23 45C22 24 38 12 60 12s38 12 37 33C80 38 70 37 60 37s-20 1-37 8z" fill="#E56F47"/><path d="M97 45C98 27 86 15 70 13c10 6 15 14 15 25 4 1 8 4 12 7z" fill="#C5522F"/>${rond(60, 11, 4.5, '#B94A2C')}
<path d="M21 47C38 35 60 33 78 35c6 .8 7 6 1 6.500C60 40 41 42 26 50c-4 1.500-7-1-5-3z" fill="#A93F25"/>${trait('M32 30c5-7 12-10 20-11', 3, '#F59A76')}<ellipse cx="35" cy="67" rx="6" ry="4" fill="#E98C86" opacity=".6"/><ellipse cx="85" cy="67" rx="6" ry="4" fill="#E98C86" opacity=".6"/>${visage}
<g transform="translate(0 -6)"><path d="M44 82c4 6 28 6 32 0l9 8c-3 12-13 20-25 24-12-4-22-12-25-24z" fill="${PAPIER}"/><path d="M76 82l9 8c-3 12-13 20-25 24 9-8 14-18 16-32z" fill="#E4DCD2"/>${trait('M39 97c5 8 12 13 21 16M43 93c5 8 10 12 17 15', 1.5, FAIENCE)}</g>
${bras('#E56F47', '#B94A2C', '#FFB391', '#93CFE2', '#4F93AB', '#FFE3D3')}`;
}

function virgule(h: Humeur) {
  const cil = `<path d="M39.600 50.500a9 9 0 0 1 16.800 0zM64.600 50.500a9 9 0 0 1 16.800 0z" fill="#C6B1E8"/>${trait('M40 50.500h16M65 50.500h16', 2)}`, pupilles = (x: number, y: number, r = 4, e = false) => rond(48 + x, 54 + y, r, ENCRE) + rond(73 + x, 54 + y, r, ENCRE) + (e ? rond(49.6 + x, 52.4 + y, 1.3, PAPIER) + rond(74.600 + x, 52.4 + y, 1.3, PAPIER) : '');
  const visage = {
    '': `${pupilles(0.8, 1.8)}${cil}${trait('M53 73.500c4 1.500 9 1.500 14-.8')}`,
    joue: `${pupilles(0.5, 4.4)}<path d="M38.600 51.500a9.500 9.500 0 0 1 18.800 0zM63.600 51.500a9.500 9.500 0 0 1 18.800 0z" fill="#C6B1E8"/>${trait('M39 51.500h18M64 51.500h18', 2)}${trait('M55 73h11')}`,
    content: `${pupilles(0.6, 1.5, 4.5, true)}${trait('M40 41c4-4 9-4 13-2M68 39c4-2 9-2 13 2', 2.6)}<path d="M50 69c7 2.500 14 2.500 21 0-.5 7-5 10-10.500 10S50.500 76 50 69z" fill="${ENCRE}"/><path d="M52.500 70c6 1.500 11 1.500 16.500 0l-.8 3c-5 1.200-10 1.200-15 0z" fill="${PAPIER}"/>`,
    aie: `${pupilles(-1, -1.5, 3.8)}${trait('M39 42c4-1 9-4 12-6M70 36c3 2 8 5 12 6', 2.6)}${trait('M51 74c3-4 7-4 9-1.500s6 2.500 10-1.500')}`,
  }[h];
  return `${torse(`<path d="M14 112C16 92 30 83 60 81c30 2 44 11 46 31z" fill="#EFE9F8"/><path d="M36 86c6-3 14-4 24-5 10 1 18 2 24 5l2 26H34z" fill="#553690"/><path d="M60 81c10 1 18 2 24 5l2 26H66z" fill="#432A74"/>`)}<path d="M33 60C26 14 44 9 62 9c26 0 34 16 28 50l-3 13H37z" fill="#3F2768"/>
<path d="M51 74h18v12q-9 6-18 0z" fill="#A98FD4"/><rect x="36" y="20" width="48" height="62" rx="20" fill="#D6C4F2"/><path d="M84 40v22c0 11-9 20-20 20h-6c14-3 19-14 19-28V22c4 4 7 11 7 18z" fill="#B49CE0" opacity=".85"/>
<path d="M34 47C32 24 42 13 61 12c22 0 28 14 26 35-14-2-22-7-26-17-5 10-13 15-27 17z" fill="#4C3080"/><path d="M61 30c4 10 12 15 26 17 1-13-1-23-9-29 1 10-6 13-17 12z" fill="#3A2360"/>${trait('M41 33c2-7 6-11 12-13', 3, '#8A6DC4')}
<circle cx="48" cy="54" r="10.500" fill="${PAPIER}"/><circle cx="73" cy="54" r="10.500" fill="${PAPIER}"/>${visage}<g class="paupiere">${rond(48, 54, 9.5, '#C6B1E8')}${rond(73, 54, 9.5, '#C6B1E8')}${trait('M41 56c4 3 10 3 14 0M66 56c4 3 10 3 14 0', 2.4)}</g><g fill="none" stroke="${ENCRE}" stroke-width="3"><circle cx="48" cy="54" r="10.500"/><circle cx="73" cy="54" r="10.500"/></g>${trait('M58.500 53c1-1.200 3-1.200 4 0', 2.6)}
<path d="M60 84l-14-7.500v15zM60 84l14-7.500v15z" fill="${PAPIER}"/><path d="M60 84l14-7.500v15z" fill="#E3DCEC"/><circle cx="60" cy="84" r="3.400" fill="${PAPIER}" stroke="#C9BFD8" stroke-width="1.200"/>
${bras('#F6F2FB', '#D3C8E6', '#FFFFFF', '#D6C4F2', '#8E74BE', '#553690')}`;
}

function malice(h: Humeur) {
  const amande = (y = 0) => `<path d="M41 ${55 + y}c2-5 12-6 15 0-3 5-12 5-15 0z" fill="${PAPIER}"/><path d="M66 ${55 + y}c3-6 13-5 15 0-3 5-12 5-15 0z" fill="${PAPIER}"/>`;
  const visage = {
    '': `${amande()}${rond(50.5, 54.5, 3.5, ENCRE)}${rond(75, 54.5, 3.5, ENCRE)}${trait('M40 48c4-4 11-4 16 0M66 48c5-6 11-7 16-2', 3)}${trait('M52 71.500c7 4 13 3 18-3')}`,
    joue: `${amande(1)}${rond(49, 57.3, 3.3, ENCRE)}${rond(73.5, 57.3, 3.3, ENCRE)}<path d="M40 53.500c3-4 13-4 16.500 1.500zM65.500 55c4-6 13-5.500 16.500-1.500z" fill="#DE735D"/>${trait('M40.500 54.500c4-3 11-3 15.500.5M66 55c5-3.500 11-3.500 15.500-.5', 2.4)}${trait('M41 46.500c4-2 10-2 14 1M67 47.500c5-3 10-3 14-1', 2.8)}${trait('M54 72c5 1.500 10 1 14-1.500')}`,
    content: `${trait('M41 56c3-5 11-5 14 0', 3)}<path d="M66 54c3-6 13-5 15 0-3 5-12 5-15 0z" fill="${PAPIER}"/>${rond(72, 53.5, 3.5, ENCRE)}${trait('M40 50c5-3 11-3 15-1M65 45c5-7 12-8 17-3', 3)}<path d="M48 67c8 3 17 2 25-3 0 9-6 14-13 14-6 0-11-4-12-11z" fill="${ENCRE}"/><path d="M50.500 68c7 2 14 1 20-2l-.8 4c-6 2-12 2-18 1z" fill="${PAPIER}"/>`,
    aie: `<ellipse cx="48.500" cy="55.500" rx="7" ry="6.500" fill="${PAPIER}"/><ellipse cx="73.500" cy="55.500" rx="7" ry="6.500" fill="${PAPIER}"/>${rond(47, 56, 3.4, ENCRE)}${rond(72, 56, 3.4, ENCRE)}${trait('M40 44c5 0 11 2 15 5M67 49c4-3 10-5 15-5', 3)}${trait('M52 74c4-5 13-6 18-1', 3)}`,
  }[h];
  return `${torse(`<path d="M14 112C18 92 34 85 60 83c26 2 42 9 46 29z" fill="#1F6A66"/><path d="M60 83c26 2 42 9 46 29H82C82 98 76 88 60 83z" fill="#174F4F"/>`)}<path d="M26 34C36 12 47 8 60 8s25 5 34 26l5 40c-4 8-12 8-18 2H38c-6 6-14 6-18-2z" fill="#541A36"/>
<path d="M51 74h18v13q-9 7-18 0z" fill="#CF6650"/><path d="M33 34q27-12 54 0l-3 26c-2 15-12 25-24 25S38 75 36 60z" fill="#FA9A83"/><path d="M87 34l-3 26c-2 15-12 25-24 25h-3c14-5 20-17 21-32l1-22c3 .6 5 1.700 8 3z" fill="#DE735D" opacity=".85"/>
<path d="M29 40C34 20 45 11 63 12c22 2 29 13 29 28-16-1-25-6-31-14-8 9-18 13-32 14z" fill="#6B2244"/><path d="M61 26c6 8 15 13 31 14 0-12-5-21-17-25 0 8-5 11-14 11z" fill="#4A1530"/>${trait('M38 28c4-6 9-9 15-10', 3, '#A84A6E')}
<path d="M31 66l3.500 5-3.500 6-3.500-6z" fill="${PAPIER}"/><ellipse cx="42" cy="66" rx="5" ry="3.400" fill="#E2574F" opacity=".45"/><ellipse cx="78" cy="66" rx="5" ry="3.400" fill="#C9443F" opacity=".45"/>${visage}
<g class="paupiere"><path d="M39 55c2-8 16-9 19 0-3 7-16 7-19 0zM64 55c3-9 17-8 19 0-3 7-16 7-19 0z" fill="#FA9A83"/>${trait('M42 56c4 3 10 3 14 0M67 56c4 3 10 3 14 0', 2.6)}</g>
<path d="M45 78c5 7 25 7 30 0l3 6c-8 8-28 8-36 0z" fill="#FFE3D3"/><path d="M60 83.300c7 0 12-1.800 15-5.300l3 6c-4 4-10 6-17 6z" fill="#E2B9A8"/>
${bras('#2A7F79', '#174F4F', '#7CC4B8', '#FA9A83', '#C05B45', '#FFE3D3')}`;
}

function nuage(h: Humeur) {
  const p = '#F6B7D2', o = '#DE8FB4', c = '#B14A7D', co = '#8E3462';
  const visage = {
    '': `${yeux([47, 54], [73, 54], 8, [1.5, -2.6], 4, true)}${trait('M39 43c3-3 8-4 12-2M69 41c4-2 9-1 12 2', 2.6, co)}<ellipse cx="61" cy="72.500" rx="4" ry="3.400" fill="${ENCRE}"/>`,
    joue: `${yeux([47, 55], [73, 55], 8, [0, 3.2], 3.8)}${trait('M39 44c3-1 8-3 11-4M70 40c3 1 8 3 11 4', 2.6, co)}${trait('M54 72c4 2 9 2 13-1')}<path d="M60 73.400c2.500 0 4.800-.8 6.400-1.900 1.200 3.600-.4 6.500-2.800 6.500-2 0-3.500-1.800-3.600-4.600z" fill="#E4736A"/>`,
    content: `${trait('M39 56c3-7 12-7 15 0M66 56c3-7 12-7 15 0', 3.2)}<path d="M47 66c9 3 18 3 27 0-.5 9-6 14-13.500 14S47.500 75 47 66z" fill="${ENCRE}"/><path d="M53 77c4-4 11-4 15 0-5 4-10 4-15 0z" fill="#E4736A"/>`,
    aie: `${yeux([47, 55], [73, 55], 8, [-1, 1.6], 3.4)}${trait('M38 46c4-1 9-4 12-7M70 39c3 3 8 6 12 7', 2.6, co)}${trait('M50 75c3-5 7-5 10-2s7 3 10-2', 3)}`,
  }[h];
  return `${torse(`<path d="M12 112C14 92 30 84 60 82c30 2 46 10 48 30z" fill="#4C93B8"/><path d="M60 82c30 2 46 10 48 30H84C84 98 76 88 60 82z" fill="#33749A"/>`)}
<path d="M28 66c-11-1-14-13-5-18-6-11 4-21 13-18 1-12 17-17 25-9 9-8 25-2 25 10 11-2 18 9 11 18 8 6 4 17-6 17z" fill="${co}"/>
<path d="M51 74h18v12q-9 6-18 0z" fill="#CC7BA2"/>${rond(29, 60, 5.500, o)}${rond(91, 60, 5.500, o)}<circle cx="60" cy="54" r="30" fill="${p}"/><path d="M90 54a30 30 0 0 1-34 29.700c20-3 27-17 25-33-1-8-3-13-6-18.500A30 30 0 0 1 90 54z" fill="${o}" opacity=".8"/>
<path d="M31 47c-9-3-8-15 1-16 0-10 11-14 17-9 5-9 21-8 24 2 10-3 18 8 14 16 5 2 5 8 1 10-8 0-14-3-17-9-6 5-15 5-20 0-5 6-13 9-20 6z" fill="${c}"/>${trait('M36 37c-1-5 4-9 9-7M53 27c3-5 9-6 13-3', 3, '#D77BA6')}
<ellipse cx="40" cy="67" rx="6" ry="4" fill="#EE7FA0" opacity=".6"/><ellipse cx="82" cy="67" rx="6" ry="4" fill="#DD6A90" opacity=".6"/>${visage}
${h === 'content' ? '' : `<g class="paupiere">${rond(47, 54.5, 8.6, p)}${rond(73, 54.5, 8.6, p)}${trait('M40 56c4 4 10 4 14 0M66 56c4 4 10 4 14 0', 2.6)}</g>`}
<path d="M42 80c6 8 30 8 36 0 4 2 6 5 6 8-10 10-38 10-48 0 0-3 2-6 6-8z" fill="#E9F3F6"/><path d="M78 80c4 2 6 5 6 8-6 6-17 8-26 7.500 10-2 17-7.500 20-15.500z" fill="#C5DAE2"/>
${bras('#5BA3C7', '#33749A', '#B5DCEB', p, '#C0709A', '#E9F3F6')}`;
}

function legende(h: Humeur) {
  const p = '#A4DCCD', o = '#74BCAB', c = '#F2EAE6', co = '#CFC1C6';
  const lunettes = `<g fill="none" stroke="#A0261A" stroke-width="2.400"><path d="M36 58h19c0 8-4 11-9.500 11S36 66 36 58zM65 58h19c0 8-4 11-9.500 11S65 66 65 58z"/><path d="M55 59c3-2 7-2 10 0"/></g>`;
  const visage = {
    '': `${trait('M38 53c4 4 11 4 14 0M68 53c4 4 11 4 14 0', 3)}${lunettes}${trait('M39 43c4-3 9-3 13-1M68 42c4-2 9-2 13 1', 2.8, '#8E7C86')}${trait('M50 75c6 4 14 4 20 0')}`,
    joue: `<path d="M37.500 59h16c0 6-3 8.500-8 8.500s-8-2.500-8-8.500zM66.500 59h16c0 6-3 8.500-8 8.500s-8-2.500-8-8.500z" fill="${PAPIER}"/>${rond(46, 62, 3.2, ENCRE)}${rond(75, 62, 3.2, ENCRE)}${lunettes}${trait('M38 47c4-3 10-3 14-1M68 46c4-2 10-2 14 1', 2.8, '#8E7C86')}${trait('M53 76c5 1 10 1 14-.5')}`,
    content: `${trait('M37 55c4-6 12-6 15 0M68 55c4-6 12-6 15 0', 3)}${lunettes}${trait('M38 42c4-4 10-4 14-2M68 40c4-2 10-2 14 2', 2.8, '#8E7C86')}<path d="M48 72c8 2.500 16 2.500 24 0-.5 7-5.500 10-12 10s-11.500-3-12-10z" fill="${ENCRE}"/><path d="M51 73c6 1.500 12 1.500 18 0l-1 3c-5 1.200-11 1.200-16 0z" fill="${PAPIER}"/>`,
    aie: `${rond(45, 52, 6.4, PAPIER)}${rond(75, 52, 6.4, PAPIER)}${rond(44, 52.5, 3.3, ENCRE)}${rond(74, 52.5, 3.3, ENCRE)}${lunettes}${trait('M36 42c4-4 11-6 15-4M69 38c4-2 11 0 15 4', 2.8, '#8E7C86')}${trait('M53 77c4-4 10-4 14 0')}`,
  }[h];
  return `${torse(`<path d="M12 112C14 92 30 85 60 83c30 2 46 9 48 29z" fill="#2B4E6E"/><path d="M60 83c30 2 46 9 48 29H84C84 98 76 88 60 83z" fill="#1D3A55"/>`)}
<path d="M27 62C18 30 34 14 60 14s42 16 33 48c-2 8-8 10-12 6H39c-4 4-10 2-12-6z" fill="${co}"/>${rond(60, 11.5, 11, c)}<path d="M71 11.500a11 11 0 0 1-15 10.300c8-2 11-10 7.500-20.600A11 11 0 0 1 71 11.500z" fill="${co}"/>
<path d="M51 76h18v11q-9 6-18 0z" fill="#5CA392"/><path d="M34 44c4-12 14-16 26-16s22 4 26 16v16c0 16-11 26-26 26S34 76 34 60z" fill="${p}"/><path d="M86 44v16c0 16-11 26-26 26h-3c15-4 21-15 21-29V34c4 2 6 5 8 10z" fill="${o}" opacity=".8"/>
<path d="M30 50C30 28 42 19 60 19s30 9 30 31c-9-4-14-10-17-16-9 5-24 6-32 1-2 7-5 12-11 15z" fill="${c}"/><path d="M90 50c-9-4-14-10-17-16-3 1.500-6 2.600-9 3.200 9-4 13-9 13-14.200C86 27 90 36 90 50z" fill="${co}"/>${trait('M40 32c3-4 8-6 13-7', 2.6, '#FFFFFF')}
<ellipse cx="39" cy="71" rx="4.500" ry="3" fill="#E58C7E" opacity=".5"/><ellipse cx="81" cy="71" rx="4.500" ry="3" fill="#D3776B" opacity=".5"/>${visage}
<path d="M34 86c8-6 14-8 18-8 4 6 12 6 16 0 4 0 10 2 18 8l-8 12H42z" fill="#C0503E"/><path d="M68 78c4 0 10 2 18 8l-8 12H62c5-6 7-13 6-20z" fill="#9A3A2C"/><g fill="#FFE3D3"><circle cx="46" cy="86" r="1.700"/><circle cx="54" cy="91" r="1.700"/><circle cx="67" cy="91" r="1.700"/><circle cx="75" cy="86" r="1.700"/></g><circle cx="60" cy="88" r="4.600" fill="${PAPIER}" stroke="${FAIENCE}" stroke-width="2.200"/>
${bras('#C0503E', '#8C3527', '#F0A08C', p, '#5CA392', '#FFE3D3')}`;
}

function enigme(h: Humeur) {
  const p = '#D3E294', o = '#A8BD62', c = '#46562A', co = '#323F1B';
  const monocle = (x = 75, y = 55) => `<circle cx="${x}" cy="${y}" r="10" fill="none" stroke="${ENCRE}" stroke-width="3"/>${trait(`M${x + 9} ${y + 5}c4 8 3 16-1 24`, 1.8)}`;
  const oeil = (x: number, y: number, r: number, dx: number, dy: number, k = 3.6) => rond(x, y, r, PAPIER) + rond(x + dx, y + dy, k, ENCRE);
  const visage = {
    '': `${oeil(46, 55, 6.6, 1.5, 0.3)}${oeil(75, 55, 9.4, 0.5, 0.3, 4)}${monocle()}${trait('M38 47c4-2 9-2 13 0M66 40c5-4 12-4 17 0', 3, co)}${trait('M50 73c7 3 13 2 18-3')}`,
    joue: `${oeil(46, 55, 6.6, 0.5, 2.8, 3.4)}${oeil(75, 55, 9.4, -0.5, 3.8, 3.8)}<path d="M39 53a7 7 0 0 1 14 0zM65.500 52.500a9.500 9.500 0 0 1 19 0z" fill="${o}"/>${monocle()}${trait('M38 48c4-1 9-1 13 1M66 42c5-3 12-3 17 1', 3, co)}${trait('M54 73h11')}`,
    content: `${trait('M39 57c3-6 11-6 14 0', 3)}${oeil(75, 55, 9.4, 1, -1, 4.6)}${rond(77.6, 52.4, 1.5, PAPIER)}${monocle()}${trait('M38 46c4-3 9-3 13-1M65 38c5-5 13-5 18 0', 3, co)}<path d="M48 67c8 4 17 3 25-3 0 9-6 15-13 15-6 0-11-4-12-12z" fill="${ENCRE}"/><path d="M50.500 68.600c7 2.600 14 1.600 20-2.200l-.8 4c-6 2.200-12 2.200-18 1z" fill="${PAPIER}"/>`,
    aie: `${oeil(46, 55, 7.4, -1, 0, 3.2)}${rond(75, 55, 7.8, PAPIER)}${rond(74, 55, 3.2, ENCRE)}${monocle(80, 74)}${trait('M37 45c4-3 9-5 13-4M68 41c4-1 10 1 14 4', 3, co)}${trait('M48 74c4-5 11-6 16-2', 3)}`,
  }[h];
  return `${torse(`<path d="M12 112C14 92 30 84 60 82c30 2 46 10 48 30z" fill="#6B4A73"/><path d="M60 82c30 2 46 10 48 30H84C84 98 76 88 60 82z" fill="#4E3357"/><path d="M46 82l14 16 14-16 5 3v27H41V85z" fill="${PAPIER}"/>`)}
<path d="M51 74h18v12q-9 6-18 0z" fill="#8FA34C"/>${rond(28.5, 58, 6, o)}${rond(91.5, 58, 6, o)}<path d="M31 50c0-19 12-29 29-29s29 10 29 29v6c0 19-12 28-29 28S31 75 31 56z" fill="${p}"/><path d="M89 50v6c0 19-12 28-29 28h-4c16-3 24-14 24-32 0-9-1-17-4-23.500C84 32 89 40 89 50z" fill="${o}" opacity=".8"/>
<path d="M29 48c-1-20 13-30 31-30s32 10 31 30c-4-6-10-9-16-10-9 2-21 2-30 0-6 1-12 4-16 10z" fill="${c}"/><path d="M91 48c-4-6-10-9-16-10l-4 .8c5-6 6-13 3-19.300C85 23 91.500 33 91 48z" fill="${co}"/><path d="M60 21c0-5 2-7 5-9 4-2 5-6 2-9-4-3-10-2-12 3" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>${trait('M38 33c3-5 8-8 14-9', 2.6, '#7E9150')}
<ellipse cx="38" cy="67" rx="5" ry="3.400" fill="#D98A5E" opacity=".45"/>${visage}
${`<g class="paupiere">${h === 'content' ? '' : rond(46, 55, 7.2, p)}${rond(75, 55, 8.4, p)}${h === 'content' ? '' : trait('M40 56c4 3 9 3 12 0', 2.6)}${trait('M69 56c4 3 9 3 12 0', 2.6)}</g>`}
<path d="M60 86l-13-7v14zM60 86l13-7v14z" fill="#B8432A"/><path d="M60 86l13-7v14z" fill="#8F2F1C"/><circle cx="60" cy="86" r="3.600" fill="#D9603C"/>
${bras('#7C5985', '#4E3357', '#C5A4CD', p, '#8FA34C', PAPIER)}`;
}

type Poing = readonly [x: number, y: number, tour: number, peau: string, trait: string];
/** Which way each one looks (they are mirrored to face the table), their cards in hand (place, angle, skin, line), and
    the shades of their skin. */
const BUSTES: Record<string, { regard: 'face' | 'gauche' | 'droite'; dessin: (h: Humeur) => string; poing: Poing; ombres: string[] }> = {
  virgule: { regard: 'face', dessin: virgule, poing: [82, 90, 8, '#D6C4F2', '#8E74BE'], ombres: ['#C6B1E8'] },
  gourmand: { regard: 'gauche', dessin: gourmand, poing: [40, 90, -8, '#93CFE2', '#4F93AB'], ombres: ['#77B7CD', '#6AA9C0', '#6FB2CA'] },
  malice: { regard: 'droite', dessin: malice, poing: [82, 90, 8, '#FA9A83', '#C05B45'], ombres: ['#DE735D', '#CF6650'] },
  nuage: { regard: 'face', dessin: nuage, poing: [82, 90, 8, '#F6B7D2', '#C0709A'], ombres: ['#DE8FB4', '#CC7BA2'] },
  legende: { regard: 'face', dessin: legende, poing: [40, 90, -8, '#A4DCCD', '#5CA392'], ombres: ['#74BCAB'] },
  enigme: { regard: 'face', dessin: enigme, poing: [82, 90, 8, '#D3E294', '#8FA34C'], ombres: ['#A8BD62'] },
};
/** `virgule-bis`, `virgule-ter`: the same drawing with another skin, the colour of their box and medallion. */
export const buste = (cle: Cle) => BUSTES[cle.split('-')[0]] ?? BUSTES.enigme;
/** Skin, line, shade. */
const PEAUX: Record<string, readonly [string, string, string]> = { bis: ['#D9D4C8', '#857C6B', '#B8B09F'], ter: ['#FA9A83', '#C05B45', '#DE735D'], 'malice-ter': ['#93CFE2', '#4F93AB', '#77B7CD'] };
const teindre = (cle: Cle, svg: string) => {
  const peau = PEAUX[cle] ?? PEAUX[cle.split('-')[1]];
  if (!peau) return svg;
  const { poing, ombres } = buste(cle);
  return ombres.reduce((x, o) => x.replaceAll(o, peau[2]), svg.replaceAll(poing[3], peau[0]).replaceAll(poing[4], peau[1]));
};
/** Their cards, apart: they only come with the deal. */
export const poing = (cle: Cle, n = 5) => `<svg class="poing" viewBox="0 0 120 112" aria-hidden="true">${teindre(cle, main(n, ...buste(cle).poing))}</svg>`;
export const perso = (cle: Cle, humeur: Humeur) => `<svg class="buste ${humeur || 'calme'}" viewBox="0 0 120 112" aria-hidden="true"><g>${teindre(cle, buste(cle).dessin(humeur))}</g></svg>`;
export const visages = () => `<svg class="visages" width="0" height="0" aria-hidden="true"><defs>${Object.keys(BUSTES).flatMap((p) => [p, `${p}-bis`, `${p}-ter`]).map((c) => `<g id="vis-${c}">${teindre(c, buste(c).dessin(''))}</g>`).join('')}</defs></svg>`;
