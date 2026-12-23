import { POINTS, scoreDetail, teamOf } from '@kassino/engine';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useFit } from '../jeu/ajuster.ts';
import { recordKey, saveGame, type Record2 } from '../jeu/memoire.ts';
import { resultOf, rivals, type Game } from '../jeu/partie.ts';
import { linesOf, personaOf } from '../jeu/personnages.ts';
import { useLayer } from '../jeu/retour.ts';
import { cardsOf } from '../jeu/tour.ts';
import type { Names, Texts } from '../textes.ts';
import { Picker } from './Accueil.tsx';
import { Face, Icon, Rich } from './dessins.tsx';
import { Journal, Sheet } from './Panneaux.tsx';

interface Props {
  g: Game;
  t: Texts;
  record: Record2;
  onAgain: (level: string) => void;
  onHome: () => void;
}

export function Fin({ g, t, record, onAgain, onHome }: Props) {
  useLayer(onHome, false);
  const root = useRef<HTMLElement>(null);
  useFit(root);
  const [level, setLevel] = useState(g.saved.level);
  const [journal, setJournal] = useState(false);
  const me = g.saved.seat;
  const p = personaOf(g.saved.level);
  // Seen now: the finished game does not have to wait on the device any more.
  useEffect(() => saveGame(null), []);
  const rival = rivals(g)[0];
  const names: Names = { me, of: () => p.name[t.lang] };
  const name = names.of(rival);
  const { mine, theirs } = resultOf(g);
  const d = scoreDetail(g.s);
  const five = g.s.rules.spadesFivePlus;
  // Counted by side: a seat, or a team.
  const us = teamOf(g.s, me);
  const them = teamOf(g.s, rival);
  const share = (list: number[]) => (list[us] > list[them] ? [2, 0] : list[us] < list[them] ? [0, 2] : [1, 1]);
  const one = (side: number, points: number) => (side === us ? [points, 0] : side === them ? [0, points] : [0, 0]);
  const rows: { label: string; a: string; b: string; pts: number[] }[] = [
    { label: t.rows.cards, a: String(d.cards[us]), b: String(d.cards[them]), pts: share(d.cards) },
    { label: five ? t.rows.fiveSpades : t.rows.spades, a: String(d.spades[us]), b: String(d.spades[them]), pts: five ? [d.spades[us] >= 5 ? 1 : 0, d.spades[them] >= 5 ? 1 : 0] : share(d.spades) },
    { label: t.rows.mummy, a: '', b: '', pts: one(d.tenDiamonds, 2) },
    { label: t.rows.spy, a: '', b: '', pts: one(d.twoSpades, 1) },
    { label: t.rows.aces, a: String(d.aces[us]), b: String(d.aces[them]), pts: [d.aces[us], d.aces[them]] },
  ];
  const worth = (cards: number[]) => cards.length + 3 * cards.reduce((n, c) => n + POINTS[c], 0);
  const best = g.log.filter((e) => e.seat === me && e.move.type === 'capture').sort((a, b) => worth(cardsOf(b.before, b.move)) - worth(cardsOf(a.before, a.move)))[0];
  const line = linesOf(g.saved.level, t.lang, theirs > mine ? 'won' : 'lost')[g.saved.seed % 2];
  const r = record[recordKey(g.saved.level)];
  const dots = (n: number, side: string) => n > 0 && (
    <span className={`pt ${side}`} role="img" aria-label={t.points(n)}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
  return (
    <>
      <main ref={root} className="accueil fin" inert={journal} style={{ '--coul': p.colour } as CSSProperties}>
        <div className="barre">
          <button type="button" className="ico" onClick={onHome} aria-label={t.back}>
            <Icon name="back" />
          </button>
          <p className="titre">{t.over}</p>
          <button type="button" className="ico" onClick={() => setJournal(true)} aria-label={t.journal}>
            <Icon name="journal" />
          </button>
        </div>
        <div className="scene">
          <span className="bord" />
          <Face level={g.saved.level} mood={theirs > mine ? 'content' : mine > theirs ? 'aie' : ''} />
          <p className="bulle">
            <Rich text={line} t={t} />
          </p>
        </div>
        <h1 className="verdict">{t.verdict(mine, theirs)}</h1>
        <p className="belle">
          <Rich text={best ? t.best(t.mine(best.before, best.move, names)[0]) : t.noBest} t={t} />
        </p>
        <table className="decompte">
          <thead>
            <tr>
              <th scope="col">{t.lang === 'fr' ? 'Toi' : 'You'}</th>
              <td />
              <th scope="col">{name}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.label}>
                <td>
                  <div>
                    <span>{x.a}</span>
                    {dots(x.pts[0], 'moi')}
                  </div>
                </td>
                <th scope="row">
                  <Rich text={x.label} t={t} />
                </th>
                <td>
                  <div>
                    {dots(x.pts[1], 'lui')}
                    <span>{x.b}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {r && <p className="bilan">{t.recordAgainst(name, r.won, r.played)}</p>}
        <Picker preset={g.saved.preset} level={level} onPick={setLevel} record={record} t={t} />
        <button type="button" className="btn grand" data-ajuste onClick={() => onAgain(level)}>
          {level === g.saved.level ? t.again(name) : t.against(personaOf(level).name[t.lang])}
        </button>
      </main>
      {journal && (
        <Sheet title={t.journal} t={t} onClose={() => setJournal(false)}>
          <Journal g={g} me={me} t={t} names={names} />
        </Sheet>
      )}
    </>
  );
}
