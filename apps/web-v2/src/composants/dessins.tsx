// Cards, icons, faces and rich sentences: everything drawn, nothing downloaded.
import type { CSSProperties, ReactNode, Ref } from 'react';
import { POINTS, RANK, SUIT, cardName } from '@kassino/engine';
import { faceSvg, personaOf, type Mood } from '../jeu/personnages.ts';
import { cardAloud, type Texts } from '../textes.ts';

export const SUITS = [
  'M12 2C9 7 3 10 3 15a4.6 4.6 0 0 0 8 3l-2 4h6l-2-4a4.6 4.6 0 0 0 8-3c0-5-6-8-9-13z',
  'M12 22C7 17 2 13 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 5-5 9-10 14z',
  'M12 1l8.500 11L12 23 3.500 12z',
  'M12 2a5 5 0 0 0-4.600 7A5 5 0 1 0 11 16.500L9 22h6l-2-5.500A5 5 0 1 0 16.600 9 5 5 0 0 0 12 2z',
];
export const SuitIcon = ({ c }: { c: number }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d={SUITS[SUIT[c]]} />
  </svg>
);

const ICONS = {
  back: 'M14 5l-7 7 7 7',
  menu: 'M5 7h14M5 12h14M5 17h14',
  journal: 'M6 4h12v16H6zM9 9h6M9 13h6',
  hint: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z',
  cross: 'M6 6l12 12M18 6L6 18',
  tick: 'M5 13l4.5 4.5L19 7',
  rules: 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM9 9h6M9 13h6',
  language: 'M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18zM12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  help: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  phone: 'M8 3h8v18H8zM11 18h2',
};
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

export const rankText = (c: number) => (RANK[c] === 1 ? 'A' : String(RANK[c]));
const isRed = (c: number) => SUIT[c] === 1 || SUIT[c] === 2;
const cardClass = (c: number) => `${isRed(c) ? ' rouge' : ''}${POINTS[c] ? ' pts' : ''}`;

/** A small card inside a sentence. */
export const Chip = ({ c, t }: { c: number; t: Texts }) => (
  <span className={`pastille${cardClass(c)}`} role="img" aria-label={cardAloud(c, t)}>
    {rankText(c)}
    <SuitIcon c={c} />
  </span>
);

/** A sentence whose card names (9♦) are drawn, and whose punctuation never starts a line. */
export function Rich({ text, t }: { text: string; t: Texts }): ReactNode {
  const clean = text.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/ \+ /g, '\u00a0+ ');
  return clean.split(/((?:A|10|[2-9])[♠♥♦♣][.,;:!?]*)/).map((part, i) => {
    const m = /^(A|10|[2-9])([♠♥♦♣])([.,;:!?]*)$/.exec(part);
    if (!m) return part;
    const c = '♠♥♦♣'.indexOf(m[2]) * 10 + (m[1] === 'A' ? 1 : Number(m[1])) - 1;
    return (
      <span className="insec" key={i}>
        <Chip c={c} t={t} />
        {m[3]}
      </span>
    );
  });
}

/** The face of a card: rank and suit in a band at the top, so that a covered card still reads. */
export function CardFace({ c, body = true, tag }: { c: number; body?: boolean; tag?: ReactNode }) {
  const name = c === 29 ? 'Mummy' : c === 1 ? 'Spy two' : null;
  return (
    <>
      <span className="tete">
        {rankText(c)}
        <SuitIcon c={c} />
      </span>
      {body && (
        <span className="corps">
          {name && <span className="nom">{name}</span>}
          <SuitIcon c={c} />
        </span>
      )}
      {/* At the top corner: still read when another card covers this one. */}
      {body && POINTS[c] > 0 && <span className="plus">+{POINTS[c]}</span>}
      {tag}
    </>
  );
}

export const cardClasses = (c: number, more = '') => `carte${cardClass(c)}${more ? ` ${more}` : ''}`;
export const cardLabel = (c: number, t: Texts, state?: string) => cardAloud(c, t) + (state ? `, ${state}` : '');

export const Tick = () => (
  <span className="coche">
    <Icon name="tick" />
  </span>
);

export function Card({ c, t, className, style, body, ref }: { c: number; t: Texts; className?: string; style?: CSSProperties; body?: boolean; ref?: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className={cardClasses(c, className)} style={style} role="img" aria-label={cardAloud(c, t)} title={cardName(c)}>
      <CardFace c={c} body={body} />
    </span>
  );
}

/** `colour`: another skin, for a character who sits twice at the same table. */
export function Face({ level, mood = '', colour, className = '' }: { level: string; mood?: Mood; colour?: string; className?: string }) {
  // A person on this phone: a round token with their initial.
  if (level[0] === '@' && level[1] !== '=')
    return (
      <span className={`visage jeton ${className}`} aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="46" fill={colour} stroke="var(--encre)" strokeWidth="4" />
          <text x="50" y="68" textAnchor="middle" fill="var(--encre)">{level.slice(1)}</text>
        </svg>
      </span>
    );
  const p = personaOf(level.replace('@=', ''));
  // Drawings from personnages.ts, never text from outside.
  return <span className={`visage ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: faceSvg(p.drawing, mood, colour ?? p.colour) }} />;
}
