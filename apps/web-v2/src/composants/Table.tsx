// The play area: what can be taken, and nothing else. Loose cards at fixed places, one build on the side of its owner,
// the cards you are stealing this turn on your own row, and what was taken from you, until you confirm.
import type { Build } from '@kassino/engine';
import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { placeOf, type Place, type Table as Seats } from '../jeu/convives.ts';
import type { Loss, Shown } from '../jeu/partie.ts';
import { ajuster, forme, menue, placeDe, placesPour, type Box, type Geometrie, type Occupe, type PoseLibre } from '../jeu/plan.ts';
import { mesurer, tenir } from '../jeu/ajuster.ts';
import type { Etat } from '../jeu/scene.ts';
import { useStyle } from '../styles/charger.ts';
import { CH, pointsDe, type Style } from '../styles/contrat.ts';
import type { Texts } from '../textes.ts';
import { Chip, Dessin, Marques, Pose, Rich, cardLabel, nomDe } from './dessins.tsx';
import { campDe, cleDe } from './Sieges.tsx';

export type ItemState = 'done' | 'possible' | '';

/** Where everything lies for this many loose cards: used by the drawing and by the flights. */
export interface Rangees {
  /** How many places the board shows. */
  n: number;
  loose: (slot: number) => PoseLibre | undefined;
  build: (place: Place, cards: number) => Box;
}
export function rangees(g: Geometrie, x: Shown): Rangees {
  const n = placesPour(x.most);
  const all = g.libres(n);
  return { n, loose: (slot) => all[placeDe(slot, all)], build: (place, cards) => ajuster(place === 'moi' ? g.rangMoi(n) : g.blocs[place], cards, place) };
}

/** Where the drawing of a build puts its cards, in the game; past those it shows, on its packet. */
export function cardsIn(g: Geometrie, x: Shown, b: Build, style: Style, place: Place, /** Your stolen cards beside it. */ waiting = 0): (card: number) => Etat {
  const rows = rangees(g, x);
  const box = g.aCote(rows.build(place, b.cards.length), rows.n, place === 'moi' ? waiting : 0);
  const { places } = style.construction({ perso: 'moi', camp: 'nous', valeur: b.value, cartes: b.cards.map(nomDe), bloquee: b.sets > 1 }, box, false, '');
  return (card) => {
    const at = places.find((p) => p.c === nomDe(card));
    return at ? { x: box.x + at.x, y: box.y + at.y, s: at.s, r: 0 } : { x: box.x + box.w - 54, y: box.y + 6, s: Math.min(0.48, (box.h - 12) / CH), r: 0 };
  };
}

interface Props {
  x: Shown;
  g: Geometrie;
  seats: Seats;
  t: Texts;
  stateOf: (key: string) => ItemState;
  /** With help: it can be taken now. */
  takeable: (key: string) => boolean;
  /** A card is chosen, or somebody else plays: what does not go with it stays in the half-light. */
  dim: (key: string) => boolean;
  onItem: (key: string) => void;
  onOpen: (b: Build) => void;
  /** The card about to be laid, drawn where it will lie. */
  ghost: { card: number; slot: number } | null;
  /** Cards being stolen this turn, in the order they were touched. */
  stolen: { card: number; seat: number }[];
  /** Builds of the person's side taken since their last turn. */
  losses: readonly Loss[];
  /** Cards stolen from the person since, by one player: named on their own row when there is room (`onTheft` says so). */
  theft: { by: number; cards: number[] } | null;
  /** Where its label ends; null when it does not fit. */
  theftEnd: number | null;
  onTheft: (end: number | null) => void;
  /** What building is, where the build will lie. Once per device. */
  note: string | null;
}

const size = (b: Box): CSSProperties => ({ transform: forme(b), width: b.w, height: b.h });

