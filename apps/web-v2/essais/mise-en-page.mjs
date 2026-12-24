// Layout check in a real browser, at eight window sizes, a phone's page enlarged by 130 %, a large window, then text alone enlarged by 130 %. It serves dist/ itself: first run `npm run build -w @kassino/web-v2`.
//   node apps/web-v2/essais/mise-en-page.mjs [folder for screenshots] [one size, as 360x560]
// Fails when something overflows, when the table, the hand or Confirm moves between two states, when a target
// is too small, when a sentence, a button or a card label is cut, or when a button of any move of thirty whole
// games does not hold in its frame at 14 px, in either language.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { serve } from './serveur.mjs';
import { rowsOfButtons } from './boutons.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SIZES = [[360, 560], [360, 640], [390, 610], [390, 664], [412, 915], [1024, 640], [1280, 610], [1280, 800]];
const POSITIONS = ['repos', 'vol', 'refus', 'deux-coups', 'trois-coups', 'reprise-subie', 'grandes-constructions', 'derniere-carte', 'reprise-montee', 'trois-joueurs', 'trois-pagat', 'quatre-joueurs', 'quatre-constructions', 'perte-double', 'pertes-et-points', 'main-13', 'passage'];
const shots = process.argv[2] === '-' ? undefined : process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });

const { base, close } = await serve();

const problems = [];
let checks = 0;
const check = (ok, where, text) => {
  checks++;
  if (!ok) problems.push(`${where}: ${text}`);
};

