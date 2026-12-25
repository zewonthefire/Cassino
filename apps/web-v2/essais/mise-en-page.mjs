// Layout check of the game in a real browser: thirteen window sizes, a phone's page enlarged by 130 %, a large window, then text alone enlarged by 130 %, on phones and on a computer. It serves dist/ itself: first run `npm run build -w @kassino/web-v2`. The pages around the game have pages.mjs.
//   node apps/web-v2/essais/mise-en-page.mjs [folder for screenshots, or -] [sizes, as 360x560,1280x800, or -] [look, as papier] [positions, as vol,repos]
// Fails when something overflows or covers something else, when the board, the hand or Confirm moves between two states,
// when a finger finds less than 48 px, when a sentence, a button or a label is cut or under 14 px, or when a button of
// any move of thirty-six whole games does not hold in its frame, in either language. The top card of each pile, which can be
// stolen, keeps a figure 16 px high, whole above the case, with nothing over it or against it. Nothing hides the tab of a card of the hand.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { serve } from './serveur.mjs';
import { inPlaces, inShort } from '../src/jeu/phrase.ts';
import { rowsOfButtons } from './boutons.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SIZES = [[360, 560], [360, 640], [360, 800], [390, 610], [390, 640], [390, 664], [390, 844], [412, 915], [768, 1024], [1024, 640], [1280, 610], [1280, 800], [1366, 650]];
const POSITIONS = process.argv[5]?.split(',') ?? ['repos', 'vol', 'refus', 'deux-coups', 'trois-coups', 'reprise-subie', 'grandes-constructions', 'derniere-carte', 'reprise-montee', 'trois-joueurs', 'trois-pagat', 'quatre-joueurs', 'quatre-constructions', 'table-pleine', 'cinquieme-carte', 'sixieme-carte', 'perte-double', 'pertes-et-points', 'coups-longs', 'vol-aux-deux', 'partenaire-perd-deux', 'vols-en-chaine', 'vols-a-cote', 'vols-subis', 'vols-a-trois', 'main-13', 'passage'];
const shots = process.argv[2] === '-' ? undefined : process.argv[2];
const style = process.argv[4] ?? 'lampe';
if (shots) mkdirSync(shots, { recursive: true });

const { base, close } = await serve();

const problems = [];
let checks = 0;
const check = (ok, where, ...faults) => {
  checks++;
  if (!ok) for (const x of faults) problems.push([where, x]);
};

