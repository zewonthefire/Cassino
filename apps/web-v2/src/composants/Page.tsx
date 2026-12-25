// The pages around the game: home, end, the phone that changes hands. One column on a phone, two on a computer, where
// the page is drawn at its own size then enlarged, like the game (jeu/plan.ts). And the small table they all show.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { Place } from '../jeu/convives.ts';
import type { Mood } from '../jeu/personnages.ts';
import { cadre } from '../jeu/plan.ts';
import type { TableLook } from '../jeu/tables.ts';
import { useStyle } from '../styles/charger.ts';
import type { Cle } from '../styles/contrat.ts';
import { Dessin, HUMEURS, Initiale } from './dessins.tsx';

export interface Room {
  /** The column, at most 480 on a tablet, and the height, in the page's own pixels. */
  W: number;
  H: number;
  /** How much the page is enlarged as a block. */
  z: number;
  /** A computer. */
  grand: boolean;
  /** How much the phone enlarges texts (jeu/ajuster.ts). */
  text: number;
  /** From the edge of the window to the column. */
  side: number;
}
const measure = (): Room => {
  const { W, z, grand } = cadre(innerWidth, innerHeight);
  return { W, H: innerHeight / z, z, grand, text: Number(document.documentElement.style.getPropertyValue('--z')) || 1, side: (innerWidth / z - W) / 2 + 12 };
};
export function useRoom(): Room {
  const [room, set] = useState(measure);
  useLayoutEffect(() => {
    const again = () =>
      set((old) => {
        const next = measure();
        return (Object.keys(next) as (keyof Room)[]).every((k) => old[k] === next[k]) ? old : next;
      });
    again();
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);
  return room;
}
/** On the element of the page. `basse`: a short screen, where the two last buttons share a row. */
export const pageIn = ({ H, z, grand, side }: Room, name: string) => ({
  className: `page ${name}${grand ? ' large' : H < 680 ? ' basse' : ''}`,
  style: { zoom: z === 1 ? undefined : z, '--cote': `${side}px` } as CSSProperties,
});

/** The arrows go around a group of choices, and choose. */
export const arrows = (e: KeyboardEvent<HTMLElement>) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const to = all[(all.indexOf(e.target as HTMLElement) + step + all.length) % all.length];
  to.click();
  to.focus();
};

/** One choice among a few words, on a row. */
export function Segments<X extends string | number>({ name, all, now, onPick, className = '' }: { name: string; all: readonly (readonly [X, string])[]; now: X; onPick: (x: X) => void; className?: string }) {
  return (
    <div className={`segments ${className}`} role="radiogroup" aria-label={name} onKeyDown={arrows}>
      {all.map(([x, words]) => (
        <button type="button" key={x} role="radio" aria-checked={x === now} tabIndex={x === now ? 0 : -1} onClick={() => onPick(x)}>
          <span>{words}</span>
        </button>
      ))}
    </div>
  );
}
export const Switch = ({ name, on, onChange }: { name: string; on: boolean; onChange: () => void }) => (
  <button type="button" className="bascule" role="switch" aria-checked={on} onClick={onChange}>
    <span>{name}</span>
    <i />
  </button>
);

/** Somebody at the small table. */
export interface Seated {
  cle: Cle;
  initiale?: string;
  name: string;
  /** Under the name. */
  under?: string;
  mood?: Mood;
  says?: ReactNode;
  /** The hand and its cards; not once the game is over. */
  cards?: boolean;
  /** Still being downloaded. */
  away?: boolean;
  /** A place to choose: what it says aloud, and whether it is the one. */
  pick?: { label: string; on: boolean; choose: () => void };
}
export type Around = Partial<Record<Exclude<Place, 'moi'>, Seated>>;

const ORDER = ['face', 'gauche', 'droite'] as const;

