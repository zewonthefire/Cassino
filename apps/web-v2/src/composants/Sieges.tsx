// Who sits around the table: each one's face, name, case of what they won, and last move. The person's own case and
// name follow the same rules. Places come from jeu/plan.ts, drawings from the look in use.
import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { placeOf, type Guest, type Place, type Table } from '../jeu/convives.ts';
import type { Mood } from '../jeu/personnages.ts';
import type { Loss } from '../jeu/partie.ts';
import { forme, type Geometrie } from '../jeu/plan.ts';
import { useStyle } from '../styles/charger.ts';
import type { Camp, Cle } from '../styles/contrat.ts';
import type { Piece, Texts } from '../textes.ts';
import { Chip, Dessin, Initiale, Marques, Mini, cardLabel, nomDe } from './dessins.tsx';
import type { ItemState } from './Table.tsx';

/** A pile as it stands on screen: some cards may already be on their way. */
export interface PileView {
  top: number | undefined;
  /** How many cards it holds: what is written on the case. */
  count: number;
  /** Cards of the turn being composed, stolen from this pile, the first one first. */
  stolen: number[];
}
export interface Trace {
  seat: number;
  pieces: Piece[];
}
/** What the last move changed on a case: "+3", "−1" in the colour of whoever lost it. */
export interface Ecart {
  seat: number;
  text: string;
  /** Whose colour. */
  of: number;
  id: string;
}

/** Whose side, for the shape of every edge; whose colours. */
export const campDe = (seats: Table, seat: number): Camp => (seat === seats.me || seat === seats.partner ? 'nous' : 'eux');
export const cleDe = (seats: Table, seat: number): Cle => seats.guests[seat]?.cle ?? 'moi';

const at = (e: { x: number; y: number; s?: number }, more?: CSSProperties): CSSProperties => ({ transform: forme(e), ...more });

export function Pieces({ pieces, seats, t }: { pieces: Piece[]; seats: Table; t: Texts }): ReactNode {
  return pieces.map((p, i) =>
    typeof p === 'string' ? <span key={i}>{p}</span> : 'card' in p ? <Chip key={i} c={p.card} t={t} from={p.from === undefined ? undefined : cleDe(seats, p.from)} /> : <Mini key={i} cle={cleDe(seats, p.seat)} camp={campDe(seats, p.seat)} value={p.build} />,
  );
}

const HUMEUR = { oh: 'aie', aie: 'aie', content: 'content', '': 'content' } as const;
/** The bust: at rest, and the face that answers what just happened, one over the other. */
const Buste = memo(function Buste({ g, guest, mood, dim }: { g: Geometrie; guest: Guest; mood: Mood; dim: 0 | 0.5 | 1 }) {
  const { perso, poing, buste } = useStyle();
  const q = guest.place as Exclude<Place, 'moi'>;
  const [calm, moved, hand] = useMemo(() => [perso(guest.cle, ''), perso(guest.cle, HUMEUR[mood]), poing(guest.cle)], [perso, poing, guest.cle, mood]);
  // Everybody faces the table.
  const mirror = (q === 'gauche' || q === 'droite') && buste(guest.cle).regard === q;
  return (
    <div className={`siege${mood ? ' emu' : ''}`} data-siege={q} style={at(g.bustes[q], { width: g.B, height: g.Bh })} aria-hidden="true">
      <div className="ombre" />
      <div className={`corps${mirror && !guest.initiale ? ' miroir' : ''}`}>
        {guest.initiale ? (
          <Initiale cle={guest.cle}>{guest.initiale}</Initiale>
        ) : (
          <>
            <Dessin className="calme" html={calm} />
            <Dessin className="humeur" html={moved} />
            <Dessin html={hand} />
          </>
        )}
      </div>
      <div className="penombre" style={dim ? { opacity: dim } : undefined} />
    </div>
  );
});

/** A name, and the same one lit when it is their turn. It never leaves the screen, whatever its length. */
function Nom({ g, place, name, lit, on }: { g: Geometrie; place: Place; name: string; /** Lit: what it says then. */ lit: string; on: boolean }) {
  const p = g.noms[place];
  const box = useRef<HTMLDivElement>(null);
  const right = 'droite' in p ? p.droite : null;
  useLayoutEffect(() => {
    const el = box.current!;
    if (right !== null) return;
    const half = (el.lastElementChild as HTMLElement).offsetWidth / 2 + 4;
    el.style.left = `${Math.max(half, Math.min((p as { x: number }).x, g.W - half))}px`;
  });
  return (
    <div className={`nom${right === null ? '' : ' cale'}${on ? ' vif' : ''}`} ref={box} style={{ fontSize: g.L(14, 15, 18), top: p.y, ...(right === null ? { left: (p as { x: number }).x } : { right: g.W - right }) }} aria-hidden="true">
      <span>{name}</span>
      <span className={`allumee${place === 'moi' ? ' grande-etiquette' : ''}`}>{lit}</span>
    </div>
  );
}

