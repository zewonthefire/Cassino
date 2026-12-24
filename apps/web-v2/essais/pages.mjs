// The pages and the sheets around the game, in a real browser: home, end, the phone that changes hands, menu, log,
// rules, card counter, messages, a build. Seven window sizes, then a phone that enlarges its texts by 130 %, in both languages.
//   node apps/web-v2/essais/pages.mjs [folder for screenshots, or -] [one size, as 360x560 or 360x560x1.3] [one look] [words of a page's name]
// Fails when a text is under 14 px, cut, out of its box or over another one, when something to touch is under 48 px,
// when a page scrolls sideways or when its main button is out of sight. Build first: `npm run build -w @kassino/web-v2`.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Rng, legalMovesExhaustive } from '../../../packages/engine/src/index.ts';
import { newGame, playOn, resultOf } from '../src/jeu/partie.ts';
import { agrandir } from './agrandir.mjs';
import { serve } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , folder = '-', oneSize, look = 'lampe', ...words] = process.argv;
const shots = folder === '-' ? null : folder;
if (shots) mkdirSync(shots, { recursive: true });
const SIZES = [[360, 560], [390, 640], [412, 915], [768, 1024], [1000, 560], [1366, 650], [1280, 800], [360, 560, 1.3], [390, 640, 1.3], [390, 844, 1.3]];

// ------------------------------------------------------------------ games

/** The longest names around the table: the same character everywhere, or three different ones. */
const same = () => 'regular';
const three = (p) => ({ face: 'regular', gauche: 'sharp', droite: 'casual' })[p];
/** Played to the end with a taste for captures: the first seed whose result fits. */
function finished(players, level, fits) {
  for (let seed = players; ; seed += 1) {
    let g = newGame({ level, players, seed });
    const rng = new Rng(seed);
    while (!g.s.done) {
      const all = legalMovesExhaustive(g.s);
      const captures = all.filter((m) => m.type === 'capture');
      const from = captures.length && rng.float() < 0.8 ? captures : all;
      g = playOn(g, from[Math.floor(rng.float() * from.length)]);
    }
    if (fits(resultOf(g))) return g.saved;
  }
}
/** A few moves in. */
function started(options, moves) {
  let g = newGame({ seed: 5, ...options });
  for (let i = 0; i < moves; i++) g = playOn(g, legalMovesExhaustive(g.s)[0]);
  return g.saved;
}
const PAIR = [{ n: 1, name: 'Nomfundo Zul', head: 'sharp' }, { n: 2, name: 'Wilhelmina M' }];

const key = (x) => `cassino40.v2.partie.${x.people ? 'ici' : x.players}`;
const others = { face: 'regular', gauche: 'regular', droite: 'regular' };
const played = { 'cassino40.v2.bilan': { 'regular-2': { won: 12, played: 25 } } };
const end = (saved, record = {}) => ({ kept: { [key(saved)]: saved, 'cassino40.v2.bilan': record }, wait: '.fin:not(.compte)' });
const sheet = (position, open) => ({ url: `?position=${position}&vitesse=20`, wait: '.rond.menu', act: open, sheet: true });
const menu = (n) => async (page) => {
  await page.click('.rond.menu');
  if (n) await page.click(`.liens button:nth-child(${n})`);
};
const talk = (page) => page.click('.parler');

