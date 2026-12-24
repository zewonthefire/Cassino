// What the table is made of: grenadine, green baize, or old wood with a beer and an ashtray. Flat drawings in
// the colours of style.css; nothing here is ever touched, and everything lies under the cards.
import { useId, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { TABLES, type TableLook } from '../jeu/tables.ts';
import type { Box } from '../jeu/plan.ts';
import type { Texts } from '../textes.ts';
import { SUITS } from './dessins.tsx';

/** Short strokes of felt, spread without a visible pattern. */
const FELT = 'M3 5l3 1M17 2l2 2M30 7l3-1M9 14l2-2M24 15l3 1M38 13l-2 2M4 24l2 2M16 26l3-1M31 24l2 2M10 35l3 1M22 37l2-2M36 34l-3 1M40 24l2-1M1 40l2-1M28 31l1 2';
/** Grain of the wood, two boards high. */
const GRAIN = 'M0 11q50-5 104 1t116-2M0 24q36 4 78 0t60 3 82-3M22 35q60-4 120 1M0 57q60 5 128-1t92 3M40 70q50-5 98 0t82-2M0 82q46-3 92 1';

function Baize({ w, h, id }: { w: number; h: number; id: string }) {
  const r = Math.min(w * 0.3, h * 0.4);
  const spots = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  return (
    <>
      <pattern id={id} width="44" height="44" patternUnits="userSpaceOnUse">
        <path d={FELT} stroke="var(--clair)" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      </pattern>
      <rect width={w} height={h} fill={`url(#${id})`} />
      <g fill="none" stroke="var(--clair)" strokeWidth="2">
        <circle cx={w / 2} cy={h / 2} r={r} />
        <circle cx={w / 2} cy={h / 2} r={r - 6} strokeWidth="1" />
      </g>
      {spots.map(([x, y], i) => (
        <path key={i} d={SUITS[i]} fill="var(--clair)" transform={`translate(${w / 2 + x * r * 0.55} ${h / 2 + y * r * 0.55}) scale(${r / 58}) translate(-12 -12)`} />
      ))}
      <rect width={w} height={h} rx="22" fill="none" stroke="var(--bord)" strokeWidth="9" />
      <rect x="1" y="1" width={w - 2} height={h - 2} rx="21" fill="none" stroke="var(--couture)" strokeWidth="1.2" strokeDasharray="6 4" />
      <rect x="5.5" y="5.5" width={w - 11} height={h - 11} rx="17" fill="none" stroke="var(--laiton)" strokeWidth="1.5" />
    </>
  );
}

function Wood({ w, h, id }: { w: number; h: number; id: string }) {
  return (
    <>
      <pattern id={id} width="220" height="92" patternUnits="userSpaceOnUse">
        <rect y="46" width="220" height="46" fill="var(--clair)" />
        <path d={GRAIN} fill="none" stroke="var(--relief)" strokeWidth="1.3" opacity="0.7" />
        <ellipse cx="168" cy="69" rx="9" ry="4.5" fill="none" stroke="var(--relief)" strokeWidth="1.6" />
        <ellipse cx="168" cy="69" rx="4" ry="1.8" fill="var(--relief)" />
        <path d="M0 0h220M0 46h220M150 0v46M56 46v46" stroke="var(--relief)" strokeWidth="2.2" />
        <path d="M145 6v.1M155 6v.1M145 40v.1M155 40v.1M51 52v.1M61 52v.1M51 86v.1M61 86v.1" stroke="var(--relief)" strokeWidth="3" strokeLinecap="round" />
      </pattern>
      <rect width={w} height={h} fill={`url(#${id})`} />
      <g fill="none" stroke="var(--relief)" strokeLinecap="round">
        <circle cx={w * 0.8} cy={h * 0.4} r="22" strokeWidth="3" strokeDasharray="104 12" />
        <circle cx={w * 0.72} cy={h * 0.52} r="22" strokeWidth="2" strokeDasharray="60 30" />
        <circle cx={w * 0.17} cy={h * 0.6} r="22" strokeWidth="2.5" strokeDasharray="84 40" />
      </g>
      <rect width={w} height={h} rx="22" fill="none" stroke="var(--bord)" strokeWidth="8" />
    </>
  );
}

/** A mug with no name on it. */
const Glass = () => (
  <svg viewBox="0 0 50 60">
    <ellipse cx="22" cy="56" rx="21" ry="4" fill="var(--relief)" />
    <path d="M36 24h6q5 0 5 6v10q0 7-7 7h-4" fill="none" stroke="#DCE6E2" strokeWidth="4" />
    <path d="M4 16h34l-2 36q-1 5-6 5H12q-5 0-6-5z" fill="#DCE6E2" />
    <path d="M8 19h26l-2 32q0 3-3 3H13q-3 0-3-3z" fill="#D07F22" />
    <path d="M12 26h5l1 25h-4zM24 26h5l-2 25h-4z" fill="#E8A548" />
    <path d="M4 22q-4-5 1-9 0-6 7-5 4-6 10-3 7-3 9 3 7-1 7 5 4 5-1 9-3 3-6 0-2 5-5 9t-5-1q-1-4-1-8-4 3-7 0-5 4-9 0z" fill="#FFF6E3" />
    <path d="M12 14q3-3 6 0M24 11q3-2 5 1" fill="none" stroke="#E6D3AE" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
const Ashtray = () => (
  <svg viewBox="0 0 54 40">
    <g className="fumee" fill="none" stroke="#E3D3BD" strokeWidth="2.2" strokeLinecap="round">
      <path d="M44 12q-6-7 0-13t-1-13" />
      <path d="M48 11q5-6 0-11t2-11" />
    </g>
    <path d="M1 23v6q0 9 25 9t25-9v-6z" fill="#46706A" />
    <ellipse cx="26" cy="23" rx="25" ry="10" fill="#7FAAA0" />
    <ellipse cx="26" cy="23.5" rx="19" ry="6.8" fill="#2B4642" />
    <path d="M12 25q7-6 14-3 8-2 12 2-5 5-13 5t-13-4z" fill="#A9A39A" />
    <path d="M15 22l7 3" stroke="#D9803F" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M22 25l3 1" stroke="#FFF6E3" strokeWidth="4.5" />
    <path d="M22 22l22-8" stroke="#FFF6E3" strokeWidth="4.8" />
    <path d="M20 22.7l7-2.5" stroke="#D9803F" strokeWidth="4.8" />
    <path d="M43 14.3l2.5-.9" stroke="#E2502F" strokeWidth="4.8" />
  </svg>
);

const at = (b: Box, there: boolean): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h, opacity: there ? 1 : 0 });

