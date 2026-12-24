// The table: builds lying on their side, loose cards at fixed places. Positions come from jeu/plan.ts.
import { POINTS, SPADE, type Build } from '@kassino/engine';
import { useEffect, useRef, type CSSProperties } from 'react';
import { placeOf, type Table as Seats } from '../jeu/convives.ts';
import { lostBy, type Loss, type Shown } from '../jeu/partie.ts';
import { meets, planTable, type Box, type BuildPlan, type TablePlan } from '../jeu/plan.ts';
import { useLayer } from '../jeu/retour.ts';
import type { TableLook } from '../jeu/tables.ts';
import type { Texts } from '../textes.ts';
import { CardFace, Chip, Face, Rich, Tick, cardClasses, cardLabel, rankText } from './dessins.tsx';
import { Tapis } from './Tapis.tsx';

export type ItemState = 'done' | 'possible' | '';

interface Props {
  x: Shown;
  look: TableLook;
  seats: Seats;
  size: { w: number; h: number };
  t: Texts;
  stateOf: (key: string) => ItemState;
  onItem: (key: string) => void;
  onOpen: (b: Build) => void;
  /** The card about to be laid, drawn where it will lie. */
  ghost: { card: number; slot: number } | null;
  /** Builds of the person's side taken since their last turn. */
  losses: readonly Loss[];
  /** Several others: each loss in words, with whoever took it. */
  saidLoss: (l: Loss) => string[];
  /** What building is, where the build will lie. Once per device. */
  note: string | null;
}

const box = (b: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });
const pct = (n: number) => `${Math.round(n)}px`;

export const tablePlan = (size: { w: number; h: number }, x: Shown): TablePlan => planTable(size.w, size.h, x.most, x.s.hands.length);

export function Table({ x, look, seats, size, t, stateOf, onItem, onOpen, ghost, losses, saidLoss, note }: Props) {
  const plan = tablePlan(size, x);
  const { s, slots } = x;
  const { me, players } = seats;
  const place = (seat: number) => placeOf(seat, me, players);
  const nameOf = (seat: number) => (seat === me ? null : (seats.guests[seat]?.name[t.lang] ?? ''));
  const said = (k: string) => ({ done: t.state.inTurn, possible: t.state.possible, '': '' })[stateOf(k)];
  // One frame per place: whoever lost two builds in a round finds both in it.
  const traces = [...new Set(losses.map((l) => l.from))].flatMap((from) => {
    const { builds, cards } = lostBy(losses, from);
    return (builds.length || (players > 2 && cards.length)) && !s.builds.some((b) => b.owner === from) ? [{ from, builds, box: plan.build(place(from), 6) }] : [];
  });
  // The glass and the ashtray give way to whatever lies there.
  const laid: Box[] = [
    ...s.builds.map((b) => plan.build(place(b.owner), b.cards.length)),
    ...slots.flatMap((c, i) => (c === null ? [] : [plan.loose(i)])),
    ...traces.map((l) => l.box),
    ...(note ? [plan.note] : []),
    ...(ghost ? [plan.loose(ghost.slot)] : []),
  ];
  /** Lower rows lie over the ones above. */
  const rowAt = (slot: number) => Math.round((plan.loose(slot).y - plan.loose(0).y) / plan.step);
  const free = (b: Box) => !laid.some((x) => meets(x, b, 3));
  return (
    <>
      <Tapis look={look} w={size.w} h={size.h} props={plan.props} free={{ glass: free(plan.props.glass), ashtray: free(plan.props.ashtray) }} />
      {players > 2 && <Sens w={size.w} h={size.h} />}
      {s.builds
        .slice()
        // The person's own last, then in the order of the seats: the order of the arrows.
        .sort((a, b) => ((a.owner - me - 1 + players) % players) - ((b.owner - me - 1 + players) % players))
        .map((b) => {
          const key = `B:${b.value}`;
          return (
            <BuildView key={b.owner} b={b} p={plan.build(place(b.owner), b.cards.length)} seats={seats} t={t} state={stateOf(key)} label={`${t.buildName(b, nameOf(b.owner))} : ${b.cards.map((c) => cardLabel(c, t)).join(', ')}${said(key) ? `. ${said(key)}` : ''}`} onItem={() => onItem(key)} onOpen={() => onOpen(b)} />
          );
        })}
      {traces.map((l) => (
        <div className="trace" key={l.from} style={box(l.box)}>
          {players > 2 ? (
            <>
            {/* A build of the partner's has the same face at the same corner. */}
            {seats.guests[l.from] && <Face level={seats.guests[l.from]!.level} colour={seats.guests[l.from]!.colour} />}
            <span data-ajuste>
              {losses.filter((x) => x.from === l.from).flatMap(saidLoss).map((x) => (
                <span key={x}>
                  <Rich text={x} t={t} />
                </span>
              ))}
            </span>
            </>
          ) : (
            t.takenFromYou(l.builds[0].build!, nameOf(l.builds[0].by) ?? '', !!l.builds[0].raised, nameOf(l.from))
          )}
        </div>
      ))}
      {note && (
        <p className="explique" style={box(plan.note)} data-ajuste>
          <span>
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
          <button
            type="button"
            key={c}
            data-item={key}
            data-rove="table"
            className={cardClasses(c, `libre ${st === 'done' ? 'dedans' : st === 'possible' ? 'cible' : ''}`)}
            style={{ ...box(p), '--cw': pct(p.w), '--ch': pct(p.h), '--pas': pct(plan.step), zIndex: 2 + rowAt(i) } as CSSProperties}
            aria-label={cardLabel(c, t, said(key))}
            aria-pressed={st === 'done'}
            onClick={() => onItem(key)}
          >
            <CardFace c={c} />
            {st === 'done' && <Tick />}
          </button>
        );
      })}
      {ghost && ghost.slot < plan.room && (
        <span className={`fantome${rowAt(ghost.slot) ? ' dessous' : ''}`} style={{ ...box(plan.loose(ghost.slot)), '--cw': pct(plan.card.w), zIndex: 2 + rowAt(ghost.slot) } as CSSProperties} aria-hidden="true">
          {rankText(ghost.card)}
        </span>
      )}
    </>
  );
}

