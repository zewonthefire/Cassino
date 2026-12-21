// Card ids 0..39 = suit * 10 + (rank - 1). Suits 0..3 = spades, hearts, diamonds, clubs. Ace = 1.
// Same encoding as the self-play lab engine, so moves and states are interchangeable.

export const SUITS = ['♠', '♥', '♦', '♣'] as const;
export const SUIT_LETTERS = ['S', 'H', 'D', 'C'] as const;

export const RANK = new Uint8Array(40);
export const SUIT = new Uint8Array(40);
export const SPADE = new Uint8Array(40);
/** Points a card scores on its own: ace 1, 2♠ 1, 10♦ 2. */
export const POINTS = new Uint8Array(40);

export const TEN_OF_DIAMONDS = 29;
export const TWO_OF_SPADES = 1;

for (let id = 0; id < 40; id++) {
  RANK[id] = (id % 10) + 1;
  SUIT[id] = Math.floor(id / 10);
  SPADE[id] = SUIT[id] === 0 ? 1 : 0;
  POINTS[id] = RANK[id] === 1 ? 1 : 0;
}
POINTS[TEN_OF_DIAMONDS] = 2;
POINTS[TWO_OF_SPADES] = 1;

export function cardId(rank: number, suit: number): number {
  return suit * 10 + rank - 1;
}

export function cardName(id: number): string {
  return `${RANK[id] === 1 ? 'A' : RANK[id]}${SUITS[SUIT[id]]}`;
}

/** Parses "10D", "9h", "9♥", "AS". */
export function parseCard(text: string): number {
  const m = /^(10|[2-9]|[aA1])\s*([SHDCshdc♠♥♦♣])$/.exec(text.trim());
  if (!m) throw new Error(`bad card: ${text}`);
  const rank = /^[aA1]$/.test(m[1]) ? 1 : Number(m[1]);
  const s = m[2];
  const suit = '♠♥♦♣'.includes(s) ? '♠♥♦♣'.indexOf(s) : 'SHDC'.indexOf(s.toUpperCase());
  return cardId(rank, suit);
}

/** How much a card matters at the end: used to order equal ranks on a pile and by simple bots. */
export function cardWorth(id: number): number {
  return 0.1 + SPADE[id] * 0.33 + POINTS[id];
}

export function fullDeck(): number[] {
  return Array.from({ length: 40 }, (_, i) => i);
}
