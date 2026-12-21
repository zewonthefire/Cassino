// Card encoding: id = suit * 10 + (rank - 1), suits 0..3 = spades, hearts, diamonds, clubs.
// Ace = 1, ..., 10 = 10.

export const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'];
export const SUIT_LETTERS = ['S', 'H', 'D', 'C'];

export const SPADES = 0;
export const DIAMONDS = 2;
export const TEN_OF_DIAMONDS = DIAMONDS * 10 + 9; // 29
export const TWO_OF_SPADES = SPADES * 10 + 1; // 1

/** Rank 1..10. */
export const RANK = new Uint8Array(40);
/** Suit 0..3. */
export const SUIT = new Uint8Array(40);
/** 1 for spades. */
export const SPADE = new Uint8Array(40);
/** Scoring points carried by the card: 10♦ = 2, 2♠ = 1, each ace = 1. */
export const POINTS = new Uint8Array(40);
/** How much a card should be hidden in a pile (higher = keep deeper). */
export const HIDE = new Uint8Array(40);
/**
 * Equivalence class: cards with the same class are interchangeable for the game.
 * Plain cards: rank (1..10); spades: 10 + rank (11..20); 10♦: 21.
 */
export const CLASS = new Uint8Array(40);

for (let id = 0; id < 40; id++) {
  const suit = Math.floor(id / 10);
  const rank = (id % 10) + 1;
  RANK[id] = rank;
  SUIT[id] = suit;
  SPADE[id] = suit === SPADES ? 1 : 0;
  let pts = 0;
  if (rank === 1) pts += 1;
  if (id === TEN_OF_DIAMONDS) pts += 2;
  if (id === TWO_OF_SPADES) pts += 1;
  POINTS[id] = pts;
  HIDE[id] = pts * 2 + SPADE[id];
  CLASS[id] = id === TEN_OF_DIAMONDS ? 21 : SPADE[id] ? 10 + rank : rank;
}

export function cardId(rank: number, suit: number): number {
  return suit * 10 + rank - 1;
}

const RANK_NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

export function cardName(id: number): string {
  return RANK_NAMES[RANK[id]] + SUIT_SYMBOLS[SUIT[id]];
}

export function cardsName(ids: readonly number[]): string {
  return ids.length ? ids.map(cardName).join(' ') : '—';
}

/** Parse "AS", "10D", "7h", "9♥" into a card id. */
export function parseCard(text: string): number {
  const t = text.trim().toUpperCase();
  const m = /^(A|10|[2-9])([SHDC♠♥♦♣])$/.exec(t);
  if (!m) throw new Error(`Carte invalide : ${text}`);
  const rank = m[1] === 'A' ? 1 : Number(m[1]);
  let suit = SUIT_LETTERS.indexOf(m[2]);
  if (suit < 0) suit = SUIT_SYMBOLS.indexOf(m[2]);
  return cardId(rank, suit);
}

export function parseCards(text: string): number[] {
  return text.split(/[\s,]+/).filter(Boolean).map(parseCard);
}
