// Game statistics over many self-play games (./kassino stats).

import { RANK } from '../../../packages/engine/src/cards.ts';
import { legalMoves, ownBuild } from '../../../packages/engine/src/engine.ts';
import type { Rules } from '../../../packages/engine/src/engine.ts';
import type { Bot } from '../../../packages/bots/src/bots.ts';
import { playGame } from './match.ts';

export interface Stats {
  games: number;
  firstWins: number;
  secondWins: number;
  draws: number;
  /** "winner-loser" (or "a-a" for draws) -> count */
  scores: Record<string, number>;
  decisive: number;
  winnerMostCards: number;
  winnerMostSpades: number;
  winnerTenDiamonds: number;
  winnerTwoSpades: number;
  winnerAces: number;
  loserAces: number;
  /** Points by category, summed over both players: cards, spades, 10♦, 2♠, aces. */
  ptsCards: number;
  ptsSpades: number;
  ptsTenD: number;
  ptsTwoS: number;
  ptsAces: number;
  /** Same, for the winner only. */
  wPtsCards: number;
  wPtsSpades: number;
  wPtsTenD: number;
  wPtsTwoS: number;
  wPtsAces: number;
  buildsCreated: number;
  augments: number;
  takeovers: number;
  takeoversWithSteal: number;
  takeoversWithTable: number;
  capturesWithSteal: number;
  capturesStealNoBase: number;
  buildsCapturedByOpp: number;
  buildsCollectedByOwner: number;
  steals: number;
  tableSetMoves: number;
  plies: number;
  turns: number;
  legalSum: number;
  legalMax: number;
  lastCapturerWins: number;
  captures: number;
  discards: number;
}

export function emptyStats(): Stats {
  return {
    games: 0, firstWins: 0, secondWins: 0, draws: 0, scores: {}, decisive: 0,
    winnerMostCards: 0, winnerMostSpades: 0, winnerTenDiamonds: 0, winnerTwoSpades: 0, winnerAces: 0, loserAces: 0,
    ptsCards: 0, ptsSpades: 0, ptsTenD: 0, ptsTwoS: 0, ptsAces: 0,
    wPtsCards: 0, wPtsSpades: 0, wPtsTenD: 0, wPtsTwoS: 0, wPtsAces: 0,
    buildsCreated: 0, augments: 0, takeovers: 0, takeoversWithSteal: 0, takeoversWithTable: 0, capturesWithSteal: 0, capturesStealNoBase: 0, buildsCapturedByOpp: 0, buildsCollectedByOwner: 0,
    steals: 0, tableSetMoves: 0, plies: 0, turns: 0, legalSum: 0, legalMax: 0, lastCapturerWins: 0,
    captures: 0, discards: 0,
  };
}

export function addStats(t: Stats, r: Stats): void {
  for (const k of Object.keys(t) as (keyof Stats)[]) {
    if (k === 'scores') {
      for (const [s, n] of Object.entries(r.scores)) t.scores[s] = (t.scores[s] ?? 0) + n;
    } else if (k === 'legalMax') t.legalMax = Math.max(t.legalMax, r.legalMax);
    else (t[k] as number) += r[k] as number;
  }
}

/** Play one game (bots[0] moves first) and add its statistics. */
export function statsGame(rules: Rules, deckSeed: number, bots: Bot[], botSeed: number, st: Stats): void {
  let lastCapturer = -1;
  const res = playGame(rules, deckSeed, bots, botSeed, (s, m, seat) => {
    const n = legalMoves(s).length;
    st.turns++;
    st.legalSum += n;
    if (n > st.legalMax) st.legalMax = n;
    st.steals += m.steals.length + m.preSteals.length;
    if (m.pre.length || m.preSteals.length) {
      st.tableSetMoves++;
      if (!ownBuild(s, seat)) st.buildsCreated++;
    }
    if (m.type === 'build') {
      if (ownBuild(s, seat) || m.pre.length) st.augments++;
      else st.buildsCreated++;
    } else if (m.type === 'takeover') {
      st.takeovers++;
      if (m.steals.length) st.takeoversWithSteal++;
      if (m.take.length) st.takeoversWithTable++;
    }
    else if (m.type === 'discard') st.discards++;
    else if (m.type === 'capture') {
      st.captures++;
      lastCapturer = seat;
      if (m.steals.length) {
        st.capturesWithSteal++;
        const hasBase = s.builds.some((b) => b.value === m.value) || s.loose.some((c) => RANK[c] === m.value);
        if (!hasBase) st.capturesStealNoBase++;
      }
      for (const b of s.builds) {
        if (b.value !== m.value || RANK[m.card] !== b.value) continue;
        if (b.owner === seat) st.buildsCollectedByOwner++;
        else st.buildsCapturedByOpp++;
      }
    }
  });
  const d = res.detail;
  const p = d.points;
  st.games++;
  st.plies += res.plies;
  const cardPts = (i: number): number => (d.cards[i] > d.cards[1 - i] ? 2 : d.cards[i] === d.cards[1 - i] ? 1 : 0);
  const spadePts = (i: number): number =>
    rules.spadesFivePlus ? (d.spades[i] >= 5 ? 1 : 0) : d.spades[i] > d.spades[1 - i] ? 2 : d.spades[i] === d.spades[1 - i] ? 1 : 0;
  for (let i = 0; i < 2; i++) {
    st.ptsCards += cardPts(i);
    st.ptsSpades += spadePts(i);
    st.ptsAces += d.aces[i];
  }
  if (d.tenDiamonds >= 0) st.ptsTenD += 2;
  if (d.twoSpades >= 0) st.ptsTwoS += 1;
  if (p[0] === p[1]) {
    st.draws++;
    st.scores[`${p[0]}-${p[1]}`] = (st.scores[`${p[0]}-${p[1]}`] ?? 0) + 1;
    return;
  }
  const w = p[0] > p[1] ? 0 : 1;
  const l = 1 - w;
  if (w === 0) st.firstWins++;
  else st.secondWins++;
  st.decisive++;
  st.scores[`${p[w]}-${p[l]}`] = (st.scores[`${p[w]}-${p[l]}`] ?? 0) + 1;
  if (d.cards[w] > d.cards[l]) st.winnerMostCards++;
  if (d.spades[w] > d.spades[l]) st.winnerMostSpades++;
  if (d.tenDiamonds === w) st.winnerTenDiamonds++;
  if (d.twoSpades === w) st.winnerTwoSpades++;
  st.winnerAces += d.aces[w];
  st.loserAces += d.aces[l];
  st.wPtsCards += cardPts(w);
  st.wPtsSpades += spadePts(w);
  st.wPtsTenD += d.tenDiamonds === w ? 2 : 0;
  st.wPtsTwoS += d.twoSpades === w ? 1 : 0;
  st.wPtsAces += d.aces[w];
  if (lastCapturer === w) st.lastCapturerWins++;
}