/** Runs in the page: boxes of the fixed zones, and everything that is too small, cut or outside. */
function measure(least) {
  const out = { zones: { mode: document.querySelector('.ronde')?.className ?? 'two' }, faults: [] };
  const W = document.documentElement.clientWidth;
  const H = window.innerHeight;
  const box = (e) => e.getBoundingClientRect();
  // A refused card shakes for a moment: look at where it rests.
  for (const a of document.getAnimations()) if (a instanceof CSSAnimation && a.effect.getComputedTiming().iterations !== Infinity) a.finish();
  const id = (e) => `${e.className || e.tagName} « ${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 40)} »`;
  const d = document.documentElement;
  if (d.scrollWidth > W || d.scrollHeight > H) out.faults.push(`page ${d.scrollWidth}x${d.scrollHeight} in ${W}x${H}`);
  for (const [name, sel] of [['table', '.table'], ['main', '.main'], ['valider', '.actions'], ['phrase', '.phrase']]) {
    const e = document.querySelector(sel);
    if (e) out.zones[name] = Object.fromEntries(['left', 'top', 'width', 'height'].map((k) => [k, Math.round(box(e)[k] * 10) / 10]));
  }
  const seen = [...document.querySelectorAll('button, [role="switch"], .phrase p, .comptes li, .bulle, .derniere')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('.calque'));
  for (const e of seen) {
    const b = box(e);
    if (!b.width) continue;
    if (b.left < -0.5 || b.right > W + 0.5 || b.top < -0.5 || (b.bottom > H + 0.5 && document.querySelector('.partie'))) out.faults.push(`outside the window: ${id(e)}`);
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.matches('.carte, .construction button')) out.faults.push(`cut: ${id(e)}`);
  }
  // Text inside its own frame, up to a pixel.
  const inside = (sel, frame) => {
    for (const e of [...document.querySelectorAll(sel)].filter((x) => x.checkVisibility({ visibilityProperty: true }))) {
      const b = box(e);
      const f = box(e.closest(frame));
      if (b.width && (b.left < f.left - 1 || b.right > f.right + 1 || b.top < f.top - 1 || b.bottom > f.bottom + 1)) out.faults.push(`spills out of ${frame}: ${id(e)}`);
    }
  };
  inside('.phrase p', '.phrase');
  // The last moves: no card of one line over the next, nothing cut at the edge.
  inside('.recit li p .pastille', '.recit');
  const told = [...document.querySelectorAll('.recit li')].map((li) => [...li.querySelectorAll('p > .pastille, p .pastille')].map(box));
  told.forEach((row, i) => row.forEach((a) => (told[i + 1] ?? []).forEach((b) => a.bottom > b.top + 1 && a.right > b.left && a.left < b.right && out.faults.push(`line ${i + 1} of the last moves lies ${Math.round(a.bottom - b.top)} px over the next`))));
  // Under 360 px wide the page itself is enlarged (300 px is 390 at 130 %): 36 of its pixels are 46 on the glass.
  const finger = innerWidth < 360 ? 33.8 : 43.9;
  for (const e of document.querySelectorAll('.recit li p')) if (e.scrollWidth > e.clientWidth + 1) out.faults.push(`cut: ${id(e)}`);
  // The whole hand is on the screen, whatever the window.
  for (const e of document.querySelectorAll('[data-hand]')) if (box(e).bottom > H + 0.5) out.faults.push(`below the screen: ${id(e)}`);
  // Nothing to read is smaller than 12 px (9.2 on a page the browser enlarges by 130 %, which is 12 on the glass); the figures drawn on cards have their own size.
  for (const e of document.querySelectorAll('.accueil *, .partie *, .passage *')) {
    if (e.closest('.carte, svg, .calque, .lu, .essai, .objet') || !e.checkVisibility({ visibilityProperty: true })) continue;
    if ([...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < least) out.faults.push(`${getComputedStyle(e).fontSize} text: ${id(e)}`);
  }
  inside('.btn > span', '.btn');
  inside('.construction .valeur b, .construction .valeur small, .construction .resume > span', '.construction');
  inside('.construction .valeur small', '.valeur');
  inside('.construction .nomme', '.construction');
  inside('.fait > *, .fait .pastille', '.fait');
  inside('.siege span', '.siege');
  inside('.choix .n', 'button');
  inside('.explique, .explique > span, .trace', '.table');
  // The button that talks: always there, never over a card or a build, nor under one.
  const talk = document.querySelector('.parler');
  if (document.querySelector('.partie')) {
    // Two people on one phone talk to each other.
    if (!talk) out.faults.push('no button to talk');
    else {
      const b = box(talk);
      out.zones.parler = [b.left, b.top, b.width, b.height].map(Math.round);
      if (b.width < 44 || b.height < 44) out.faults.push(`button to talk ${b.width}x${b.height}`);
      for (const e of document.querySelectorAll('.table .carte[data-item], .construction, .explique, .trace')) {
        const c = box(e);
        if (c.left < b.right && c.right > b.left && c.top < b.bottom && c.bottom > b.top) out.faults.push(`${id(e)} meets the button to talk`);
      }
      for (const e of document.querySelectorAll('.objet')) {
        if (getComputedStyle(e).pointerEvents !== 'none') out.faults.push('the glass or the ashtray can be touched');
      }
    }
  }
  inside('.explique > span', '.explique');
  inside('.infos > *, .infos .points > *', '.infos');
  inside('.moi > *', '.moi');
  // The visible part of a hand card: what lies below the next row is not a target.
  const hand = [...document.querySelectorAll('[data-hand]')];
  for (const e of hand) {
    const b = box(e);
    let bottom = b.bottom;
    for (const f of hand) {
      const c = box(f);
      if (f !== e && c.top > b.top + 1 && c.left < b.right - 1 && c.right > b.left + 1) bottom = Math.min(bottom, c.top);
    }
    if (bottom - b.top < 43.9 || b.width < finger) out.faults.push(`hand target ${Math.round(b.width)}x${Math.round(bottom - b.top)}: ${id(e)}`);
    const label = e.querySelector('.nom');
    if (label && box(label).width > b.width - 2) out.faults.push(`label wider than its card: ${id(e)}`);
  }
  for (const e of document.querySelectorAll('.actions .btn, .ico')) if (e.checkVisibility() && (box(e).height < 44 || box(e).width < 44)) out.faults.push(`target ${Math.round(box(e).width)}x${Math.round(box(e).height)}: ${id(e)}`);
  // A point the card is worth never hides the tab that says it can take.
  for (const e of document.querySelectorAll('.main .plus')) for (const f of document.querySelectorAll('.main .langu')) {
    const [b, c] = [box(e), box(f)];
    if (b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top) out.faults.push(`${id(e.closest('[data-hand]'))}: its points hide a tab`);
  }
  const answers = [...document.querySelectorAll('.actions.n3 .btn')].map(box);
  for (let i = 1; i < answers.length; i++) if (answers[i].left - answers[i - 1].right < 11.9) out.faults.push(`${answers[i].left - answers[i - 1].right} px between two answers`);
  // Loose cards and builds stay inside the table and never cover the rank of another.
  const table = document.querySelector('.table');
  if (table) {
    const t = box(table);
    const items = [...table.querySelectorAll('.carte[data-item], .construction')];
    for (const e of items) {
      const b = box(e);
      if (b.left < t.left || b.right > t.right || b.top < t.top || b.bottom > t.bottom) out.faults.push(`out of the table: ${id(e)}`);
      for (const f of items) {
        const c = box(f);
        if (f === e || c.top < b.top) continue;
        const over = Math.min(b.right, c.right) - Math.max(b.left, c.left) > 1 && c.top < b.top + 25 && c.bottom > b.top;
        if (over) out.faults.push(`${id(f)} covers ${id(e)}`);
      }
    }
  }
  return out;
}

