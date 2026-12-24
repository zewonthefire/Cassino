import { levelsFor } from '@kassino/bots';
import { POINTS, scoreDetail, teamOf } from '@kassino/engine';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useFit } from '../jeu/ajuster.ts';
import { personAt, seatAt, tableOf } from '../jeu/convives.ts';
import { forgetGame, modeOf, recordKey, type Record2 } from '../jeu/memoire.ts';
import { justAfter, resultOf, rivals, roundOf, type Game } from '../jeu/partie.ts';
import { linesOf, personaOf } from '../jeu/personnages.ts';
import { useLayer } from '../jeu/retour.ts';
import { play } from '../jeu/son.ts';
import { cardsOf } from '../jeu/tour.ts';
import { aloud, type Names, type Texts } from '../textes.ts';
import { Picker } from './Accueil.tsx';
import { Face, Icon, Rich } from './dessins.tsx';
import { Journal, Sheet } from './Panneaux.tsx';

interface Props {
  g: Game;
  t: Texts;
  /** Of every animation, for the tests. */
  speed: number;
  record: Record2;
  /** `level`: another opponent, with two players only. */
  onAgain: (level?: string) => void;
  onHome: () => void;
}

/** One line of the count: its name, then for each side the number that decides and the points it brings. */
interface Row {
  label: string;
  sides: { text: string; points: number }[];
}

/** A win is counted point by point: this long in all, then the verdict. */
const COUNT = 1500;
/** Won by this much, the next character is offered as well. */
const EASY = 6;

