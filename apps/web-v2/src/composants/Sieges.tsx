// Who sits around the table: each one's face, name, case of what they won, and last move. The person's own case and
// name follow the same rules. Places come from jeu/plan.ts, drawings from the look in use.
import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { placeOf, type Guest, type Place, type Table } from '../jeu/convives.ts';
import type { Mood } from '../jeu/personnages.ts';
import { agrandi, mesurer, tenir } from '../jeu/ajuster.ts';
import { besideCase, dessus, forme, type Geometrie, type PlaceTrace } from '../jeu/plan.ts';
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
/** What the last move changed on a case: "+3" cards, "−1" in the colour of whoever lost it. */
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
    typeof p === 'string' ? <span key={i}>{p}</span> : 'long' in p ? [<span key={i} className="long">{p.long}</span>, <span key={`${i}b`} className={p.least ? 'bref aussi' : 'bref'}>{p.short}</span>, p.least && <span key={`${i}c`} className="moindre">{p.least}</span>] : 'card' in p ? <Chip key={i} c={p.card} t={t} from={p.from === undefined ? undefined : cleDe(seats, p.from)} /> : <Mini key={i} cle={cleDe(seats, p.seat)} camp={campDe(seats, p.seat)} value={p.build} />,
  );
}

const HUMEUR = { oh: 'aie', aie: 'aie', content: 'content', '': 'content' } as const;
/** The bust: at rest, and the face that answers what just happened, one over the other. */
const Buste = memo(function Buste({ g, seat, guest, cards, mood, dim, on, label, onOpen }: { g: Geometrie; seat: number; guest: Guest; /** In their hand, up to the five that are drawn. */ cards: number; mood: Mood; dim: 0 | 0.5 | 1; /** They play: they lean in. */ on: boolean; label: string; onOpen: (seat: number) => void }) {
  const { perso, poing, buste } = useStyle();
  const q = guest.place as Exclude<Place, 'moi'>;
  // Going back to rest, the face it had stays drawn for as long as it fades.
  const last = useRef<Mood>('');
  if (mood) last.current = mood;
  const felt = HUMEUR[last.current];
  const [calm, moved] = useMemo(() => [perso(guest.cle, ''), perso(guest.cle, felt)], [perso, guest.cle, felt]);
  const hand = useMemo(() => poing(guest.cle, cards), [poing, guest.cle, cards]);
  // Everybody faces the table.
  const mirror = (q === 'gauche' || q === 'droite') && buste(guest.cle).regard === q;
  return (
    <div className={`siege${mood ? ' emu' : ''}`} data-siege={q} style={at({ ...g.bustes[q], s: on ? 1.05 : 1 }, { width: g.B, height: g.Bh })}>
      <div className="ombre" />
      <div className={`corps${mirror && !guest.initiale ? ' miroir' : ''}`} aria-hidden="true">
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
      <button type="button" className="visage" data-rove="visages" aria-label={label} onClick={() => onOpen(seat)} />
    </div>
  );
});

