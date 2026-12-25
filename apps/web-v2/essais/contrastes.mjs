// What is written on the pages and the sheets, against what is really drawn under it: every word is measured on the
// picture itself, its letters taken away. On a phone and on a computer, on the three tables, in one look or in all three.
//   node apps/web-v2/essais/contrastes.mjs [one look, or -] [words of a page's name]
// Fails under 4.5:1, and under 3:1 for the star of a point. The colours of the game itself are measured in test/couleurs.test.ts. Build first: `npm run build -w @kassino/web-v2`.
import { createRequire } from 'node:module';
import { PAGES, bring } from './ecrans.mjs';
import { serve } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , oneLook = '-', ...words] = process.argv;
const LOOKS = ['lampe', 'dimanche', 'papier'].filter((x) => oneLook === '-' || x === oneLook);
const LEAST = 4.5;

/** Runs in the page: every line of text in sight, and its colour. */
function lines() {
  const root = document.querySelector('.feuille') ?? document.querySelector('.page');
  // What scrolls is cut at its edges: half a line there says nothing.
  const roll = root.querySelector('.corps-feuille');
  const out = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement;
    // A full stop alone is too thin to look under: the words beside it are read.
    if (!/[\p{L}\p{N}]/u.test(n.data) || e.closest('svg, .lu, .bloc') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    // Faint on purpose: what cannot be used now, a card already seen.
    let shown = 1;
    for (let up = e; up; up = up.parentElement) shown *= Number(getComputedStyle(up).opacity);
    if (shown < 0.99) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      if (r.width < 2 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) continue;
      const cut = roll?.contains(e) && roll.getBoundingClientRect();
      if (cut && (r.top < cut.top || r.bottom > cut.bottom)) continue;
      // Under the button at the bottom, or behind something else: not in sight.
      const top = document.elementFromPoint(x, y);
      if (top && !top.contains(e) && !e.contains(top)) continue;
      out.push({ x: r.left, y: r.top + r.height * 0.26, w: r.width, h: r.height * 0.48, colour: getComputedStyle(e).color, say: `« ${n.data.trim().slice(0, 40)} » ${e.className || e.tagName}` });
    }
  }
  // The star that stands for a point, alone beside its number.
  for (const d of root.querySelectorAll('.etoile svg')) {
    const r = d.getBoundingClientRect();
    if (d.closest('.bloc') || !d.checkVisibility() || r.top < 0 || r.bottom > innerHeight || !d.parentElement.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) continue;
    out.push({ x: r.left + r.width * 0.2, y: r.top + r.height * 0.3, w: r.width * 0.6 + 3, h: r.height * 0.4, colour: getComputedStyle(d.querySelector('path') ?? d).fill, least: 3, say: `the star of « ${(d.closest('li, p') ?? d.parentElement).textContent.trim().slice(0, 40)} »` });
  }
  // The small signs of the cards stand among the words, not under them.
  for (const d of root.querySelectorAll('svg')) d.toggleAttribute('data-signe', d.getBoundingClientRect().width < 26);
  return out;
}
/** Runs in the page: the worst contrast of each line with the pixels under it. */
async function worst([picture, all]) {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const read = (colour) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 1, 1);
    return pen.getImageData(0, 0, 1, 1).data;
  };
  const light = (r, g, b) => {
    const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const inks = new Map(all.map((x) => [x.colour, null]));
  for (const k of inks.keys()) inks.set(k, [...read(k)]);
  pen.drawImage(image, 0, 0);
  return all.map((x) => {
    const ink = inks.get(x.colour);
    const { data } = pen.getImageData(Math.ceil(x.x + 1), Math.ceil(x.y), Math.max(1, Math.floor(x.w - 3)), Math.max(1, Math.floor(x.h)));
    const seen = [];
    for (let i = 0; i < data.length; i += 4 * 3) {
      const a = ink[3] / 255;
      const [p, q] = [light(...[0, 1, 2].map((k) => ink[k] * a + data[i + k] * (1 - a))), light(data[i], data[i + 1], data[i + 2])].sort((m, n) => n - m);
      seen.push((p + 0.05) / (q + 0.05));
    }
    seen.sort((m, n) => m - n);
    // One pixel in fifty may be the edge of the box the words stand in.
    return { say: x.say, limit: x.least, at: seen[Math.floor(seen.length * 0.02)] };
  });
}

const { base, close } = await serve();
const browser = await chromium.launch();
const faults = new Map();
let least = 99;
let count = 0;
async function look(style, [w, h]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'fr-ZA', hasTouch: w < 900, isMobile: w < 900, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(base);
  for (const [title, x] of Object.entries(PAGES)) {
    if (!title.includes(words.join(' '))) continue;
    await bring(page, base, x, { lang: 'fr', style });
    for (const table of ['grenadine', 'vert', 'ancienne']) {
      // The colours of a table are variables: they change at once.
      await page.evaluate((name) => (document.documentElement.dataset.table = name), table);
      for (let step = 0; step < 12; step++) {
        const further = await page.evaluate((n) => {
          const roll = document.querySelector('.feuille .corps-feuille') ?? document.querySelector('.page');
          const to = n * roll.clientHeight * 0.75;
          roll.scrollTop = to;
          return n === 0 || roll.scrollTop > to - roll.clientHeight * 0.7;
        }, step);
        if (!further) break;
        const all = await page.evaluate(lines);
        const mask = await page.addStyleTag({ content: '*, *::before, *::after, ::placeholder { color: transparent !important; transition: none !important } [data-signe] { visibility: hidden }' });
        const picture = (await page.screenshot()).toString('base64');
        await mask.evaluate((e) => e.remove());
        for (const { say, at, limit = LEAST } of await page.evaluate(worst, [picture, all])) {
          count++;
          if (limit === LEAST) least = Math.min(least, at);
          const key = `${style}, ${table}, ${w}x${h}: ${say}`;
          if (at < limit && !(faults.get(key)?.at <= at)) faults.set(key, { at, title });
        }
      }
    }
  }
  await context.close();
}
await Promise.all(LOOKS.flatMap((style) => [[390, 844], [1280, 800]].map((size) => look(style, size))));
await browser.close();
close();
for (const [key, { at, title }] of faults) console.log(`${at.toFixed(2)} ${key} (${title})`);
console.log(faults.size ? `${faults.size} faults in ${count} lines` : count ? `${count} lines, ${least.toFixed(2)} at least` : 'nothing looked at');
process.exit(faults.size || !count ? 1 : 0);