/** In the page: every text size of the style sheet, the ranks of the cards too, and the line heights in pixels, multiplied the way a phone enlarges text. */
function enlarge(k) {
  const go = (rules) => {
    for (const x of rules) {
      if (x.cssRules?.length) go(x.cssRules);
      if (!x.style) continue;
      if (/px/.test(x.style.lineHeight)) x.style.lineHeight = `calc(${k} * ${x.style.lineHeight})`;
      const raw = x.style.getPropertyValue('font');
      if (raw.includes('var(')) x.style.setProperty('font', raw.replace('calc(', `calc(${k} * `));
      else if (x.style.fontSize && !/em|%/.test(x.style.fontSize)) x.style.fontSize = `calc(${k} * ${x.style.fontSize})`;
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
  page.on('pageerror', (e) => problems.push(where(e.message)));
  page.on('console', (m) => m.type() === 'error' && problems.push(where(m.text())));
  /** One set of places for the game of two, one when more play: the last moves may take more room. */
  const known = {};
  const look = async (name) => {
    const { zones: z, faults } = await page.evaluate(measure, w < 360 ? 9.2 : 11.99);
    check(!faults.length, where(name), faults.join('; '));
    if (z.table) {
      const mode = z.mode;
      const zones = (known[mode] ??= z);
      if (!z.parler) z.parler = zones.parler;
      check(JSON.stringify(z) === JSON.stringify(zones), where(name), `moved: ${JSON.stringify(z)} instead of ${JSON.stringify(zones)}`);
    }
    if (shots) await page.screenshot({ path: join(shots, `${w}x${h}${k === 1 ? '' : '-grand'}-${name}.jpg`), type: 'jpeg', quality: 80 });
  };
  const mine = () => page.waitForSelector('.ico[aria-disabled="false"]');

  await page.goto(base);
  await page.waitForSelector('.accueil');
  await page.evaluate(() => document.fonts.ready);
  if (k !== 1) await page.evaluate(enlarge, k);
  await look('accueil');
  for (const lang of ['fr', 'en']) {
    for (const n of [2, 3, 4]) {
      await page.click(`.nombre button:nth-child(${n - 1})`);
      // The longest names: the same character everywhere.
      for (const place of ['droite', 'gauche', 'face']) {
        const seat = page.locator(`button.siege.${place}`);
        if (await seat.count()) await seat.click();
        await page.click(`.choix button:nth-child(${n === 3 ? 2 : 3})`);
      }
      await look(`accueil-${n}-${lang}`);
    }
    await page.click('.nombre button:nth-child(4)');
    await look(`accueil-ici-${lang}`);
    await page.click('.langue');
  }
  for (const lang of ['fr', 'en']) {
    if (lang === 'en') await page.evaluate(() => localStorage.setItem('cassino40.v2.reglages', JSON.stringify({ ...JSON.parse(localStorage.getItem('cassino40.v2.reglages')), lang: 'en' })));
    for (const p of POSITIONS) {
      await page.goto(`${base}?position=${p}&vitesse=20`);
      if (p === 'passage') {
        if (k !== 1) await page.evaluate(enlarge, k);
        await look(`${p}-ecran-${lang}`);
        check(!(await page.locator('[data-hand]').count()), where(p), 'a hand is on the page before "It\u2019s me"');
        await page.click('.passage .btn');
      }
      await mine();
      if (k !== 1 && p !== 'passage') await page.evaluate(enlarge, k);
      await page.waitForTimeout(80);
      await look(`${p}-${lang}`);
      // Every hand card in turn, then the first table card: the longest sentences and buttons.
      for (const card of await page.$$eval('[data-hand]', (x) => x.map((e) => e.dataset.hand))) {
        await page.evaluate((c) => {
          const e = document.querySelector(`[data-hand="${c}"]`);
          if (e.getAttribute('aria-pressed') !== 'true') e.click();
        }, card);
        await look(`${p}-${lang}-main${card}`);
        await page.evaluate(() => document.querySelector('.table [data-item]:not(.dedans), .construction .prendre')?.click());
        await look(`${p}-${lang}-main${card}-table`);
      }
    }
  }
  // Every row of buttons the moves of whole games can ask for, measured in the real frame.
  if (k === 1) {
    const cut = await page.evaluate((rows) => {
      const zone = document.querySelector('.actions');
      const out = [];
      for (const labels of rows) {
        zone.className = `actions n${labels.length}`;
        zone.replaceChildren(
          ...labels.map((x) => {
            const b = document.createElement('button');
            b.className = 'btn';
            const s = document.createElement('span');
            s.textContent = x.replace(/([♠♥♦♣])/g, ' $1').replace(/ ([!?:;])/g, '\u00a0$1');
            b.append(s);
            return b;
          }),
        );
        for (const b of zone.children) {
          const s = b.firstChild.getBoundingClientRect();
          const f = b.getBoundingClientRect();
          const px = parseFloat(getComputedStyle(b).fontSize);
          if (px < (innerWidth < 360 ? 10 : 14) || s.width > f.width - 2 || s.height > f.height || b.scrollWidth > b.clientWidth) out.push(`« ${b.textContent} » ${Math.round(s.width)}x${Math.round(s.height)} in ${Math.round(f.width)}x${Math.round(f.height)} at ${px} px`);
        }
      }
      return [...new Set(out)];
    }, buttons);
    check(!cut.length, where('buttons'), cut.join('; '));
  }
  await context.close();
}
const all = [...SIZES, [300, 511], [1440, 900], [360, 560, 1.3], [360, 640, 1.3], [390, 664, 1.3]].filter((x) => !process.argv[3] || x.join('x') === process.argv[3]);
for (let i = 0; i < all.length; i += 3) await Promise.all(all.slice(i, i + 3).map(size));
await browser.close();
close();
for (const p of problems) console.log(p);
console.log(problems.length ? `${problems.length} problems in ${checks} checks` : `${checks} checks, no problem`);
process.exit(problems.length ? 1 : 0);