export interface EtuiProps {
  g: Geometrie;
  place: Place;
  seat: number;
  cle: Cle;
  camp: Camp;
  view: PileView;
  state: ItemState;
  /** With help: its top card can be taken now. */
  takeable: boolean;
  label: string;
  onItem?: (key: string) => void;
}
/** The case of what somebody won: its back, the pile half slipped in, its front with the count. */
export const Etui = memo(function Etui({ g, place, seat, cle, camp, view: { top, count }, state, takeable, label, onItem }: EtuiProps) {
  const { etuiDos, etuiDevant, recto, PAQUET } = useStyle();
  const e = g.etuis[place];
  const size = { width: g.etui.w, height: g.etui.h };
  const pile = { ...g.tas[place], s: g.sp };
  const front = (
    <>
      <Dessin html={etuiDevant(g.etui, camp)} />
      <span className="nombre" style={{ height: g.etui.devant - 8, fontSize: g.L(19, 23, 25) }}>
        <Dessin html={PAQUET} />
        <b>{count}</b>
      </span>
    </>
  );
  return (
    <>
      <div className={`etui-dos de-${cle}`} style={at(e, size)} aria-hidden="true">
        <Dessin html={etuiDos(g.etui, camp)} />
      </div>
      {count > 1 && <div className={`pile tranche${count > 4 ? ' haute' : ''}`} style={at(pile)} aria-hidden="true" />}
      {/* The top card lies in the case: the copy that flies in lands here. */}
      <div className="pile" data-tas={seat} style={at(pile, { width: 84, height: 118 })} aria-hidden="true">
        {top !== undefined && <Dessin className="carte" html={recto(nomDe(top))} />}
      </div>
      {onItem && top !== undefined ? (
        <button type="button" className={`etui dessus de-${cle}${state === 'possible' ? ' possible' : ''}`} style={at(e, size)} data-etui={seat} data-item={`P:${top}`} data-rove="tas" aria-label={label} onClick={() => onItem(`P:${top}`)}>
          <span className={`languette${takeable ? ' active' : ''}`} />
          {front}
          <Marques possible={state === 'possible'} chosen={state === 'done'} />
        </button>
      ) : (
        <div className={`etui de-${cle}`} style={at(e, size)} data-etui={seat} data-pris={top === undefined ? undefined : `P:${top}`} role="img" aria-label={label}>
          {front}
        </div>
      )}
    </>
  );
});

/** The move of somebody since the person's last one, beside them. The latest one is light. */
function TraceDe({ g, place, rank, latest, pieces, seats, seat, t }: { g: Geometrie; place: Exclude<Place, 'moi'>; rank: string; latest: boolean; pieces: Piece[]; seats: Table; seat: number; t: Texts }) {
  const p = g.traces[place];
  const box = useRef<HTMLDivElement>(null);
  // Left and right, each has half of the screen: the letters shrink down to 14 px, then the line tightens.
  useLayoutEffect(() => {
    const el = box.current!;
    const order = el.querySelector<HTMLElement>('i');
    const words = el.querySelector<HTMLElement>('span')!;
    let size = g.L(14, 14, 17.6);
    el.classList.remove('serree');
    el.style.fontSize = `${size}px`;
    const wide = () => el.offsetWidth + (order ? order.offsetWidth - 7 : 0);
    words.style.paddingLeft = order ? `${order.offsetWidth - 3}px` : '';
    if (p.large) {
      while (wide() > p.large && size > 14) el.style.fontSize = `${(size = Math.max(14, size - 0.5))}px`;
      if (wide() > p.large) {
        el.classList.add('serree');
        if (order) words.style.paddingLeft = `${order.offsetWidth - 5}px`;
      }
    }
    const w = el.offsetWidth;
    const x = p.x ?? (p.milieu !== undefined ? Math.min(p.milieu - (w - 8) / 2, p.max! - w) : Math.max(g.L(6, 10), p.droite! - w));
    el.style.transform = forme({ x, y: p.y });
  });
  return (
    <div className={`trace de-${cleDe(seats, seat)}${latest ? ' derniere' : ''}`} data-trace={place} ref={box} style={{ height: g.L(24, 26, 31) }} aria-hidden="true">
      {rank && <i>{rank}</i>}
      <span><Pieces pieces={pieces} seats={seats} t={t} /></span>
    </div>
  );
}

/** "+3" on a case, for as long as it takes to read it. */
function Plus({ g, ecart: { seat, text, of }, seats, place }: { g: Geometrie; ecart: Ecart; seats: Table; place: Place }) {
  const e = g.etuis[place];
  const left = place === 'droite' || place === 'moi';
  return (
    <span className={`plus de-${cleDe(seats, of)}`} style={{ top: e.y + 4, ...(left ? { right: g.W - e.x - 3 } : { left: e.x + g.etui.w - 3 }) }} aria-hidden="true">
      {text}
    </span>
  );
}

