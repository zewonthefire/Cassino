import { makeRules, parseCard, type Build, type Move, type State } from '../src/index.ts';

const cards = (text: string) => (text.trim() ? text.trim().split(/\s+/).map(parseCard) : []);

export interface Setup {
  me?: string;
  opp?: string;
  loose?: string;
  /** e.g. [{ value: 9, owner: 1, cards: '5S 4H', sets: 1 }] */
  builds?: { value: number; owner: number; cards: string; sets?: number }[];
  /** Pile of seat 0 and seat 1, bottom first. */
  piles?: [string, string];
  deal?: 1 | 2;
  rules?: string;
  stock?: string;
}

/** A position with seat 0 to move. */
export function position(p: Setup): State {
  const builds: Build[] = (p.builds ?? []).map((b) => ({ value: b.value, owner: b.owner, cards: cards(b.cards), sets: b.sets ?? 1 }));
  return {
    rules: makeRules(p.rules ?? 'khasino'),
    hands: [cards(p.me ?? ''), cards(p.opp ?? '2C')],
    stock: cards(p.stock ?? ''),
    loose: cards(p.loose ?? ''),
    builds,
    piles: [cards(p.piles?.[0] ?? ''), cards(p.piles?.[1] ?? '')],
    deal: p.deal ?? 2,
    toMove: 0,
    lastCapturer: -1,
    done: false,
    ply: 0,
  };
}

export const c = parseCard;

export function sameCards(a: number[], b: string): boolean {
  const x = a.slice().sort((p, q) => p - q).join();
  const y = cards(b).sort((p, q) => p - q).join();
  return x === y;
}

export function ofCard(moves: Move[], card: string): Move[] {
  const id = parseCard(card);
  return moves.filter((m) => m.card === id);
}
