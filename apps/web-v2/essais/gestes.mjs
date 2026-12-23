// Gestures and flows in a real browser: drag by finger and by mouse, keyboard, double tap, saving and resuming,
// language, sheets, reduced motion, speeding up. Build first: `npm run build -w @kassino/web-v2`.
//   node apps/web-v2/essais/gestes.mjs
import { createRequire } from 'node:module';
import { serve } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { base, close } = await serve();
const browser = await chromium.launch();
let failed = 0;

async function step(name, run, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, locale: 'fr-FR', hasTouch: true, isMobile: true, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => !r.url().startsWith(base) && !/^(blob|data):/.test(r.url()) && errors.push(`outside request ${r.url()}`));
  const h = {
    page,
    context,
    open: async (query) => {
      await page.goto(base + query);
      await page.evaluate(() => document.fonts.ready);
    },
    mine: () => page.waitForSelector('.ico[aria-disabled="false"]'),
    say: () => page.locator('.lu').textContent(),
    buttons: () => page.$$eval('.actions .btn', (x) => x.map((e) => e.innerText.replace(/\s+/g, ' ').trim())),
    middle: async (sel) => {
      const b = await page.locator(sel).first().boundingBox();
      return { x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 24) };
    },
    is: (got, want, what) => {
      const ok = want instanceof RegExp ? want.test(got) : JSON.stringify(got) === JSON.stringify(want);
      if (!ok) errors.push(`${what}: ${JSON.stringify(got)} instead of ${want}`);
    },
  };
  /** A finger, through the browser's own input: the page receives real touch and pointer events. */
  h.finger = async (from, to, end = 'touchEnd') => {
    const cdp = await context.newCDPSession(page);
    const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    await send('touchStart', from);
    for (let i = 1; i <= 8; i++) await send('touchMove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
    await send(end, null);
  };
  try {
    await run(h);
  } catch (e) {
    errors.push(e.message.split('\n')[0]);
  }
  if (errors.length) failed++;
  console.log(`${errors.length ? 'FAIL' : 'ok  '} ${name}${errors.map((e) => `\n       ${e}`).join('')}`);
  await context.close();
}
const card = (text) => '♠♥♦♣'.indexOf(text.slice(-1)) * 10 + (text[0] === 'A' ? 0 : Number(text.slice(0, -1)) - 1);
const hand = (text) => `[data-hand="${card(text)}"]`;
const loose = (text) => `[data-item="L:${card(text)}"]`;
const MOUSE = { hasTouch: false, isMobile: false, viewport: { width: 1280, height: 800 } };