function pc(n: number, d: number): string {
  return d ? `${((100 * n) / d).toFixed(1)} %` : '—';
}

function avg(n: number, d: number, k = 2): string {
  return d ? (n / d).toFixed(k) : '—';
}

export function printStats(title: string, st: Stats): void {
  const g = st.games;
  const dec = st.decisive;
  console.log(`\n=== ${title} — ${g} parties ===`);
  console.log(`Victoires du 1er joueur : ${pc(st.firstWins, g)}   du 2e : ${pc(st.secondWins, g)}   nuls : ${pc(st.draws, g)}`);
  const top = Object.entries(st.scores).sort((a, b) => b[1] - a[1]);
  console.log(`Scores (gagnant-perdant) : ${top.map(([s, n]) => `${s} ${pc(n, g)}`).join(', ')}`);
  console.log('Le gagnant avait (parties décisives) :');
  console.log(`  le plus de cartes ${pc(st.winnerMostCards, dec)}, le plus de piques ${pc(st.winnerMostSpades, dec)}, le 10♦ ${pc(st.winnerTenDiamonds, dec)}, le 2♠ ${pc(st.winnerTwoSpades, dec)}`);
  console.log(`  as en moyenne : gagnant ${avg(st.winnerAces, dec)}, perdant ${avg(st.loserAces, dec)}`);
  console.log(`Répartition moyenne des 11 points (les deux joueurs) : cartes ${avg(st.ptsCards, g)}, piques ${avg(st.ptsSpades, g)}, 10♦ ${avg(st.ptsTenD, g)}, 2♠ ${avg(st.ptsTwoS, g)}, as ${avg(st.ptsAces, g)}`);
  console.log(`Points moyens du gagnant : cartes ${avg(st.wPtsCards, dec)}, piques ${avg(st.wPtsSpades, dec)}, 10♦ ${avg(st.wPtsTenD, dec)}, 2♠ ${avg(st.wPtsTwoS, dec)}, as ${avg(st.wPtsAces, dec)}`);
  console.log(`Par partie : constructions créées ${avg(st.buildsCreated, g)}, augmentations ${avg(st.augments, g)}, reprises ${avg(st.takeovers, g)}, vols ${avg(st.steals, g)}, rangements préalables ${avg(st.tableSetMoves, g)}`);
  console.log(`  dont reprises avec une carte volée ${avg(st.takeoversWithSteal, g, 3)}, avec des cartes du tapis ${avg(st.takeoversWithTable, g, 3)}`);
  console.log(`  prises avec vol ${avg(st.capturesWithSteal, g, 3)}, dont sans base sur la table ${avg(st.capturesStealNoBase, g, 3)}`);
  console.log(`  constructions ramassées par l'adversaire ${avg(st.buildsCapturedByOpp, g)}, ramassées par leur propriétaire ${avg(st.buildsCollectedByOwner, g)}`);
  console.log(`  prises ${avg(st.captures, g)}, défausses ${avg(st.discards, g)}, coups ${avg(st.plies, g, 1)}`);
  console.log(`Coups légaux par tour : moyenne ${avg(st.legalSum, st.turns, 1)}, maximum ${st.legalMax}`);
  console.log(`Le dernier à ramasser gagne : ${pc(st.lastCapturerWins, dec)} des parties décisives`);
}