/** Runs in the page: boxes of the fixed zones, and everything that is too small, cut, covered or outside. */
function measure(least) {
  const jeu = document.querySelector('.jeu');
  const out = { zones: { mode: document.querySelectorAll('.siege').length }, faults: [] };
  const W = document.documentElement.clientWidth;
  const H = window.innerHeight;
  const box = (e) => e.getBoundingClientRect();
  // Fades are over; what jumps for a second on a case or a token is looked at while it is there.
  for (const a of document.getAnimations()) {
    if (a.animationName === 'saute') {
      a.pause();
      a.currentTime = a.effect.getComputedTiming().duration * 0.6;
    } else if (a.effect.getComputedTiming().iterations !== Infinity) a.finish();
  }
  const id = (e) => `${e.getAttribute?.('class') || e.tagName} « ${(e.getAttribute?.('aria-label') ?? e.textContent).trim().slice(0, 40)} »`;
  const fault = (x) => out.faults.push(x);
  const shown = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('.calque, .essai');
  const all = (sel) => [...document.querySelectorAll(sel)].filter(shown);
  const meet = (a, b, air = 1) => a.left < b.right - air && b.left < a.right - air && a.top < b.bottom - air && b.top < a.bottom - air;
  /** The letters themselves, without the empty space a typeface keeps above and below them. */
  const pen = document.createElement('canvas').getContext('2d');
  const letters = (e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    const { left, right, top, bottom, width, height } = r.getBoundingClientRect();
    const f = getComputedStyle(e);
    pen.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`;
    const m = pen.measureText(e.textContent);
    const z = document.querySelector('.jeu').getBoundingClientRect().width / document.querySelector('.jeu').offsetWidth;
    return { left, right, width, height, top: top + (m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) * z, bottom: bottom - (m.fontBoundingBoxDescent - m.actualBoundingBoxDescent) * z };
  };
  const d = document.documentElement;
  if (d.scrollWidth > W || d.scrollHeight > H) fault(`page ${d.scrollWidth}x${d.scrollHeight} in ${W}x${H}`);
  if (!jeu) return out;
  const z = box(jeu).width / jeu.offsetWidth;

  // Nothing that stands moves between two states: the board, the hand, the sentence, the yellow button, the bubble.
  for (const [name, sel] of [['table', '.table'], ['main', 'section.main'], ['phrase', '.phrase'], ['valider', '.valider, .option.premiere'], ['menu', '.rond'], ['parler', '.parler']]) {
    const e = document.querySelector(sel);
    if (e) out.zones[name] = ['left', 'top', 'width', 'height'].map((k) => Math.round(box(e)[k] * 10) / 10);
  }

  out.answers = document.querySelectorAll('.option').length;

  // Under 360 px wide the page itself is enlarged (300 px is 390 at 130 %): 37 of its pixels are 48 on the glass.
  const finger = W < 360 ? 36 : 47;

  // On the screen, whole.
  for (const e of all('.jeu button, .phrase p, .bulle, .trace, .nom span, .nom-lampe, .jeton .qui, .gain, .plus, .etui, .table, [data-hand]')) {
    const b = box(e);
    // The lamp hangs from the edge. Chosen in the upper row, a card pushes those that covered it down: 48 px of them stay.
    if (e.matches('.lampe') || (e.matches('.devant') && b.top + finger <= H && b.left > -0.5 && b.right < W + 0.5)) continue;
    if (b.width && !e.closest('.siege') && (b.left < -0.5 || b.right > W + 0.5 || b.top < -0.5 || b.bottom > H + 0.5)) fault(`outside the window: ${id(e)}`);
  }
  // Letters inside their own frame, up to a pixel.
  for (const [sel, frame] of [['.phrase p', '.phrase'], ['.valider > span', '.valider'], ['.option', '.option'], ['.empreinte > span', '.empreinte'], ['.explique > span', '.explique'], ['.nombre', '.etui'], ['.valeur', '.valeur'], ['.jeton .chiffre', '.jeton'], ['.volee > span', '.volee'], ['.bulle', '.bulle'], ['.trace > span', '.trace']]) {
    for (const e of all(sel)) {
      const b = letters(e);
      const f = box(e.closest(frame));
      // The sentence has the space around it when it takes two lines.
      const air = frame === '.phrase' ? 4 : 1;
      if (b.width && (b.left < f.left - 1 || b.right > f.right + 1 || b.top < f.top - air || b.bottom > f.bottom + air)) fault(`spills out of ${frame}: ${id(e)} ${Math.round(b.width)}x${Math.round(b.height)} in ${Math.round(f.width)}x${Math.round(f.height)}`);
    }
  }
  // Nothing to read is smaller than 14 px on the glass; the figures drawn on cards have their own size.
  for (const e of all('.jeu *')) {
    if (e.closest('.carte, .petite, svg')) continue;
    const px = parseFloat(getComputedStyle(e).fontSize) * z;
    if ([...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && px < least) fault(`${px.toFixed(1)} px text: ${id(e)}`);
  }

  // Words stay clear of each other, of the cases and of the rank that shows above a case. A bubble covers no face.
  // A written move may be drawn narrower than its box, from its left: it ends where its words end.
  const ink = (e) => (e.matches('.chiffre, .phrase p') ? letters(e) : e.matches('.trace') ? { ...box(e).toJSON(), right: box(e.lastElementChild).right } : box(e));
  const words = all('.nom.vif .allumee, .nom:not(.vif) > :first-child, .nom-lampe, .jeton .chiffre, .jeton .qui, .trace, .bulle, .phrase p');
  const gone = all('.gain, .plus');
  const cases = all('.etui');
  // The rank and the suit of the top card, seen above the front of its case.
  const ranks = [...document.querySelectorAll('.pile[data-tas] .coin')].filter(shown);
  words.forEach((a, i) => {
    for (const b of words.slice(i + 1)) if (meet(ink(a), ink(b))) fault(`${id(a)} over ${id(b)}`);
    for (const b of [...cases, ...ranks]) if (meet(ink(a), box(b), 2)) fault(`${id(a)} over ${b.matches('.coin') ? 'the top card of' : ''} ${id(b)}`);
  });
  for (const a of gone) for (const b of all('.nom.vif .allumee, .nom:not(.vif) > :first-child, .nom-lampe, .jeton .qui, .trace, .bulle')) if (meet(box(a), box(b), 2)) fault(`${id(a)} jumps over ${id(b)}`);
  for (const a of all('.bulle')) for (const e of document.querySelectorAll('.siege')) {
    const b = box(e);
    const head = { left: b.left + b.width * 0.28, right: b.right - b.width * 0.28, top: b.top + b.height * 0.06, bottom: b.top + b.height * 0.72 };
    if (meet(box(a), head)) fault(`${id(a)} covers a face`);
  }

  // The board: everything on it, inside; no card or build over the rank or the value of another one.
  const board = box(document.querySelector('.table'));
  const items = all('.libre, .bloc, .fantome, .prise, .volee, .empreinte, .explique');
  const head = (e) => {
    const b = box(e);
    // A build has its value on the left; words count whole.
    return e.matches('.volee, .empreinte, .explique') ? b : e.matches('.bloc') ? box(e.querySelector('.valeur')) : { left: b.left, right: b.left + b.width * 0.7, top: b.top, bottom: b.top + b.height * 0.36 };
  };
  for (const e of items) {
    const b = box(e);
    if (b.left < board.left - 1 || b.right > board.right + 1 || b.top < board.top - 1 || b.bottom > board.bottom + 1) fault(`out of the board: ${id(e)}`);
    for (const f of items) {
      if (f === e || (e.matches('.explique') && f.matches('.libre, .bloc'))) continue;
      const apart = e.matches('.libre, .bloc, .fantome') && f.matches('.libre, .bloc');
      // What you steal may lie on the cards of your build, or on the one stolen before: never on a rank.
      if (apart ? meet(b, box(f)) : meet(b, head(f)) && !(e.matches('.prise') && f.matches('.prise') && box(e).left < box(f).left)) fault(`${id(e)} covers ${id(f)}`);
    }
  }

  /** What is drawn of a figure, without the empty space its typeface keeps around it. */
  const figure = (e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    const b = r.getBoundingClientRect();
    const f = getComputedStyle(e);
    pen.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`;
    const m = pen.measureText(e.textContent);
    const k = b.height / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
    return { left: b.left, right: b.right, top: b.top + (m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) * k, bottom: b.top + (m.fontBoundingBoxAscent + m.actualBoundingBoxDescent) * k };
  };
  // The top card of each pile can be stolen: its figure is 16 px high at least, whole above the case with its suit, clear of its stars.
  for (const e of all('.pile[data-tas] .recto')) {
    const [rank, suit, stars] = [e.querySelector('.coin > b'), e.querySelector('.coin > svg path, .coin > .dessin path'), e.querySelector('.coin .points')];
    const seen = figure(rank);
    const sign = suit && box(suit);
    const name = `pile « ${rank.textContent} »`;
    const small = W < 360 ? W / 360 : 1;
    const high = seen.bottom - seen.top;
    if (high < (jeu.matches('.grand') ? 16.8 : 16) * small - 0.1) fault(`${high.toFixed(1)} px figure: ${name}`);
    if (box(e).width < 46 * small) fault(`${box(e).width.toFixed(1)} px wide: ${name}`);
    const front = document.querySelectorAll(`[data-etui="${e.closest('.pile').dataset.tas}"] > .dessin path`);
    const edge = Math.min(...[...front].map((x) => box(x).top));
    if (!sign) fault(`no suit: ${name}`);
    for (const [what, x] of [['figure', seen], ['suit', sign]]) if (x) {
      if (x.bottom > edge + 0.5 || x.top < box(e).top) fault(`${what} cut by the case, by ${(x.bottom - edge).toFixed(1)}: ${name}`);
      if (stars && meet(x, box(stars), 0.5)) fault(`star over the ${what}: ${name}`);
    }
    // "+3" beside a case: with its two pixels of air, else it reads as a part of the card.
    for (const plus of all('.plus')) for (const [what, x] of [['figure', seen], ['suit', sign], ['star', stars && box(stars)]]) if (x && meet(box(plus), x, -2)) fault(`« ${plus.textContent} » less than 2 px from the ${what}: ${name}`);
    if (stars && (box(stars).bottom > edge + 0.5 || box(stars).right > box(e).right + 0.5 || box(stars).top < box(e).top - 0.5)) fault(`star cut: ${name}`);
  }

  // The cards of a build: each figure is 14 px high at least, and whole: not under the next card, the stars at the corner, or whose build it is.
  for (const e of all('.bloc .petite .coin b')) {
    const seen = figure(e);
    const card = e.closest('.petite');
    const name = `${card.querySelector('.coin').textContent.trim()} in ${id(e.closest('.bloc'))}`;
    if (seen.bottom - seen.top < Math.min(13.9, 13.9 * z)) fault(`${(seen.bottom - seen.top).toFixed(1)} px figure: ${name}`);
    for (const over of e.closest('.bloc').querySelectorAll('.petite, .au-coin, .medaille')) {
      const after = over.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_PRECEDING;
      if (over !== card && after && meet(seen, box(over), 1.5)) fault(`cut figure: ${name}, under ${over.className}`);
    }
  }
  // The tick of a chosen card is in sight, whole: not under Confirm, an answer or a case.
  for (const e of all('[data-hand][aria-pressed="true"] .choix > i')) {
    const over = all('.valider, .option, .etui').find((o) => meet(box(e), box(o), 2));
    if (over) fault(`${id(e.closest('[data-hand]'))}: its tick is under ${id(over)}`);
  }

  // The cards being stolen wait side by side, beside your build when there is one: each shows its figure and its suit.
  const waiting = all('.prise').sort((a, b) => box(a).left - box(b).left);
  for (const [i, e] of waiting.slice(0, -1).entries()) {
    const seen = Math.max(...[...e.querySelectorAll('.coin > b, .coin > svg path, .coin > .dessin path')].map((x) => box(x).right));
    if (seen > box(waiting[i + 1]).left + 0.5) fault(`${id(e)}: the next one covers its rank or its suit, by ${(seen - box(waiting[i + 1]).left).toFixed(1)}`);
  }
  // The moves written beside whoever played them: shorter words before narrower letters.
  for (const e of all('.trace > span')) {
    const k = new DOMMatrix(getComputedStyle(e).transform).a;
    if (k < 0.785) fault(`letters at ${Math.round(k * 100)} % of their width: ${id(e.parentElement)}`);
  }
  // On the table, no tick bites on what is written there: what was lost, what was stolen, the note.
  for (const e of all('.table .choix > i')) {
    const b = box(e);
    const [x, y, r] = [(b.left + b.right) / 2, (b.top + b.bottom) / 2, b.width / 2];
    for (const words of all('.empreinte > span, .volee > span, .explique > span')) {
      const l = letters(words);
      const away = Math.hypot(Math.max(l.left - x, 0, x - l.right), Math.max(l.top - y, 0, y - l.bottom));
      if (away < r) fault(`the tick of ${id(e.closest('[data-item]'))} bites by ${(r - away).toFixed(1)} on ${id(words)}`);
    }
  }

  // What a finger finds: from the middle of each target, how far it goes on being the one touched.
  const reach = (e, need) => {
    const b = box(e);
    const mine = (x, y) => {
      const at = x > 0 && x < W && y > 0 && y < H ? document.elementFromPoint(x, y) : null;
      return !!at && (at === e || e.contains(at));
    };
    // The next card of a hand covers the right of this one, the row below its bottom: start where it shows.
    let best = [0, 0];
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.25], [0.25, 0.5], [0.5, 0.25], [0.3, 0.15]]) {
      const [x, y] = [b.left + b.width * fx, b.top + b.height * fy];
      if (!mine(x, y)) continue;
      // Four pixels at a time, then one by one where it stops.
      const go = (dx, dy) => {
        let n = 0;
        while (n < 120 && mine(x + dx * (n + 4), y + dy * (n + 4))) n += 4;
        while (n < 120 && mine(x + dx * (n + 1), y + dy * (n + 1))) n++;
        return n;
      };
      const at = [go(-1, 0) + go(1, 0) + 1, go(0, -1) + go(0, 1) + 1];
      if (Math.min(...at) > Math.min(...best)) best = at;
      if (Math.min(...best) >= need) break;
    }
    return best;
  };
  for (const e of document.querySelector('[inert]') ? [] : all('.libre, .bloc .prendre, .bloc .detail, button.etui, .valider, .option, .rond, .lampe, .prise, [data-hand]')) {
    // A card of the hand: 44 px in sight at least.
    const need = e.dataset.hand !== undefined ? (W < 360 ? 33.8 : 43) : e.matches('.prise') ? 16 : finger;
    const [w, h] = reach(e, need);
    // Over the value of a build is the button that opens it: both are measured, the rest of the build across.
    if (w < need || h < Math.min(need, e.matches('.detail') ? 40 : need)) fault(`target ${w}x${h}: ${id(e)}`);
  }
  // The star of a point never hides the tab that says it can take, and shows even when the next card covers this one.
  for (const e of all('[data-hand] .recto:not(.eteinte) .points')) {
    const b = box(e);
    const card = e.closest('[data-hand]');
    const tab = card.querySelector('.languette.active');
    // What shows of a tab is above the card.
    if (tab && meet(b, { ...box(tab).toJSON(), bottom: box(card).top }, 0)) fault(`${id(card)}: its star hides the tab`);
    // Cards lean: what counts is what one sees in the middle of its last star.
    const at = document.elementFromPoint(b.right - 0.2 * Math.min(b.width, b.height), (b.top + b.height / 2));
    if (at && !card.contains(at)) fault(`${id(card)}: its star is under the next card`);
  }
  // Any card of the hand may wear the tab that says it can take: its place is in sight, lit or not, as long as none is chosen. It leaves « À toi » whole.
  if (!document.querySelector('[inert]')) {
    const chosen = document.querySelector('[data-hand][aria-pressed="true"]');
    // A pointer goes through most of what is drawn, and does not meet the edge of a lit name, which is a shadow. Here it meets both.
    const solid = document.createElement('style');
    solid.textContent = '* { pointer-events: auto !important } .nom .allumee { position: relative } .nom .allumee::after { content: ""; position: absolute; inset: -4.5px }';
    document.head.append(solid);
    /** What is drawn over `e` in this place, point by point, among what counts. */
    const over = (e, b, counts) => {
      const met = [];
      for (let i = 0.5; i < 12; i++) for (let j = 0.5; j < 5; j++) {
        const at = document.elementsFromPoint(b.left + ((b.right - b.left) * i) / 12, b.top + ((b.bottom - b.top) * j) / 5);
        if (at.includes(e)) met.push(at.slice(0, at.indexOf(e)).find(counts));
      }
      return met;
    };
    for (const card of chosen ? [] : all('[data-hand]')) {
      const tab = card.querySelector('.languette');
      // What shows of a tab is above the card. In a fan, the next card may take its corner.
      const met = over(tab, { ...box(tab).toJSON(), bottom: box(card).top }, (x) => !card.contains(x) && shown(x));
      const share = met.filter(Boolean).length / met.length;
      const by = met.find((x) => x && !x.closest('[data-hand]')) ?? (share > 0.1 ? met.find(Boolean) : null);
      if (!met.length) fault(`${id(card)}: no tab found above it`);
      if (by) fault(`${id(card)}: ${Math.round(100 * share)} % of the place of its tab is under ${id(by)}`);
    }
    for (const e of all('.nom.cale > .allumee')) {
      // What lies over it is your hand: a card, or the tab of one, lit or not.
      const met = over(e, letters(e), (x) => x.closest('[data-hand]') && (shown(x) || (!chosen && x.matches('.languette'))));
      const by = met.find(Boolean);
      if (!met.length) fault(`${id(e)}: no letters found`);
      if (by) fault(`${id(e)}: its letters are under ${id(by.closest('[data-hand]'))}`);
    }
    solid.remove();
  }
  // What is printed on a card stays on it, the text enlarged too. The card may lean: the middle of a thing stays its middle.
  for (const e of all('.jeu .carte .recto:not(.nuit) .coin > *')) {
    const card = e.closest('.recto');
    const own = parseFloat(getComputedStyle(e).width) || e.getBoundingClientRect().width / (box(card).width / 84);
    const [a, b] = [box(e), box(card)];
    const lean = new DOMMatrix(getComputedStyle(e.closest('.carte')).transform);
    const size = Math.hypot(lean.a, lean.b) * z;
    const turn = Math.atan2(lean.b, lean.a);
    const [dx, dy] = [(a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2];
    const x = (dx * Math.cos(turn) + dy * Math.sin(turn)) / size + 42;
    if (x + own / 2 > 85 && !e.matches('.dix')) fault(`${id(e.closest('.carte'))}: ${e.getAttribute('class') ?? 'its suit'} is cut by the edge of the card, by ${(x + own / 2 - 84).toFixed(1)}`);
  }
  // A slip of the finger between an answer and the cards plays nothing.
  const low = Math.max(...all('.valider, .option').map((e) => box(e).bottom));
  const high = Math.min(...all('[data-hand]').map((e) => box(e).top));
  if (high - low < 11.8 * Math.min(1, z)) fault(`${(high - low).toFixed(1)} px between the answers and the hand`);
  for (const e of all('.objet')) if (getComputedStyle(e).pointerEvents !== 'none') fault('the glass or the ashtray can be touched');
  if (!document.querySelector('.parler') && !document.querySelector('.passage')) fault('no button to talk');
  const answers = all('.option').map(box);
  for (const [i, a] of answers.entries()) for (const b of answers.slice(i + 1)) if (Math.max(b.left - a.right, a.left - b.right) < 7.9 * Math.min(1, z)) fault(`${(Math.max(b.left - a.right, a.left - b.right)).toFixed(1)} px between two answers`);
  return out;
}

