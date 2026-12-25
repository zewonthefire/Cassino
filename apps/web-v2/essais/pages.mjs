// The pages and the sheets around the game, in a real browser: home, end, the phone that changes hands, menu, log,
// rules, card counter, messages, a build. Seven window sizes, then a phone that enlarges its texts by 130 %, in both languages.
//   node apps/web-v2/essais/pages.mjs [folder for screenshots, or -] [one size, as 360x560 or 360x560x1.3] [one look] [words of a page's name]
// Fails when a text is under 14 px, cut, out of its box or over another one, when something to touch is under 48 px,
// when a page scrolls sideways or when its main button is out of sight. Build first: `npm run build -w @kassino/web-v2`.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { agrandir } from './agrandir.mjs';
import { PAGES, bring } from './ecrans.mjs';
import { serve } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , folder = '-', oneSize, look = 'lampe', ...words] = process.argv;
const shots = folder === '-' ? null : folder;
if (shots) mkdirSync(shots, { recursive: true });
const SIZES = [[360, 560], [390, 640], [412, 915], [768, 1024], [1000, 560], [1366, 650], [1280, 800], [360, 560, 1.3], [390, 640, 1.3], [390, 844, 1.3]];

// ------------------------------------------------------------------ what is looked at

/** Runs in the page. */
function measure() {
  const out = [];
  const [W, H] = [innerWidth, innerHeight];
  const root = document.querySelector('.feuille') ?? document.querySelector('.page');
  if (!root) return ['nothing to look at'];
  const box = (e) => e.getBoundingClientRect();
  const words = (e) => `« ${(e.innerText ?? e.textContent).trim().replace(/\s+/g, ' ').slice(0, 50)} » ${e.className || e.tagName}`;
  const roll = root.querySelector('.corps-feuille') ?? root;
  // What is drawn past the edge of a page is cut there: only a page that a finger can push sideways is a fault.
  if (roll.scrollWidth > roll.clientWidth + 1 && !['hidden', 'clip'].includes(getComputedStyle(roll).overflowX)) out.push(`scrolls sideways: ${roll.scrollWidth} in ${roll.clientWidth}`);
  const seen = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement;
    // Drawings have their own sizes: cards, tokens' letters, builds.
    if (!n.data.trim() || e.closest('svg, .recto, .lu, .bloc') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const px = parseFloat(getComputedStyle(e).fontSize) * (e.currentCSSZoom ?? 1);
    // The small suits inside a chip, and the number a build of the log shows, are drawings too.
    if (px < 13.95 && !e.closest('.mini')) out.push(`${px.toFixed(1)} px: ${words(e)}`);
    const range = document.createRange();
    range.selectNodeContents(n);
    const lines = [...range.getClientRects()].filter((r) => r.width > 1);
    for (const r of lines) {
      if (r.left < -0.5 || r.right > W + 0.5) out.push(`out of the window: ${words(e)}`);
      const frame = e.closest('button, .etiquette, .bulle, .puce, .qui, td, th, li, .fiche, .personne, h1, h2, h3, p');
      if (frame && frame !== root && !e.closest('.mini')) {
        const f = box(frame);
        if (r.left < f.left - 1 || r.right > f.right + 1) out.push(`wider than its box: ${words(e)} (${Math.round(r.width)} in ${Math.round(f.width)})`);
        // The letters, without the space the typeface keeps around them.
        if (frame.matches('button, .bulle, .etiquette') && (r.top + r.height * 0.22 < f.top - 1 || r.bottom - r.height * 0.22 > f.bottom + 1)) out.push(`higher than its box: ${words(e)}`);
      }
      for (let up = e; up && up !== roll; up = up.parentElement) {
        const f = box(up);
        if (getComputedStyle(up).overflowX !== 'visible' && (r.left < f.left - 1 || r.right > f.right + 1)) out.push(`cut: ${words(e)}`);
      }
      const footer = e.closest('footer');
      for (const [r2, e2, footer2] of seen) {
        if (e2 === e || footer !== footer2) continue; // what scrolls goes under the button of the page
        const wide = Math.min(r.right, r2.right) - Math.max(r.left, r2.left);
        const high = Math.min(r.bottom - r.height * 0.22, r2.bottom - r2.height * 0.22) - Math.max(r.top + r.height * 0.22, r2.top + r2.height * 0.22);
        if (wide > 2 && high > 1) out.push(`one over the other: ${words(e)} and ${words(e2)}`);
      }
      seen.push([r, e, footer]);
    }
  }
  for (const e of root.querySelectorAll('button, input, [role="radio"], [role="switch"]')) {
    if (!e.checkVisibility({ visibilityProperty: true })) continue;
    const b = box(e);
    if (b.width < 47.9 || b.height < 47.9) out.push(`${Math.round(b.width)}x${Math.round(b.height)} to touch: ${words(e)}`);
    if (b.left < -0.5 || b.right > W + 0.5) out.push(`out of the window: ${words(e)}`);
  }
  // A small card in a sentence shows its edges: another ground than the one it lies on, or a line around it.
  for (const e of root.querySelectorAll('.puce')) {
    if (!e.checkVisibility({ visibilityProperty: true })) continue;
    const ground = (x) => getComputedStyle(x).backgroundColor.match(/[\d.]+/g).map(Number);
    let under = e.parentElement;
    while (under !== root && ground(under)[3] === 0) under = under.parentElement;
    const [a, b] = [ground(e), ground(under)];
    if (getComputedStyle(e).boxShadow === 'none' && b[3] !== 0 && [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < 12)) out.push(`no edge around ${words(e)} in ${under.className || under.tagName}`);
  }
  // Somebody speaks beside their face, not over one.
  for (const e of root.querySelectorAll('.scene .bulle'))
    for (const f of root.querySelectorAll('.scene .corps')) {
      const [a, b] = [box(e), box(f)];
      const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
      const label = f.parentElement.querySelector('.etiquette');
      const c = box(label);
      if (a.left < c.right - 6 && a.right > c.left + 6 && a.top < c.bottom - 6 && a.bottom > c.top + 6) out.push(`a bubble over a name: ${words(label)}`);
      if (a.left < x + b.width * 0.24 && a.right > x - b.width * 0.24 && a.top < y + b.height * 0.2 && a.bottom > y - b.height * 0.2) out.push(`a bubble over a face: ${words(e)}`);
    }
  const main = document.querySelector('.page:not(.passage) footer button, .passage .principal');
  if (main && root.matches('.page') && (box(main).bottom > H + 0.5 || box(main).top < 0) && !root.matches('.large')) out.push(`its main button is out of sight, at ${Math.round(box(main).bottom)} of ${H}`);
  if (root.matches('.feuille') && (box(root).top < 0 || box(root).bottom > H + 0.5)) out.push(`the sheet goes out of the window: ${Math.round(box(root).top)} to ${Math.round(box(root).bottom)} of ${H}`);
  return [...new Set(out)];
}