export function Fin({ g: ended, t, speed, record, onAgain, onHome }: Props) {
  const { people } = ended.saved;
  // Two people on one phone: the first one is on the left, whoever played last.
  const g = people ? { ...ended, saved: { ...ended.saved, seat: people.findIndex((x) => x.n === 1) } } : ended;
  useLayer(onHome, false);
  const root = useRef<HTMLElement>(null);
  useFit(root);
  const { players, seat: me } = g.saved;
  const { guests, partner } = tableOf(g.saved);
  const duel = players === 2;
  const across = g.saved.levels[seatAt('face', me, players)] ?? '';
  const face = people && personAt(g.saved, me);
  const [level, setLevel] = useState(across);
  const [journal, setJournal] = useState(false);
  // Seen now: the finished game does not have to wait on the device any more.
  useEffect(() => forgetGame(modeOf(ended.saved)), [ended]);
  // Whoever listens hears the result at once, and goes on from there.
  const title = useRef<HTMLHeadingElement>(null);
  const [heard, setHeard] = useState('');
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    // A region only speaks when its words change after it appeared.
    const later = setTimeout(() => setHeard(aloud(result.current.join(' '), t)), 100);
    return () => clearTimeout(later);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const names: Names = { me, of: (seat) => guests[seat]?.name[t.lang] ?? '' };
  const r = resultOf(g);
  const d = scoreDetail(g.s);
  const five = g.s.rules.spadesFivePlus;
  // Whoever won speaks, else the next opponent; your partner never does.
  const against = rivals(g);
  const speaker = r.won ? against[0] : (r.first.find((x) => against.includes(x)) ?? against[0]);
  const guest = guests[speaker]!;
  /** One side alone is ahead of mine: only then does anybody speak as a winner. */
  const beaten = !r.first.includes(me) && new Set(r.first.map((x) => teamOf(g.s, x))).size === 1;
  const leaders = r.first.filter((x) => x !== me).map(names.of);
  // Counted by side: a seat, or a team. Yours first, then around the table, left to right.
  const seats = players === 3 ? [me, seatAt('gauche', me, 3), seatAt('droite', me, 3)] : [me, against[0]];
  const sides = seats.map((x) => teamOf(g.s, x));
  const heads = seats.map((x) => (players === 4 ? (x === me ? t.us : t.them) : x !== me ? names.of(x) : face ? face.name[t.lang] : t.seats.moi));
  const most = (list: number[]) => {
    const best = Math.max(...sides.map((x) => list[x]));
    const level = sides.filter((x) => list[x] === best).length;
    return sides.map((x) => (list[x] === best ? (level === 1 ? 2 : 1) : 0));
  };
  const count = (label: string, list: number[], points: number[]): Row => ({ label, sides: sides.map((x, i) => ({ text: String(list[x]), points: points[i] })) });
  const one = (label: string, side: number, points: number): Row => ({ label, sides: sides.map((x) => ({ text: '', points: x === side ? points : 0 })) });
  const rows: Row[] = [
    ...(players === 3 ? [] : [count(t.rows.cards, d.cards, most(d.cards))]),
    ...(five ? [count(t.rows.fiveSpades, d.spades, sides.map((x) => (d.spades[x] >= 5 ? 1 : 0)))] : players === 3 ? [] : [count(t.rows.spades, d.spades, most(d.spades))]),
    one(t.rows.mummy, d.tenDiamonds, 2),
    one(t.rows.spy, d.twoSpades, 1),
    count(t.rows.aces, d.aces, sides.map((x) => d.aces[x])),
  ];
  // A win is a moment: the points fall one by one, line after line, the score climbs with them, then the verdict lands.
  // A touch or a key goes straight to the end; without motion there is nothing to wait for.
  const order = rows.flatMap((x, line) => x.sides.flatMap((y, side) => Array.from({ length: y.points }, () => ({ line, side }))));
  const [counted, setCounted] = useState(() => (r.won || (people && r.mine !== r.theirs) ? (matchMedia('(prefers-reduced-motion: reduce)').matches ? order.length : 0) : -1));
  const counting = counted >= 0 && counted < order.length;
  const wins = counted >= 0;
  useEffect(() => {
    if (!wins) return;
    if (!counting) return play('victoire');
    const next = setTimeout(() => {
      play('point', false, counted);
      setCounted(counted + 1);
    }, COUNT / order.length / speed);
    return () => clearTimeout(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counted]);
  const skip = () => setCounted((x) => (x < 0 ? x : order.length));
  useEffect(() => {
    if (!counting) return;
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counting]);
  const fallen = counting ? order.slice(0, counted) : order;
  const soFar = (side: number, line?: number) => fallen.filter((x) => x.side === side && (line === undefined || x.line === line)).length;
  const ladder = levelsFor(2, g.saved.preset).filter((x) => x !== 'deep') as string[];
  /** Won easily: whoever is one step above. */
  const above = duel && !people && r.won && r.mine - r.theirs >= EASY ? ladder[ladder.indexOf(across) + 1] : undefined;
  const worth = (cards: number[]) => cards.length + 3 * cards.reduce((n, c) => n + POINTS[c], 0);
  const best = g.log.filter((e) => e.seat === me && e.move.type === 'capture').sort((a, b) => worth(cardsOf(b.before, b.move)) - worth(cardsOf(a.before, a.move)))[0];
  const line = people || !(r.won || beaten) ? '' : linesOf(guest.level, t.lang, r.won ? 'lost' : 'won')[g.saved.seed % 2];
  /** Two people: the winner has the last word, with the character whose face they chose. */
  const winner = people && r.mine !== r.theirs ? (r.won ? face! : guest) : null;
  const boast = winner && (winner.level[1] === '=' ? linesOf(winner.level.slice(2), t.lang, 'won') : t.pair.won)[g.saved.seed % 2];
  const score = record[recordKey(players, (p) => g.saved.levels[seatAt(p, me, players)])];
  const rivalNames = seats.length === 3 ? [names.of(seats[1]), names.of(seats[2])] : [names.of(against[0])];
  const mate = partner === null ? null : names.of(partner);
  const dots = (n: number, i: number, line: number) => n > 0 && (
    <span className={`pt ${i === 0 ? 'moi' : 'lui'}`} style={players === 3 ? ({ '--coul': `var(--${guests[seats[i]]?.cle.split('-')[0]})` } as CSSProperties) : undefined} role="img" aria-label={t.points(n)}>
      {Array.from({ length: n }, (_, j) => (
        <i key={j} className={j < soFar(i, line) ? '' : 'attend'} />
      ))}
    </span>
  );
  const verdict = face ? t.verdictPair(r.won ? face.name[t.lang] : names.of(against[0]), Math.max(r.mine, r.theirs), Math.min(r.mine, r.theirs)) : t.verdict(r, players, leaders);
  // Read aloud: with several others, their last moves, which no turn of the person's came to tell; who picked the
  // table up at the very end; then the result.
  const last = g.log[g.log.length - 1];
  const left = last ? justAfter(last.before, last.move) : null;
  const swept = left?.loose.length && left.lastCapturer >= 0 ? t.sweep(face ? personAt(g.saved, left.lastCapturer).name[t.lang] : left.lastCapturer === me ? null : names.of(left.lastCapturer), left.loose.length)[0] : '';
  const result = useRef<string[]>([]);
  const lately = duel ? [] : roundOf(g.log, me, g.s.deal).map((e) => `${names.of(e.seat)} ${t.did(e.before, e.move, names)[0]}`);
  result.current = [...lately, swept, `${verdict}.`, ...(players === 3 ? [t.rank(r, leaders)] : [])].filter(Boolean);
  return (
    <>
      <main ref={root} className={`accueil fin${r.won ? ' victoire' : ''}${counting ? ' compte' : ''}`} inert={journal} style={{ '--coul': `var(--${guest.cle.split('-')[0]})` } as CSSProperties}>
        <div className="barre">
          <button type="button" className="ico" onClick={onHome} aria-label={t.back}>
            <Icon name="retour" />
          </button>
          <p className="titre">{t.over}</p>
          <button type="button" className="ico" onClick={() => setJournal(true)} aria-label={t.journal}>
            <Icon name="journal" />
          </button>
        </div>
        <div className={`scene${people ? ' deux' : ''}`}>
          <span className="bord" />
          {face && <Face cle={face.cle} initiale={face.initiale} />}
          <Face cle={guest.cle} initiale={guest.initiale} mood={r.won ? 'aie' : r.first.includes(me) ? '' : 'content'} />
          {line && (
            <p className="bulle">
              <Rich text={line} t={t} />
            </p>
          )}
        </div>
        <h1 className="verdict" tabIndex={-1} ref={title}>
          <span>{verdict}</span>
          {counting && <b aria-hidden="true">{heads.map((_, i) => soFar(i)).join(' · ')}</b>}
        </h1>
        {players === 3 && <p className="rang-final">{t.rank(r, leaders)}</p>}
        {score?.beatenBy && score.beatenBy === g.saved.id && <p className="nouveau">{t.newBest(rivalNames, mate, r.mine)}</p>}
        {boast && (
          <p className="replique" style={{ '--coul': `var(--${winner!.cle.split('-')[0]})` } as CSSProperties}>
            <b>{winner!.name[t.lang]}</b>
            <span className="bulle">
              <Rich text={boast} t={t} />
            </span>
          </p>
        )}
        {!people && (
          <p className="belle">
            <Rich text={best ? t.best(t.mine(best.before, best.move, names)[0]) : t.noBest} t={t} />
          </p>
        )}
        <table className={`decompte${players === 3 ? ' trois' : ''}`}>
          <thead>
            <tr>
              {players === 3 && <td />}
              <th scope="col" data-ajuste>{heads[0]}</th>
              {players !== 3 && <td />}
              {heads.slice(1).map((x) => (
                <th scope="col" data-ajuste key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x, line) => {
              const cell = (i: number) => (
                <td key={i}>
                  <div>
                    {i === 0 || players === 3 ? <span>{x.sides[i].text}</span> : null}
                    {dots(x.sides[i].points, i, line)}
                    {i > 0 && players !== 3 ? <span>{x.sides[i].text}</span> : null}
                  </div>
                </td>
              );
              const label = (
                <th scope="row" key="label">
                  <Rich text={x.label} t={t} />
                </th>
              );
              return <tr key={x.label}>{players === 3 ? [label, cell(0), cell(1), cell(2)] : [cell(0), label, cell(1)]}</tr>;
            })}
          </tbody>
        </table>
        {g.saved.standIn ? <p className="bilan">{t.notCounted(names.of(g.saved.absent ?? g.saved.levels.findIndex((x) => x === 'master' || x === 'deep')))}</p> : score && !people && <p className="bilan">{t.recordAgainst(rivalNames, mate, score.won, score.played)}</p>}
        {duel && !people && <Picker preset={g.saved.preset} players={2} level={level} onPick={setLevel} record={record} t={t} />}
        <button type="button" className="btn grand" data-ajuste onClick={() => onAgain(duel && !people ? level : undefined)}>
          {!duel || people ? t.againTable : level === across ? t.again(names.of(against[0])) : t.against(personaOf(level).name[t.lang])}
        </button>
        {above && level === across && (
          <button type="button" className="btn grand second" data-ajuste onClick={() => onAgain(above)}>
            {t.against(personaOf(above).name[t.lang])}
          </button>
        )}
        {(!duel || people) && (
          <button type="button" className="btn grand second" data-ajuste onClick={onHome}>
            {t.changeTable}
          </button>
        )}
        {counting && <div className="passe" onClick={skip} />}
      </main>
      <div className="lu" role="status">
        {heard}
      </div>
      {journal && (
        <Sheet title={t.journal} t={t} onClose={() => setJournal(false)}>
          <Journal g={g} me={people ? -1 : me} t={t} names={people ? { me: -1, of: (seat) => personAt(g.saved, seat).name[t.lang] } : names} />
        </Sheet>
      )}
    </>
  );
}