export function Table({ x, g, seats, t, stateOf, takeable, dim, onItem, onOpen, ghost, stolen, losses, theft, theftEnd, onTheft, note }: Props) {
  const { s, slots } = x;
  const { me, players } = seats;
  const plan = rangees(g, x);
  const place = (seat: number) => placeOf(seat, me, players);
  const nameOf = (seat: number) => (seat === me ? null : (seats.guests[seat]?.name[t.lang] ?? ''));
  const said = (k: string) => ({ done: t.state.inTurn, possible: t.state.possible, '': '' })[stateOf(k)];
  const low = !g.grand && g.H < 680 && slots.length > 5;
  const mine = plan.build('moi', 7);
  // Your own row while you compose: your build or the print of the one you lost, what was stolen from you, then what you
  // are stealing, or the card to lay when the row above is full. Nothing else moves until you confirm.
  const own = s.builds.find((b) => b.owner === me);
  const gone = !own && !g.pleine(plan.n) ? losses.filter((l) => l.from === me) : [];
  // Taken by your partner for both of you: more words, and your row is free around it.
  const print = gone.length ? { ...g.perdus.bloc, ...(gone[0].ours ? { x: g.c - g.L(94, 100, 125), w: g.L(188, 200, 250) } : {}) } : null;
  const row = own && g.aCote(plan.build('moi', own.cards.length), plan.n, stolen.length);
  const there: Occupe | null = row ? { ...row, tete: row.w > 150 ? 52 : 40 } : print ? { ...print, tete: print.w } : null;
  const onRow = (k: number) => g.tonRang(plan.n, k, there, theft && theftEnd !== null ? theftEnd + 8 : 0);
  const waiting = onRow(stolen.length);
  return (
    <>
      {s.builds
        .slice()
        // The person's own last, then in the order of the seats: the order of the arrows.
        .sort((a, b) => ((a.owner - me - 1 + players) % players) - ((b.owner - me - 1 + players) % players))
        .map((b) => {
          const key = `B:${b.value}`;
          return (
            <BuildView key={b.owner} b={b} box={b.owner === me ? row! : plan.build(place(b.owner), b.cards.length)} low={low} seats={seats} t={t} state={stateOf(key)} takeable={takeable(key)} label={t.says(t.buildName(b, nameOf(b.owner), players === 4 && b.owner !== me ? b.owner === seats.partner : undefined), `${b.cards.map((c) => cardLabel(c, t)).join(', ')}${said(key) ? `. ${said(key)}` : ''}`)} onItem={() => onItem(key)} onOpen={() => onOpen(b)} />
          );
        })}
      {/* One print for each place, whatever was lost there. */}
      {[me, seats.partner].map((from) => {
        const lost = from === me ? gone : losses.filter((l) => l.from === from);
        return !lost.length || s.builds.some((b) => b.owner === from) ? null : <Empreinte key={from} g={g} box={from === me ? print! : g.blocs[place(from!)]} words={t.taken(lost, nameOf(lost[0].by) ?? '', from === me)} from={from!} />;
      })}
      {theft && <Vol g={g} limit={row ? row.x - 9 : print ? print.x : g.zone.x + g.zone.w - 10} hidden={theftEnd === null} theft={theft} seats={seats} t={t} onRoom={onTheft} />}
      {note && (
        <p className="explique" data-ajuste style={size(g.grand || slots.length <= 5 ? { x: g.c - Math.min(150, g.zone.w / 2 - 14), y: g.blocs.moi.y, w: Math.min(300, g.zone.w - 28), h: g.blocs.moi.h } : mine)}>
          <span>
            <Rich text={note} t={t} />
          </span>
        </p>
      )}
      {slots.map((c, i) => {
        if (c === null) return null;
        const p = plan.loose(i)!;
        const key = `L:${c}`;
        const st = stateOf(key);
        const small = menue(g, p.s);
        return (
          <button type="button" key={c} data-item={key} data-rove="table" className={`carte libre${st === 'done' ? ' dedans' : st === 'possible' ? ' possible' : ''}${p.serre ? ' tassee' : ''}${small ? ` ${small.cl}` : ''}`} style={{ transform: forme(p), '--t': `${-p.t.toFixed(1)}px`, '--rang': small?.rang } as CSSProperties} aria-label={cardLabel(c, t, said(key))} aria-pressed={st === 'done'} onClick={() => onItem(key)}>
            <Pose c={c} menue={!!small} languette={takeable(key)} possible={st === 'possible'} chosen={st === 'done'} dim={dim(key)} />
          </button>
        );
      })}
      {ghost && <Fantome g={g} card={ghost.card} p={plan.loose(ghost.slot) ?? onRow(1)[0]} />}
      {stolen.map(({ card, seat }, i) => {
        const small = menue(g, waiting[i].s);
        return (
          <button type="button" key={card} data-item={`P:${card}`} data-rove="tas" className={`carte prise dedans cerclee de-${cleDe(seats, seat)}${small ? ` ${small.cl}` : ''}`} style={{ transform: forme(waiting[i]), '--rang': small?.rang } as CSSProperties} aria-pressed="true" aria-label={cardLabel(card, t, t.state.inTurn)} onClick={() => onItem(`P:${card}`)}>
            <Pose c={card} menue={!!small} chosen />
          </button>
        );
      })}
    </>
  );
}

/** Where the card will lie: already there, half seen; on your own row when the board has to make room first. */
function Fantome({ g, card, p }: { g: Geometrie; card: number; p: { x: number; y: number; s: number } }) {
  const small = menue(g, p.s);
  return <Dessin className={`carte fantome${small ? ` ${small.cl}` : ''}`} style={{ transform: forme(p), '--rang': small?.rang } as CSSProperties} html={useStyle().recto(nomDe(card), undefined, undefined, small ? 'menue' : '')} />;
}