/** Cards stolen from the person since their last turn, against their case, with whoever took them. */
function Volees({ g, losses, seats, t }: { g: Geometrie; losses: readonly Loss[]; seats: Table; t: Texts }) {
  const p = g.perdus.carte;
  const by = [...new Set(losses.map((l) => l.by))].map((seat) => ({ seat, cards: losses.filter((l) => l.by === seat).flatMap((l) => l.cards) }));
  if (!by.length) return null;
  return (
    <div className="volees" style={{ right: g.W - p.droite, bottom: g.H - p.y - 24 }}>
      {by.map(({ seat, cards }) => (
        <div key={seat} className={`volee de-${cleDe(seats, seat)}`} data-perte="cartes">
          {cards.map((c) => (
            <Chip key={c} c={c} t={t} from="moi" />
          ))}{' '}
          {t.stolenBy(cards.length, seats.guests[seat]!.name[t.lang])}
        </div>
      ))}
    </div>
  );
}

/** What somebody says, beside them: over no face, no case. It grows upwards, away from the play area. */
export function Bulle({ g, place, children }: { g: Geometrie; place: Place; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    if (place === 'moi') return void (el.style.transform = forme({ x: g.message.x + 6, y: g.message.y - el.offsetHeight - 2 }));
    const p = g.traces[place];
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    const x = place === 'face' ? g.bustes.face.x + g.B * 0.13 - w : p.x !== undefined ? p.x + 6 : p.milieu !== undefined ? p.milieu - w / 2 : p.droite! - 6 - w;
    const y = place === 'face' ? (g.grand ? g.bustes.face.y + g.Bh * 0.42 : g.scores.y + g.L(56, 72)) : p.y - 2 - Math.max(0, h - 32);
    el.style.transform = forme({ x: Math.max(4, Math.min(x, g.W - w - 4)), y });
  });
  const room = place === 'face' ? g.bustes.face.x + g.B * 0.13 - 8 : place === 'moi' ? g.c - 40 : (g.traces[place].large ?? 260) - 12;
  return (
    <div className={`bulle ${place === 'moi' ? 'mienne' : place === 'gauche' ? 'gauche' : 'droite'}`} data-bulle={place} ref={box} style={{ fontSize: g.L(15, 16, 18), maxWidth: room }}>
      {children}
    </div>
  );
}

export interface SiegesProps {
  g: Geometrie;
  seats: Table;
  t: Texts;
  /** Whose move it is, or nobody's: the light, the name, and the others in the half-light. */
  acting: number | null;
  mood: (seat: number) => Mood;
  pile: (seat: number) => PileView;
  lastCapturer: number;
  stateOf: (key: string) => ItemState;
  takeable: (key: string) => boolean;
  /** The moves since the person's last one, in the order they were played. */
  traces: Trace[];
  ecarts: Ecart[];
  /** Cards stolen from the person, until they confirm. */
  losses: readonly Loss[];
  /** Hides the person's name while other buttons stand in its place. */
  busy: boolean;
  onItem: (key: string) => void;
}

export function Sieges({ g, seats, t, acting, mood, pile, lastCapturer, stateOf, takeable, traces, ecarts, losses, busy, onItem }: SiegesProps) {
  const { me, players, guests } = seats;
  const place = (seat: number) => placeOf(seat, me, players);
  return (
    <>
      {guests.map((guest, seat) => {
        const view = pile(seat);
        const key = `P:${view.top}`;
        const name = guest?.name[t.lang] ?? t.seats.moi;
        const state = guest ? stateOf(key) : '';
        const what = view.top === undefined ? t.emptyPile : `${t.cards(view.count)}, ${cardLabel(view.top, t, [state === 'possible' && t.state.possible, lastCapturer === seat && t.lastTaker].filter(Boolean).join(', '))}`;
        return (
          <section key={seat} className={guest ? 'assis' : 'toi'} aria-label={name}>
            {guest && <Buste g={g} guest={guest} mood={mood(seat)} dim={acting === null || acting === seat ? 0 : acting === me ? 0.5 : 1} />}
            {!(busy && !guest) && <Nom g={g} place={place(seat)} name={name} lit={guest ? name : t.yourTurnShort} on={acting === seat} />}
            <Etui g={g} place={place(seat)} seat={seat} cle={cleDe(seats, seat)} camp={campDe(seats, seat)} view={view} state={state} takeable={takeable(key)} label={t.says(guest ? t.theirPile(name) : t.yourPile, what)} onItem={guest ? onItem : undefined} />
          </section>
        );
      })}
      {traces.map((x, i) => (
        <TraceDe key={x.seat} g={g} place={place(x.seat) as Exclude<Place, 'moi'>} rank={traces.length > 1 ? t.nth(i + 1) : ''} latest={i === traces.length - 1} pieces={x.pieces} seats={seats} seat={x.seat} t={t} />
      ))}
      <Volees g={g} losses={losses} seats={seats} t={t} />
      {ecarts.map((x) => (
        <Plus key={`${x.id}/${x.seat}`} g={g} ecart={x} seats={seats} place={place(x.seat)} />
      ))}
    </>
  );
}
