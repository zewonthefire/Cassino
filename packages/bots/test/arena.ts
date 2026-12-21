// Quick mirrored-deal arena: node --experimental-strip-types packages/bots/test/arena.ts regular casual 200
import { apply, makeRules, newGame, Rng, score, fullDeck, dealFromDeck } from '../../engine/src/index.ts';
import { botMove, type Level } from '../src/index.ts';

const [a, b, nStr] = process.argv.slice(2) as [Level, Level, string];
const n = Number(nStr ?? 100);
let wins = 0, games = 0;
const t0 = performance.now();
for (let i = 0; i < n; i++) {
  const deck = new Rng(1000 + i).shuffle(fullDeck());
  for (const aSeat of [0, 1]) {
    const s = dealFromDeck(makeRules(), deck.slice());
    const rng = new Rng(i * 2 + aSeat);
    while (!s.done) apply(s, botMove(s.toMove === aSeat ? a : b, s, rng));
    const p = score(s);
    wins += p[aSeat] > p[1 - aSeat] ? 1 : 0;
    games++;
  }
}
const sec = (performance.now() - t0) / 1000;
console.log(`${a} vs ${b}: ${wins}/${games} = ${(100 * wins / games).toFixed(1)}%  (${(games / sec).toFixed(1)} games/s)`);