const { base, close } = await serve();
const browser = await chromium.launch();
let looked = 0;
let faults = 0;
async function size([w, h, k = 1]) {
  for (const lang of ['fr', 'en']) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: `${lang}-ZA`, hasTouch: w < 900, isMobile: w < 900, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    let name = '';
    const say = (x) => {
      faults++;
      console.log(`${w}x${h}${k === 1 ? '' : `, texts x${k}`}, ${lang}, ${name}: ${x}`);
    };
    page.on('pageerror', (e) => say(e.message));
    await page.goto(base);
    for (const [title, x] of Object.entries(PAGES)) {
      name = title;
      if (!title.includes(words.join(' '))) continue;
      try {
        await bring(page, base, x, { lang, style: look }, () => k !== 1 && page.evaluate(agrandir, k));
        for (const f of await page.evaluate(measure)) say(f);
        looked++;
      } catch (e) {
        say(e.message.split('\n')[0]);
      }
      if (shots) await page.screenshot({ path: join(shots, `${title.replace(/[ ,]+/g, '-')}-${w}x${h}${k === 1 ? '' : '-grand'}-${lang}.jpg`), type: 'jpeg', quality: 80 });
    }
    await context.close();
  }
}
const sizes = SIZES.filter((x) => !oneSize || oneSize === '-' || x.join('x') === oneSize);
await Promise.all([0, 1, 2, 3].map(async (n) => {
  for (let i = n; i < sizes.length; i += 4) await size(sizes[i]);
}));
await browser.close();
close();
console.log(faults ? `${faults} faults on ${looked} pages` : looked ? `${looked} pages, no fault` : `nothing looked at: sizes are ${SIZES.map((x) => x.join('x')).join(', ')}`);
process.exit(faults || !looked ? 1 : 0);
