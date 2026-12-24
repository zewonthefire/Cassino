// The button that talks: always on the table, at the same corner, during both turns. It never stops the game.
import { useEffect, useRef, useState } from 'react';
import { CORNER, type Box } from '../jeu/plan.ts';
import { useLayer } from '../jeu/retour.ts';
import { QUICK, type Quick, type Texts } from '../textes.ts';

export function Dire({ corner, words, onSay, t }: { corner: Box; words: Quick | null; onSay: (q: Quick) => void; t: Texts }) {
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
      {words && <p className="bulle mienne">{t.quick[words]}</p>}
      {open && (
        <Phrases
          t={t}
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

function Phrases({ t, onSay, onClose }: { t: Texts; onSay: (q: Quick) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayer(onClose, true);
  useEffect(() => box.current?.querySelector('button')?.focus({ preventScroll: true }), []);
  return (
    <>
      <div className="ailleurs" onClick={onClose} />
      <div className="phrases" role="dialog" aria-label={t.say} ref={box}>
        {QUICK.map((q) => (
          <button type="button" key={q} data-rove="dire" onClick={() => onSay(q)}>
            {t.quick[q]}
          </button>
        ))}
      </div>
    </>
  );
}
