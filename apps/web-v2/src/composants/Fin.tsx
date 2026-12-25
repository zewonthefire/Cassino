// The end of a game: who sits there, the count line after line, then the verdict and what comes next.
import { levelsFor } from '@kassino/bots';
import { POINTS, scoreDetail, teamOf } from '@kassino/engine';
import { useEffect, useRef, useState } from 'react';
import { useFit } from '../jeu/ajuster.ts';
import { guestsAt, personAt, placeOf, seatAt, tableOf } from '../jeu/convives.ts';
import { forgetGame, modeOf, recordKey, type Record2 } from '../jeu/memoire.ts';
import { cardsOnly, justAfter, resultOf, rivals, roundOf, type Game } from '../jeu/partie.ts';
import { linesOf, personaOf, type Mood } from '../jeu/personnages.ts';
import { useLayer } from '../jeu/retour.ts';
import { play } from '../jeu/son.ts';
import type { TableLook } from '../jeu/tables.ts';
import { cardsOf } from '../jeu/tour.ts';
import { useStyle } from '../styles/charger.ts';
import { aloud, type Names, type Texts } from '../textes.ts';
import { Dessin, Icon, Rich } from './dessins.tsx';
import { scoresOf } from './Haut.tsx';
import { MainButton, OtherButton, Scene, pageIn, useRoom, type Around } from './Page.tsx';
import { Journal, Sheet } from './Panneaux.tsx';

