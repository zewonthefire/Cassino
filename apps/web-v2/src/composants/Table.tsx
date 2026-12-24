// The table: builds lying on their side, loose cards at fixed places. Positions come from jeu/plan.ts.
import { POINTS, SPADE, type Build } from '@kassino/engine';
import type { CSSProperties } from 'react';
import { useLayer } from '../jeu/retour.ts';
import type { Shown } from '../jeu/partie.ts';
import { meets, planTable, rowOf, type Box, type BuildPlan, type TablePlan } from '../jeu/plan.ts';
import { personaOf } from '../jeu/personnages.ts';
import type { TableLook } from '../jeu/tables.ts';
import type { Texts } from '../textes.ts';
import { CardFace, Chip, Face, Rich, Tick, cardClasses, cardLabel, rankText } from './dessins.tsx';
import { Tapis } from './Tapis.tsx';

export type ItemState = 'done' | 'possible' | '';

interface Props {
  x: Shown;
  look: TableLook;
  me: number;
  size: { w: number; h: number };
  level: string;
  name: string;
  t: Texts;
  stateOf: (key: string) => ItemState;
  onItem: (key: string) => void;
  onOpen: (b: Build) => void;
  /** The card about to be laid, drawn where it will lie. */
  ghost: { card: number; slot: number } | null;
  /** Your build the opponent just took. */
  trace: { value: number } | null;
  /** What building is, where the build will lie. Once per device. */
  note: string | null;
}

const box = (b: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });
const pct = (n: number) => `${Math.round(n)}px`;

export const tablePlan = (size: { w: number; h: number }, x: Shown): TablePlan => planTable(size.w, size.h, x.most);

export function Table({ x, look, me, size, level, name, t, stateOf, onItem, onOpen, ghost, trace, note }: Props) {
  const plan = tablePlan(size, x);
  const { s, slots } = x;
  const said = (k: string) => ({ done: t.state.inTurn, possible: t.state.possible, '': '' })[stateOf(k)];
  const traceAt = trace && !s.builds.some((b) => b.owner === me) ? plan.build(1, 6) : null;
  // The glass and the ashtray give way to whatever lies there.
  const laid: Box[] = [
    ...s.builds.map((b) => plan.build(rowOf(b, me), b.cards.length)),
    ...slots.flatMap((c, i) => (c === null ? [] : [plan.loose(i)])),
    ...(traceAt ? [traceAt] : []),
    ...(note ? [plan.note] : []),
    ...(ghost ? [plan.loose(ghost.slot)] : []),
  ];
  /** Lower rows lie over the ones above. */
  const rowAt = (slot: number) => Math.round((plan.loose(slot).y - plan.loose(0).y) / plan.step);
  const free = (b: Box) => !laid.some((x) => meets(x, b, 3));
  return (
    <>
      <Tapis look={look} w={size.w} h={size.h} props={plan.props} free={{ glass: free(plan.props.glass), ashtray: free(plan.props.ashtray) }} />
      {s.builds
        .slice()
        .sort((a, b) => rowOf(a, me) - rowOf(b, me))
        .map((b) => {
          const p = plan.build(rowOf(b, me), b.cards.length);
          const key = `B:${b.value}`;
          const mine = b.owner === me;
          return (
            <BuildView key={mine ? 'mine' : 'theirs'} b={b} p={p} mine={mine} level={level} t={t} state={stateOf(key)} label={`${t.buildName(b, mine ? null : name)}${said(key) ? `, ${said(key)}` : ''}`} onItem={() => onItem(key)} onOpen={() => onOpen(b)} />
          );
        })}
      {traceAt && (
        <div className="trace" style={box(traceAt)}>
          {t.takenFromYou(trace!.value, name)}
        </div>
      )}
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

function BuildView({ b, p, mine, level, t, state, label, onItem, onOpen }: { b: Build; p: BuildPlan; mine: boolean; level: string; t: Texts; state: ItemState; label: string; onItem: () => void; onOpen: () => void }) {
  const locked = b.sets > 1;
  const summed = p.band === 0;
  const points = b.cards.filter((c) => POINTS[c] > 0);
  const spades = b.cards.reduce((n, c) => n + SPADE[c], 0);
  return (
    <div
      className={`construction${mine ? ' mienne' : ''}${locked ? ' bloquee' : ''}${state === 'done' ? ' dedans' : state === 'possible' ? ' cible' : ''}`}
      data-item={`B:${b.value}`}
      style={{ ...box(p), '--coul': mine ? 'var(--papier)' : personaOf(level).colour, '--tete': pct(p.head) } as CSSProperties}
    >
      <button type="button" className="prendre" data-rove="table" aria-label={label} aria-pressed={state === 'done'} onClick={onItem}>
        <span className="valeur">
          <b>{b.value}</b>
          <small data-ajuste>{locked ? t.locked : mine ? t.you : ''}</small>
        </span>
        {!mine && <Face level={level} />}
        {!summed && (
          <span className="eventail" aria-hidden="true">
            {b.cards.map((c, i) => (
              <span key={c} className={cardClasses(c, 'bande')} style={{ left: i * p.band, width: i === b.cards.length - 1 ? p.last : p.band + 4, '--cw': pct(p.card.w), '--ch': pct(p.card.h), '--rang': p.band >= 38 && p.h > 70 ? '26px' : p.band >= 30 ? '22px' : '19px', zIndex: i } as CSSProperties}>
                <CardFace c={c} />
              </span>
            ))}
          </span>
        )}
        {summed && (
          <span className="resume" aria-hidden="true">
            <span>{t.spades(spades)}</span>
            <span className="valeurs">
              {points.slice(0, p.w > 200 ? 3 : 0).map((c) => (
                <Chip key={c} c={c} t={t} />
              ))}
              {(p.w <= 200 || !points.length) && t.points(points.reduce((n, c) => n + POINTS[c], 0))}
              {p.w > 200 && points.length > 3 && <span>+{points.length - 3}</span>}
            </span>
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
  return (
    <div className="ouverte" role="dialog" aria-label={t.buildName(b, name)}>
      <header>
        <b>{t.buildName(b, name)}</b>
        <button type="button" className="ico" onClick={onClose} aria-label={t.close} autoFocus>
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

