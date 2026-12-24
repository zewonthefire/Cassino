// The button that talks: always on the table, at the same corner, during both turns. It never stops the game.
import { useEffect, useRef, useState } from 'react';
import { ORDERS, type Order } from '@kassino/bots';
import { forme, type Geometrie } from '../jeu/plan.ts';
import { useLayer } from '../jeu/retour.ts';
import { useStyle } from '../styles/charger.ts';
import { QUICK, type Quick, type Texts } from '../textes.ts';
import { Dessin } from './dessins.tsx';

/** Four players: what can be asked of the computer partner. */
export interface Asking {
  /** The order that holds. */
  now: Order | null;
  fits: (o: Order) => boolean;
  say: (o: Order) => void;
}

/** The order that holds, as the drawings call it. */
const CONSIGNES = { take: 'prends', leave: 'laisse', protect: 'protege' } as const;

export function Dire({ g, hidden, onSay, order, t }: { g: Geometrie; /** Other buttons stand in its place. */ hidden: boolean; onSay: (q: Quick) => void; order: Asking | null; t: Texts }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  const { BULLE, bulleAvec } = useStyle();
  return (
    <>
      <button type="button" className="rond parler" ref={button} style={{ transform: forme(g.message), visibility: hidden && !open ? 'hidden' : undefined }} aria-label={order?.now ? t.says(t.say, t.ordered[order.now]) : t.say} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Dessin html={order?.now ? bulleAvec(CONSIGNES[order.now]) : BULLE} />
      </button>
      {open && (
        <Phrases
          g={g}
          t={t}
          order={order && { ...order, say: (o) => (close(), order.say(o)) }}
          onClose={close}
          onSay={(q) => {
            close();
            onSay(q);
          }}
        />
      )}
    </>
  );
}

function Phrases({ g, t, order, onSay, onClose }: { g: Geometrie; t: Texts; order: Asking | null; onSay: (q: Quick) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayer(onClose, true);
  useEffect(() => box.current?.querySelector<HTMLElement>('button:not([aria-disabled="true"])')?.focus({ preventScroll: true }), []);
  return (
    <>
      <div className="ailleurs" onClick={onClose} />
      <div className={`phrases${order ? ' equipe' : ''}`} style={{ left: g.feuille.x, top: g.feuille.y, width: g.feuille.w, minHeight: g.feuille.h }} role="dialog" aria-label={t.say} ref={box}>
        {order && (
          <div className="consignes" role="group" aria-label={t.toPartner}>
            <h2>{t.toPartner}</h2>
            <p>{t.allHear}</p>
            {ORDERS.map((o) => {
              const fits = order.now === o || order.fits(o);
              return (
                <button type="button" key={o} data-rove="dire" aria-pressed={order.now === o} aria-disabled={!fits} onClick={() => fits && order.say(o)}>
                  <b>{order.now === o ? t.orderOff : t.order[o]}</b>
                  <small>{order.now === o ? t.orderHolds(t.order[o]) : fits ? t.orderHint[o] : t.orderNotNow[o]}</small>
                </button>
              );
            })}
          </div>
        )}
        {QUICK.map((q) => (
          <button type="button" key={q} data-rove="dire" onClick={() => onSay(q)}>
            {t.quick[q]}
          </button>
        ))}
      </div>
    </>
  );
}
