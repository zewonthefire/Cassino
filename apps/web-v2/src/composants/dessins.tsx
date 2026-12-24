// Cards, icons, faces and rich sentences, on the drawings of the look in use (src/styles). A drawing is a string of our
// own SVG: `Dessin` puts it on the page. Text from outside, such as a name, never goes into one.
import { memo, useMemo, type CSSProperties, type ReactNode, type Ref } from 'react';
import { RANK, SUIT } from '@kassino/engine';
import { personaOf, type Mood } from '../jeu/personnages.ts';
import { useStyle } from '../styles/charger.ts';
import { CH, CW, classe, lire, type Camp, type Carte as Nom, type Cle, type Humeur, type NomIcone } from '../styles/contrat.ts';
import { cardAloud, type Texts } from '../textes.ts';

/** Without `className`, the drawing takes no box of its own. */
export const Dessin = memo(function Dessin({ html, className, style }: { html: string; className?: string; style?: CSSProperties }) {
  return <span className={className ?? 'dessin'} style={style} dangerouslySetInnerHTML={{ __html: html }} />;
});

export const rankText = (c: number) => (RANK[c] === 1 ? 'A' : String(RANK[c]));
/** A card as the drawings know it: "10♦". */
export const nomDe = (c: number): Nom => `${rankText(c)}${'♠♥♦♣'[SUIT[c]]}`;
export const cardLabel = (c: number, t: Texts, state?: string) => cardAloud(c, t) + (state ? `, ${state}` : '');

const PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8v18H8zM11 18h2"/></svg>';
export function Icon({ name }: { name: NomIcone | 'phone' }) {
  const { icone } = useStyle();
  return <Dessin html={name === 'phone' ? PHONE : icone(name)} />;
}
export const Tick = () => <Dessin html={useStyle().COCHE} />;

/** A small card inside a sentence. `from`: stolen, ringed with the colour of whoever had it. */
export function Chip({ c, t, from }: { c: number; t: Texts; from?: Cle }) {
  const { v, e } = lire(nomDe(c));
  return (
    <span className={`puce ${classe(nomDe(c))}${from ? ` cerclee de-${from}` : ''}`} role="img" aria-label={cardAloud(c, t)}>
      {v}
      <Dessin html={useStyle().enseigne(e)} />
    </span>
  );
}

/** A sentence whose card names (9♦) are drawn, and whose punctuation never starts a line. */
export function Rich({ text, t }: { text: string; t: Texts }): ReactNode {
  const clean = text.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/ \+ /g, '\u00a0+ ');
  return clean.split(/((?:A|10|[2-9])[♠♥♦♣][.,;:!?]*)/).map((part, i) => {
    const m = /^(A|10|[2-9])([♠♥♦♣])([.,;:!?]*)$/.exec(part);
    if (!m) return part;
    const c = '♠♥♦♣'.indexOf(m[2]) * 10 + (m[1] === 'A' ? 1 : Number(m[1])) - 1;
    return (
      <span className="colle" key={i}>
        <Chip c={c} t={t} />
        {m[3]}
      </span>
    );
  });
}

export interface Etats {
  /** It can take, or be taken, now. */
  languette?: boolean;
  possible?: boolean;
  chosen?: boolean;
  /** In the half-light: it does not go with the card chosen, or it is not your turn. */
  dim?: boolean;
}
/** What a card can say of itself, over its face. The three marks are always there and only fade. */
export const Marques = ({ possible, chosen }: Etats) => (
  <>
    <span className={`cible${possible ? ' active' : ''}`} />
    <span className={`choix${chosen ? ' active' : ''}`}>
      <i>
        <Tick />
      </i>
    </span>
  </>
);

/** The inside of a card that can be touched. `h`: its height in a low hand; `menue`: small, with a larger rank. */
export const Pose = memo(function Pose({ c, h = CH, menue, languette, possible, chosen, dim, lift = 0 }: Etats & { c: number; h?: number; menue?: boolean; lift?: number }) {
  const { recto } = useStyle();
  const n = nomDe(c);
  return (
    <span className="pose" style={lift ? { transform: `translateY(${-lift}px)` } : undefined}>
      <span className={`languette${languette ? ' active' : ''}`} />
      <Dessin className="flip" html={recto(n, h, undefined, menue ? 'menue' : '')} />
      <Dessin className={`nuit${dim ? ' active' : ''}`} html={recto(n, h, undefined, menue ? 'eteinte menue' : 'eteinte')} />
      <Marques possible={possible} chosen={chosen} />
    </span>
  );
});

/** A card nobody touches. `s`: how much it is reduced, the box takes that place. */
export function Card({ c, t, s = 0.62, h = CH, className = '', ref }: { c: number; t: Texts; s?: number; h?: number; className?: string; ref?: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className={`en-carte ${className}`} style={{ width: CW * s, height: h * s }} role="img" aria-label={cardAloud(c, t)}>
      <Dessin className="carte" style={{ height: h, transform: `scale(${s})` }} html={useStyle().recto(nomDe(c), h)} />
    </span>
  );
}

/** A small card in a sheet: its corner alone, large. `played`: the one that took the others. */
export function Thumb({ c, t, played }: { c: number; t: Texts; played?: boolean }) {
  return (
    <span className={`vignette${played ? ' joueuse' : ''}`} role="img" aria-label={cardAloud(c, t)}>
      <Dessin className="carte" html={useStyle().recto(nomDe(c), CH, false)} />
    </span>
  );
}

/** Their face says "upset" for a surprise too: the drawings have four moods. */
export const HUMEURS: Record<Mood, Humeur> = { '': '', oh: 'aie', aie: 'aie', content: 'content' };
export const cleOf = (level: string): Cle => personaOf(level).drawing;

/** A person of this phone with no face: their initial on a token. React writes the letter, not a drawing. */
export const Initiale = ({ cle, children }: { cle: Cle; children: string }) => (
  <svg className={`de-${cle}`} viewBox="0 0 120 112" aria-hidden="true">
    <circle cx="60" cy="50" r="40" fill="var(--c)" stroke="var(--cb)" strokeWidth="5" />
    <text x="60" y="66" textAnchor="middle" fontSize="46" fontWeight="800" fill="var(--encre)">{children}</text>
  </svg>
);

/** A bust, in the pages around the game. */
export function Face({ cle, initiale, mood = '', className = '' }: { cle: Cle; initiale?: string; mood?: Mood; className?: string }) {
  const { perso } = useStyle();
  const html = useMemo(() => perso(cle, HUMEURS[mood]), [perso, cle, mood]);
  return (
    <span className={`visage de-${cle} ${className}`} aria-hidden="true">
      {initiale ? <Initiale cle={cle}>{initiale}</Initiale> : <Dessin html={html} />}
    </span>
  );
}

/** Whose: a small round picture, or the word for you. */
export const Medal = ({ cle, initiale, t }: { cle: Cle; initiale?: string; t: Texts }) => {
  const { medaille } = useStyle();
  if (!initiale) return <Dessin html={medaille(cle, '', t.seats.moi)} />;
  return (
    <span className={`medaille de-${cle}`}>
      <Initiale cle={cle}>{initiale}</Initiale>
    </span>
  );
};

/** A build no bigger than a word. */
export const Mini = ({ cle, camp, value }: { cle: Cle; camp: Camp; value: number }) => <Dessin html={useStyle().mini(cle, camp, value)} />;