/** The whole table top. `free`: whether nothing lies where the glass and the ashtray stand. */
export function Tapis({ look, w, h, props, free }: { look: TableLook; w: number; h: number; props?: { glass: Box; ashtray: Box }; free?: { glass: boolean; ashtray: boolean } }): ReactNode {
  const id = useId();
  if (look === 'grenadine') return null;
  return (
    <>
      <svg className="fond" width={w} height={h} aria-hidden="true">
        {look === 'vert' ? <Baize w={w} h={h} id={id} /> : <Wood w={w} h={h} id={id} />}
      </svg>
      {look === 'ancienne' && props && free && (
        <>
          <span className="objet" data-objet="verre" style={at(props.glass, free.glass)} aria-hidden="true">
            <Glass />
          </span>
          <span className="objet" data-objet="cendrier" style={at(props.ashtray, free.ashtray)} aria-hidden="true">
            <Ashtray />
          </span>
        </>
      )}
    </>
  );
}

/** Three small tables to choose from, on the home screen and in the menu. */
export function TablePicker({ look, onPick, t }: { look: TableLook; onPick: (x: TableLook) => void; t: Texts }) {
  const move = (e: KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const j = (i + step + TABLES.length) % TABLES.length;
    onPick(TABLES[j]);
    (e.currentTarget.parentElement!.children[j] as HTMLElement).focus();
  };
  return (
    <div className="tables" role="radiogroup" aria-label={t.tables.title}>
      {TABLES.map((x, i) => (
        <button type="button" key={x} role="radio" aria-checked={x === look} tabIndex={x === look ? 0 : -1} data-table={x} onClick={() => onPick(x)} onKeyDown={(e) => move(e, i)}>
          <svg className="vignette" viewBox="0 0 200 92" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            {x === 'grenadine' && <ellipse cx="100" cy="86" rx="70" ry="30" fill="var(--relief)" />}
            {x === 'vert' && <Baize w={200} h={92} id="vignette-vert" />}
            {x === 'ancienne' && <Wood w={200} h={92} id="vignette-ancienne" />}
          </svg>
          {x === 'ancienne' && <Glass />}
          <span data-ajuste="tables">{t.tables[x]}</span>
        </button>
      ))}
    </div>
  );
}