interface Props {
  g: Game;
  t: Texts;
  table: TableLook;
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

/** The points are counted line by line: before the first one, then for each. The verdict comes after the last (mouvement.md). */
const START = 300;
const LINE = 220;
/** Won by this much, the next character is offered as well. */
const EASY = 6;

export function Fin({ g: ended, t, table, speed, record, onAgain, onHome }: Props) {
  const { people } = ended.saved;
  // Two people on one phone: the first one is on the left, whoever played last.
  const g = people ? { ...ended, saved: { ...ended.saved, seat: people.findIndex((x) => x.n === 1) } } : ended;
  useLayer(onHome, false);
  const root = useRef<HTMLElement>(null);
  const room = useRoom();
  const { etoiles, jeton } = useStyle();
  useFit(root);
  const { players, seat: me } = g.saved;
  const seating = tableOf(g.saved);
  const { guests, partner } = seating;
  const duel = players === 2;
  const across = g.saved.levels[seatAt('face', me, players)] ?? '';
  const face = people && personAt(g.saved, me);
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
  // Whoever won speaks, else an opponent who lost; your partner never does.
  const against = rivals(g);
  const speaker = r.won ? against[0] : (r.first.find((x) => against.includes(x)) ?? against[0]);
  /** Level at the top with one of two others: the third one lost. */
  const third = players === 3 && r.first.length === 2 ? against.find((x) => !r.first.includes(x)) : undefined;
  const guest = guests[speaker]!;
  /** One side alone is ahead of mine: only then does anybody speak as a winner. */
  const beaten = !r.first.includes(me) && new Set(r.first.map((x) => teamOf(g.s, x))).size === 1;
  const leaders = r.first.filter((x) => x !== me).map(names.of);
  // Counted by side, with the tokens of the game: a seat, or a team.
  const tokens = scoresOf(seating, () => 0, t).map((x) => (face && x.seats[0] === me ? { ...x, cle: face.cle, name: face.name[t.lang] } : x));
  const sides = tokens.map((x) => teamOf(g.s, x.seats[0]));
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
  // Line after line, the scores climb with them, then the verdict. A touch or a key goes straight to the end; without
  // motion there is nothing to wait for. Only a win is heard.
  const [counted, setCounted] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? rows.length : -1));
  const counting = counted < rows.length;
  const cheer = r.won || (!!people && r.mine !== r.theirs);
  useEffect(() => {
    if (!counting) {
      if (cheer) play('victoire');
      return;
    }
    const next = setTimeout(() => {
      if (cheer && rows[counted + 1]?.sides.some((x) => x.points)) play('point', false, counted + 1);
      setCounted(counted + 1);
    }, (counted < 0 ? START : LINE) / speed);
    return () => clearTimeout(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counted]);
  const skip = () => setCounted(rows.length);
  useEffect(() => {
    if (!counting) return;
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counting]);
  const soFar = (side: number) => rows.slice(0, counted + 1).reduce((n, x) => n + x.sides[side].points, 0);
  const ladder = levelsFor(2, g.saved.preset).filter((x) => x !== 'deep') as string[];
  /** Won easily: whoever is one step above. */
  const above = duel && !people && r.won && r.mine - r.theirs >= EASY ? ladder[ladder.indexOf(across) + 1] : undefined;
  const worth = (cards: number[]) => cards.length + 3 * cards.reduce((n, c) => n + POINTS[c], 0);
  const best = g.log.filter((e) => e.seat === me && e.move.type === 'capture').sort((a, b) => worth(cardsOf(b.before, b.move)) - worth(cardsOf(a.before, a.move)))[0];
  const talker = r.won || beaten ? speaker : third;
  const line = people || talker === undefined ? '' : linesOf(guests[talker]!.level, t.lang, beaten ? 'won' : 'lost')[g.saved.seed % 2];
  /** Two people: the winner has the last word, with the character whose face they chose. */
  const winner = people && r.mine !== r.theirs ? (r.won ? face! : guest) : null;
  const boast = winner && (winner.level[1] === '=' ? linesOf(winner.level.slice(2), t.lang, 'won') : t.pair.won)[g.saved.seed % 2];
  const score = record[recordKey(players, (p) => g.saved.levels[seatAt(p, me, players)])];
  // Results are kept by level: whoever came this time, the others of the level share them.
  const levelName = (seat: number) => personaOf(g.saved.levels[seat]).level[t.lang];
  const rivalLevels = players === 3 ? against.map(levelName) : [levelName(against[0])];
  const mateLevel = partner === null ? null : levelName(partner);
  const verdict = face ? t.verdictPair(r.won ? face.name[t.lang] : names.of(against[0]), Math.max(r.mine, r.theirs), Math.min(r.mine, r.theirs)) : t.verdict(r, players, leaders);
  // Read aloud: with several others, their last moves, which no turn of the person's came to tell; who picked the
  // table up at the very end; then the result.
  const last = g.log[g.log.length - 1];
  const left = last ? justAfter(last.before, last.move) : null;
  const swept = left?.loose.length && left.lastCapturer >= 0 ? t.sweep(face ? personAt(g.saved, left.lastCapturer).name[t.lang] : left.lastCapturer === me ? null : names.of(left.lastCapturer), left.loose.length)[0] : '';
  const result = useRef<string[]>([]);
  const lately = duel ? [] : roundOf(g.log, me).map((e) => `${names.of(e.seat)} ${t.did(e.before, e.move, names)[0]}`);
  result.current = [...lately, swept, `${verdict}.`, ...(players === 3 ? [t.rank(r, leaders)] : [])].filter(Boolean);
  // Each face says how it went, once everything is counted.
  const moodOf = (seat: number): Mood => (counting ? '' : r.first.length && r.first.some((x) => teamOf(g.s, x) === teamOf(g.s, seat)) ? (new Set(r.first.map((x) => teamOf(g.s, x))).size === 1 ? 'content' : '') : 'aie');
  const around: Around = {};
  const sit = (place: 'gauche' | 'face' | 'droite', seat: number, says?: string | false | null) => {
    const x = seat === me ? face! : guests[seat]!;
    around[place] = { cle: x.cle, initiale: x.initiale, name: x.name[t.lang], mood: moodOf(seat), cards: false, says: !counting && says && <Rich text={says} t={t} /> };
  };
  if (face) {
    sit('gauche', me, r.won && boast);
    sit('droite', against[0], !r.won && boast);
  } else guests.forEach((x, seat) => x && sit(placeOf(seat, me, players) as 'face', seat, seat === talker && line));
  const w = room.grand ? 540 : room.W - 24;
  const h = room.grand ? 360 : Math.min(300, Math.max(150, room.H * 0.25));
  return (
    <>
      <main ref={root} {...pageIn(room, `fin${r.won ? ' victoire' : ''}${counting ? ' compte' : ''}`)} inert={journal}>
        <header className="haut-page">
          <button type="button" className="rond" onClick={onHome} aria-label={t.back}>
            <Icon name="retour" />
          </button>
          <p>{t.over}</p>
          <button type="button" className="rond" onClick={() => setJournal(true)} aria-label={t.journal}>
            <Icon name="journal" />
          </button>
        </header>
        <div className="cote-scene">
          <Scene w={w} h={h} text={room.text} around={around} table={table} />
          <h1 className="verdict apres" tabIndex={-1} ref={title}>{verdict}</h1>
          {players === 3 && <p className="rang-final apres">{t.rank(r, leaders)}</p>}
          {score?.beatenBy && score.beatenBy === g.saved.id && <p className="nouveau apres">{t.newBest(rivalLevels, mateLevel, r.mine)}</p>}
        </div>
        <div className="cote-choix">
          <table className={players === 3 ? 'trois' : undefined}>
            <thead>
              <tr>
                {tokens.flatMap((x, i) => [
                  ...((players === 3 ? i === 0 : i === 1) ? [<td key="label" className="en-jeu">{players === 3 && cardsOnly(g.s) && t.outOf}</td>] : []),
                  <th scope="col" key={x.key}>
                    <span className={`jeton de-${x.cle}`}>
                      <Dessin html={jeton(x.camp)} />
                      <b className="chiffre">{soFar(i)}</b>
                      <span className="qui" {...(players === 3 && { 'data-ajuste': 'noms', 'data-pousse': true })}>{x.name}</span>
                    </span>
                  </th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {rows.map((x, line) => {
                const cell = ({ text, points }: Row['sides'][number], i: number) => (
                  <td key={i}>
                    {/* Three columns have no room for more than two stars: "3★" says it all. */}
                    {text && !(players === 3 && points > 2) && <span>{text}</span>}
                    {points > 0 && <Dessin html={players === 3 ? etoiles(points) : etoiles(1).replace(/<svg.*<\/svg>/, (x) => x.repeat(points))} />}
                    {points > 0 && <span className="lu">{t.points(points)}</span>}
                    {!text && !points && <span className="rien">–</span>}
                  </td>
                );
                const label = (
                  <th scope="row" key="label">
                    <Rich text={x.label} t={t} />
                  </th>
                );
                const cells = x.sides.map(cell);
                return (
                  <tr key={x.label} className={line <= counted ? 'vu' : undefined}>
                    {players === 3 ? [label, ...cells] : [cells[0], label, cells[1]]}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!people && (
            <p className="belle apres">
              <Rich text={best ? t.best(t.mine(best.before, best.move, names)[0]) : t.noBest} t={t} />
            </p>
          )}
          {g.saved.standIn ? <p className="bilan apres">{t.notCounted(names.of(g.saved.absent ?? g.saved.levels.findIndex((x) => x === 'master' || x === 'deep')))}</p> : score && !people && <p className="bilan apres">{t.recordAgainst(rivalLevels, mateLevel, score.won, score.played)}</p>}
        </div>
        <footer>
          <MainButton onClick={() => onAgain()}>{!duel || people ? t.againTable : t.again(names.of(against[0]))}</MainButton>
          {above ? <OtherButton onClick={() => onAgain(above)}>{t.against(guestsAt(2, () => above, g.saved.turn)[0].name[t.lang])}</OtherButton> : <OtherButton onClick={onHome}>{duel && !people ? t.changeOne : t.changeTable}</OtherButton>}
        </footer>
        {counting && <div className="passe" onClick={skip} />}
      </main>
      <div className="lu" role="status">
        {heard}
      </div>
      {journal && (
        <Sheet title={t.journal} kind="journal" t={t} onClose={() => setJournal(false)}>
          <Journal g={g} me={people ? -1 : me} t={t} names={people ? { me: -1, of: (seat) => personAt(g.saved, seat).name[t.lang] } : names} />
        </Sheet>
      )}
    </>
  );
}