/** In the page: every text size of the style sheets, the ranks of the cards too, and the line heights in pixels, multiplied the way a phone enlarges text. */
function enlarge(k) {
  const times = (x) => `calc(${k} * ${x})`;
  const go = (rules) => {
    for (const x of rules) {
      if (x.cssRules?.length) go(x.cssRules);
      if (!x.style) continue;
      const raw = x.style.getPropertyValue('font');
      // "100px/1 sans-serif", "800 37px/38px var(--police)", "700 var(--petit)/1.2 var(--police)", "700 calc(…)/1 var(--police)"
      if (raw) x.style.setProperty('font', raw.replace(/^((?:var\([^)]*\)|\w+) )?((?:calc|var)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|[\d.]+px)(\s*\/\s*[\d.]+px)?/, (_, weight = '', size, line) => `${weight}${times(size)}${line ? ` / ${times(line.replace(/[\s/]/g, ''))}` : ''}`), x.style.getPropertyPriority('font'));
      else if (x.style.fontSize && !/em|%/.test(x.style.fontSize)) x.style.fontSize = times(x.style.fontSize);
      if (!raw && /px/.test(x.style.lineHeight)) x.style.lineHeight = times(x.style.lineHeight);
    }
  };
  for (const s of document.styleSheets) go(s.cssRules);
  window.dispatchEvent(new Event('resize'));
}

