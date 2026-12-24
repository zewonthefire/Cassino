// Two choices of the home screen and of the menu: the look of the game, and the table. Three small pictures each.
import type { ReactNode } from 'react';
import { TABLES, type TableLook } from '../jeu/tables.ts';
import { useStyle } from '../styles/charger.ts';
import { STYLES, type StyleNom } from '../styles/contrat.ts';
import { vignetteStyle } from '../styles/vignettes.ts';
import type { Texts } from '../textes.ts';
import { Dessin } from './dessins.tsx';
import { arrows } from './Page.tsx';

function Choice<X extends string>({ all, now, onPick, title, name, className, picture }: { all: readonly X[]; now: X; onPick: (x: X) => void; title: string; name: (x: X) => string; className: 'styles' | 'tables'; picture: (x: X) => string }): ReactNode {
  return (
    <div className={`vues ${className}`} role="radiogroup" aria-label={title} onKeyDown={arrows}>
      {all.map((x) => (
        <button type="button" key={x} role="radio" aria-checked={x === now} tabIndex={x === now ? 0 : -1} data-choix={x} onClick={() => onPick(x)}>
          {/* A table has its own colours, whatever the one in use. */}
          <span className="vue" {...(className === 'tables' && { 'data-table': x })}>
            <Dessin html={picture(x)} />
          </span>
          <span data-ajuste={className}>{name(x)}</span>
        </button>
      ))}
    </div>
  );
}

export function TablePicker({ look, onPick, t }: { look: TableLook; onPick: (x: TableLook) => void; t: Texts }) {
  return <Choice all={TABLES} now={look} onPick={onPick} title={t.tables.title} name={(x) => t.tables[x]} className="tables" picture={useStyle().vignetteTable} />;
}
export function StylePicker({ now, onPick, t }: { now: StyleNom; onPick: (x: StyleNom) => void; t: Texts }) {
  return <Choice all={STYLES} now={now} onPick={onPick} title={t.styles.title} name={(x) => t.styles[x]} className="styles" picture={vignetteStyle} />;
}