/** The print of a build that was taken, where it lay. */
function Empreinte({ g, box, words: [what, how, line], from }: { g: Geometrie; box: Box; words: [string, string, string]; from: number }) {
  const el = useRef<HTMLDivElement>(null);
  const style = useStyle();
  const text = [what, how, line].join('|');
  useLayoutEffect(() => mesurer(1, el.current!, function* () {
    const said = el.current!.firstElementChild as HTMLElement;
    yield* tenir(el.current!, g.L(14, 15, 18), g.petit, () => said.offsetWidth <= box.w - 10 && said.offsetHeight <= box.h - 6);
    yield;
    // A long name on a narrow place: drawn narrower, never cut.
    const over = 1 - (box.w - 10) / said.offsetWidth;
    yield;
    said.style.transform = over > 0 ? `scaleX(${1 - over})` : '';
  }), [g, box.w, box.h, text, style]);
  return (
    <div className="empreinte perte" ref={el} style={size(box)} data-perte={from}>
      <span>
        <b>{what}</b>
        {how}
        <br />
        {line}
      </span>
    </div>
  );
}

/** Past three cards, the two that count the most, then how many more. */
const named = (cards: readonly number[]) => (cards.length > 3 ? [...cards].sort((a, b) => pointsDe(nomDe(b)) - pointsDe(nomDe(a))).slice(0, 2) : cards);
/** Cards stolen from you, on the left of your row, in the colour of whoever took them. */
function Vol({ g, limit, hidden, theft: { by, cards }, seats, t, onRoom }: { g: Geometrie; limit: number; hidden: boolean; theft: { by: number; cards: number[] }; seats: Seats; t: Texts; onRoom: (end: number | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const at = g.perdus.cartes;
  useLayoutEffect(() => {
    const el = box.current!;
    const end = at.x + el.offsetWidth;
    el.style.transform = forme({ x: at.x, y: at.y + (at.h - el.offsetHeight) / 2 });
    onRoom(end > limit ? null : end);
  });
  const some = named(cards);
  return (
    <div className={`volee de-${cleDe(seats, by)}`} ref={box} style={hidden ? { visibility: 'hidden' } : undefined} data-perte="cartes">
      <span>
        {some.map((c) => (
          <Chip key={c} c={c} t={t} from="moi" />
        ))}
        {cards.length > some.length && ` +${cards.length - some.length}`}
        {t.stolenBy(cards.length, seats.guests[by]!.name[t.lang]).map((x, i) => (i ? [<br key="br" />, x] : `${cards.length > 1 ? '' : ' '}${x}`))}
      </span>
    </div>
  );
}

interface BuildProps {
  b: Build;
  box: Box;
  /** A low row, on a small screen with a full table. */
  low: boolean;
  seats: Seats;
  t: Texts;
  state: ItemState;
  takeable: boolean;
  label: string;
  onItem: () => void;
  onOpen: () => void;
}
/** Whose: the medallion, the colour, and the edge, smooth for our side, scalloped for theirs. Its number opens it. */
const BuildView = memo(
  function BuildView({ b, box, low, seats, t, state, takeable, label, onItem, onOpen }: BuildProps) {
    const guest = seats.guests[b.owner];
    const cle = cleDe(seats, b.owner);
    // Somebody without a face has their initial there: the only letter of a person that reaches a drawing.
    const token = guest?.initiale;
    const { html } = useStyle().construction({ perso: token ? 'moi' : cle, camp: campDe(seats, b.owner), valeur: b.value, cartes: b.cards.map(nomDe), bloquee: b.sets > 1 }, box, low, token ? sure(token) : t.seats.moi);
    return (
      <div className={`bloc construction de-${cle}${b.owner === seats.me ? ' mienne' : ''}${b.sets > 1 ? ' bloquee' : ''}${state === 'done' ? ' dedans' : state === 'possible' ? ' possible' : ''}${takeable ? ' prenable' : ''}`} data-item={`B:${b.value}`} data-de={b.owner} style={size(box)}>
        <Dessin html={html} />
        <Marques possible={state === 'possible'} chosen={state === 'done'} />
        <button type="button" className="prendre" data-rove="table" aria-label={label} aria-pressed={state === 'done'} onClick={onItem} />
        <button type="button" className="detail" data-rove="table" aria-label={t.seeCards(b.cards.length)} onClick={onOpen} />
      </div>
    );
  },
  (a, b) => (['b', 'low', 'seats', 't', 'state', 'takeable', 'label'] as const).every((k) => a[k] === b[k]) && a.box.x === b.box.x && a.box.y === b.box.y && a.box.w === b.box.w && a.box.h === b.box.h,
);
const sure = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
