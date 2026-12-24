// The top of the screen: whoever plays with the person, their piles, what they say. One opponent has the whole
// width; with three or four players everybody keeps their side, and the table loses nothing.
import { useState, type ReactNode } from 'react';
import { POINTS, SPADE, teamOf, type State } from '@kassino/engine';
import type { Order } from '@kassino/bots';
import type { Guest, Table } from '../jeu/convives.ts';
import type { Mood } from '../jeu/personnages.ts';
import { personaOf } from '../jeu/personnages.ts';
import type { Texts } from '../textes.ts';
import type { ItemState } from './Table.tsx';
import { CardFace, Chip, Face, Icon, Rich, Tick, cardClasses, cardLabel } from './dessins.tsx';

/** A pile as it stands on screen: some cards may already be on their way. */
export interface PileView {
  top: number | undefined;
  /** Cards of the turn being composed, stolen from this pile, the first one first. */
  stolen: number[];
}

interface PileProps {
  seat: number;
  view: PileView;
  name: string;
  state: ItemState;
  /** Holds the last capture. */
  last: boolean;
  gain: { n: number; id: number } | null;
  onItem: (key: string) => void;
  t: Texts;
}

/** Somebody else's pile: only its top card shows, and it can be touched. */
function Pile({ seat, view: { top, stolen }, name, state, last, gain, onItem, t }: PileProps) {
  return (
    <div className="tas" data-tas={seat}>
      {top !== undefined ? (
        <button type="button" className={cardClasses(top, `dessus${state === 'possible' ? ' cible' : ''}`)} data-item={`P:${top}`} data-rove="tas" onClick={() => onItem(`P:${top}`)} aria-label={`${t.theirPile(name)} : ${cardLabel(top, t, state === 'possible' ? t.state.possible : undefined)}`}>
          <CardFace c={top} body={false} />
          {last && <span className="derniere" data-ajuste>{t.lastTakerShort}</span>}
        </button>
      ) : (
        <span className="vide" role="img" aria-label={`${t.theirPile(name)} : ${t.emptyPile}`} />
      )}
      {gain && <Gain key={gain.id} n={gain.n} t={t} />}
      {stolen.length > 0 && (
        <span className="volees" style={{ '--n': stolen.length } as React.CSSProperties}>
          {stolen.map((c, i) => (
            <button type="button" key={c} style={{ '--i': i } as React.CSSProperties} className={cardClasses(c, 'dedans')} data-item={`P:${c}`} data-rove="tas" onClick={() => onItem(`P:${c}`)} aria-label={cardLabel(c, t, t.state.inTurn)}>
              <CardFace c={c} body={false} />
              <span className="vole">{t.stolenTag('').trim()}</span>
              <Tick />
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

/** What a pile just won, in words: "+1" on a card is a point. Gone once read, the label under it comes back. */
export function Gain({ n, t }: { n: number; t: Texts }) {
  const [on, setOn] = useState(true);
  return on ? (
    <span className="gain" aria-hidden="true" onAnimationEnd={() => setOn(false)}>
      +{t.cards(n)}
    </span>
  ) : null;
}

/** The cards that score, in a pile: always in sight, for both sides. */
export const Points = ({ cards, t, fixed }: { cards: number[]; t: Texts; /** At the size of the style sheet: closer together past four cards. */ fixed?: boolean }) => (
  <div className={`points${fixed && cards.length > 4 ? ' serre' : ''}`} data-ajuste={fixed ? undefined : true} role="group" aria-label={t.points(cards.reduce((n, c) => n + POINTS[c], 0))}>
    {cards.map((c) => (
      <Chip key={c} c={c} t={t} />
    ))}
  </div>
);

const Spade = () => (
  <svg className="dessin" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2C9 7 3 10 3 15a4.600 4.600 0 0 0 7.800 3.300L9 22h6l-1.800-3.700A4.600 4.600 0 0 0 21 15c0-5-6-8-9-13z" fill="currentColor" />
  </svg>
);
const Cards = () => (
  <svg className="dessin" viewBox="0 0 16 13" aria-hidden="true">
    <rect x="1" y="2" width="8" height="10" rx="1.500" transform="rotate(-9 5 7)" />
    <rect x="6.500" y="1.500" width="8" height="10" rx="1.500" transform="rotate(9 10.500 6.500)" />
  </svg>
);
/** A count of cards or spades: in words; as a figure and its drawing when the phone enlarges text a lot. */
export const Tally = ({ n, of, t }: { n: number; of: 'cards' | 'spades'; t: Texts }) => (
  <>
    <span className="mots">{t[of](n)}</span>
    <span className="court" role="img" aria-label={t[of](n)}>
      {n}
      {of === 'cards' ? <Cards /> : <Spade />}
    </span>
  </>
);

/** Cards, spades and scoring cards of one side: a seat, or both seats of a team. `alone`: this seat's pile only. */
export function sideOf(s: State, seat: number, alone = false): { cards: number; spades: number; scoring: number[]; points: number } {
  const pile = s.piles.flatMap((p, x) => (alone ? x === seat : teamOf(s, x) === teamOf(s, seat)) ? p : []);
  const scoring = pile.filter((c) => POINTS[c] > 0);
  return { cards: pile.length, spades: pile.reduce((n, c) => n + SPADE[c], 0), scoring, points: scoring.reduce((n, c) => n + POINTS[c], 0) };
}

export interface HautProps {
  s: State;
  table: Table;
  t: Texts;
  wide: boolean;
  help: boolean;
  /** It is the person's turn: the hint can be asked. */
  mine: boolean;
  bubble: { seat: number; text: string } | null;
  /** Whose move it is, with several others: their name stands out. */
  acting: number | null;
  /** Four players: what the person asked of their partner, as long as it holds. */
  order: Order | null;
  mood: (seat: number) => Mood;
  pile: (seat: number) => PileView;
  stateOf: (key: string) => ItemState;
  gain: { seat: number; n: number; id: number } | null;
  /** The seat that shows its card: it has one less in hand. */
  showing: number | null;
  /** What the partner lost since the person's last turn, when it cannot be written on the table. */
  marks: ReactNode[];
  onItem: (key: string) => void;
  onHome: () => void;
  onJournal: () => void;
  onMenu: () => void;
  onHint: () => void;
}

export function Haut(p: HautProps) {
  const { s, table, t, wide, help, mine } = p;
  const left = (
    <div className="coin">
      <button type="button" className="ico" onClick={p.onHome} aria-label={t.back}>
        <Icon name="back" />
      </button>
      {!wide && (
        <button type="button" className="ico cahier" onClick={p.onJournal} aria-label={t.journal}>
          <Icon name="journal" />
        </button>
      )}
    </div>
  );
  const menu = (
    <button type="button" className="ico" onClick={p.onMenu} aria-label={t.menu}>
      <Icon name="menu" />
    </button>
  );
  const hint = help && (
    <button type="button" className="ico" onClick={p.onHint} aria-label={t.hint} aria-disabled={!mine}>
      <Icon name="hint" />
    </button>
  );
  const pile = (seat: number, guest: Guest) => {
    const view = p.pile(seat);
    return <Pile seat={seat} view={view} name={guest.name[t.lang]} state={p.stateOf(`P:${view.top}`)} last={s.lastCapturer === seat} gain={p.gain?.seat === seat ? p.gain : null} onItem={p.onItem} t={t} />;
  };
  const pagat = s.rules.preset === 'pagat';
  const inHand = (seat: number) => s.hands[seat].length - (p.showing === seat ? 1 : 0);
  const seatOf = (place: Guest['place']) => table.guests.findIndex((g) => g?.place === place);

  if (table.players === 2) {
    const seat = seatOf('face');
    const g = table.guests[seat]!;
    const theirs = sideOf(s, seat);
    return (
      <header className="haut" style={{ '--coul': g.colour } as React.CSSProperties}>
        {left}
        <div className="lui">
          <div className="portrait">
            <Face level={g.level} colour={g.colour} mood={p.mood(seat)} />
            <b>{g.name[t.lang]}</b>
          </div>
          <div className="infos">
            <p className="niveau" data-ajuste>
              {g.level[0] !== '@' && `${personaOf(g.level).level[t.lang]} · `}
              {t.dealOf(s.deal)}
              {pagat && ' · Pagat'}
            </p>
            <div className="dire">
              {p.bubble && (
                <p className="bulle" data-ajuste>
                  <Rich text={p.bubble.text} t={t} />
                </p>
              )}
            </div>
            <div className="avoir">
              {pile(seat, g)}
              <ul className="comptes">
                <li data-ajuste>{t.inHand(inHand(seat))}</li>
                <li data-ajuste>{t.cards(theirs.cards)}</li>
                <li data-ajuste>{t.spades(theirs.spades)}</li>
              </ul>
              <Points cards={theirs.scoring} t={t} />
            </div>
          </div>
        </div>
        <div className="coin">
          {menu}
          {hint}
        </div>
      </header>
    );
  }

  const bubble = (where: string, colour: string) => (
    <p className={`bulle ${where}`} style={{ '--coul': colour } as React.CSSProperties} data-ajuste>
      <span>
        <Rich text={p.bubble!.text} t={t} />
      </span>
    </p>
  );
  // Mirrored: the face at the edge, then its pile, then its figures. A bubble stands past the pile, over the figures.
  const side = (place: 'gauche' | 'droite') => {
    const seat = seatOf(place);
    const g = table.guests[seat]!;
    // Each scoring card stands under whoever has it: the side's count is in the middle.
    const own = sideOf(s, seat, true);
    return (
      <div className={`cote ${place}${p.acting === seat ? ' joue' : ''}`} style={{ '--coul': g.colour } as React.CSSProperties}>
        <div className="qui">
          <Face level={g.level} colour={g.colour} mood={p.mood(seat)} />
          <p className="mains" role="img" aria-label={t.inHand(inHand(seat))}>
            <Cards />
            <b>{inHand(seat)}</b>
          </p>
        </div>
        {pile(seat, g)}
        <div className="fait">
          <b className="nomme" data-ajuste>{g.name[t.lang]}</b>
          {table.players === 3 && !pagat && <p className="gagne" data-ajuste>{t.points(own.points)}</p>}
          {/* With Pagat, five spades score at this table too. */}
          {table.players === 3 && pagat && (
            <p className="gagne" data-ajuste role="img" aria-label={`${t.points(own.points)}, ${t.spades(own.spades)}`}>
              {t.pointsShort(own.points)} <i>{own.spades}<Spade /></i>
            </p>
          )}
          <Points cards={own.scoring} t={t} fixed />
        </div>
        {p.bubble?.seat === seat && bubble(`de-${place}`, g.colour)}
      </div>
    );
  };
  const friend = table.partner === null ? null : table.guests[table.partner]!;
  const them = friend && sideOf(s, seatOf('gauche'));
  return (
    <header className={`haut ronde a${table.players}`}>
      <div className="rang">
        {left}
        <div className={`centre${friend && p.acting === table.partner ? ' joue' : ''}`}>
          {pagat && !friend && <p className="niveau">Pagat</p>}
          {friend && (
            <>
              <Face level={friend.level} colour={friend.colour} mood={p.mood(table.partner!)} />
              {pile(table.partner!, friend)}
              <ul className="comptes">
                <li data-ajuste><b className="nomme">{friend.name[t.lang]}</b></li>
                {p.marks.length ? (
                  <li className="perte plein" data-ajuste>{p.marks[0]}</li>
                ) : (
                  <>
                    <li data-ajuste>{pagat ? `${t.together} · Pagat` : t.together}</li>
                    <li data-ajuste>{p.order ? <b className="consigne">{t.ordered[p.order]}</b> : t.inHand(inHand(table.partner!))}</li>
                  </>
                )}
              </ul>
            </>
          )}
          {friend && p.bubble?.seat === table.partner && bubble('de-face', 'var(--papier)')}
        </div>
        <div className="coin">
          {hint}
          {menu}
        </div>
      </div>
      <div className="rang bas">
        {side('gauche')}
        {them && (
          <ul className="comptes eux" aria-label={t.them}>
            <li data-ajuste><b>{t.them}</b></li>
            <li className="mots" data-ajuste>{t.points(them.points)}</li>
            <li data-ajuste><Tally n={them.cards} of="cards" t={t} /></li>
            <li data-ajuste><Tally n={them.spades} of="spades" t={t} /></li>
          </ul>
        )}
        {side('droite')}
      </div>
    </header>
  );
}