await Promise.all([
  step('drag a hand card onto a table card with a finger', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const to = await h.middle(loose('9♠'));
    await h.finger(await h.middle(hand('9♦')), { x: to.x, y: to.y + 45 });
    h.is(await h.say(), /^9 de carreau.*9 de pique/, 'sentence');
    h.is(await h.buttons(), ['Valider'], 'buttons');
  }),
  step('drag with the mouse, then add a stolen card', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const drag = async (from, to) => {
      const a = await h.middle(from);
      const b = await h.middle(to);
      await h.page.mouse.move(a.x, a.y);
      await h.page.mouse.down();
      await h.page.mouse.move(b.x, b.y + 30, { steps: 8 });
      await h.page.mouse.up();
    };
    await drag(hand('9♦'), loose('9♠'));
    await drag(loose('3♥'), loose('9♠'));
    await drag(`[data-item="P:${card('6♥')}"]`, loose('9♠'));
    h.is(await h.say(), /6 de cœur/, 'sentence');
    h.is(await h.page.locator('.volees .carte').count(), 1, 'stolen cards shown');
  }, MOUSE),
  step('an interrupted drag puts everything back', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const before = await h.say();
    await h.finger(await h.middle(hand('9♦')), await h.middle(loose('9♠')), 'touchCancel');
    h.is(await h.say(), before, 'sentence');
    h.is(await h.page.locator('.calque > *').count(), 0, 'copies left');
  }),
  step('a refused drop says why and keeps the turn', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const to = await h.middle(loose('9♠'));
    await h.finger(await h.middle(hand('8♣')), { x: to.x, y: to.y + 45 });
    h.is(await h.say(), /17/, 'sentence');
  }),
  step('a double tap on Confirm plays one move only', async (h) => {
    await h.open('?position=deux-coups');
    await h.mine();
    await h.page.waitForTimeout(350);
    const n = await h.page.locator('[data-hand]').count();
    const p = await h.middle('.actions .btn');
    await h.page.mouse.dblclick(p.x, p.y);
    await h.page.waitForTimeout(500);
    h.is(await h.page.locator('[data-hand]').count(), n - 1, 'cards in hand');
  }),
  step('keyboard: choose, confirm, cancel', async (h) => {
    await h.open('?position=repos&vitesse=8');
    await h.mine();
    await h.page.focus(hand('A♠'));
    for (let i = 0; i < 9; i++) await h.page.keyboard.press('ArrowRight');
    h.is(await h.page.evaluate(() => document.activeElement.dataset.hand), String(card('10♣')), 'focus');
    await h.page.keyboard.press('Enter');
    h.is((await h.buttons())[0], /^Valider : poser/, 'button');
    await h.page.keyboard.press('Escape');
    h.is(await h.page.locator('.main .dedans').count(), 0, 'chosen after Escape');
    await h.page.keyboard.press('Enter');
    await h.page.waitForTimeout(320);
    await h.page.focus('.actions .btn');
    await h.page.keyboard.press('Enter');
    await h.mine();
    h.is(await h.page.locator('[data-hand]').count(), 9, 'cards in hand');
    h.is(await h.page.evaluate(() => document.activeElement.closest('.main') !== null), true, 'focus stays in the hand');
  }, MOUSE),
  step('leave and resume: same table, same hand', async (h) => {
    await h.open('?graine=123&vitesse=8');
    await h.page.click('.btn.grand');
    for (let i = 0; i < 4; i++) {
      await h.mine();
      await h.page.click('.ico[aria-disabled="false"]');
      await h.page.waitForSelector('.actions .btn:not(.repos)');
      await h.page.waitForTimeout(120);
      await h.page.click('.actions .btn');
    }
    await h.mine();
    const table = () => h.page.evaluate(() => [...document.querySelectorAll('[data-hand], .table [data-item], [data-tas]')].map((e) => [e.dataset.hand ?? e.dataset.item ?? e.querySelector('.tete')?.textContent, Math.round(e.getBoundingClientRect().left), Math.round(e.getBoundingClientRect().top)].join(' ')));
    await h.page.waitForTimeout(400);
    const before = await table();
    await h.open('');
    await h.page.click('text=Reprendre');
    await h.mine();
    await h.page.waitForTimeout(200);
    h.is(await table(), before, 'table');
  }),
  step('leaving during the computer\u2019s move: the move is already saved', async (h) => {
    await h.open('?graine=123');
    await h.page.click('.btn.grand');
    await h.mine();
    await h.page.click('.ico[aria-disabled="false"]');
    await h.page.waitForSelector('.actions .btn:not(.repos)');
    await h.page.waitForTimeout(320);
    await h.page.click('.actions .btn');
    await h.page.waitForTimeout(150);
    await h.open('');
    await h.page.click('text=Reprendre');
    await h.mine();
    h.is(await h.page.locator('[data-hand]').count(), 9, 'cards in hand');
  }),
  step('a card chosen while waiting stays chosen', async (h) => {
    await h.open('?position=reprise-subie');
    await h.page.waitForSelector(hand('8♣'));
    await h.page.tap(hand('8♣'));
    await h.mine();
    h.is(await h.page.getAttribute(hand('8♣'), 'aria-pressed'), 'true', 'chosen');
  }),
  step('touching the table speeds the computer\u2019s move up', async (h) => {
    const time = async (tap) => {
      await h.open('?position=reprise-subie');
      const t = Date.now();
      if (tap) await h.page.tap('.table', { position: { x: 20, y: 20 } });
      await h.mine();
      return Date.now() - t;
    };
    const slow = await time(false);
    const fast = await time(true);
    if (fast > slow * 0.55) throw new Error(`${fast} ms instead of ${slow} ms`);
  }),
  step('reduced motion plays the same move', async (h) => {
    await h.open('?position=reprise-subie');
    await h.mine();
    h.is(await h.say(), /a pris ton 9/, 'sentence');
  }, { reducedMotion: 'reduce' }),
  step('English, and every sheet opens and closes', async (h) => {
    await h.open('');
    await h.page.click('text=English');
    await h.page.click('text=Rules');
    await h.page.keyboard.press('Escape');
    await h.open('?position=grandes-constructions');
    await h.mine();
    h.is(await h.say(), /^Your turn/, 'sentence');
    for (const open of ['.coin .ico[aria-label="Log"], .coin .ico[aria-label="Journal"]', '.construction .ouvrir', '.coin .ico[aria-label="Menu"]']) {
      await h.page.locator(open).first().click();
      await h.page.waitForSelector('.voile');
      await h.page.keyboard.press('Escape');
      await h.page.waitForSelector('.voile', { state: 'detached' });
    }
  }),
  step('the last card: sweep, score, next game', async (h) => {
    await h.open('?position=derniere-carte&vitesse=4');
    await h.mine();
    await h.page.tap(hand('6♦'));
    await h.page.waitForTimeout(320);
    await h.page.tap('.actions .btn');
    await h.page.waitForSelector('.fin .verdict');
    await h.page.tap('.btn.grand');
    await h.mine();
    h.is(await h.page.locator('[data-hand]').count(), 10, 'cards in hand');
  }),
]);
await browser.close();
close();
process.exit(failed ? 1 : 0);
