// Gestures and flows in a real browser: drag by finger and by mouse, keyboard, double tap, saving and resuming,
// language, sheets, reduced motion, speeding up. Build first: `npm run build -w @kassino/web-v2`.
//   node apps/web-v2/essais/gestes.mjs [words of one step's name]      in another look: STYLE=papier node ...
import { createRequire } from 'node:module';
import { legalMovesExhaustive, score } from '../../../packages/engine/src/index.ts';
import { LEVELS } from '../../../packages/bots/src/index.ts';
import { harm, lossesOf, newGame, playOn, restore, roundOf } from '../src/jeu/partie.ts';
import { peopleOf } from '../src/jeu/personnages.ts';
import { serve } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { base, close } = await serve();
const browser = await chromium.launch();
let failed = 0;

/** Words on the command line: only the steps whose name contains them. */
const only = process.argv.slice(2).join(' ');

/** Several steps measure time: with too many pages at once, they would measure the computer that runs them. */
let free = 12;
const waiting = [];

async function step(name, run, options = {}) {
  if (!name.includes(only)) return;
  if (free > 0) free--;
  else await new Promise((go) => waiting.push(go));
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, locale: 'fr-FR', hasTouch: true, isMobile: true, ...options });
  if (process.env.STYLE) await context.addInitScript((style) => localStorage.getItem('cassino40.v2.reglages') ?? localStorage.setItem('cassino40.v2.reglages', JSON.stringify({ style })), process.env.STYLE);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  /** What a step cuts on purpose, the browser tells as an error. */
  let cut = null;
  page.on('console', (m) => m.type() === 'error' && !cut?.test(m.text()) && errors.push(m.text()));
  page.on('request', (r) => !r.url().startsWith(base) && !/^(blob|data):/.test(r.url()) && errors.push(`outside request ${r.url()}`));
  const h = {
    page,
    context,
    cut: (told) => (cut = told),
    open: async (query) => {
      await page.goto(base + query);
      await page.evaluate(() => document.fonts.ready);
    },
    mine: () => page.waitForSelector('.lampe[aria-disabled="false"]'),
    /** Hands and cases where they will stay: nothing slid or beat for a quarter of a second. */
    still: () =>
      page.evaluate(async () => {
        const places = () => [...document.querySelectorAll('[data-hand], .etui, .table [data-item]')].map((e) => Object.values(e.getBoundingClientRect().toJSON()).join()).join();
        const end = performance.now() + 5000;
        for (let was = places(), since = performance.now(); performance.now() < end && performance.now() - since < 250; ) {
          await new Promise((go) => requestAnimationFrame(go));
          const now = places();
          if (now !== was) [was, since] = [now, performance.now()];
        }
      }),
    /** One move, the one the hint gives. */
    play: async () => {
      await page.waitForSelector('.voile', { state: 'detached' });
      await page.waitForSelector('.lampe[aria-disabled="false"]');
      await page.click('.lampe[aria-disabled="false"]');
      await page.waitForSelector('.actions .btn:not(.repos)');
      await page.waitForTimeout(320);
      await page.click('.actions .btn');
    },
    say: () => page.locator('.lu').textContent(),
    /** A line of the menu: Journal, Règles, Compteur. */
    menu: async (line) => {
      await page.click('.menu');
      await page.click(`.liens >> text=${line}`);
    },
    /** Out of the game, by the menu. */
    home: async () => {
      await page.waitForSelector('.voile', { state: 'detached' });
      await page.click('.menu');
      await page.click('.quitter');
      await page.waitForSelector('.accueil');
    },
    /** What is written on them. Confirm holds two labels, one of them in sight. */
    buttons: () => page.$$eval('.actions .btn', (x) => x.map((e) => (e.querySelector('.allume.active') ?? e.querySelector('.eteint') ?? e).innerText.replace(/\s+/g, ' ').trim())),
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
    errors.push(e.message.split('\n').slice(0, 3).join(' '));
  }
  if (errors.length) failed++;
  console.log(`${errors.length ? 'FAIL' : 'ok  '} ${name}${errors.map((e) => `\n       ${e}`).join('')}`);
  await context.close();
  const next = waiting.shift();
  if (next) next();
  else free++;
}
const card = (text) => '♠♥♦♣'.indexOf(text.slice(-1)) * 10 + (text[0] === 'A' ? 0 : Number(text.slice(0, -1)) - 1);
const hand = (text) => `[data-hand="${card(text)}"]`;
const loose = (text) => `[data-item="L:${card(text)}"]`;
/** A game played to its end, any legal move, as the browser keeps it: the first seed that fits. */
function ended(options, fits = () => true) {
  for (let seed = 1; ; seed++) {
    let g = newGame({ ...options, seed });
    while (!g.s.done) {
      const moves = legalMovesExhaustive(g.s);
      g = playOn(g, moves[(seed * 7 + g.log.length) % moves.length]);
    }
    if (fits(g)) return g;
  }
}
/** Opens the page with that game on the device: its result shows at once. */
const openWith = async (h, g) => {
  await h.page.addInitScript((x) => localStorage.setItem(...x), [`cassino40.v2.partie.${g.saved.people ? 'ici' : g.saved.players}`, JSON.stringify(g.saved)]);
  await h.open('');
  await h.page.waitForSelector('.fin .verdict');
};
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
    h.is(await h.page.locator('.prise').count(), 1, 'stolen cards shown');
  }, MOUSE),
  step('a tap right after a quick drag is not lost', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const to = await h.middle(loose('9♠'));
    const yes = await h.middle('.actions .btn');
    await h.finger(await h.middle(hand('9♦')), { x: to.x, y: to.y + 45 });
    await h.finger(yes, yes);
    await h.page.waitForFunction((sel) => !document.querySelector(sel), hand('9♦'), { timeout: 3000 });
  }),
  step('steal by dragging the top of the computer\u2019s pile with a finger', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    await h.page.tap(hand('9♦'));
    const to = await h.middle(loose('3♥'));
    await h.finger(await h.middle(`[data-item="P:${card('6♥')}"]`), { x: to.x, y: to.y + 45 });
    h.is(await h.say(), /6 de cœur volé/, 'sentence');
  }),
  step('keyboard shortcuts on a computer: a card by its value, Confirm, hint, rules, and nothing on a phone', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const chosen = () => h.page.$$eval('[data-hand][aria-pressed="true"]', (x) => x.map((e) => Number(e.dataset.hand)));
    await h.page.keyboard.press('Digit5');
    h.is(await chosen(), [card('5♣')], 'the 5');
    await h.page.keyboard.press('Digit0');
    const ten = await chosen();
    await h.page.keyboard.press('Digit0');
    h.is((await chosen())[0] !== ten[0], true, 'the other 10');
    await h.page.keyboard.press('i');
    await h.page.waitForFunction(() => /Indice/.test(document.querySelector('.lu').textContent));
    await h.page.keyboard.press('r');
    h.is(await h.page.locator('.touches tr').count(), 10, 'shortcuts listed in the Rules');
    await h.page.keyboard.press('Digit5');
    await h.page.keyboard.press('Escape');
    await h.page.waitForSelector('.voile', { state: 'detached' });
    await h.page.waitForTimeout(320);
    const cards = await h.page.locator('[data-hand]').count();
    await h.page.keyboard.press('v');
    await h.page.waitForFunction((n) => document.querySelectorAll('[data-hand]').length === n - 1, cards);
    await h.page.setViewportSize({ width: 390, height: 664 });
    await h.open('?position=repos');
    await h.mine();
    await h.page.keyboard.press('Digit5');
    h.is(await chosen(), [], 'on a phone');
  }, MOUSE),
  step('Tab goes from the table to the hand, then to Confirm', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    await h.page.focus(hand('9♦'));
    await h.page.keyboard.press('Enter');
    const at = () => h.page.evaluate(() => { const e = document.activeElement; return e.dataset.hand ? 'hand' : e.classList.contains('btn') ? 'confirm' : e.closest('.table') ? `table ${e.className}` : e.className; });
    await h.page.keyboard.press('Tab');
    h.is(await at(), 'confirm', 'after the hand');
    for (let i = 0; i < 2; i++) await h.page.keyboard.press('Shift+Tab');
    h.is(await at(), 'rond parler', 'before the hand');
    await h.page.keyboard.press('Shift+Tab');
    h.is(await at(), /^table .*possible/, 'a card that can be added');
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
    await h.page.waitForFunction((n) => document.querySelectorAll('[data-hand]').length < n, n);
    await h.page.waitForTimeout(500);
    h.is(await h.page.locator('[data-hand]').count(), n - 1, 'cards in hand');
    await h.mine();
    h.is(await h.page.locator('[data-hand]').count(), n - 1, 'cards in hand, my next turn');
  }),
  step('keyboard: choose, confirm, cancel', async (h) => {
    await h.open('?position=repos&vitesse=8');
    await h.mine();
    await h.page.focus(hand('A♠'));
    for (let i = 0; i < 9; i++) await h.page.keyboard.press('ArrowRight');
    h.is(await h.page.evaluate(() => document.activeElement.dataset.hand), String(card('10♣')), 'focus');
    await h.page.keyboard.press('Enter');
    h.is((await h.buttons())[0], /^Poser 10/, 'button');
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
    await h.page.click('.principal');
    for (let i = 0; i < 4; i++) {
      await h.mine();
      await h.page.click('.lampe[aria-disabled="false"]');
      await h.page.waitForSelector('.actions .btn:not(.repos)');
      await h.page.waitForTimeout(120);
      await h.page.click('.actions .btn');
    }
    await h.mine();
    const table = () => h.page.evaluate(() => [...document.querySelectorAll('[data-hand], .table [data-item], [data-tas]')].map((e) => [e.dataset.hand ?? e.dataset.item ?? e.querySelector('.tete')?.textContent, Math.round(e.getBoundingClientRect().left), Math.round(e.getBoundingClientRect().top)].join(' ')));
    await h.still();
    const before = await table();
    await h.open('');
    await h.page.click('text=Reprendre');
    await h.mine();
    await h.still();
    h.is(await table(), before, 'table');
  }),
  step('leaving during the computer\u2019s move: the move is already saved', async (h) => {
    await h.open('?graine=123');
    await h.page.click('.principal');
    await h.mine();
    await h.page.click('.lampe[aria-disabled="false"]');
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
  step('reduced motion plays the same move', async (h) => {
    await h.open('?position=reprise-subie');
    await h.mine();
    h.is(await h.say(), /a pris ton 9/, 'sentence');
  }, { reducedMotion: 'reduce' }),
  step('English, and every sheet opens and closes', async (h) => {
    await h.open('');
    await h.page.click('.langue');
    await h.page.click('text=Rules');
    await h.page.keyboard.press('Escape');
    // Closing a sheet goes one step back in the history: let it end before going to another address.
    await h.page.waitForFunction(() => history.state === null && !document.querySelector('.voile'));
    await h.page.waitForTimeout(100);
    await h.open('?position=grandes-constructions');
    await h.mine();
    h.is(await h.say(), /^Your turn/, 'sentence');
    for (const open of ['.bloc .detail', '.menu', '.visage', '.etui.de-moi']) {
      await h.page.locator(open).first().click();
      await h.page.waitForSelector('.voile');
      await h.page.keyboard.press('Escape');
      await h.page.waitForSelector('.voile', { state: 'detached' });
    }
  }),
  step('after a refusal, the button names the card it lays, in outline', async (h) => {
    await h.open('?position=grandes-constructions');
    await h.mine();
    await h.page.tap(hand('7♣'));
    await h.page.tap(loose('9♣'));
    h.is(await h.page.locator('.phrase > p .croix').count(), 1, 'cross');
    h.is(await h.buttons(), ['Poser 7'], 'buttons');
    h.is(await h.page.getAttribute('.actions .btn', 'class'), 'btn valider', 'look');
    h.is(await h.page.locator('.valider .allume.active.mots').count(), 1, 'in outline, with its card');
  }),
  step('a card that is already in the move is a yes, never a cross', async (h) => {
    for (const [query, card, other, want] of [['?position=repos', '8♣', '5♦', /^Oui : 8 de trèfle prend 5 de carreau/], ['?graine=12', '8♣', '8♠', /^Oui : 8 de trèfle prend/]]) {
      await h.open('');
      await h.page.evaluate(() => localStorage.setItem('cassino40.v2.reglages', JSON.stringify({ help: false })));
      await h.open(query);
      if (query.includes('graine')) await h.page.click('.principal');
      await h.page.waitForSelector(loose(other));
      await h.page.waitForFunction(() => /À toi\./.test(document.querySelector('.lu').textContent));
      await h.page.tap(hand(card));
      await h.page.tap(loose(other));
      h.is(await h.say(), want, 'sentence');
      h.is(await h.page.locator('.phrase > p .croix').count(), 0, 'cross');
      h.is(await h.page.locator('.main .points, .libre .points').count() > 0 || query.includes('graine'), true, 'scoring cards in sight without help');
    }
  }),
  ...[[360, 560], [1366, 650]].map(([width, height]) => step(`a refusal says why, then what to do, in 14 px at least: ${width}x${height}`, async (h) => {
    const said = async () => {
      await h.page.waitForSelector('.phrase .refus');
      return h.page.evaluate(() => {
        const p = document.querySelector('.phrase .refus');
        const z = document.querySelector('.jeu').getBoundingClientRect().width / document.querySelector('.jeu').offsetWidth;
        return { text: p.textContent, size: parseFloat(getComputedStyle(p).fontSize) * z, over: p.scrollWidth - p.clientWidth };
      });
    };
    const read = async (words, when) => {
      const { text, size, over } = await said();
      h.is(text, words, when);
      h.is(size >= 13.95 && over <= 0, true, `letters of ${size.toFixed(1)} px, ${over} px too wide, ${when}`);
    };
    await h.open('?position=refus');
    await read(/trop haut\. Ton 8 prend/, 'too high');
    await h.open('?position=quatre-constructions');
    await h.mine();
    // The locked build of 8, that no card of the hand takes: the longest reason of all.
    await h.page.evaluate(() => document.querySelector('.construction[data-item="B:8"] button').click());
    await read(/^Bloquée\s: .+ Aucune carte de ta main/, 'on a locked build');
  }, { viewport: { width, height } })),
  step('dragging a refused card prepares nothing, and the refusal stays', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const to = await h.middle(loose('9♠'));
    await h.finger(await h.middle(hand('8♣')), { x: to.x, y: to.y + 45 });
    await h.page.waitForTimeout(300);
    h.is(await h.say(), /17/, 'sentence');
    h.is(await h.page.locator('.dedans').count(), 0, 'cards in the turn');
    h.is(await h.buttons(), ['Valider'], 'buttons');
  }),
  step('Escape closes any sheet and gives the focus back; the phone\u2019s back button closes the sheet, then the game', async (h) => {
    await h.open('');
    await h.page.click('.principal');
    await h.mine();
    await h.menu('Règles');
    await h.page.waitForSelector('.regles');
    await h.page.keyboard.press('Escape');
    await h.page.waitForSelector('.voile', { state: 'detached' });
    h.is(await h.page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Menu', 'focus');
    await h.menu('Compteur');
    await h.page.waitForTimeout(150);
    await h.page.evaluate(() => history.back());
    await h.page.waitForSelector('.voile', { state: 'detached' });
    h.is(await h.page.locator('.partie').count(), 1, 'still in the game');
    await h.page.waitForTimeout(150);
    await h.page.evaluate(() => history.back());
    await h.page.waitForSelector('.accueil');
    await h.page.waitForTimeout(100);
    h.is(await h.page.evaluate(() => history.state), null, 'history level with the home screen');
  }),
  step('a history that refuses everything changes nothing', async (h) => {
    await h.page.addInitScript(() => {
      history.pushState = () => {
        throw new DOMException('no', 'SecurityError');
      };
    });
    await h.open('?position=repos');
    await h.mine();
    await h.page.click('.menu');
    await h.page.keyboard.press('Escape');
    await h.page.waitForSelector('.voile', { state: 'detached' });
    await h.home();
    await h.page.waitForSelector('.accueil');
  }),
  step('what building is, said beside the sentence until a first build is confirmed', async (h) => {
    await h.open('?position=deux-coups');
    await h.mine();
    h.is(await h.page.locator('.explique').innerText(), /Mets-le de côté[^]*Risque\s: un autre 10\./, 'note');
    h.is(await h.say(), /^10 de trèfle/, 'sentence');
    await h.open('?position=deux-coups');
    await h.mine();
    h.is(await h.page.locator('.explique').count(), 1, 'read, but nothing built yet');
    await h.page.waitForTimeout(320);
    await h.page.click('.actions .btn:last-child');
    await h.page.waitForFunction(() => localStorage.getItem('cassino40.v2.reglages')?.includes('"buildTip":true'));
    await h.open('?position=deux-coups');
    await h.mine();
    h.is(await h.page.locator('.explique').count(), 0, 'after a build');
  }),
  step('Pagat rules, chosen on the home screen', async (h) => {
    await h.open('');
    await h.page.click('text=Règles');
    await h.page.click('[role="radio"] >> text=Pagat');
    await h.page.keyboard.press('Escape');
    await h.page.click('.principal');
    await h.mine();
    await h.menu('Règles');
    h.is(await h.page.locator('.reglage').innerText(), /Pagat[^]*5 piques ou plus/, 'rules');
    await h.page.keyboard.press('Escape');
    h.is(await h.page.evaluate(() => JSON.parse(localStorage.getItem('cassino40.v2.partie.2')).preset), 'pagat', 'saved rules');
  }),
  step('from 8 to 13 cards, the whole of what shows of a card chooses that card', async (h) => {
    for (const [width, height] of [[360, 640], [390, 664]]) {
      await h.page.setViewportSize({ width, height });
      for (const [players, seed] of [[2, 4], [3, 7], [4, 5]]) {
        await h.open(`?graine=${seed}&joueurs=${players}&vitesse=20`);
        await h.page.click('.principal');
        for (;;) {
          await h.mine();
          const n = await h.page.locator('[data-hand]').count();
          if (n < 8) break;
          const wrong = await h.page.evaluate(() => {
            const cards = [...document.querySelectorAll('[data-hand]')].map((el) => ({ el, r: el.getBoundingClientRect() }));
            const bad = [];
            for (const { el, r } of cards)
              for (let y = r.top + 3; y < r.bottom - 2; y += 4)
                for (let x = r.left + 3; x < r.right - 2; x += 3) {
                  // Covered by a card of the lower row: that one's own touch.
                  if (cards.some((o) => o.el !== el && o.el.matches('.devant') && !el.matches('.devant') && x > o.r.left - 1 && x < o.r.right + 1 && y > o.r.top - 1 && y < o.r.bottom + 1)) continue;
                  const hit = document.elementFromPoint(x, y)?.closest('[data-hand]');
                  if (hit !== el) bad.push(`${el.getAttribute('aria-label')} (${Math.round(x)}, ${Math.round(y)}): ${hit?.getAttribute('aria-label') ?? 'nothing'}`);
                }
            return bad.slice(0, 3);
          });
          h.is(wrong.join(' ; '), '', `${width}x${height}, ${n} cards`);
          await h.play();
        }
      }
    }
  }),
  step('Home then Resume from the keyboard: the focus follows, the hand says how many cards it holds', async (h) => {
    await h.open('?graine=9&vitesse=8');
    const at = () => h.page.evaluate(() => { const e = document.activeElement; return e.dataset.hand ? `hand, ${e.getAttribute('aria-description')}` : e.textContent; });
    await h.page.keyboard.press('Tab');
    await h.page.focus('.principal');
    await h.page.keyboard.press('Enter');
    await h.mine();
    h.is(await h.page.getAttribute('section.main', 'aria-label'), 'Ta main : 10 cartes, flèches pour les autres', 'the hand');
    h.is(await at(), 'hand, carte 1 sur 10', 'new game');
    await h.page.focus('.menu');
    await h.page.keyboard.press('Enter');
    await h.page.focus('.quitter');
    await h.page.keyboard.press('Enter');
    await h.page.waitForSelector('.accueil');
    h.is(await at(), 'Reprendre', 'home');
    await h.page.keyboard.press('Enter');
    await h.mine();
    h.is(await at(), 'hand, carte 1 sur 10', 'resumed');
    await h.home();
    await h.page.focus('.joueurs [aria-checked="true"]');
    await h.page.keyboard.press('ArrowRight');
    h.is(await h.page.locator('.joueurs [aria-checked="true"]').innerText(), await at(), 'players');
    h.is(await at(), /3/, 'three players');
    await h.page.keyboard.press('ArrowLeft');
    await h.page.keyboard.press('ArrowLeft');
    h.is(await h.page.locator('.joueurs [aria-checked="true"]').innerText(), /deux ici/i, 'round the end');
  }),
  step('a touch on a locked build says what the word means; the yellow tabs are explained once', async (h) => {
    await h.open('?position=quatre-joueurs');
    await h.mine();
    if (await h.page.locator('.bloc.bloquee .prendre').count()) {
      await h.page.click('.bloc.bloquee .prendre');
      h.is(await h.say(), /^Bloquée\s: on peut la prendre/, 'sentence');
    } else h.is('no locked build', '', 'position');
    await h.open('?position=repos&vitesse=8');
    await h.mine();
    h.is(await h.page.locator('.explique').innerText(), /Languette jaune/, 'note');
    await h.play();
    await h.page.waitForFunction(() => JSON.parse(localStorage.getItem('cassino40.v2.reglages'))?.tabTip === true);
    await h.open('?position=repos&vitesse=8');
    await h.mine();
    h.is(await h.page.locator('.explique').count(), 0, 'once only');
  }),
  step('a tap that slips by less than 25 pixels is still a tap', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    await h.page.tap(hand('2♦'));
    const at = await h.middle(loose('3♥'));
    await h.finger(at, { x: at.x + 15, y: at.y });
    h.is(await h.say(), /construis 5/, 'sentence');
    // Twenty-three pixels, ending on the neighbour: in the hand, then on a build.
    await h.open('?position=repos');
    await h.mine();
    const b = await h.page.locator(hand('8♣')).boundingBox();
    await h.finger({ x: b.x + b.width - 6, y: b.y + 15 }, { x: b.x + b.width + 17, y: b.y + 15 });
    h.is(await h.page.getAttribute(hand('8♣'), 'aria-pressed'), 'true', 'hand card');
    await h.open('?position=repos');
    await h.mine();
    await h.page.tap(hand('7♥'));
    const build = await h.middle('.bloc');
    await h.finger(build, { x: build.x + 20, y: build.y + 10 });
    h.is(await h.say(), /^(Oui : )?7 de cœur prend le 7 de Virgule/, 'build');
  }),
  step('a game is kept from the deal, and a new one asks before it replaces the one that waits', async (h) => {
    await h.open('?graine=123&vitesse=8');
    h.is(await h.page.locator('text=Remplace la partie').count(), 0, 'nothing to replace');
    await h.page.click('.principal');
    // Left while the cards are still being dealt.
    const kept = await h.page.evaluate(() => JSON.parse(localStorage.getItem('cassino40.v2.partie.2')));
    await h.open('?graine=9&vitesse=8');
    await h.page.click('text=Reprendre');
    await h.mine();
    h.is(await h.page.evaluate(() => JSON.parse(localStorage.getItem('cassino40.v2.partie.2')).id), kept.id, 'the same game');
    await h.home();
    h.is(await h.page.locator('.secondaire').innerText(), /Nouvelle partie[^]*Remplace la partie en cours/, 'the button');
    // A game waits: one touch asks, nothing moves under the finger, and only a second one, not a double tap, erases it.
    const button = h.page.locator('.accueil footer button');
    const still = async (when) => h.is(await h.page.evaluate(() => JSON.parse(localStorage.getItem('cassino40.v2.partie.2')).id), kept.id, `the game that waits, ${when}`);
    const [box, spot] = [await button.boundingBox(), await h.middle('.accueil footer button')];
    await h.page.evaluate(() => { const b = document.querySelector('.accueil footer button'); b.click(); b.click(); });
    h.is(await button.innerText(), /^Effacer la partie en cours \?/, 'asks first');
    h.is(await button.boundingBox(), box, 'the place of the button');
    h.is(await h.page.locator('.accueil').count(), 1, 'still at home after a double tap');
    await still('after a double tap');
    // A touch anywhere else means no.
    await h.page.tap('.accueil h1');
    h.is(await button.innerText(), /^Nouvelle partie/, 'the question is withdrawn');
    // A key held down is one touch, however long: it asks, and never answers.
    await button.focus();
    for (let i = 0; i < 25; i++) {
      await h.page.keyboard.down('Enter');
      await h.page.waitForTimeout(30);
    }
    await h.page.keyboard.up('Enter');
    h.is(await button.innerText(), /^Effacer/, 'Enter held down asks');
    await still('after Enter held down');
    await h.page.keyboard.press('Escape');
    h.is(await button.innerText(), /^Nouvelle partie/, 'Escape means no');
    await h.page.touchscreen.tap(spot.x, spot.y);
    h.is(await button.innerText(), /^Effacer/, 'asks again');
    await still('while it asks');
    await h.page.waitForTimeout(120);
    await h.page.touchscreen.tap(spot.x, spot.y);
    await h.mine();
    h.is(await h.page.evaluate((id) => JSON.parse(localStorage.getItem('cassino40.v2.partie.2')).id !== id, kept.id), true, 'the new one');
    h.is(await h.page.evaluate(() => localStorage.getItem('cassino40.v2.bilan')), null, 'nothing counted');
  }),
  step('closed between the last card and the score: the score is shown on return', async (h) => {
    await h.open('?graine=5&vitesse=20');
    await h.page.click('.principal');
    for (let i = 0; i < 20; i++) await h.play();
    await h.page.waitForFunction(() => JSON.parse(localStorage.getItem('cassino40.v2.partie.2')).moves.length === 40);
    const saved = await h.page.evaluate(() => localStorage.getItem('cassino40.v2.partie.2'));
    await h.page.waitForSelector('.fin');
    h.is(await h.page.evaluate(() => localStorage.getItem('cassino40.v2.partie.2')), null, 'nothing waits once the score is seen');
    await h.page.evaluate((x) => localStorage.setItem('cassino40.v2.partie', x), saved);
    // Put back the way the first versions kept it, one game for all modes: it is found all the same.
    await h.open('');
    await h.page.waitForSelector('.fin .verdict');
  }),
  step('two people on one phone: no hand on the page before "It\u2019s me", after any interruption', async (h) => {
    await h.open('?graine=9&vitesse=4');
    await h.page.click('.joueurs button:nth-child(4)');
    await h.page.fill('.prenoms input >> nth=0', 'Naledi');
    // Too soon: a second tap, meant for the button before. Within the page, so that a busy machine does not delay it.
    await h.page.evaluate(async () => {
      document.querySelector('.principal').click();
      while (!document.querySelector('.passage .principal')) await new Promise(requestAnimationFrame);
      document.querySelector('.passage .principal').click();
    });
    const closed = async (who, when) => {
      await h.page.waitForSelector('.passage');
      h.is(await h.page.locator('h1').innerText(), who, when);
      h.is(await h.page.locator('[data-hand], .carte').count(), 0, `cards on the page, ${when}`);
    };
    const itsMe = async () => {
      await h.page.waitForTimeout(250);
      await h.page.click('text=C’est moi');
      await h.mine();
    };
    await closed(/Naledi/, 'at the start');
    await itsMe();
    const first = await h.page.$$eval('[data-hand]', (x) => x.map((e) => e.dataset.hand));
    await h.play();
    await closed(/Joueur 2/, 'after a move');
    await h.page.setViewportSize({ width: 664, height: 390 });
    await h.page.setViewportSize({ width: 390, height: 664 });
    await closed(/Joueur 2/, 'after turning the phone');
    await itsMe();
    h.is(await h.say(), /^Naledi a /, 'the last move is told');
    const second = await h.page.$$eval('[data-hand]', (x) => x.map((e) => e.dataset.hand));
    h.is(second.some((c) => first.includes(c)), false, 'another hand');
    // Another app, then back.
    await h.page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await closed(/Joueur 2/, 'after leaving the page');
    await itsMe();
    await h.page.goBack();
    await h.page.waitForSelector('.accueil');
    h.is(await h.page.locator('.reprise h2').innerText(), 'Naledi contre Joueur 2', 'the saved game');
    await h.page.reload();
    await h.page.click('text=Reprendre');
    await closed(/Joueur 2/, 'after resuming');
    await itsMe();
    await h.play();
    await closed(/Naledi/, 'after the second move');
  }),
  step('four players: seats, characters, a few moves, then back to the same game', async (h) => {
    await h.open('?graine=12&vitesse=6');
    await h.page.click('.joueurs button:nth-child(3)');
    h.is(await h.page.locator('button.convive').count(), 3, 'seats');
    await h.page.click('.convive.face');
    await h.page.click('.niveaux button:nth-child(4)');
    h.is(await h.page.locator('.convive.face').getAttribute('aria-label'), /Ton partenaire : Malice, Redoutable/, 'partner');
    h.is(await h.page.locator('.convive.gauche').getAttribute('aria-label'), /Gourmand, Détendu/, 'three different characters');
    await h.page.click('.convive.gauche');
    await h.page.click('.niveaux button:nth-child(4)');
    h.is(await h.page.locator('.convive.gauche').getAttribute('aria-label'), /Ruse, Redoutable/, 'the same level twice, when chosen: another name');
    await h.page.click('.principal');
    for (let i = 0; i < 3; i++) await h.play();
    await h.mine();
    const at = () => h.page.$$eval('[data-hand], [data-item], .comptes li, .nomme', (x) => x.map((e) => e.getAttribute('aria-label') ?? e.textContent).sort());
    const before = await at();
    await h.home();
    h.is(await h.page.locator('.reprise h2').innerText(), /Malice/, 'the saved table is named');
    await h.page.click('text=Reprendre');
    await h.mine();
    h.is(await at(), before, 'the table after resuming');
  }),
  step('the partner’s pile is not stolen from, the opponents’ piles are', async (h) => {
    await h.open('?position=quatre-joueurs');
    await h.mine();
    await h.page.locator('[data-hand]').first().click();
    await h.page.click('.etui.de-virgule[data-item]');
    h.is(await h.say(), /On ne vole pas son partenaire/, 'reason');
  }),
  step('four players: everything lost since the last turn is said at once, and marked', async (h) => {
    await h.open('?position=perte-double&vitesse=3');
    await h.mine();
    h.is(await h.say(), /^À toi\..*Malice.*Nuage.*Gourmand/, 'voice, in the order of play');
    const read = (sel) => h.page.$$eval(sel, (x) => x.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
    const lost = () => read('.empreinte, .volee');
    h.is(await read('.trace'), ['1er a pris ton 9', '2e a posé 8', '3e t’a volé 5'], 'beside each one, what they did');
    await h.page.click(hand('2♦'));
    h.is(await lost(), ['Ton 9, pris par Malice', '5 volé par Gourmand'], 'on the mat while composing: what was lost, and to whom');
    await h.page.waitForTimeout(320);
    await h.page.click('.actions .btn');
    h.is(await lost(), [], 'gone once confirmed');
  }),
  step('four players: the last moves stay written until a card is chosen, come back with it, and after a reload', async (h) => {
    await h.open('?graine=10&joueurs=4');
    await h.page.click('.principal');
    await h.mine();
    await h.play();
    const lines = () => h.page.$$eval('.trace', (x) => x.map((e) => e.innerText.replace(/\s+/g, ' ')));
    // The first of the three is written, and the hand is already where it will be at the end of the round.
    await h.page.waitForFunction(() => document.querySelectorAll('.trace').length === 1);
    await h.still();
    // The hand as a whole wakes with my turn, four pixels higher: a card is measured within it.
    const places = () => h.page.$$eval('[data-hand], .table, .etui', (x) => x.map((e) => { const b = e.getBoundingClientRect(); const o = e.closest('.main') ? document.querySelector('.main > .repere').getBoundingClientRect().top : 0; return [Math.round(b.left), Math.round(b.top - o)].join(); }));
    const before = await places();
    await h.mine();
    const said = await lines();
    h.is(said.length, 3, 'a line for each of the others');
    await h.still();
    h.is(await places(), before, 'nothing moved');
    h.is(await h.page.locator('.phrase > p').innerText(), /^(Avec .*)?(Virgule|Malice|Gourmand|Nuage) /, 'the sentence says what the others did');
    await h.page.keyboard.press('Tab');
    await h.page.keyboard.press('ArrowRight');
    await h.menu('Journal');
    await h.page.waitForSelector('.feuille.journal');
    await h.page.keyboard.press('Escape');
    await h.page.waitForSelector('.voile', { state: 'detached' });
    h.is(await lines(), said, 'neither the keyboard nor the log clears them');
    await h.page.click('[data-hand]');
    // Two builds of my partner's taken by two people: one print on the board does not say by whom. Those two lines stay.
    const ours = (all) => all.filter((x) => /votre|ton |t’a/.test(x)).map((x) => x.match(/\S+ \S+$/)[0]);
    h.is(ours(await lines()), ours(said), 'a card is chosen: only what my side lost');
    h.is(await h.page.locator('.trace').count() < 3, true, 'the others go');
    await h.page.keyboard.press('Escape');
    h.is(await lines(), said, 'back when the choice is cancelled');
    await h.page.reload();
    await h.page.click('text=Reprendre');
    await h.mine();
    h.is(await lines(), said, 'after a reload');
  }),
  step('four players: an order to the partner is understood, heard by all, kept, and taken back', async (h) => {
    await h.open('?graine=10&joueurs=4');
    await h.page.click('.principal');
    await h.mine();
    await h.play();
    await h.page.waitForTimeout(600);
    await h.mine();
    await h.page.click('.parler');
    h.is(await h.page.locator('.a-qui').innerText(), /Tout le monde entend/, 'everybody hears');
    h.is(await h.page.$$eval('.feuille.messages button', (x) => x.every((e) => e.offsetHeight >= 44)), true, '44 px high');
    await h.page.click('text=Protège les points !');
    await h.page.waitForSelector('[data-bulle="face"]');
    h.is(await h.page.locator('[data-bulle="face"]').innerText(), 'Compris.', 'answer');
    h.is(await h.page.getAttribute('.parler', 'aria-label'), /Protège/, 'the order that holds');
    h.is(await h.page.locator('.lampe[aria-disabled="false"]').count(), 1, 'still my turn');
    await h.play();
    await h.page.waitForTimeout(600);
    await h.mine();
    h.is(await h.page.locator('.parler[aria-label*="Protège"]').count(), 1, 'a round later');
    await h.page.reload();
    await h.page.click('text=Reprendre');
    await h.mine();
    h.is(await h.page.locator('.parler[aria-label*="Protège"]').count(), 1, 'after a reload');
    await h.page.click('.parler');
    await h.page.click('text=Joue comme tu veux.');
    await h.page.waitForFunction(() => !document.querySelector('.parler[aria-label*="Protège"]'));
  }),
  step('one touch on the button that talks, one on the words: said, then answered with a face', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    h.is(await h.page.locator('.siege.emu').count(), 0, 'a calm face');
    await h.page.tap('.parler');
    h.is(await h.page.locator('.repliques button').count(), 6, 'sentences');
    h.is(await h.page.$$eval('.feuille.messages button', (x) => x.every((e) => e.offsetHeight >= 44)), true, '44 px high');
    await h.page.tap('text=Haïbo !');
    h.is(await h.page.locator('.feuille.messages').count(), 0, 'closed');
    h.is(await h.page.locator('.mienne').innerText(), /Haïbo/, 'own words');
    await h.page.waitForFunction(() => /dans les règles/.test(document.querySelector('[data-bulle="face"]')?.textContent));
    h.is(await h.page.locator('.mienne').count(), 0, 'own words gone');
    h.is(await h.page.locator('.siege.emu').count(), 1, 'the face changes');
  }),
  step('talking: a touch elsewhere or Escape closes, and plays nothing', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const said = await h.say();
    await h.page.tap('.parler');
    await h.page.touchscreen.tap(200, 120);
    h.is(await h.page.locator('.feuille.messages').count(), 0, 'closed by a touch');
    await h.page.waitForTimeout(150);
    await h.page.tap('.parler');
    await h.page.keyboard.press('Escape');
    await h.page.waitForSelector('.feuille.messages', { state: 'detached' });
    h.is(await h.say(), said, 'sentence');
    h.is(await h.page.locator('.dedans').count(), 0, 'cards in the turn');
    h.is(await h.page.evaluate(() => document.activeElement.className), 'rond parler', 'focus');
  }),
  step('Confirm pressed right after a card counts', async (h) => {
    await h.open('?position=derniere-carte');
    await h.mine();
    await h.page.evaluate((sel) => {
      document.querySelector(sel).click();
      setTimeout(() => document.querySelector('.actions .btn').click(), 60);
    }, hand('6♦'));
    await h.page.waitForTimeout(150);
    h.is(await h.page.locator('[data-hand]').count(), 1, 'not yet at 150 ms');
    await h.page.waitForSelector('.fin', { timeout: 8000 });
  }),
  step('Confirm pressed right after a card, then the turn changes: nothing is played', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    await h.page.evaluate(([a, b]) => {
      document.querySelector(a).click();
      setTimeout(() => document.querySelector('.actions .btn').click(), 40);
      setTimeout(() => document.querySelector(b).click(), 80);
    }, [hand('9♦'), hand('10♣')]);
    await h.page.waitForTimeout(700);
    h.is(await h.page.locator('[data-hand]').count(), 10, 'cards in hand');
    h.is(await h.page.getAttribute(hand('10♣'), 'aria-pressed'), 'true', 'chosen');
  }),
  step('the hand closes up during the computer’s move, never when the turn begins, never while a card is touched', async (h) => {
    await h.open('?graine=123&vitesse=4');
    await h.page.click('.principal');
    // Each card within the hand: as a whole, it only wakes, four pixels higher.
    const places = () => h.page.evaluate(() => window.places());
    // Every place of every card, from the instant the turn begins to half a second later.
    await h.mine();
    await h.page.evaluate(() => {
      window.places = () => {
        const { left, top } = document.querySelector('.main > .repere').getBoundingClientRect();
        return [...document.querySelectorAll('[data-hand]')].map((e) => [e.dataset.hand, Math.round(e.getBoundingClientRect().left - left), Math.round(e.getBoundingClientRect().top - top)].join(' '));
      };
      window.moved = [];
      window.woke = 0;
      let [was, since, from] = ['', 0, 0];
      const look = () => {
        const mine = !!document.querySelector('.lampe[aria-disabled="false"]') && !document.querySelector('.main .dedans');
        const at = window.places().join();
        const { top } = document.querySelector('.main > .repere').getBoundingClientRect();
        if (!mine) since = 0;
        else {
          if (!since) from = top;
          since ||= performance.now();
          window.woke = Math.max(window.woke, Math.abs(top - from));
          if (was && performance.now() - since < 500 && was !== at) window.moved.push(at);
        }
        was = mine ? at : '';
        requestAnimationFrame(look);
      };
      look();
    });
    for (let i = 0; i < 5; i++) {
      await h.play();
      await h.mine();
      h.is((await places()).length, 9 - i, `cards after ${i + 1} moves`);
      await h.page.waitForTimeout(520);
    }
    h.is(await h.page.evaluate(() => window.moved.length), 0, 'moves of a card at the start of a turn');
    h.is((await h.page.evaluate(() => window.woke)) <= 4.1, true, 'the hand wakes, 4 px at most');
    // Closed up: the space between two cards is the same all along.
    const lefts = (await places()).map((x) => Number(x.split(' ')[1]));
    const gaps = lefts.slice(1).map((x, i) => x - lefts[i]);
    h.is(Math.max(...gaps) < 1.3 * Math.min(...gaps), true, `a hole in the hand: ${gaps}`);
    // The sixth move is played while a finger rests on another card: nothing slides under it.
    const cards = await h.page.$$eval('[data-hand]', (x) => x.map((e) => e.dataset.hand));
    await h.page.click('.lampe[aria-disabled="false"]');
    await h.page.waitForSelector('.main .dedans');
    const gone = await h.page.getAttribute('.main .dedans', 'data-hand');
    const cdp = await h.context.newCDPSession(h.page);
    const at = await h.middle(`[data-hand="${cards.find((c) => c !== gone)}"]`);
    await h.page.waitForTimeout(100);
    const before = (await places()).filter((x) => !x.startsWith(`${gone} `));
    await h.page.evaluate(() => document.querySelector('.actions .btn').click());
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await h.mine();
    h.is(await places(), before, 'under the finger');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await h.page.waitForTimeout(200);
    h.is(await places(), before, 'the turn has begun: still nothing moves');
  }),
  step('three tables: chosen at home and in the menu, at once, and kept', async (h) => {
    const look = () => h.page.evaluate(() => [document.documentElement.dataset.table, getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name="theme-color"]').content]);
    await h.open('');
    const first = await look();
    h.is(first[0], 'grenadine', 'first table');
    await h.page.tap('.vues.tables >> text=Tapis vert');
    const green = await look();
    h.is(green[0], 'vert', 'green table');
    h.is(green[1] !== first[1] && green[2] !== first[2], true, 'the room follows');
    await h.open('?position=repos');
    await h.mine();
    h.is((await look())[0], 'vert', 'kept');
    await h.page.click('.menu');
    await h.page.tap('.vues.tables >> text=À l’ancienne');
    h.is((await look())[0], 'ancienne', 'old table');
    await h.page.keyboard.press('Escape');
    // The closed sheet gives its entry of the history back: not while another address opens.
    await h.page.waitForFunction(() => history.state?.cassino === 1);
    h.is(await h.page.$$eval('[data-objet]', (x) => x.map((e) => `${e.dataset.objet} ${getComputedStyle(e).pointerEvents}`)), ['verre none', 'cendrier none'], 'the glass and the ashtray, never touched');
    await h.open('?table=vert');
    h.is((await look())[0], 'vert', 'from the address');
  }),
  step('two tabs: the one left behind goes home, where the game waits', async (h) => {
    await h.open('?graine=123&vitesse=8');
    await h.page.click('.principal');
    await h.play();
    await h.mine();
    const other = await h.context.newPage();
    await other.goto(h.page.url().split('?')[0] + '?vitesse=8');
    await other.click('text=Reprendre');
    await other.waitForSelector('.lampe[aria-disabled="false"]');
    await other.click('.lampe[aria-disabled="false"]');
    await other.waitForSelector('.actions .btn:not(.repos)');
    await other.waitForTimeout(320);
    await other.click('.actions .btn');
    await h.page.waitForSelector('text=Reprendre');
  }),
  step('the last card: sweep, score, next game', async (h) => {
    await h.open('?position=derniere-carte&vitesse=4');
    await h.mine();
    await h.page.tap(hand('6♦'));
    await h.page.waitForTimeout(320);
    await h.page.tap('.actions .btn');
    await h.page.waitForSelector('.fin .verdict');
    await h.page.tap('.principal');
    await h.mine();
    h.is(await h.page.locator('[data-hand]').count(), 10, 'cards in hand');
  }),
  step('a browser enlarged to 175 or 200 % on a computer: the page scrolls, and a move is played', async (h) => {
    for (const [width, height] of [[731, 457], [640, 400]]) {
      await h.page.setViewportSize({ width, height });
      await h.open('?position=repos&vitesse=4');
      await h.mine();
      h.is(await h.page.locator('.tourne').isVisible(), false, 'turn the phone');
      await h.page.mouse.move(width / 2, height / 2);
      await h.page.mouse.wheel(0, 600);
      await h.page.waitForFunction((sel) => document.querySelector(sel).getBoundingClientRect().bottom <= innerHeight + 1, hand('9♦'), { timeout: 2000 });
      await h.page.click(hand('9♦'));
      await h.page.click(loose('9♠'));
      await h.page.waitForTimeout(320);
      await h.page.click('.actions .btn');
      await h.page.waitForSelector(hand('9♦'), { state: 'detached' });
    }
  }, MOUSE),
  step('a phone lying down: turn it', async (h) => {
    await h.open('?position=repos');
    h.is(await h.page.locator('.tourne').isVisible(), true, 'turn the phone');
  }, { viewport: { width: 740, height: 360 } }),
  step('the very first game: the sentence always says what the others just did, before « touch a card »', async (h) => {
    let [told, taken] = [0, 0];
    const who = LEVELS.flatMap((l) => peopleOf(l).flatMap((x) => [x.fr, x.en]));
    for (const lang of ['fr', 'en']) for (const [width, height] of [[360, 560], [390, 640]]) for (const players of [2, 4]) {
      await h.page.setViewportSize({ width, height });
      await h.open('');
      await h.page.evaluate((l) => localStorage.setItem('cassino40.v2.reglages', JSON.stringify({ ...JSON.parse(localStorage.getItem('cassino40.v2.reglages') ?? '{}'), lang: l })), lang);
      await h.open(`?graine=${players === 2 ? 4 : 10}&joueurs=${players}&vitesse=20`);
      await h.page.click('.principal');
      for (let turn = 0; turn < (players === 2 ? 9 : 5); turn++) {
        await h.mine();
        const saved = await h.page.evaluate((n) => JSON.parse(localStorage.getItem(`cassino40.v2.partie.${n}`)), players);
        const others = roundOf(restore(saved).log, saved.seat);
        const said = await h.page.locator('.phrase > p').innerText();
        const when = `${lang}, ${width}x${height}, ${players} players, turn ${turn + 1}`;
        if (others.length) {
          told++;
          if (!who.some((x) => said.includes(x))) h.is(said, 'what the others did', when);
          // With several others the sentence has room for one move: the one that cost the most, else the last.
          const most = others.reduce((a, x) => (a && harm(a, saved.seat) > harm(x, saved.seat) ? a : x), undefined);
          if (most.move.type === 'capture' || harm(most, saved.seat) > 0) {
            taken++;
            h.is(said, /(pris|repris|volé|gagné|took|stole|won) /, `${when}: something was taken`);
          }
          // The others stay written beside whoever played them.
          if (players > 2) h.is(await h.page.locator('.trace').count(), others.length, `${when}: the moves written`);
        }
        await h.play();
      }
      await h.page.evaluate((n) => localStorage.removeItem(`cassino40.v2.partie.${n}`), players);
    }
    h.is(told > 40 && taken > 20, true, `enough turns seen: ${told}, ${taken} with something taken`);
  }),
  step('a new deal: what was taken from me by the last card of the one before is still told, and stays marked', async (h) => {
    // The other one plays the last card of the first deal, stealing with it, then opens the second.
    let g;
    for (let seed = 1; !g; seed++) {
      let x = newGame({ level: 'rookie', seed, seat: 0 });
      while (!x.s.done && !(x.s.deal === 2 && x.s.toMove === 0)) {
        const moves = legalMovesExhaustive(x.s);
        x = playOn(x, moves[(seed * 7 + x.log.length) % moves.length]);
      }
      const [a, b] = x.log.slice(-2);
      if (a.seat === 1 && b.seat === 1 && lossesOf(a, 0).some((l) => l.cards.length) && !lossesOf(b, 0).length) g = x;
    }
    await h.page.addInitScript((x) => localStorage.setItem(...x), ['cassino40.v2.partie.2', JSON.stringify(g.saved)]);
    await h.open('?vitesse=20');
    await h.page.click('text=Reprendre');
    await h.mine();
    h.is(await h.say(), /volé/, 'the sentence');
    await h.page.click('[data-hand]');
    await h.page.waitForTimeout(200);
    h.is(await h.page.$$eval('.volee, .trace', (x) => x.some((e) => getComputedStyle(e).visibility === 'visible')), true, 'its mark, once a card is chosen');
  }),
  step('several answers at once: a finger on its way to Confirm plays none of them', async (h) => {
    await h.open('?position=trois-coups');
    await h.mine();
    await h.page.waitForTimeout(700);
    for (const wait of [0, 30, 120, 280, 350]) for (const which of [0, 1]) {
      // Within the page, so that a busy machine does not come between the two touches.
      const count = await h.page.evaluate(async ([card, wait, which]) => {
        const later = (ms) => new Promise((go) => setTimeout(go, ms));
        document.querySelector(card).click();
        await later(100);
        document.querySelector(card).click();
        await later(wait + 34);
        const answers = document.querySelectorAll('.option');
        answers[which].click();
        await later(700);
        return [answers.length, document.querySelectorAll('.option').length];
      }, [loose('4♦'), wait, which]);
      h.is(count, [3, 3], `answer ${which + 1} touched ${wait} ms after it came`);
    }
    await h.page.locator('.option').first().click();
    await h.page.waitForSelector(hand('4♠'), { state: 'detached' });
    // Two answers: the same, for the 300 ms any button waits before it counts.
    await h.open('?position=deux-coups');
    await h.mine();
    await h.page.waitForTimeout(700);
    for (const which of [0, 1]) {
      const count = await h.page.evaluate(async ([card, which]) => {
        const later = (ms) => new Promise((go) => setTimeout(go, ms));
        document.querySelector(card).click();
        await later(100);
        document.querySelector(card).click();
        await later(120);
        const answers = document.querySelectorAll('.option');
        answers[which].click();
        await later(700);
        return [answers.length, document.querySelectorAll('.option').length];
      }, [hand('10♣'), which]);
      h.is(count, [2, 2], `one of two, answer ${which + 1} touched too early`);
    }
  }),
  step('three answers: Tab goes through each one', async (h) => {
    await h.open('?position=trois-coups');
    await h.mine();
    await h.page.waitForTimeout(320);
    await h.page.focus('.actions .btn');
    const seen = [];
    for (let i = 0; i < 3; i++) {
      seen.push(await h.page.evaluate(() => document.activeElement.innerText.replace(/\s+/g, ' ')));
      await h.page.keyboard.press('Tab');
    }
    h.is(seen, ['Prendre 4', 'Construire 4', 'Construire 8'], 'answers');
  }, MOUSE),
  step('the focus is never lost: first deal, second deal, a build closed, the result read out', async (h) => {
    const at = () => h.page.evaluate(() => { const e = document.activeElement; return e.dataset.hand ? 'hand' : e === document.body ? 'lost' : e.className; });
    await h.open('?graine=123&vitesse=20');
    await h.page.focus('.principal');
    await h.page.keyboard.press('Enter');
    await h.mine();
    await h.page.waitForTimeout(100);
    h.is(await at(), 'hand', 'first deal');
    for (let i = 0; i < 10; i++) {
      await h.page.waitForSelector('.voile', { state: 'detached' });
      await h.mine();
      await h.page.focus('.lampe[aria-disabled="false"]');
      await h.page.keyboard.press('Enter');
      await h.page.waitForSelector('.actions .btn:not(.repos)');
      await h.page.waitForTimeout(320);
      await h.page.focus('.main .dedans');
      await h.page.keyboard.press('Tab');
      await h.page.keyboard.press('Enter');
      await h.page.waitForSelector('.main .dedans', { state: 'detached' });
    }
    await h.page.waitForSelector('[data-hand]');
    await h.mine();
    await h.page.waitForTimeout(100);
    h.is(await h.page.locator('[data-hand]').count(), 10, 'second deal');
    h.is(/hand|btn/.test(await at()), true, `second deal, focus on ${await at()}`);
    await h.open('?position=grandes-constructions');
    await h.mine();
    await h.page.focus('.bloc .detail');
    await h.page.keyboard.press('Enter');
    await h.page.waitForSelector('[role="dialog"]');
    h.is(await h.page.evaluate(() => !!document.activeElement.closest('[role="dialog"]')), true, 'in the open build');
    await h.page.keyboard.press('Enter');
    await h.page.waitForSelector('[role="dialog"]', { state: 'detached' });
    h.is(await at(), 'detail', 'build closed');
    // Closing a sheet takes one step back in the history: done before another page is asked for.
    await h.page.waitForTimeout(250);
    await h.open('?position=derniere-carte&vitesse=8');
    await h.mine();
    await h.page.focus('[data-hand]');
    await h.page.keyboard.press('Enter');
    await h.page.waitForTimeout(320);
    await h.page.keyboard.press('Tab');
    await h.page.keyboard.press('Enter');
    await h.page.waitForSelector('.fin .verdict');
    h.is(await at(), /verdict/, 'the result');
    await h.page.waitForFunction(() => document.querySelector('.lu[role="status"]')?.textContent.length > 10);
  }, MOUSE),
  step('my own capture: the count jumps on my case, then the case says it was the last capture', async (h) => {
    await h.open('?position=vol');
    await h.mine();
    await h.page.waitForTimeout(320);
    await h.page.click('.actions .btn');
    await h.page.waitForSelector('.plus:not(.sien)');
    h.is(await h.page.getAttribute('.etui.de-moi', 'aria-label'), /11 cartes, 9 de carreau, Dernière prise/, 'said by my own case');
    await h.page.waitForSelector('.plus:not(.sien)', { state: 'detached' });
  }),
  step('Dimanche midi: points won or lost show in the colour of their side', async (h) => {
    for (const [position, side] of [['quatre-constructions', 'moi'], ['quatre-joueurs', 'malice']]) {
      await h.open(`?position=${position}&style=dimanche&vitesse=4`);
      await h.play();
      const gain = await h.page.waitForSelector(`.gain.de-${side}`);
      const [got, want] = await gain.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).getPropertyValue('--c')]);
      h.is(got, await h.page.evaluate((c) => ((document.body.style.color = c), getComputedStyle(document.body).color), want), `${side}: its colour`);
    }
  }),
  step('a big build: a touch in its middle chooses it, only its small label opens it', async (h) => {
    await h.open('?position=grandes-constructions');
    await h.mine();
    await h.page.tap(hand('10♣'));
    const b = await h.page.locator('.bloc').last().boundingBox();
    await h.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await h.page.waitForSelector('.bloc.dedans');
    h.is(await h.page.locator('[role="dialog"]').count(), 0, 'nothing opened');
    const o = await h.page.locator('.bloc .detail').last().boundingBox();
    h.is(o.width >= 43.9 && o.width <= 60, true, `label ${o.width} wide`);
    await h.page.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2);
    await h.page.waitForSelector('[role="dialog"]');
  }),
  step('a slow line: the name at once, how far the strong level is, then its first move', async (h) => {
    const cdp = await h.context.newCDPSession(h.page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 150e3, uploadThroughput: 150e3 });
    const going = h.open('?graine=123');
    await h.page.waitForSelector('#root [role="progressbar"]');
    await going;
    // Slower still for the network of the strong level: it comes well after the first move.
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 80e3, uploadThroughput: 80e3 });
    await h.page.click('.niveaux button:nth-child(5)');
    await h.page.waitForFunction(() => /arrive : \d+ %/.test(document.querySelector('.principal').innerText));
    await h.page.click('.principal');
    await h.play();
    await h.page.waitForFunction(() => /arrive/.test(document.querySelector('.phrase').innerText));
    h.is(/\d/.test(await h.say()), false, 'a count read out at every step');
    // In a first game, the sentence tells the move, then what to do.
    await h.page.waitForFunction(() => /À toi|Touche une carte/.test(document.querySelector('.phrase').innerText), null, { timeout: 20000 });
    h.is(await h.page.locator('[data-hand]').count(), 9, 'cards in hand');
  }),
  step('two people on one phone: nothing tells the other hand, the same name twice is refused, and a second tab is followed', async (h) => {
    await h.open('?graine=9&vitesse=8');
    await h.page.click('.joueurs button:nth-child(4)');
    await h.page.fill('.prenoms input >> nth=0', 'Ana');
    await h.page.fill('.prenoms input >> nth=1', 'ana');
    await h.page.waitForSelector('.memes');
    await h.page.click('.principal');
    h.is(await h.page.evaluate(() => document.activeElement.tagName), 'INPUT', 'a name to change');
    await h.page.fill('.prenoms input >> nth=1', '🦁 Leo');
    h.is(await h.page.locator('.prenoms svg text').nth(1).textContent(), '🦁', 'an emoji is one letter');
    await h.page.click('.principal');
    const itsMe = async (page) => {
      await page.waitForSelector('.passage');
      await page.waitForTimeout(150);
      await page.click('text=C’est moi');
      await page.waitForSelector('.lampe[aria-disabled="false"]');
    };
    await itsMe(h.page);
    await h.page.click('.menu');
    h.is(await h.page.locator('.liens button', { hasText: 'Compteur' }).count(), 0, 'a card counter');
    await h.page.click('.fermer');
    await h.page.click('.lampe[aria-disabled="false"]');
    await h.page.waitForFunction(() => /Indice/.test(document.querySelector('.phrase').innerText));
    // The note on the table says every time that another card can take the build: it tells nothing.
    h.is(/isque/.test(await h.page.locator('.phrase > p').innerText()), false, 'a risk read in the other hand');
    await h.page.waitForTimeout(320);
    await h.page.click('.actions .btn');
    await h.page.waitForSelector('.passage');
    const other = await h.context.newPage();
    await other.goto(h.page.url().split('?')[0] + '?vitesse=8');
    await other.click('text=Reprendre');
    await itsMe(other);
    await other.click('.lampe[aria-disabled="false"]');
    await other.waitForSelector('.actions .btn:not(.repos)');
    await other.waitForTimeout(320);
    await other.click('.actions .btn');
    await h.page.waitForSelector('text=Reprendre');
  }),
  step('two people on one phone: whoever ends the first deal opens the second without passing, and both moves are told', async (h) => {
    let g = newGame({ level: '', seat: 0, seed: 4, people: [{ n: 1, name: 'Naledi' }, { n: 2, name: 'Leo' }] });
    while (g.log.length < 19) g = playOn(g, legalMovesExhaustive(g.s)[0]);
    await h.page.addInitScript((x) => localStorage.getItem(x[0]) || localStorage.setItem(...x), ['cassino40.v2.partie.ici', JSON.stringify(g.saved)]);
    await h.open('?vitesse=8');
    await h.page.click('.joueurs button:nth-child(4)');
    await h.page.click('text=Reprendre');
    const itsMe = async () => {
      await h.page.waitForSelector('.passage');
      await h.page.waitForTimeout(150);
      await h.page.click('text=C’est moi');
      await h.mine();
    };
    await itsMe();
    await h.play();
    await h.page.waitForFunction(() => document.querySelectorAll('[data-hand]').length === 10);
    await h.mine();
    h.is(await h.page.locator('.passage').count(), 0, 'the phone changes hands');
    // Another app, then back: still the same person.
    await h.page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await h.page.waitForSelector('.passage');
    h.is(await h.page.locator('.passage').innerText(), /Leo[^]*tu commences la deuxième donne/, 'the same person again');
    await h.page.evaluate(() => Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }));
    await itsMe();
    await h.play();
    await h.page.waitForSelector('.passage');
    h.is(await h.page.locator('.passage').innerText(), /Naledi[^]*Leo vient de jouer deux fois/, 'then the other one');
    await itsMe();
    h.is(await h.page.locator('[data-hand]').count(), 10, 'cards in hand');
    await h.play();
    await h.page.waitForSelector('.passage');
    h.is(await h.page.locator('.passage').innerText(), /Leo[^]*Naledi vient de jouer\./, 'one move each again');
  }),
  step('two players: the other one opens the next game, from its end and from the home screen', async (h) => {
    const seat = () => h.page.evaluate(() => JSON.parse(localStorage.getItem('cassino40.v2.partie.2')).seat);
    await h.open('?vitesse=8');
    const seats = [];
    for (let i = 0; i < 4; i++) {
      await h.page.click(i ? '.accueil .secondaire' : '.accueil .principal');
      if (i) await h.page.waitForTimeout(120), await h.page.click('.accueil .secondaire'); // the game that waits: a second touch erases it
      await h.mine();
      seats.push(await seat());
      await h.home();
      await h.page.waitForSelector('.accueil');
    }
    h.is(seats.map((x) => (x + seats[0]) % 2), [0, 1, 0, 1], 'openers');
    const g = ended({ level: 'rookie', seat: 0 });
    await h.page.evaluate((x) => { localStorage.setItem('cassino40.v2.partie.2', x); localStorage.setItem('cassino40.v2.ouvre.2', '0'); }, JSON.stringify(g.saved));
    await h.page.reload();
    await h.page.waitForSelector('.fin:not(.compte) .verdict');
    await h.page.locator('.fin .principal').first().click();
    await h.mine();
    h.is(await seat(), 1, 'after a game the person opened');
  }),
  step('two people on one phone: the log of a finished game names them both', async (h) => {
    await openWith(h, ended({ level: '', seat: 0, people: [{ n: 1, name: 'Naledi' }, { n: 2, name: '' }] }));
    await h.page.click('button[aria-label="Journal"]');
    const lines = await h.page.$$eval('.journal li:not(.donne)', (x) => x.map((e) => e.innerText));
    h.is(lines.length, 40, 'moves');
    h.is(lines.filter((x) => /\b(Tu|ton|ta)\b/.test(x)).length, 0, 'lines that say “tu”');
    h.is(['Naledi', 'Joueur 2'].every((n) => lines.some((x) => x.includes(n))), true, 'both names');
  }),
  step('a new game brings another player of the same level; resuming and playing again keep the same one', async (h) => {
    const seated = () => h.page.locator('.reprise h2').innerText();
    await h.open('?vitesse=20&joueurs=2');
    const button = () => h.page.locator('footer button').innerText();
    for (const [name, next] of [['Nuage', 'Brume'], ['Brume', 'Flocon'], ['Flocon', 'Nuage']]) {
      if (name === 'Nuage') await h.page.click('.principal');
      else {
        await h.page.click('footer .secondaire');
        await h.page.waitForTimeout(700);
        await h.page.click('footer .secondaire');
      }
      await h.mine();
      await h.home();
      h.is(await seated(), new RegExp(name), 'the game to resume');
      h.is(await button(), new RegExp(`contre ${next}`), 'who comes next');
    }
    await openWith(h, ended({ level: 'rookie', seat: 0, turn: 2 }));
    h.is(await h.page.locator('.fin .principal').first().innerText(), 'Rejouer contre Flocon', 'again');
    await h.page.locator('.fin .principal').first().click();
    await h.mine();
    await h.home();
    h.is(await seated(), /Flocon/, 'the same one again');
  }),
  step('three players: two winners level are both named, and nobody speaks as the winner', async (h) => {
    await openWith(h, ended({ level: 'regular', players: 3, seat: 0 }, (g) => { const [a, b, c] = score(g.s); return b === c && a < b; }));
    h.is(await h.page.locator('.verdict').innerText(), /^Égalité en tête : (?:Virgule et Tiret|Tiret et Virgule), \d+ points/, 'the result');
    h.is(await h.page.locator('.rang-final').innerText(), /tu as \d+ points?, les premiers en ont \d+/, 'the rank');
    h.is(await h.page.locator('.scene .bulle').count(), 0, 'bubble');
  }),
  step('a win: counted point by point, skipped by a touch, nothing wider than the screen, the next character offered', async (h) => {
    const wide = () => h.page.evaluate(() => {
      const out = [...document.querySelectorAll('.fin h1, .fin p, .fin td > div, .fin th')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth).map((e) => `${e.className || e.tagName} ${e.innerText}, ${e.scrollWidth} in ${e.clientWidth}`);
      return [...new Set(out)].join(' ; ');
    });
    for (const [width, height] of [[360, 560], [390, 664]]) {
      await h.page.setViewportSize({ width, height });
      for (const players of [2, 3, 4]) {
        const g = ended({ level: 'rookie', players, seat: 0 }, (x) => {
          const pts = score(x.s);
          const aces = x.s.piles.map((p) => p.filter((c) => c % 10 === 0).length);
          return pts[0] - Math.max(...pts.slice(1, players === 4 ? 2 : 3)) >= (players === 3 ? 1 : 6) && (players !== 3 || aces.includes(4));
        });
        await h.open('');
        await h.page.evaluate((x) => localStorage.setItem(...x), [`cassino40.v2.partie.${players}`, JSON.stringify(g.saved)]);
        await h.page.reload();
        await h.page.waitForSelector('.fin.compte');
        await h.page.waitForTimeout(100);
        await h.page.mouse.click(20, 200);
        await h.page.waitForSelector('.fin:not(.compte)', { timeout: 300 });
        await h.page.waitForTimeout(450);
        h.is(await wide(), '', `${players} players at ${width}`);
        h.is(await h.page.locator('.verdict').innerText(), /gagne/, 'verdict');
        if (players === 2) h.is(await h.page.locator('.secondaire').innerText(), 'Jouer contre Gourmand', 'next character');
      }
    }
  }),
  step('four players: whose move it is is marked, and no bubble stands before the partner', async (h) => {
    await h.open('?graine=12&joueurs=4');
    await h.page.click('.principal');
    await h.page.evaluate(() => {
      window.seen = { acting: new Set(), over: [] };
      const look = () => {
        const name = document.querySelector('.assis .nom.vif .allumee')?.textContent;
        if (name) window.seen.acting.add(name);
        // Once open: it grows a little past its size, for a tenth of a second.
        for (const e of [...document.querySelectorAll('.bulle:not(.mienne)')].filter((x) => !x.getAnimations().length)) for (const f of document.querySelectorAll('.siege, .etui, .libre, .bloc')) {
          const [a, c] = [e.getBoundingClientRect(), f.getBoundingClientRect()];
          // Of somebody, the head.
          const b = f.matches('.siege') ? { left: c.left + c.width * 0.28, right: c.right - c.width * 0.28, top: c.top, bottom: c.top + c.height * 0.72 } : c;
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) window.seen.over.push(`${e.innerText} over ${f.className}`);
        }
        requestAnimationFrame(look);
      };
      look();
    });
    await h.mine();
    await h.page.click('.parler');
    await h.page.click('text=Eish…');
    await h.play();
    await h.page.waitForTimeout(400);
    await h.mine();
    h.is(await h.page.evaluate(() => window.seen.acting.size), 3, 'players marked in turn');
    h.is(await h.page.evaluate(() => [...new Set(window.seen.over)]), [], 'bubbles');
    h.is(await h.page.locator('.assis .nom.vif').count(), 0, 'nobody is marked in my turn');
  }),
  step('four players: advice about the partner is read aloud too', async (h) => {
    await h.open('?position=quatre-joueurs');
    await h.mine();
    h.is(await h.say(), /est à votre équipe/, 'said');
  }),
  step('several cards of one pile stolen in a turn: on a small phone, all in sight and their ranks too', async (h) => {
    const chains = [
      ['vols-en-chaine', ['9♠', '5♥ P', '4♥', '9♣ P', '6♠ P', '3♣'], 3],
      ['vols-a-trois', ['9♠', '5♥ P', '4♣ P', '9♣ P', '6♦ P', '3♥'], 4],
    ];
    for (const [name, cards, stolen] of chains) {
      await h.open(`?position=${name}&vitesse=8`);
      await h.mine();
      await h.page.click(hand('9♦'));
      for (const x of cards) await h.page.click(x.endsWith('P') ? `[data-item="P:${card(x.slice(0, -2))}"]` : loose(x));
      h.is(await h.page.locator('.prise').count(), stolen, 'stolen cards');
      const hidden = await h.page.$$eval('.prise', (all) => all.filter((e) => {
        const r = e.getBoundingClientRect();
        // The middle of the rank, in the corner of the card.
        return r.left < 0 || r.right > innerWidth || document.elementFromPoint(r.left + 14, r.top + 14)?.closest('.carte') !== e;
      }).map((e) => e.ariaLabel));
      h.is(hidden, [], `${name}, hidden`);
      h.is(await h.buttons(), ['Valider'], 'buttons');
    }
  }, { viewport: { width: 360, height: 560 } }),
  step('one game waits for each way of playing', async (h) => {
    await h.open('?graine=123&vitesse=8');
    const mode = (n) => h.page.click(`.joueurs button:nth-child(${n})`);
    await mode(3);
    await h.page.click('.principal');
    await h.play();
    await h.mine();
    await h.home();
    const four = await h.page.locator('.reprise').innerText();
    h.is(four, /Reprendre/, 'the game of four');
    await mode(4);
    h.is(await h.page.locator('text=Reprendre').count(), 0, 'nothing waits on this phone for two');
    await h.page.click('.principal');
    await h.page.waitForTimeout(250);
    await h.page.click('.passage .principal');
    await h.play();
    await h.page.waitForSelector('.passage');
    await h.page.goBack();
    await h.page.waitForSelector('.accueil');
    h.is(await h.page.locator('.reprise h2').innerText(), 'Joueur 1 contre Joueur 2', 'the game of two');
    await mode(3);
    h.is(await h.page.locator('.reprise').innerText(), four, 'the game of four is still there');
  }),
  step('two people on one phone: each chooses a face, never the same one, and « It’s me » is not where the phone is held', async (h) => {
    await h.open('?vitesse=8');
    await h.page.click('.joueurs button:nth-child(4)');
    const faces = () => h.page.$$eval('.personne button', (x) => x.map((e) => e.ariaLabel));
    h.is(await faces(), ['Changer la tête de Joueur 1', 'Changer la tête de Joueur 2'], 'plain tokens');
    for (const n of [1, 2]) await h.page.click(`.personne:nth-of-type(${n}) button`);
    const [a, b] = await faces();
    h.is(a.split(', ')[1] && b.split(', ')[1] && a.split(', ')[1] !== b.split(', ')[1], true, `two faces, ${a} / ${b}`);
    await h.page.click('.principal');
    await h.page.waitForSelector('.passage .buste');
    const at = await h.middle('.passage .principal');
    h.is(at.y < 664 * 0.75, true, `« It’s me » at ${Math.round(at.y)} of 664`);
  }),
  ...[2, 3, 4].map((players) =>
    step(`Tab from the start to the end, ${players} players: every group once, the table's cards among them`, async (h) => {
      await h.open(`?position=${{ 2: 'repos', 3: 'trois-joueurs', 4: 'pertes-et-points' }[players]}`);
      await h.mine();
      const read = () => h.page.evaluate(() => {
        const e = document.activeElement;
        return e === document.body ? '' : e.dataset.hand ? 'main' : e.matches('.etui') ? 'tas' : e.closest('.table [data-item]') ? 'table' : e.classList.contains('btn') ? 'valider' : e.ariaLabel ?? e.className;
      });
      await h.page.focus('.menu');
      const seen = [];
      for (let i = 0; i < 25; i++) {
        await h.page.keyboard.press('Tab');
        const x = await read();
        if (!x) break;
        seen.push(x);
      }
      h.is(seen.filter((x) => x === 'table').length, 1, `one stop on the table: ${seen.join(' > ')}`);
      h.is(seen.filter((x) => x === 'main').length, 1, 'one stop on the hand');
      h.is(seen.filter((x) => x === 'tas').length > 0, true, 'the piles');
      // From the table, the arrows walk through its cards, never onto a pile.
      for (let i = 0; i < 25 && (await read()) !== 'table'; i++) await h.page.keyboard.press('Shift+Tab');
      const n = await h.page.locator('.table [data-item]').count();
      const met = new Set();
      // A build is two stops: what takes it, then what opens it.
      for (let i = await h.page.locator('.table [data-rove="table"]').count(); i > 0; i--) {
        met.add(await h.page.evaluate(() => document.activeElement.closest('[data-item]')?.dataset.item));
        h.is(await read(), 'table', 'arrows');
        await h.page.keyboard.press('ArrowRight');
      }
      h.is(met.size, n, 'cards met with the arrows');
    }, MOUSE),
  ),
  step('several answers: the one the hint gave comes first, each with its own Tab stop', async (h) => {
    await h.open('?position=trois-coups');
    await h.mine();
    await h.page.click('.lampe[aria-disabled="false"]');
    await h.page.waitForTimeout(400);
    const said = await h.say();
    const [first] = await h.buttons();
    h.is(first === 'Valider' || said.includes(first.toLowerCase().split(' ').pop()) || (/^Prendre/.test(first) && /prend/.test(said)), true, `« ${first} » first for: ${said}`);
    h.is(await h.page.$$eval('.actions .btn', (x) => x.every((e) => e.tabIndex === 0)), true, 'Tab stops');
  }),
  step('a double tap on a pile steals one card, the next touch steals the next one', async (h) => {
    await h.open('?position=vols-en-chaine');
    await h.mine();
    await h.page.click(hand('9♦'));
    await h.page.click(loose('9♠'));
    // Within the page, so that a busy machine does not come between the two taps.
    const tap = (times) => h.page.evaluate(async (n) => {
      for (let i = 0; i < n; i++) {
        document.querySelector('.etui[data-item]').click();
        await new Promise(requestAnimationFrame);
      }
    }, times);
    const stolen = () => h.page.locator('.prise').count();
    await tap(2);
    h.is(await stolen(), 1, 'after a double tap');
    await h.page.waitForTimeout(350);
    await tap(1);
    h.is(await stolen(), 2, 'after another tap');
  }),
  step('one opponent, a long theft: the cards lost stay named, my spades too, until I play', async (h) => {
    await h.open('?position=vols-subis&vitesse=8');
    await h.mine();
    h.is((await h.page.locator('.trace').innerText()).replace(/\s+/g, ' '), 't’a volé 3 cartes', 'beside them');
    await h.page.click('.etui.de-moi');
    h.is(await h.page.locator('.feuille').innerText(), /piques?/i, 'spades');
    await h.page.keyboard.press('Escape');
    await h.page.waitForSelector('.voile', { state: 'detached' });
    await h.page.click('[data-hand]');
    h.is((await h.page.locator('.volee').innerText()).replace(/\s+/g, ' '), /5.*9.*6.*volés par Virgule/, 'cards lost, on the mat while composing');
  }),
  ...[2, 3, 4].map((players) => step(`the deal, ${players} players: no face before the cards turn, never the foot of a big sign under a card of the row below`, async (h) => {
    // Slowly: a busy machine draws fewer frames.
    h.page.setDefaultTimeout(20000);
    await h.open(`?graine=5&joueurs=${players}&vitesse=0.4`);
    await h.page.waitForSelector('footer .principal');
    // Every frame, on the cards one sees: the copies that fly, then the hand itself once it is there.
    await h.page.evaluate(() => {
      const seen = (window.__seen = { faces: 0, feet: [], backs: 0, early: 0 });
      const look = () => {
        const cards = [...document.querySelectorAll('.vol-copie.en-rang, [data-hand]')]
          .filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          .map((e) => ({ e, r: (e.querySelector('.recto') ?? e).getBoundingClientRect() }));
        for (const { e, r } of cards) {
          const flip = e.querySelector('.flip');
          if (flip && new DOMMatrix(getComputedStyle(flip).transform).m11 <= 0) {
            // From behind, the face is not drawn: no browser has to hide it.
            seen.backs++;
            if (flip.querySelector('.recto').checkVisibility({ opacityProperty: true })) seen.early++;
            continue;
          }
          // The hand itself, for an instant, before the deal.
          if (!seen.backs) seen.early++;
          seen.faces++;
          const big = e.querySelector('.grande');
          if (!big || getComputedStyle(big).display === 'none') continue;
          const b = big.getBoundingClientRect();
          const over = cards.filter((o) => o.e !== e && o.r.top > r.top + 8 && o.r.left < b.right && o.r.right > b.left && o.r.top < b.bottom);
          if (over.length && Math.min(...over.map((o) => o.r.top)) - b.top > 0.5) seen.feet.push(e.querySelector('.coin')?.textContent);
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await h.page.click('footer .principal');
    await h.mine();
    await h.page.waitForTimeout(300);
    const { faces, feet, backs, early } = await h.page.evaluate(() => window.__seen);
    h.is(faces > 200, true, `cards looked at (${faces})`);
    h.is(backs > 50, true, `cards seen from behind (${backs})`);
    h.is(early, 0, 'faces in sight before the cards turn');
    h.is(feet.length, 0, `feet of a sign in sight (${[...new Set(feet)].join(' ')})`);
  }, { viewport: { width: 390, height: 640 } })),
  step('the yellow tab of a hand card says that it can take now, and nothing else', async (h) => {
    await h.open('?position=repos');
    await h.mine();
    const tabs = () => h.page.$$eval('[data-hand]', (x) => x.filter((e) => e.querySelector('.languette.active')).map((e) => Number(e.dataset.hand)));
    h.is((await tabs()).join(), ['3♠', '5♣', '7♥', '8♣', '9♦'].map(card).join(), 'cards with a tab');
  }),
  step('two people on one phone: a finger still on the hand when the turn passes breaks nothing', async (h) => {
    await h.open('?graine=9&vitesse=4');
    await h.page.click('.joueurs button:nth-child(4)');
    await h.page.click('footer .principal');
    await h.page.waitForSelector('.passage');
    await h.page.waitForTimeout(250);
    await h.page.click('text=C’est moi');
    await h.mine();
    await h.page.click('[data-hand]');
    await h.page.waitForTimeout(320);
    await h.page.evaluate(() => document.querySelector('[data-hand]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 60, clientY: 600 })));
    await h.page.evaluate(() => document.querySelector('.actions .btn').click());
    await h.page.waitForSelector('.siege, .trace', { state: 'attached' });
    // The finger rises at every moment of the change, until the other person's screen is there.
    await h.page.evaluate(async () => {
      while (!document.querySelector('.passage')) {
        const card = document.querySelector('[data-hand]');
        card?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true }));
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true }));
        await new Promise(requestAnimationFrame);
      }
    });
    await h.page.waitForTimeout(200);
  }),
  step('the look kept on this device does not come at the start: another one is shown, the page says so, and the choice stays', async (h) => {
    const kept = () => h.page.evaluate(() => JSON.parse(localStorage.getItem('cassino40.v2.reglages')).style);
    const shown = () => h.page.evaluate(() => document.documentElement.dataset.style);
    await h.page.addInitScript(() => {
      if (sessionStorage.length) return;
      sessionStorage.setItem('begun', '1');
      localStorage.setItem('cassino40.v2.reglages', JSON.stringify({ lang: 'fr', style: 'papier' }));
    });
    await h.page.route('**/papier-*', (r) => r.abort());
    h.cut(/ERR_FAILED/);
    await h.open('');
    await h.page.waitForSelector('.accueil');
    h.is(await shown(), 'lampe', 'the look on screen');
    h.is(await h.page.locator('.avis').innerText(), /Théâtre de papier.+pas arrivé/, 'told');
    h.is(await h.page.locator('.styles [aria-checked="true"]').getAttribute('data-choix'), 'lampe', 'the look in use is the one ticked');
    // Another setting changes: the look kept is not lost with it.
    await h.page.click('.langue');
    await h.page.waitForFunction(() => document.documentElement.lang === 'en');
    h.is(await kept(), 'papier', 'kept');
    // Asked for again while it still does not come, then once it does.
    await h.page.click('[data-choix="papier"]');
    await h.page.waitForFunction(() => /did not arrive/.test(document.querySelector('.avis').textContent));
    h.is([await shown(), await kept()], ['lampe', 'papier'], 'asked for again');
    await h.page.unroute('**/papier-*');
    await h.page.reload();
    await h.page.waitForSelector('.accueil');
    h.is([await shown(), await kept(), await h.page.locator('.avis').innerText()], ['papier', 'papier', ''], 'once it comes');
  }),
  step('another look in the middle of a move: the move stays; when it does not come, neither the look nor the setting changes', async (h) => {
    const at = () => h.page.evaluate(() => [document.documentElement.dataset.style, JSON.parse(localStorage.getItem('cassino40.v2.reglages')).style, document.querySelector('.styles [aria-checked="true"]').dataset.choix]);
    const move = () => h.page.evaluate(() => [document.querySelector('.main .dedans').dataset.hand, ...[...document.querySelectorAll('.table .dedans')].map((e) => e.dataset.item)]);
    h.cut(/ERR_FAILED/);
    await h.open('?position=vol&style=lampe');
    await h.mine();
    await h.page.waitForSelector('.main .dedans');
    const before = await move();
    await h.page.click('.menu');
    await h.page.click('[data-choix="dimanche"]');
    await h.page.waitForFunction(() => document.documentElement.dataset.style === 'dimanche');
    await h.page.waitForTimeout(100);
    h.is(await at(), ['dimanche', 'dimanche', 'dimanche'], 'changed');
    h.is(await move(), before, 'the move being prepared');
    await h.page.route('**/papier-*', (r) => r.abort());
    await h.page.click('[data-choix="papier"]');
    await h.page.waitForFunction(() => /pas arrivé/.test(document.querySelector('.avis').textContent));
    h.is(await at(), ['dimanche', 'dimanche', 'dimanche'], 'it did not come');
    // Two looks asked for one after the other: the last one wins.
    await h.page.unroute('**/papier-*');
    await h.page.evaluate(() => ['papier', 'lampe'].forEach((x) => document.querySelector(`[data-choix="${x}"]`).click()));
    await h.page.waitForFunction(() => document.documentElement.dataset.style === 'lampe');
    await h.page.waitForTimeout(400);
    h.is(await at(), ['lampe', 'lampe', 'lampe'], 'the last one asked for');
    h.is(await move(), before, 'the move, still');
  }),
  step('four players: closed by the last cards, the result tells the last moves', async (h) => {
    await openWith(h, ended({ level: 'regular', preset: 'khasino', players: 4, seat: 0 }));
    await h.page.waitForTimeout(300);
    h.is(await h.page.locator('.lu[role="status"]').textContent(), /( a | ont )[^]*(gagn|perd|galit)/i, 'read aloud');
    h.is(await h.page.evaluate(() => document.activeElement.tagName), 'H1', 'focus on the title');
  }),
]);
// Those that measure or compare durations: one by one, once the machine has nothing else to do.
await step('touching the table speeds the computer\u2019s move up', async (h) => {
  const time = async (tap) => {
    await h.open('?position=reprise-subie');
    const t = Date.now();
    if (tap) await h.page.tap('.table', { position: { x: 20, y: 20 } });
    await h.mine();
    return Date.now() - t;
  };
  const slow = await time(false);
  // The shortest of a few tries: a busy machine only ever makes one longer.
  let fast = Infinity;
  for (let i = 0; i < 4 && fast > slow * 0.55; i++) fast = Math.min(fast, await time(true));
  if (fast > slow * 0.55) throw new Error(`${fast} ms instead of ${slow} ms`);
});
await step('four players: every move is the last one written for 1.3 s at least, longer when the game is slow', async (h) => {
  // Three slow moves take more than eight seconds.
  h.page.setDefaultTimeout(15000);
  await h.open('?graine=10&joueurs=4');
  await h.page.click('.principal');
  await h.mine();
  const gaps = async () => {
    await h.page.evaluate(() => {
      window.at = [];
      // The sentence tells a move as its card leaves; the line beside whoever played it stays until my next touch.
      const told = () => document.querySelector('.phrase > p').textContent;
      window.last = told();
      const look = () => {
        if (told() !== window.last) window.at.push(performance.now());
        window.last = told();
        requestAnimationFrame(look);
      };
      look();
    });
    await h.play();
    await h.page.waitForTimeout(600);
    await h.mine();
    // The three others, then « your turn ».
    const at = await h.page.evaluate(() => window.at.splice(0).slice(-4, -1));
    return Math.min(...at.slice(1).map((x, i) => x - at[i]));
  };
  const usual = await gaps();
  h.is(usual >= 1280, true, `${Math.round(usual)} ms`);
  await h.page.click('.menu');
  await h.page.click('text=Lente');
  await h.page.keyboard.press('Escape');
  await h.page.waitForSelector('.voile', { state: 'detached' });
  const slow = await gaps();
  h.is(slow >= 2100, true, `slow: ${Math.round(slow)} ms`);
});
await step('talking during the computer\u2019s move does not slow it down', async (h) => {
  const time = async (talk) => {
    await h.open('?position=reprise-subie');
    const t = Date.now();
    if (talk) {
      await h.page.tap('.parler');
      await h.page.tap('text=Allez, on joue !');
      h.is(await h.page.locator('.bulle.mienne').count(), 1, 'own words');
    }
    await h.mine();
    return Date.now() - t;
  };
  // The shortest of a few tries on each side: a busy machine only ever makes one longer.
  let quiet = Infinity;
  let talking = Infinity;
  for (let i = 0; i < 4 && !(talking <= quiet + 400 && i); i++) {
    quiet = Math.min(quiet, await time(false));
    talking = Math.min(talking, await time(true));
  }
  if (talking > quiet + 400) throw new Error(`${talking} ms instead of ${quiet} ms`);
  h.is(await h.say(), /a pris ton 9/, 'sentence');
});
await browser.close();
close();
process.exit(failed ? 1 : 0);
