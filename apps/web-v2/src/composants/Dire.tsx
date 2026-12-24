// The button that talks: always on the table, at the same corner, during both turns. It never stops the game.
import { useEffect, useRef, useState } from 'react';
import { ORDERS, type Order } from '@kassino/bots';
import { CORNER, type Box } from '../jeu/plan.ts';
import { useLayer } from '../jeu/retour.ts';
import { QUICK, type Quick, type Texts } from '../textes.ts';

/** Four players: what can be asked of the computer partner. */
export interface Asking {
  /** The order that holds. */
  now: Order | null;
  fits: (o: Order) => boolean;
  say: (o: Order) => void;
}

export function Dire({ corner, onSay, order, t }: { corner: Box; onSay: (q: Quick) => void; order: Asking | null; t: Texts }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  return (
    <div className="causer" style={{ '--bas': `${CORNER + 14}px` } as React.CSSProperties}>
      <button type="button" className="parler" ref={button} style={{ left: corner.x, top: corner.y, width: corner.w, height: corner.h }} aria-label={t.say} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 44 44" aria-hidden="true">
          <path d="M10 6h24q6 0 6 6v13q0 6-6 6H20l-9 8v-8h-1q-6 0-6-6V12q0-6 6-6z" fill="var(--papier)" />
          <path d="M14 18.5v.1M22 18.5v.1M30 18.5v.1" stroke="var(--encre)" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <Phrases
          t={t}
          order={order && { ...order, say: (o) => (close(), order.say(o)) }}
          onClose={close}
          onSay={(q) => {
            close();
            onSay(q);
          }}
        />
      )}
    </div>
  );
}

function Phrases({ t, order, onSay, onClose }: { t: Texts; order: Asking | null; onSay: (q: Quick) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayer(onClose, true);
  useEffect(() => box.current?.querySelector<HTMLElement>('button:not([aria-disabled="true"])')?.focus({ preventScroll: true }), []);
  return (
    <>
      <div className="ailleurs" onClick={onClose} />
      <div className={`phrases${order ? ' equipe' : ''}`} role="dialog" aria-label={t.say} ref={box}>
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
