// The play area: what can be taken, and nothing else. Loose cards at fixed places, one build on the side of its owner,
// the cards you are stealing this turn on your own row, and what was taken from you, until you confirm.
import type { Build } from '@kassino/engine';
import { memo, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { placeOf, type Place, type Table as Seats } from '../jeu/convives.ts';
import type { Loss, Shown } from '../jeu/partie.ts';
import { ajuster, forme, placeDe, placesPour, type Box, type Geometrie, type PoseCarte } from '../jeu/plan.ts';
import { useLayer } from '../jeu/retour.ts';
import type { Etat } from '../jeu/scene.ts';
import { useStyle } from '../styles/charger.ts';
import { CH, CW, type Style } from '../styles/contrat.ts';
import type { Texts } from '../textes.ts';
import { Card, Dessin, Icon, Marques, Pose, Rich, cardLabel, nomDe } from './dessins.tsx';
import { campDe, cleDe } from './Sieges.tsx';

export type ItemState = 'done' | 'possible' | '';

/** Under this size a loose card is drawn with a larger rank: class "menue", in CSS alone (STYLES.md). */
const MENUE = 0.62;

/** Where everything lies for this many loose cards: used by the drawing and by the flights. */
export interface Rangees {
  loose: (slot: number) => PoseCarte;
  build: (place: Place, cards: number) => Box;
}
export function rangees(g: Geometrie, x: Shown): Rangees {
  const n = placesPour(x.most);
  const all = g.libres(n);
  // Past the last place, a card about to be laid shows on your own row until the board makes room for it.
  const spare: PoseCarte = { x: g.prises.moi.x - (CW * g.prises.moi.s) / 2, y: g.prises.moi.y - (CH * g.prises.moi.s) / 2, s: g.prises.moi.s, r: 0, h: CH };
  return { loose: (slot) => all[placeDe(slot)] ?? spare, build: (place, cards) => ajuster(place === 'moi' ? g.rangMoi(n) : g.blocs[place], cards, place) };
}

/** Where the drawing of a build puts its cards, in the game; past those it shows, on its packet. */
export function cardsIn(g: Geometrie, x: Shown, b: Build, style: Style, place: Place): (card: number) => Etat {
  const box = rangees(g, x).build(place, b.cards.length);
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
  /** Builds and cards of the person's side taken since their last turn. */
  losses: readonly Loss[];
  /** What building is, where the build will lie. Once per device. */
  note: string | null;
}

const size = (b: Box): CSSProperties => ({ transform: forme(b), width: b.w, height: b.h });

export function Table({ x, g, seats, t, stateOf, takeable, dim, onItem, onOpen, ghost, stolen, losses, note }: Props) {
  const { s, slots } = x;
  const { me, players } = seats;
  const plan = rangees(g, x);
  const place = (seat: number) => placeOf(seat, me, players);
  const nameOf = (seat: number) => (seat === me ? null : (seats.guests[seat]?.name[t.lang] ?? ''));
  const said = (k: string) => ({ done: t.state.inTurn, possible: t.state.possible, '': '' })[stateOf(k)];
  const low = !g.grand && g.H < 680 && slots.length > 5;
  const mine = plan.build('moi', 7);
  // Cards being stolen stand on your own row: beside your build when there is one.
  const own = s.builds.find((b) => b.owner === me);
  const row = own ? plan.build('moi', own.cards.length) : null;
  const w = CW * g.prises.moi.s;
  const step = Math.min(w + 12, (g.zone.w - 24 - w) / Math.max(1, stolen.length - 1));
  const first = row ? Math.min(row.x + row.w + 10, g.zone.x + g.zone.w - 12 - w - step * (stolen.length - 1)) : g.c - (step * (stolen.length - 1) + w) / 2;
  return (
    <>
      {s.builds
        .slice()
        // The person's own last, then in the order of the seats: the order of the arrows.
        .sort((a, b) => ((a.owner - me - 1 + players) % players) - ((b.owner - me - 1 + players) % players))
        .map((b) => {
          const key = `B:${b.value}`;
          return (
            <BuildView key={b.owner} b={b} box={plan.build(place(b.owner), b.cards.length)} low={low} seats={seats} t={t} state={stateOf(key)} takeable={takeable(key)} label={t.says(t.buildName(b, nameOf(b.owner), players === 4 && b.owner !== me ? b.owner === seats.partner : undefined), `${b.cards.map((c) => cardLabel(c, t)).join(', ')}${said(key) ? `. ${said(key)}` : ''}`)} onItem={() => onItem(key)} onOpen={() => onOpen(b)} />
          );
        })}
      {losses.map((l, i) =>
        l.build === undefined || s.builds.some((b) => b.owner === l.from) ? null : (
          <div className="empreinte perte" key={`${l.from}/${l.build}/${i}`} style={size(l.from === me ? mine : g.blocs[place(l.from)])} data-perte={l.from}>
            <span data-ajuste>{t.lost({ ...l, cards: [] }, nameOf(l.by) ?? '', l.from !== me)[0]}</span>
          </div>
        ),
      )}
      {note && (
        <p className="explique" style={size(g.grand || slots.length <= 5 ? { x: g.c - Math.min(150, g.zone.w / 2 - 14), y: g.blocs.moi.y, w: Math.min(300, g.zone.w - 28), h: g.blocs.moi.h } : mine)}>
          <span data-ajuste>
            <Rich text={note} t={t} />
          </span>
        </p>
      )}
      {slots.map((c, i) => {
        if (c === null) return null;
        const p = plan.loose(i);
        const key = `L:${c}`;
        const st = stateOf(key);
        return (
          <button type="button" key={c} data-item={key} data-rove="table" className={`carte libre${st === 'done' ? ' dedans' : st === 'possible' ? ' possible' : ''}${p.h < CH - 1 ? ' tassee' : ''}${p.s < MENUE ? ' menue' : ''}`} style={{ height: p.h, transform: forme(p) }} aria-label={cardLabel(c, t, said(key))} aria-pressed={st === 'done'} onClick={() => onItem(key)}>
            <Pose c={c} h={p.h} languette={takeable(key)} possible={st === 'possible'} chosen={st === 'done'} dim={dim(key)} />
          </button>
        );
      })}
      {ghost && <Fantome card={ghost.card} p={plan.loose(ghost.slot)} />}
      {stolen.map(({ card, seat }, i) => (
        <button type="button" key={card} data-item={`P:${card}`} data-rove="tas" className={`carte prise dedans cerclee de-${cleDe(seats, seat)}`} style={{ transform: forme({ x: first + i * step, y: g.prises.moi.y - (CH * g.prises.moi.s) / 2, s: g.prises.moi.s }) }} aria-pressed="true" aria-label={cardLabel(card, t, t.state.inTurn)} onClick={() => onItem(`P:${card}`)}>
          <Pose c={card} chosen />
        </button>
      ))}
    </>
  );
}

/** Where the card will lie: already there, half seen. The other places do not move. */
function Fantome({ card, p }: { card: number; p: PoseCarte }) {
  return <Dessin className="carte fantome" style={{ height: p.h, transform: forme(p) }} html={useStyle().recto(nomDe(card), p.h)} />;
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

/** Every card of a build, over the table, without moving anything. */
export function BuildSheet({ b, name, t, onClose }: { b: Build; name: string | null; t: Texts; onClose: () => void }): ReactNode {
  useLayer(onClose, true);
  const box = useRef<HTMLDivElement>(null);
  // Closed, the focus goes back to where it was opened from.
  const opener = useRef(document.activeElement as HTMLElement | null);
  useEffect(() => {
    box.current?.querySelector('button')?.focus({ preventScroll: true });
    const from = opener.current;
    return () => from?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="ouverte" role="dialog" aria-label={t.buildName(b, name)} ref={box}>
      <header>
        <b>{t.buildName(b, name)}</b>
        <button type="button" className="ico" onClick={onClose} aria-label={t.close}>
          <Icon name="croix" />
        </button>
      </header>
      <div className="toutes">
        {b.cards.map((c) => (
          <Card key={c} c={c} t={t} />
        ))}
      </div>
    </div>
  );
}
