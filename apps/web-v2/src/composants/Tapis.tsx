// Two choices of the home screen and of the menu: the look of the game, and the table.
import type { KeyboardEvent, ReactNode } from 'react';
import { TABLES, type TableLook } from '../jeu/tables.ts';
import { useStyle } from '../styles/charger.ts';
import { STYLES, type StyleNom } from '../styles/contrat.ts';
import { vignetteStyle } from '../styles/vignettes.ts';
import type { Texts } from '../textes.ts';
import { Dessin } from './dessins.tsx';

/** Small pictures side by side; the arrows go from one to the next. */
function Choice<X extends string>({ all, now, onPick, title, name, className, children }: { all: readonly X[]; now: X; onPick: (x: X) => void; title: string; name: (x: X) => string; className: string; children: (x: X) => ReactNode }) {
  const move = (e: KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const j = (i + step + all.length) % all.length;
    onPick(all[j]);
    (e.currentTarget.parentElement!.children[j] as HTMLElement).focus();
  };
  return (
    <div className={className} role="radiogroup" aria-label={title}>
      {all.map((x, i) => (
        <button type="button" key={x} role="radio" aria-checked={x === now} tabIndex={x === now ? 0 : -1} data-choix={x} {...(className === 'tables' && { 'data-table': x })} onClick={() => onPick(x)} onKeyDown={(e) => move(e, i)}>
          {children(x)}
          <span data-ajuste={className}>{name(x)}</span>
        </button>
      ))}
    </div>
  );
}

export function TablePicker({ look, onPick, t }: { look: TableLook; onPick: (x: TableLook) => void; t: Texts }) {
  const { vignetteTable } = useStyle();
  return (
    <Choice all={TABLES} now={look} onPick={onPick} title={t.tables.title} name={(x) => t.tables[x]} className="tables">
      {(x) => <Dessin className="vignette" html={vignetteTable(x)} />}
    </Choice>
  );
}

export function StylePicker({ now, onPick, t }: { now: StyleNom; onPick: (x: StyleNom) => void; t: Texts }) {
  return (
    <Choice all={STYLES} now={now} onPick={onPick} title={t.styles.title} name={(x) => t.styles[x]} className="styles">
      {(x) => <Dessin className="vignette" html={vignetteStyle(x)} />}
    </Choice>
  );
}