/** A name, and the same one lit when it is their turn. It never leaves the screen, whatever its length. */
function Nom({ g, place, name, lit, on, help }: { g: Geometrie; place: Place; name: string; /** Lit: what it says then. */ lit: string; on: boolean; /** The lamp has its word beside it. */ help: boolean }) {
  const style = useStyle();
  const p = g.noms[place];
  const box = useRef<HTMLDivElement>(null);
  const right = 'droite' in p ? p.droite : null;
  useLayoutEffect(() => mesurer(1, box.current!, function* () {
    const el = box.current!;
    const wide = el.lastElementChild as HTMLElement;
    // Enlarged by the phone, a name grows upwards: never onto the case it stands over. On the left, or with three players, the scores are close above.
    const rise = (g.n === 3 && place !== 'moi' ? 8 : place === 'gauche' ? g.L(10, 18) : 18) * (agrandi() - 1);
    // On the right, it stays under the case across when there is room for it there.
    const under = place === 'droite' && !g.grand && g.n > 3 ? g.etuis.face.y + g.etui.h - 1 : -Infinity;
    const y = p.y >= under ? Math.max(p.y - rise, under) : p.y - rise;
    el.style.top = `${y}px`;
    const room = place === 'droite' && besideCase(g, y, y + 19 * agrandi()) ? g.W - g.etuis.face.x - g.etui.w - 10 : Infinity;
    el.classList.remove('serre', 'tasse');
    yield* tenir(el, g.L(14, 15, 18), g.petit, () => wide.offsetWidth <= room);
    if (room < Infinity) for (const less of ['serre', 'tasse']) {
      yield;
      const over = wide.offsetWidth > room;
      yield;
      if (over) el.classList.add(less);
    }
    if (right !== null) return;
    yield;
    // It never leaves the screen, and stops before the word under the lamp.
    const half = wide.offsetWidth / 2 + (wide.offsetWidth > room ? 2 : 4);
    const lamp = place === 'face' && !g.grand ? el.closest('.jeu')!.querySelector<HTMLElement>('.nom-lampe') : null;
    const beside = lamp && y + wide.offsetHeight > Number(lamp.dataset.haut) && y < Number(lamp.dataset.haut) + lamp.offsetHeight;
    yield;
    el.style.left = `${Math.max(half, Math.min((p as { x: number }).x, (beside ? Number(lamp.dataset.bord) - 2 : g.W) - half))}px`;
    // Its turn beginning or ending writes the classes again: the narrow ones are put back.
  }), [g, place, right, name, lit, on, help, style]);
  return (
    <div data-nom={place} className={`nom${right === null ? '' : ' cale'}${on ? ' vif' : ''}`} ref={box} style={right === null ? undefined : { right: g.W - right }} aria-hidden="true">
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
  label: string;
  /** Somebody else's: it can be stolen from. The person's own opens their sheet, as a face does. */
  onItem?: (key: string) => void;
  onOpen?: (seat: number) => void;
}
/** The case of what somebody won: its back, the pile half slipped in, its front with the count. */
export const Etui = memo(function Etui({ g, place, seat, cle, camp, view: { top, count }, state, label, onItem, onOpen }: EtuiProps) {
  const { etuiDos, etuiDevant, recto, PAQUET } = useStyle();
  const e = g.etuis[place];
  const size = { width: g.etui.w, height: g.etui.h };
  const pile = { ...g.tas[place], s: g.sp };
  const small = dessus(g);
  const front = (
    <>
      <Dessin html={etuiDevant(g.etui, camp)} />
      <span className="nombre" style={{ height: g.etui.devant - 8, '--corps': `${g.L(19, 23, 25)}px` } as CSSProperties}>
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
        {top !== undefined && <Dessin className={`carte ${small.cl}`} style={{ '--rang': small.rang } as CSSProperties} html={recto(nomDe(top), undefined, undefined, small.cl)} />}
      </div>
      {onItem && top !== undefined ? (
        <button type="button" className={`etui dessus de-${cle}${state === 'possible' ? ' possible' : ''}`} style={at(e, size)} data-etui={seat} data-item={`P:${top}`} data-rove="tas" aria-label={label} onClick={() => onItem(`P:${top}`)}>
          {/* No yellow tab on a card to steal: it is offered once a card of the hand is chosen. */}
          {front}
          <Marques possible={state === 'possible'} chosen={state === 'done'} />
        </button>
      ) : onOpen ? (
        <button type="button" className={`etui de-${cle}`} style={at(e, size)} data-etui={seat} aria-label={label} onClick={() => onOpen(seat)}>
          {front}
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
function TraceDe({ g, place, line, rank, latest, pieces, seats, seat, t }: { g: Geometrie; place: Exclude<Place, 'moi'>; /** The same one played twice: the first line or the second, beside their face. */ line?: number; rank: string; latest: boolean; pieces: Piece[]; seats: Table; seat: number; t: Texts }) {
  const p: PlaceTrace = line === undefined ? g.traces[place] : { ...g.tracesDeux[line], large: g.tracesDeux[line].droite - 11 };
  const box = useRef<HTMLDivElement>(null);
  const style = useStyle();
  const written = JSON.stringify(pieces);
  // Left and right, each has half of the screen: the letters shrink down to 14 px, then the line tightens, then says it in fewer letters, and in one word before it is drawn too narrow.
  useLayoutEffect(() => mesurer(2, box.current!, function* () {
    const el = box.current!;
    const order = el.querySelector<HTMLElement>('i');
    const words = el.lastElementChild as HTMLElement;
    el.classList.remove('serree', 'courte', 'minime');
    words.style.transform = '';
    words.style.paddingLeft = order ? '0' : '';
    // Across: between the name on the left, when it is as high, and the case.
    const left = place === 'face' && !g.grand ? el.closest('.jeu')!.querySelector<HTMLElement>('[data-nom="gauche"]') : null;
    let [room, wide, pad] = [Infinity, 0, 0];
    // The order comes first: the words begin after it, and it stands out by 8 px on the left (plan.ts keeps them for it).
    const read = () => {
      const start = left && p.max && p.y + 4 < left.offsetTop + left.offsetHeight ? left.offsetLeft + left.offsetWidth / 2 + (order ? 11 : 3) : 0;
      room = p.large ?? (p.max && start ? p.max - start : Infinity);
      pad = order ? order.offsetWidth - (el.classList.contains('serree') ? 5 : 3) : 0;
      wide = el.offsetWidth + pad;
      return wide - room;
    };
    yield* tenir(el, g.petit, g.petit, () => read() <= 0);
    yield;
    let over = read();
    for (const less of ['serree', 'courte', 'minime']) if (over > (less === 'minime' ? (wide - pad) * 0.21 : 0)) {
      yield;
      el.classList.add(less);
      yield;
      over = read();
    }
    yield;
    // The longest words of all are drawn a little narrower, order apart, rather than over the other side.
    const w = wide - Math.max(0, over);
    const k = over > 0 ? 1 - over / (wide - pad) : 1;
    if (k < 1) words.style.transform = `scaleX(${k})`;
    if (order) words.style.paddingLeft = `${pad / k}px`;
    const x = p.x ?? (p.milieu !== undefined ? Math.min(p.milieu - (w - 8) / 2, p.max! - w) : Math.max(g.L(6, 10), p.droite! - w));
    el.style.transform = forme({ x, y: p.y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [g, place, line, rank, latest, written, t, style]);
  return (
    <div className={`trace de-${cleDe(seats, seat)}${latest ? ' derniere' : ''}`} data-trace={place} ref={box} style={{ height: g.L(24, 26, 31) }} aria-hidden="true">
      {rank && <i>{rank.slice(0, 1)}<span className="long">{rank.slice(1)}</span></i>}
      <span><Pieces pieces={pieces} seats={seats} t={t} /></span>
    </div>
  );
}

/** "+3" on a case, for as long as it takes to read it. The small cards of the case say what is counted: points have their star, on the scores. */
function Plus({ g, ecart: { seat, text, of }, own, seats, place }: { g: Geometrie; ecart: Ecart; own: boolean; seats: Table; place: Place }) {
  const e = g.etuis[place];
  // On the side where nothing is written: past the case of who sits across come the lamp and its word. Never on the card, whose value is close to its edge.
  const left = place !== 'gauche';
  return (
    <span className={`plus${own ? '' : ' sien'} de-${cleDe(seats, of)}`} style={{ top: e.y + 4, ...(left ? { right: g.W - e.x + 2 } : { left: e.x + g.etui.w + 1 }) }} aria-hidden="true">
      <Dessin html={useStyle().PAQUET} />
      {text}
    </span>
  );
}

/** What somebody says, beside them: over no face, no case. It grows upwards, away from the play area. */
export function Bulle({ g, place, children }: { g: Geometrie; place: Place; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const wide = (max: number) => {
      el.style.maxWidth = `${max}px`;
      return [el.offsetWidth, el.offsetHeight];
    };
    el.classList.remove('entre');
    const put = (x: number, y: number) => void (el.style.transform = forme({ x: Math.max(4, Math.min(x, g.W - el.offsetWidth - 4)), y }));
    if (place === 'moi') {
      const [, h] = wide(g.c - 40);
      return void (el.style.transform = forme({ x: g.message.x + 6, y: g.message.y - h - 2 }));
    }
    const { face } = g.etuis;
    if (place === 'face') {
      const [w] = wide(g.bustes.face.x + g.B * 0.13 - 8);
      return put(g.bustes.face.x + g.B * 0.13 - w, g.grand ? g.bustes.face.y + g.Bh * 0.42 : g.scores.y + g.L(56, 72));
    }
    const p = g.traces[place];
    const [w, h] = wide((p.large ?? 260) - 12);
    // It hides nothing of a case, not even the card that shows on top.
    const y = Math.min(p.y - 2 - Math.max(0, h - 32), g.grand ? Infinity : g.etuis[place].y - h);
    if (g.grand || g.n < 4 || y >= face.y + g.etui.h) return put(p.x !== undefined ? p.x + 6 : p.milieu !== undefined ? p.milieu - w / 2 : p.droite! - 6 - w, y);
    // A low screen, four players: no room under the case across. It goes between the two cases of the sides.
    el.classList.add('entre');
    const [from, to] = [g.etuis.gauche.x + g.etui.w + 1, g.etuis.droite.x - 1];
    const [narrow] = wide(to - from);
    put(place === 'gauche' ? to - narrow : from, p.y + 22);
  });
  return (
    <div className={`bulle ${place === 'moi' ? 'mienne' : place === 'gauche' ? 'gauche' : 'droite'}`} data-bulle={place} ref={box} style={{ '--corps': `${g.L(15, 16, 18)}px` } as CSSProperties}>
      {children}
    </div>
  );
}

export interface SiegesProps {
  g: Geometrie;
  seats: Table;
  t: Texts;
  help: boolean;
  /** Whose move it is, or nobody's: the light, the name, and the others in the half-light. */
  acting: number | null;
  mood: (seat: number) => Mood;
  pile: (seat: number) => PileView;
  /** How many cards they still have. */
  inHand: (seat: number) => number;
  lastCapturer: number;
  stateOf: (key: string) => ItemState;
  /** The moves since the person's last one, in the order they were played. */
  traces: Trace[];
  /** The person is composing: only what took something from them, and has no room on their row, is still told. */
  stay: boolean;
  ecarts: Ecart[];
  /** The person's own move: what it changed stays longer in sight. */
  own: boolean;
  /** Hides the person's name while other buttons stand in its place. */
  busy: boolean;
  onItem: (key: string) => void;
  /** Opens the sheet of somebody, whoever's turn it is. */
  onOpen: (seat: number) => void;
}

export function Sieges({ g, seats, t, help, acting, mood, pile, inHand, lastCapturer, stateOf, traces, stay, ecarts, own, busy, onItem, onOpen }: SiegesProps) {
  const { me, players, guests } = seats;
  const place = (seat: number) => placeOf(seat, me, players);
  const twice = traces.length > 1 && traces.every((x) => x.seat === traces[0].seat);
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
            {guest && <Buste g={g} seat={seat} guest={guest} cards={Math.min(5, inHand(seat))} mood={mood(seat)} dim={acting === null || acting === seat ? 0 : acting === me ? 0.5 : 1} on={acting === seat} label={t.about(name)} onOpen={onOpen} />}
            {!(busy && !guest) && <Nom g={g} place={place(seat)} name={name} lit={guest ? name : t.yourTurnShort} on={acting === seat} help={help} />}
            <Etui g={g} place={place(seat)} seat={seat} cle={cleDe(seats, seat)} camp={campDe(seats, seat)} view={view} state={state} label={guest ? t.says(t.theirPile(name), what) : `${t.says(t.yourPile, what)}. ${t.about(null)}`} onItem={guest ? onItem : undefined} onOpen={guest ? undefined : onOpen} />
          </section>
        );
      })}
      {traces.map((x, i) => (
        <TraceDe key={`${x.seat}/${twice ? i : 0}`} line={twice ? i : undefined} g={g} place={place(x.seat) as Exclude<Place, 'moi'>} rank={traces.length > 1 && !stay ? t.nth(i + 1) : ''} latest={stay || i === traces.length - 1} pieces={x.pieces} seats={seats} seat={x.seat} t={t} />
      ))}
      {ecarts.map((x) => (
        <Plus key={`${x.id}/${x.seat}`} g={g} ecart={x} own={own} seats={seats} place={place(x.seat)} />
      ))}
    </>
  );
}