const PAGES = {
  'accueil, première fois': { wait: '.accueil' },
  'accueil à 2': { settings: { level: 'regular' }, kept: played },
  'accueil à 2, maître': { settings: { level: 'master' }, kept: played, stop: /reseau|\.bin|\.json$/ },
  'accueil à 3': { settings: { players: 3, others }, kept: played },
  'accueil à 4': { settings: { players: 4, others }, kept: played, act: (page) => page.click('.convive.gauche') },
  'accueil à deux ici': { settings: { here: true, people: ['Ana', 'Ana'], heads: ['sharp', ''] }, act: (page) => page.click('footer .principal') },
  'reprise à 2': { settings: { level: 'regular' }, kept: { ...played, ...((x) => ({ [key(x)]: x }))(started({ level: same, players: 2 }, 9)) } },
  'reprise à 3': { settings: { players: 3, others }, kept: ((x) => ({ [key(x)]: x }))(started({ level: same, players: 3 }, 14)) },
  'reprise à 4': { settings: { players: 4, others }, kept: ((x) => ({ [key(x)]: x }))(started({ level: same, players: 4 }, 14)) },
  'reprise à deux ici': { settings: { here: true, people: ['Nomfundo Zul', 'Wilhelmina M'] }, kept: ((x) => ({ [key(x)]: x }))(started({ level: '', players: 2, people: PAIR }, 9)) },
  'fin, gagnée à 2': end(finished(2, three, (r) => r.won && r.mine - r.theirs < 6), { 'regular-2': { won: 12, played: 25 } }),
  'fin, facile à 2': end(finished(2, three, (r) => r.won && r.mine - r.theirs >= 6)),
  'fin, perdue à 2': end(finished(2, three, (r) => r.mine < r.theirs)),
  'fin, gagnée à 3': end(finished(3, same, (r) => r.won)),
  'fin, égalité à 3': end(finished(3, three, (r) => r.rank === 1 && r.tied)),
  'fin, perdue à 3 contre deux premiers': end(finished(3, same, (r) => r.rank > 1 && r.first.length === 2)),
  'fin, gagnée à 4': end(finished(4, same, (r) => r.won)),
  'fin, perdue à 4': end(finished(4, three, (r) => r.mine < r.theirs)),
  'fin à deux ici': end({ ...finished(2, three, (r) => r.won), levels: ['', ''], people: PAIR }),
  passage: { url: '?position=passage', wait: '.passage' },
  menu: sheet('quatre-joueurs', menu()),
  journal: sheet('repos', async (page) => {
    // Three moves, so that there is something to read.
    for (let i = 0; i < 3; i++) {
      await page.click('.lampe[aria-disabled="false"]');
      await page.waitForSelector('.valider:not(.repos), .option');
      await page.waitForTimeout(320);
      await page.locator('.valider:not(.repos), .option').first().click();
      await page.waitForSelector('.lampe[aria-disabled="true"]').catch(() => {});
    }
    await page.waitForSelector('.lampe[aria-disabled="false"]');
    await menu(1)(page);
  }),
  regles: sheet('quatre-joueurs', menu(2)),
  'règles, accueil': { wait: '.accueil', act: (page) => page.click('.outils .contour'), sheet: true },
  compteur: sheet('repos', menu(3)),
  messages: sheet('repos', talk),
  'messages à 4': sheet('quatre-joueurs', talk),
  construction: sheet('quatre-constructions', (page) => page.evaluate(() => document.querySelector('.bloc .detail').click())),
};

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
  if (roll.scrollWidth > roll.clientWidth + 1) out.push(`scrolls sideways: ${roll.scrollWidth} in ${roll.clientWidth}`);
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
      await page.evaluate(([kept, settings]) => {
        localStorage.clear();
        for (const [name, value] of Object.entries(kept)) localStorage.setItem(name, JSON.stringify(value));
        localStorage.setItem('cassino40.v2.reglages', JSON.stringify(settings));
      }, [x.kept ?? {}, { lang, style: look, ...x.settings }]);
      if (x.stop) await page.route(x.stop, (r) => r.abort());
      await page.goto(base + (x.url ?? ''));
      try {
        await page.waitForSelector(x.wait ?? '.accueil');
        await page.evaluate(() => document.fonts.ready);
        if (k !== 1) await page.evaluate(agrandir, k);
        await x.act?.(page);
        if (x.sheet) await page.waitForSelector('.feuille');
        await page.waitForTimeout(x.sheet ? 260 : 60);
        for (const f of await page.evaluate(measure)) say(f);
        looked++;
      } catch (e) {
        say(e.message.split('\n')[0]);
      }
      if (shots) await page.screenshot({ path: join(shots, `${title.replace(/[ ,]+/g, '-')}-${w}x${h}${k === 1 ? '' : '-grand'}-${lang}.jpg`), type: 'jpeg', quality: 80 });
      if (x.stop) await page.unroute(x.stop);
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
console.log(faults ? `${faults} faults on ${looked} pages` : `${looked} pages, no fault`);
process.exit(faults ? 1 : 0);
