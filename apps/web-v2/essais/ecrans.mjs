// The pages and the sheets around the game, each brought up in a browser page: read by pages.mjs and contrastes.mjs.
import { Rng, legalMovesExhaustive } from '../../../packages/engine/src/index.ts';
import { newGame, playOn, resultOf } from '../src/jeu/partie.ts';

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

export const PAGES = {
  'accueil, première fois': { wait: '.accueil' },
  'accueil à 2': { settings: { level: 'regular' }, kept: played },
  'accueil à 2, maître': { settings: { level: 'master' }, kept: played, stop: /reseau|\.bin|\.json$/ },
  'accueil à 3': { settings: { players: 3, others }, kept: played },
  'accueil à 4': { settings: { players: 4, others }, kept: played, act: (page) => page.click('.convive.gauche') },
  'accueil à deux ici': { settings: { here: true, people: ['Ana', 'Ana'], heads: ['sharp', ''] }, act: (page) => page.click('footer .principal') },
  'reprise à 2': { settings: { level: 'regular' }, kept: { ...played, ...((x) => ({ [key(x)]: x }))(started({ level: same, players: 2 }, 9)) } },
  'reprise à 2, effacer ?': { settings: { level: 'master' }, kept: { ...played, ...((x) => ({ [key(x)]: x }))(started({ level: same, players: 2 }, 9)) }, act: (page) => page.click('footer .secondaire') },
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
  'un joueur': sheet('quatre-joueurs', (page) => page.click('[data-siege="gauche"] .visage')),
  'un joueur à 2': sheet('vols-en-chaine', (page) => page.click('[data-siege="face"] .visage')),
};

/** Brings one of them up, as a phone or a computer that has kept what `kept` says. `before`: once the page is there, before anything opens. */
export async function bring(page, base, x, settings, before) {
  // From a file of the same site: the app of the page before would still write its own settings over these.
  await page.goto(`${base}reseaux.json`);
  await page.evaluate(([kept, all]) => {
    localStorage.clear();
    for (const [name, value] of Object.entries(kept)) localStorage.setItem(name, JSON.stringify(value));
    localStorage.setItem('cassino40.v2.reglages', JSON.stringify(all));
  }, [x.kept ?? {}, { ...settings, ...x.settings }]);
  if (x.stop) await page.route(x.stop, (r) => r.abort());
  await page.goto(base + (x.url ?? ''));
  await page.waitForSelector(x.wait ?? '.accueil');
  await page.evaluate(() => document.fonts.ready);
  if (settings.style) await page.waitForFunction((style) => document.documentElement.dataset.style === style, settings.style);
  await before?.();
  await x.act?.(page);
  if (x.sheet) await page.waitForSelector('.feuille');
  await page.waitForTimeout(x.sheet ? 260 : 60);
  if (x.stop) await page.unroute(x.stop);
}