/** An arrow along each rim, where no card ever lies: up on your right, across the top, down on your left. */
function Sens({ w, h }: { w: number; h: number }) {
  const [middle, side] = [w / 2, Math.round(h * 0.42)];
  const arrow = (x: number, y: number, turn: number) => <path key={turn} d="M0 17V-16M-2.8 -12.500L0 -16.500L2.8 -12.500" transform={`translate(${x} ${y}) rotate(${turn})`} />;
  return (
    <svg className="sens" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      {[arrow(w - 4, side, 0), arrow(middle, 4, -90), arrow(4, side, 180)]}
    </svg>
  );
}

const Lock = () => (
  <svg className="cadenas" viewBox="0 0 12 13" aria-hidden="true">
    <path d="M3 6V4a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <rect x="1" y="5.500" width="10" height="7" rx="1.500" fill="currentColor" />
  </svg>
);

/** Straight edges and paper: your side. Jagged edges and a face: against you. Never told apart by colour alone. */
function BuildView({ b, p, seats, t, state, label, onItem, onOpen }: { b: Build; p: BuildPlan; seats: Seats; t: Texts; state: ItemState; label: string; onItem: () => void; onOpen: () => void }) {
  const mine = b.owner === seats.me;
  const guest = seats.guests[b.owner];
  const against = !mine && b.owner !== seats.partner;
  const round = p.title > 0;
  const locked = b.sets > 1;
  const summed = p.band === 0;
  const points = b.cards.filter((c) => POINTS[c] > 0);
  const spades = b.cards.reduce((n, c) => n + SPADE[c], 0);
  // Room for a line about the spades above the cards that score; without them it is all there is to say.
  const roomy = p.w > 260 || !points.length;
  return (
    <div
      className={`construction${mine ? ' mienne' : ''}${against ? ' adverse' : ''}${round ? ' ronde' : ''}${locked ? ' bloquee' : ''}${state === 'done' ? ' dedans' : state === 'possible' ? ' cible' : ''}`}
      data-item={`B:${b.value}`}
      style={{ ...box(p), '--coul': against ? guest!.colour : 'var(--papier)', '--tete': pct(p.head), '--titre': pct(p.title) } as CSSProperties}
    >
      <button type="button" className="prendre" data-rove="table" aria-label={label} aria-pressed={state === 'done'} onClick={onItem}>
        <span className="valeur">
          <b>{b.value}</b>
          {round ? locked && <Lock /> : <small data-ajuste>{locked ? t.locked : mine ? t.you : ''}</small>}
        </span>
        {guest && <Face level={guest.level} colour={guest.colour} />}
        {round && (
          <span className="nomme" data-ajuste>{mine ? t.seats.moi : guest!.name[t.lang]}</span>
        )}
        {!summed && (
          <span className="eventail" aria-hidden="true">
            {b.cards.map((c, i) => (
              <span key={c} className={cardClasses(c, `bande${p.card.h < 40 ? ' basse' : ''}`)} style={{ left: i * p.band, width: i === b.cards.length - 1 ? p.last : p.band + 4, '--cw': pct(p.card.w), '--ch': pct(p.card.h), '--rang': p.card.h < 40 ? '15px' : p.band >= 38 && p.h > 70 ? '26px' : p.band >= 30 ? '22px' : '19px', zIndex: i } as CSSProperties}>
                <CardFace c={c} />
              </span>
            ))}
          </span>
        )}
        {summed && (
          <span className="resume" aria-hidden="true">
            {roomy && <span>{t.spades(spades)}</span>}
            {points.length > 0 && (
              <span className="valeurs">
                {points.map((c) => (
                  <Chip key={c} c={c} t={t} />
                ))}
              </span>
            )}
          </span>
        )}
      </button>
      {summed && (
        <button type="button" className="ouvrir" data-rove="table" onClick={onOpen} aria-label={t.seeCards(b.cards.length)}>
          <b>{b.cards.length}</b>
          <small>{t.cards(b.cards.length).replace(/^\d+ /, '')}</small>
        </button>
      )}
      {state === 'done' && <Tick />}
    </div>
  );
}

/** Every card of a big build, over the table, without moving anything. */
export function BuildSheet({ b, name, t, onClose }: { b: Build; name: string | null; t: Texts; onClose: () => void }) {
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
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>
      <div className="toutes">
        {b.cards.map((c) => (
          <span key={c} className={cardClasses(c)} role="img" aria-label={cardLabel(c, t)}>
            <CardFace c={c} body={false} />
          </span>
        ))}
      </div>
    </div>
  );
}

