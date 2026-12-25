// The contract between the game and its looks. A look ("style") brings colours, materials and drawings, always under
// the same names; it never decides where things lie (jeu/plan.ts) nor what they mean. See ../../STYLES.md.
// Drawings are strings of our own SVG and HTML. No text from outside, such as a person's name, ever goes into them:
// words are written by the components.
import type { Geometrie } from '../jeu/plan.ts';
import type { TableLook } from '../jeu/tables.ts';

/** The size cards are drawn at; everywhere else they are reduced by `scale`. */
export const CW = 84;
export const CH = 118;

export type StyleNom = 'lampe' | 'dimanche' | 'papier';
export const STYLES: readonly StyleNom[] = ['lampe', 'dimanche', 'papier'];
export const styleConnu = (x: unknown): StyleNom => ((STYLES as readonly unknown[]).includes(x) ? (x as StyleNom) : 'lampe');

export type Enseigne = '♠' | '♥' | '♦' | '♣';
/** '10♦', 'A♠': a card as the drawings know it. */
export type Carte = string;
/** Smooth edges for our side, scalloped for theirs: read without the colours. */
export type Camp = 'nous' | 'eux';
/** At rest, eyes on the cards, pleased, upset. */
export type Humeur = '' | 'joue' | 'content' | 'aie';
/** 'moi', or a character: 'virgule', 'virgule-bis' (the same one sitting twice), 'virgule-ter'. Also the class `de-…` that gives --c and --cb. */
export type Cle = string;
/** Icons of the sheets and of the partner's orders. */
export type NomIcone = 'menu' | 'retour' | 'croix' | 'regles' | 'journal' | 'indice' | 'prends' | 'laisse' | 'protege' | 'aide' | 'langue' | 'suite' | 'compteur' | 'son' | 'quitter';

export interface Boite {
  w: number;
  h: number;
}
export interface Bati {
  perso: Cle;
  camp: Camp;
  valeur: number;
  cartes: Carte[];
  /** Its value is fixed; it can still be taken. */
  bloquee: boolean;
}

/** What each folder exports as its default. */
export interface Style {
  nom: StyleNom;
  /** One per font file, as asked of `document.fonts.load`: the look is shown once they are there. */
  polices: string[];

  // carte.ts
  /** A face. `h`: its height when it is cut at the bottom; `motif`: the big suit; `sansPoints`: without its stars. */
  recto(c: Carte, h?: number, motif?: boolean, cl?: string, sansPoints?: boolean): string;
  verso(h?: number): string;
  enseigne(e: Enseigne, cl?: string): string;
  /** One star per point. */
  etoiles(points: number, cl?: string): string;

  // bustes.ts, in a 120 x 112 frame
  perso(cle: Cle, humeur: Humeur): string;
  /** The hand and its cards, apart from the bust: `n` cards seen from the back, five at most, or the hand alone. */
  poing(cle: Cle, n?: number): string;
  /** Where they look, so that everybody faces the table, and where their hand is. */
  buste(cle: Cle): { regard: 'face' | 'gauche' | 'droite'; poing: readonly [number, number, ...unknown[]] };
  /** Every face once, hidden, under the ids `vis-…`: medallions reuse them. */
  visages(): string;

  // construction.ts
  /** `serre`: a low row. `toi`: the word on your own. `places`: where its cards lie, for the flights. */
  construction(b: Bati, z: Boite, serre: boolean, toi: string): { html: string; places: { c: Carte; x: number; y: number; s: number }[] };
  medaille(cle: Cle, cl: string, toi: string): string;
  /** A build no bigger than a word, to tell a move. */
  mini(cle: Cle, camp: Camp, valeur: number): string;
  PAQUET: string;

  // etuis.ts
  etuiDos(t: Boite, camp: Camp): string;
  etuiDevant(t: Boite & { devant: number }, camp: Camp): string;
  /** The token behind a score, 38 x 38. */
  jeton(camp: Camp): string;

  // icones.ts
  icone(nom: NomIcone): string;
  COCHE: string;
  BULLE: string;
  /** The bubble that shows the order given to the partner. */
  bulleAvec(consigne: 'prends' | 'laisse' | 'protege'): string;

  // table.ts
  /** The room and the table; the play area, its rim always there. */
  decor(g: Geometrie, table: TableLook): string;
  plateau(g: Geometrie, table: TableLook): string;
  /** The lamp that gives the hint. */
  LAMPE: string;
  /** What fills the table, as a `<pattern id="motif-table">` starting at x, y: for the small table of the pages. */
  motif(table: TableLook, x: number, y: number): string;
  /** A small table to choose from: its colours come from `data-table` on the element. */
  vignetteTable(nom: TableLook): string;
}

// ---------------------------------------------------------------- shared by the three looks

export const lire = (c: Carte) => ({ v: c.slice(0, -1), e: c.slice(-1) as Enseigne });
export const pointsDe = (c: Carte) => (c === '10♦' ? 2 : c[0] === 'A' || c === '2♠' ? 1 : 0);
/** How much each card of a fan of `n` leans, `pas` degrees from one to the next. */
export const eventail = (n: number, pas: number): number[] => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pas);
export const classe = (c: Carte) => ('♥♦'.includes(lire(c).e) ? 'rouge' : 'noire');
