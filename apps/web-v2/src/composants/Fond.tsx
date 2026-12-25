// Under everything: the room, the table, the light on whoever plays, and the board. Nothing here is ever touched.
import { memo, useLayoutEffect, useRef } from 'react';
import type { Place } from '../jeu/convives.ts';
import type { Geometrie } from '../jeu/plan.ts';
import type { TableLook } from '../jeu/tables.ts';
import { useStyle } from '../styles/charger.ts';
import { Dessin } from './dessins.tsx';

/** The rim of a light, as a part of half the picture: the rest covers the screen around it. */
const RAYON = 0.35;
type Paliers = readonly (readonly [at: number, alpha: number])[];
const LUEUR: Paliers = [[0, 0.5], [0.3, 0.4], [0.6, 0.24], [0.9, 0.1], [1.25, 0]];
const FOYER: Paliers = [[0, 0.95], [0.8, 0.9], [1, 0.74], [1.13, 0.28], [1.26, 0.08], [1.42, 0]];
const FOYER_MOI: Paliers = [[0, 0.8], [0.7, 0.66], [0.95, 0.42], [1.2, 0.14], [1.42, 0]];

/** An ellipse of light: the same picture, enlarged. */
const flaque = (u: { x: number; y: number; rx: number; ry: number }) => {
  const [sx, sy] = [u.rx / (100 * RAYON), u.ry / (100 * RAYON)];
  return `translate(${(u.x - 100 * sx).toFixed(2)}px, ${(u.y - 100 * sy).toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
};

/** A round spot drawn once in a small picture: nothing is painted again when it slides or fades. */
const Tache = memo(function Tache({ className, colour, stops, transform, look }: { className: string; colour: string; stops: Paliers; transform: string; /** Changes with the colours. */ look: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const x = canvas.current!.getContext('2d')!;
    const rgb = getComputedStyle(canvas.current!).getPropertyValue(colour);
    const spot = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [r, a] of stops) spot.addColorStop(r * RAYON, `rgba(${rgb}, ${a})`);
    x.clearRect(0, 0, 256, 256);
    x.fillStyle = spot;
    x.fillRect(0, 0, 256, 256);
  }, [colour, stops, look]);
  return <canvas ref={canvas} width={256} height={256} className={`lumiere ${className}`} style={{ transform }} aria-hidden="true" />;
});

/** `turn`: whose move it is; the light goes there, and the lamp leans. Null: over the middle. */
export const Fond = memo(function Fond({ g, table, turn }: { g: Geometrie; table: TableLook; turn: Place | null }) {
  const style = useStyle();
  const look = style.nom + table;
  return (
    <>
      <Dessin className="fond" html={style.decor(g, table)} />
      <Tache className="lueur" colour="--lueur" stops={LUEUR} transform={flaque(g.lumieres[turn ?? 'centre'])} look={look} />
      {([...g.sieges, 'moi'] as const).map((q) => (
        <Tache key={q} className={`foyer${q === 'moi' ? ' foyer-moi' : ''}${turn === q ? ' vif' : ''}`} colour="--lumiere" stops={q === 'moi' ? FOYER_MOI : FOYER} transform={flaque(q === 'moi' ? g.foyers.moi : { ...g.foyers[q], rx: g.foyers.r, ry: g.foyers.r })} look={look} />
      ))}
      <Dessin className="plateau" html={style.plateau(g, table)} />
    </>
  );
});