/** The table in small, and who sits there. `you`: your own name at the bottom. */
export function Scene({ w, h, text, around, table, you, label }: { w: number; h: number; text: number; around: Around; table: TableLook; you?: string; label?: string }) {
  const { perso, poing, buste, motif } = useStyle();
  const n = Object.keys(around).length;
  const B = Math.min(h * (n > 1 ? 0.56 : 0.62), w * 0.31, 168);
  const Bh = (B * 112) / 120;
  const c = w / 2;
  const edge = h * (n > 1 ? 0.3 : 0.44);
  const at = { face: [c - B / 2, n > 1 ? 0 : h * 0.02], gauche: [Math.max(2, c - w * 0.46), h * 0.3], droite: [Math.min(w - B - 2, c + w * 0.46 - B), h * 0.3] } as const;
  const beside = around.gauche || around.droite;
  // The play area, under whoever sits across.
  const large = text > 1.15; // names take more room, and what is said too
  const zw = beside ? Math.min(230, (at.droite[0] - at.gauche[0] - B - 16) * (large ? 0.8 : 1)) : Math.min(w * 0.4, 230);
  const zh = h * (n > 1 ? 0.27 : 0.25);
  const zy = Math.max(h * (n > 1 ? 0.6 : 0.7), around.face ? at.face[1] + Bh + (around.face.under ? 38 * text : 21) : 0);
  const mine = you !== undefined && h > 170;
  const decor = useMemo(() => {
    const top = `M${c - w * 0.3} ${edge}H${c + w * 0.3}Q${c + w * 0.38} ${edge} ${c + w * 0.42} ${edge + h * 0.16}L${c + w * 0.5} ${h}H${c - w * 0.5}L${c - w * 0.42} ${edge + h * 0.16}Q${c - w * 0.38} ${edge} ${c - w * 0.3} ${edge}Z`;
    return `<svg class="decor" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs>${motif(table, c - 13, edge)}<clipPath id="tableau"><path d="${top}"/></clipPath></defs><path d="${top}" transform="translate(0 5)" fill="var(--table-tranche)"/><g clip-path="url(#tableau)"><path d="M0 0h${w}v${h}H0z" fill="var(--table)"/><path d="M0 0h${w}v${h}H0z" fill="url(#motif-table)"/></g></svg>`;
  }, [motif, table, w, h, c, edge]);
  const zone = useMemo(() => {
    const cw = Math.min(zh * 0.42, (zw - 30) / 3);
    const ch = cw * 1.32;
    const cards = [-1, 0, 1].map((i) => `<rect x="${zw / 2 + i * (cw + 6) - cw / 2}" y="${(zh - 3 - ch) / 2 - (mine ? 4 : 0)}" width="${cw}" height="${ch}" rx="${cw * 0.16}" fill="var(--papier)"/>`).join('');
    return `<svg class="mini-zone" style="left:${c - zw / 2}px;top:${zy}px" width="${zw}" height="${zh}" viewBox="0 0 ${zw} ${zh}" aria-hidden="true"><rect y="3" width="${zw}" height="${zh - 3}" rx="9" fill="var(--zone-bord-tranche)"/><rect width="${zw}" height="${zh - 3}" rx="9" fill="var(--zone-bord-haut)"/><rect x="3.5" y="3.5" width="${zw - 7}" height="${zh - 10}" rx="6" fill="var(--zone)"/>${cards}</svg>`;
  }, [zw, zh, zy, c, mine]);
  const picking = ORDER.some((q) => around[q]?.pick);
  return (
    <div className="scene" style={{ width: w, height: h }} {...(picking && { role: 'radiogroup', 'aria-label': label, onKeyDown: arrows })}>
      <Dessin html={decor} />
      <div className="halo-scene" />
      {ORDER.map((q) => {
        const g = around[q];
        if (!g) return null;
        const [x, y] = at[q];
        // Everybody faces the table.
        const turned = !g.initiale && buste(g.cle).regard === (q === 'gauche' ? 'gauche' : q === 'droite' ? 'droite' : 'rien');
        const inside = (
          <>
            <span className={`corps${turned ? ' miroir' : ''}`}>{g.initiale ? <Initiale cle={g.cle}>{g.initiale}</Initiale> : <Dessin html={perso(g.cle, HUMEURS[g.mood ?? '']) + (g.cards === false ? '' : poing(g.cle))} />}</span>
            <b className={`etiquette${g.under ? ' double' : ''}`} data-ajuste="places">
              {g.name}
              {g.under && <small>{g.under}</small>}
            </b>
          </>
        );
        const box = { className: `convive ${q} de-${g.cle}${g.pick?.on ? ' choisi' : ''}${g.away ? ' absent' : ''}`, style: { left: x, top: y, width: B, height: Bh + 20 } };
        return g.pick ? (
          <button type="button" key={q} {...box} role="radio" aria-checked={g.pick.on} tabIndex={g.pick.on ? 0 : -1} aria-label={g.pick.label} onClick={g.pick.choose}>
            {inside}
          </button>
        ) : (
          <div key={q} {...box}>
            {inside}
          </div>
        );
      })}
      {ORDER.map((q) => {
        const says = around[q]?.says;
        if (!says) return null;
        const [x, y] = at[q];
        // Beside whoever sits across, above the others: never over a face.
        const room = around.face ? c - B / 2 + 14 : w * (large ? 0.62 : 0.45);
        const style: CSSProperties =
          q === 'gauche' ? { left: x, bottom: h - y + 4, maxWidth: around.face ? room - x : room } : q === 'droite' ? { right: w - x - B, bottom: h - y + 4, maxWidth: around.face ? room - (w - x - B) : room } : { left: x + B * 0.86, ...(large ? { bottom: h - y - Bh + 6 } : { top: y + Bh * 0.2 }), maxWidth: w - x - B * 0.86 + (w > 500 ? 40 : -4) };
        return (
          <p key={q} className={`bulle dite ${q}`} style={style}>
            {says}
          </p>
        );
      })}
      <Dessin html={zone} />
      {mine && <b className="etiquette toi">{you}</b>}
    </div>
  );
}