const buttons = rowsOfButtons();
const browser = await chromium.launch();
async function size([w, h, k = 1]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: shots ? 2 : 1, locale: 'fr-FR', hasTouch: w < 900, isMobile: w < 900 });
  const page = await context.newPage();
  const where = (s) => `${w}x${h}${k === 1 ? '' : ` text x${k}`} ${s}`;
  page.on('pageerror', (e) => problems.push([where('page'), e.message]));
  page.on('console', (m) => m.type() === 'error' && problems.push([where('page'), m.text()]));
  /** One set of places for each number of players. */
  const known = {};
  const look = async (name) => {
    const { zones: z, faults, answers } = await page.evaluate(measure, w < 360 ? 10.7 : 13.95);
    check(!faults.length, where(name), ...faults);
    if (z.table) {
      const zones = (known[z.mode] ??= z);
      // Three answers on a phone: the first one lies in the place of Confirm, the second one beside it.
      if (answers === 3 && w < 1024) {
        const [a, b] = [z.valider, zones.valider];
        check(a[1] === b[1] && a[3] === b[3] && a[0] >= b[0] - 0.2 && a[0] + a[2] / 2 < b[0] + b[2], where(name), `the first answer ${a} is not in the place of Confirm ${b}`);
        z.valider = b;
      }
      check(JSON.stringify(z) === JSON.stringify(zones), where(name), `moved: ${JSON.stringify(z)} instead of ${JSON.stringify(zones)}`);
    }
    if (shots) await page.screenshot({ path: join(shots, `${w}x${h}${k === 1 ? '' : '-grand'}-${name}.jpg`), type: 'jpeg', quality: 80 });
  };
  const mine = () => page.waitForSelector('.lampe[aria-disabled="false"]');

  for (const lang of ['fr', 'en']) {
    await page.goto(base);
    await page.evaluate((l) => localStorage.setItem('cassino40.v2.reglages', JSON.stringify({ ...JSON.parse(localStorage.getItem('cassino40.v2.reglages') ?? '{}'), lang: l })), lang);
    for (const p of POSITIONS) {
      await page.goto(`${base}?position=${p}&vitesse=20&style=${style}`);
      await page.waitForSelector('.jeu, .passage');
      await page.evaluate(() => document.fonts.ready);
      if (k !== 1) await page.evaluate(enlarge, k);
      if (p === 'passage') {
        check(!(await page.locator('[data-hand]').count()), where(p), 'a hand is on the page before "It’s me"');
        await page.click('.passage .btn, .passage .principal');
      }
      await mine();
      await page.waitForTimeout(80);
      await look(`${p}-${lang}`);
      // Every hand card in turn, then the first table card: the longest sentences and buttons.
      for (const card of await page.$$eval('[data-hand]', (x) => x.map((e) => e.dataset.hand))) {
        await page.evaluate((c) => {
          const e = document.querySelector(`[data-hand="${c}"]`);
          if (e.getAttribute('aria-pressed') !== 'true') e.click();
        }, card);
        await look(`${p}-${lang}-main${card}`);
        await page.evaluate(() => (document.querySelector('.libre:not(.dedans), .bloc .prendre')?.click()));
        await look(`${p}-${lang}-main${card}-table`);
      }
    }
    // The longest names at the top: the same character on both sides, « Gourmand bis » beside the lamp.
    await page.evaluate(() => localStorage.setItem('cassino40.v2.reglages', JSON.stringify({ ...JSON.parse(localStorage.getItem('cassino40.v2.reglages')), players: 3, others: { gauche: 'casual', droite: 'casual' } })));
    await page.goto(`${base}?joueurs=3&graine=5&vitesse=20&style=${style}`);
    await page.evaluate(() => document.fonts.ready);
    if (k !== 1) await page.evaluate(enlarge, k);
    await page.click('.principal');
    await mine();
    await page.waitForTimeout(80);
    await look(`deux-gourmands-${lang}`);
    // The first deal of a real game, ten cards in hand: with three players, the one above.
    for (const n of [2, 4]) {
      await page.goto(`${base}?joueurs=${n}&graine=5&vitesse=20&style=${style}`);
      await page.evaluate(() => document.fonts.ready);
      if (k !== 1) await page.evaluate(enlarge, k);
      await page.click('.principal');
      await mine();
      await page.waitForTimeout(80);
      await look(`premiere-donne-${n}-${lang}`);
    }
  }
  // Every row of buttons the moves of whole games can ask for, in the real frames, with the real way of shrinking to fit.
  if (k === 1) {
    for (const [position, count] of [['vol', 1], ['deux-coups', 2], ['trois-coups', 3]]) {
      await page.goto(`${base}?position=${position}&vitesse=20&style=${style}`);
      await page.waitForSelector(count === 1 ? '.allume.active' : `.option:nth-child(${count})`);
      await page.evaluate(() => document.fonts.ready);
      const cut = await page.evaluate((rows) => {
        const z = document.querySelector('.jeu').getBoundingClientRect().width / document.querySelector('.jeu').offsetWidth;
        const out = [];
        const range = document.createRange();
        const pen = document.createElement('canvas').getContext('2d');
        /** Each line of words, and each chip: a block of words is as wide as its frame, its letters are not. Nor are they as tall as their line: a typeface keeps space above and below. */
        const parts = (e) => [...e.childNodes].flatMap((x) => {
          if (x.nodeType !== 3) return x.matches('.puce, .mini') ? [x.getBoundingClientRect()] : parts(x);
          const f = getComputedStyle(e);
          pen.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`;
          const m = pen.measureText(x.textContent);
          range.selectNodeContents(x);
          return [...range.getClientRects()].map((q) => ({ left: q.left, right: q.right, top: q.top + (m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) * z, bottom: q.bottom - (m.fontBoundingBoxDescent - m.actualBoundingBoxDescent) * z }));
        });
        const chip = '<span class="puce noire">10<svg viewBox="0 0 40 40"></svg></span>';
        const thing = (x) => (typeof x === 'string' ? `<span>${x}</span>` : 'card' in x ? chip : `<span class="mini"><b>${x.build}</b></span>`);
        // The second and the third answer are drawn where there is room for them: in the order of the places.
        const side = document.querySelector('.jeu.grand') ? 1 : -1;
        const frames = [...document.querySelectorAll('.option, .allume')].sort((a, b) => (a.matches('.premiere') ? -1 : b.matches('.premiere') ? 1 : side * (a.getBoundingClientRect().left - b.getBoundingClientRect().left)));
        for (const row of rows) {
          frames.forEach((b, i) => {
            const words = row[i].pieces.map(thing).join('');
            b.classList.toggle('longue', !!i && row[i].long);
            b.classList.toggle('mince', !!i && row[i].long && b.offsetWidth < 72);
            if (b.matches('.allume')) b.classList.add('mots');
            b.innerHTML = b.matches('.allume') ? `<span class="dit">${words}</span>` : words;
          });
          window.dispatchEvent(new Event('resize'));
          for (const b of frames) {
            const inner = b.querySelector('.dit') ?? b;
            const all = parts(inner);
            const s = { left: Math.min(...all.map((x) => x.left)), right: Math.max(...all.map((x) => x.right)), top: Math.min(...all.map((x) => x.top)), bottom: Math.max(...all.map((x) => x.bottom)) };
            const f = b.getBoundingClientRect();
            const px = Math.min(...[inner, ...inner.children].map((x) => parseFloat(getComputedStyle(x).fontSize))) * z;
            if (px < (innerWidth < 360 ? 10.7 : 13.95) || s.left < f.left + 1 || s.right > f.right - 1 || s.top < f.top + 1 || s.bottom > f.bottom - 1) out.push(`« ${inner.textContent} » ${Math.round(s.right - s.left)}x${Math.round(s.bottom - s.top)} in ${Math.round(f.width)}x${Math.round(f.height)} at ${px.toFixed(1)} px (${[s.left - f.left, f.right - s.right, s.top - f.top, f.bottom - s.bottom].map((v) => v.toFixed(1)).join(" ")})`);
          }
        }
        return [...new Set(out)];
      }, buttons.filter((x) => x.length === count).map((row) => (w < 1024 ? inPlaces(row).map((_, place, spots) => row[spots.indexOf(place)]) : row)).map((row) => row.map((pieces, i) => (i ? inShort(pieces) : { pieces, long: false }))));
      check(!cut.length, where(`${count} buttons`), ...cut);
    }
  }
  await context.close();
}
const all = [...SIZES, [300, 511], [1440, 900], [360, 560, 1.3], [360, 640, 1.3], [390, 664, 1.3], [1280, 800, 1.3]].filter((x) => !process.argv[3] || process.argv[3] === '-' || process.argv[3].split(',').includes(x.join('x')));
// Four at once, each taking the next size as soon as it is free.
await Promise.all([0, 1, 2, 3].map(async () => {
  for (let x; (x = all.shift()); ) await size(x);
}));
await browser.close();
close();
// The same fault in many states is told once.
const told = new Map();
for (const [where, fault] of problems) told.set(`${where.split(' ')[0]} ${fault}`, [...(told.get(`${where.split(' ')[0]} ${fault}`) ?? []), where]);
for (const [fault, places] of told) console.log(`${fault}  (${places[0].split(' ').slice(1).join(' ')}${places.length > 1 ? ` and ${places.length - 1} more` : ''})`);
console.log(problems.length ? `${problems.length} problems in ${checks} checks` : `${checks} checks, no problem`);
process.exit(problems.length ? 1 : 0);
