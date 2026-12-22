import { RANK, parseCards } from '../../../packages/engine/src/cards.ts';
import { makeRules } from '../../../packages/engine/src/engine.ts';
import type { Build, Move, State } from '../../../packages/engine/src/engine.ts';

export interface Setup {
  rules?: string;
  hand: string;
  oppHand?: string;
  loose?: string;
  builds?: { value: number; owner: number; cards: string; sets?: number }[];
  myPile?: string;
  /** Opponent pile, bottom first (last = top). */
  oppPile?: string;
  deal?: number;
}

/** Build a position with seat 0 to move. Unused cards go to the stock (deal 1) or are dropped. */
export function position(o: Setup): State {
  const used = new Set<number>();
  const take = (text: string | undefined): number[] => {
    const cs = text ? parseCards(text) : [];
    for (const c of cs) {
      if (used.has(c)) throw new Error(`carte en double dans le test : ${c}`);
      used.add(c);
    }
    return cs;
  };
  const hand = take(o.hand);
  const loose = take(o.loose);
  const builds: Build[] = (o.builds ?? []).map((b) => ({ value: b.value, owner: b.owner, cards: take(b.cards), sets: b.sets ?? 1 }));
  const piles = [take(o.myPile), take(o.oppPile)];
  let oppHand = take(o.oppHand);
  const rest: number[] = [];
  for (let c = 0; c < 40; c++) if (!used.has(c)) rest.push(c);
  // Opponent builds: give the opponent a card of that value (R16).
  for (const b of builds) {
    if (b.owner === 1 && !oppHand.some((c) => RANK[c] === b.value)) {
      const i = rest.findIndex((c) => RANK[c] === b.value);
      oppHand = [...oppHand, rest[i]];
      rest.splice(i, 1);
    }
  }
  while (oppHand.length < hand.length) oppHand.push(rest.pop() as number);
  return {
    rules: makeRules(o.rules ?? 'khasino'),
    hands: [hand, oppHand],
    stock: o.deal === 2 ? [] : rest,
    loose,
    builds,
    piles,
    deal: o.deal ?? 1,
    toMove: 0,
    lastCapturer: -1,
    done: false,
    ply: 0,
  };
}

export function ids(text: string): number[] {
  return parseCards(text).sort((a, b) => a - b);
}

export function sorted(a: number[]): number[] {
  return a.slice().sort((x, y) => x - y);
}

export function byCard(moves: Move[], card: string): Move[] {
  const c = parseCards(card)[0];
  return moves.filter((m) => m.card === c);
}
