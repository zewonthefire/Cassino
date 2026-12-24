// The button that talks: always on the table, at the same corner, during both turns. It never stops the game.
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ORDERS, type Order } from '@kassino/bots';
import type { Guest } from '../jeu/convives.ts';
import { forme, type Geometrie } from '../jeu/plan.ts';
import { useStyle } from '../styles/charger.ts';
import { QUICK, type Quick, type Texts } from '../textes.ts';
import { Dessin, Icon, Medal, Rich } from './dessins.tsx';
import { Sheet } from './Panneaux.tsx';

/** Four players: what can be asked of the computer partner. */
export interface Asking {
  /** The partner. */
  to: Guest;
  /** The order that holds. */
  now: Order | null;
  fits: (o: Order) => boolean;
  say: (o: Order) => void;
}

/** The orders, as the drawings call them. */
const CONSIGNES = { take: 'prends', leave: 'laisse', protect: 'protege' } as const;

export function Dire({ g, hidden, onSay, order, t }: { g: Geometrie; /** Other buttons stand in its place. */ hidden: boolean; onSay: (q: Quick) => void; order: Asking | null; t: Texts }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const { BULLE, bulleAvec } = useStyle();
  return (
    <>
      <button type="button" className="rond parler" ref={button} style={{ transform: forme(g.message), visibility: hidden && !open ? 'hidden' : undefined }} aria-label={order?.now ? t.says(t.say, t.ordered[order.now]) : t.say} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Dessin html={order?.now ? bulleAvec(CONSIGNES[order.now]) : BULLE} />
      </button>
      {/* Outside the game, which is drawn at its own size. */}
      {open &&
        createPortal(
          <Sheet title={t.say} kind="messages" focus={'.corps-feuille button:not([aria-disabled="true"])'} t={t} onClose={close}>
            {order && (
              <>
                <p className={`a-qui de-${order.to.cle}`} id="a-qui">
                  <Medal cle={order.to.cle} t={t} />
                  <span>
                    <b>{t.toPartner(order.to.name[t.lang])}</b>
                    {t.allHear}
                  </span>
                </p>
                <div className="consignes" role="group" aria-labelledby="a-qui">
                  {ORDERS.map((o) => {
                    const fits = order.now === o || order.fits(o);
                    return (
                      <button
                        type="button" key={o} aria-pressed={order.now === o} aria-disabled={!fits}
                        onClick={() => {
                          if (!fits) return;
                          close();
                          order.say(o);
                        }}
                      >
                        <Icon name={CONSIGNES[o]} />
                        <span>
                          <b>{order.now === o ? t.orderOff : t.order[o]}</b>
                          <small>{order.now === o ? t.orderHolds(t.order[o]) : fits ? t.orderHint[o] : t.orderNotNow[o]}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div className="repliques">
              {QUICK.map((q) => (
                <button
                  type="button" key={q}
                  onClick={() => {
                    close();
                    onSay(q);
                  }}
                >
                  <Rich text={t.quick[q]} t={t} />
                </button>
              ))}
            </div>
          </Sheet>,
          document.body,
        )}
    </>
  );
}