/** What the page is for. `part`: how much is there, 0 to 100, when it can be counted. */
export const MainButton = ({ onClick, small, part, children }: { onClick: () => void; small?: string | null; part?: number | null; children: ReactNode }) => (
  <button type="button" className={`principal${part === undefined ? '' : ' charge'}`} onClick={onClick}>
    {typeof part === 'number' && <i className="jauge" style={{ '--part': part / 100 } as CSSProperties} />}
    <span>
      {children}
      {small && <small>{small}</small>}
    </span>
  </button>
);
/** A touch that comes sooner than this after the question is a double tap, not an answer. */
const DOUBLE = 500;
/**
 * The other way out, when it erases something: the first touch asks, the second one does it. Both sentences are always
 * there, one over the other, so that nothing moves under the finger. Any touch elsewhere, Escape, or the focus leaving
 * means no.
 */
export function SureButton({ onSure, hold, small, ask, again, speed, children }: { onSure: () => void; /** Something else has to be seen to first: true, and nothing is asked. */ hold?: () => boolean; small?: string | null; ask: string; again: string; speed: number; children: ReactNode }) {
  const [asked, setAsked] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!asked) return;
    const away = (e: Event) => !button.current!.contains(e.target as Node) && setAsked(0);
    const escape = (e: { key: string }) => e.key === 'Escape' && setAsked(0);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [asked]);
  const touch = () => {
    if (!asked) return void (hold?.() || setAsked(performance.now()));
    if (performance.now() - asked > DOUBLE / speed) onSure();
  };
  return (
    <>
      {/* A key held down is one touch, not a second one. */}
      <button type="button" ref={button} className={`secondaire sur${asked ? ' demande' : ''}`} onClick={touch} onKeyDown={(e) => e.repeat && e.key === 'Enter' && e.preventDefault()} onBlur={() => setAsked(0)}>
        <span>
          {children}
          {small && <small>{small}</small>}
        </span>
        <span>
          {ask}
          <small>{again}</small>
        </span>
      </button>
      <span className="lu" role="status">{asked ? `${ask} ${again}` : ''}</span>
    </>
  );
}
/** The other way out. */
export const OtherButton = ({ onClick, small, children }: { onClick: () => void; small?: string | null; children: ReactNode }) => (
  <button type="button" className="secondaire" onClick={onClick}>
    <span>
      {children}
      {small && <small>{small}</small>}
    </span>
  </button>
);
