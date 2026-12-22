import { scoreDetail, teamOf, type State } from '@kassino/engine';
import { useI18n } from '../i18n.ts';

interface Props {
  s: State;
  nameOf: (seat: number) => string;
  /** The person's seat in solo play, or -1 in local play. */
  humanSeat: number;
  lastCapturer: number;
  onRematch: () => void;
  onExit: () => void;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Points of a majority among the sides: 2 to a single leader, 1 each to two tied leaders, none otherwise. */
function majority(xs: number[], sides: number[]): number[] {
  const best = Math.max(...sides.map((i) => xs[i]));
  const leaders = sides.filter((i) => xs[i] === best);
  return sides.map((i) => (xs[i] !== best ? 0 : leaders.length === 1 ? 2 : leaders.length === 2 ? 1 : 0));
}

export function Summary({ s, nameOf, humanSeat, lastCapturer, onRematch, onExit }: Props) {
  const { t } = useI18n();
  const d = scoreDetail(s);
  const n = s.hands.length;
  const count = d.points.length;
  // Columns are sides (a team in a four), the person's side first.
  const first = humanSeat >= 0 ? teamOf(s, humanSeat) : 0;
  const sides = Array.from({ length: count }, (_, k) => (first + k) % count);
  const seatsOf = (side: number) => s.hands.map((_, seat) => seat).filter((seat) => teamOf(s, seat) === side);
  const sideName = (side: number) => {
    if (n === 4 && count === 2) return side === first && humanSeat >= 0 ? t.yourTeam : t.theirTeam;
    return nameOf(seatsOf(side)[0]);
  };
  const majorities = count !== 3 || !!s.rules.threeWayMajorities;
  const none = sides.map(() => 0);
  const rows: [string, string[], number[]][] = [];
  if (majorities) rows.push([t.scoreCards, sides.map((i) => String(d.cards[i])), majority(d.cards, sides)]);
  if (s.rules.spadesFivePlus) rows.push([t.scoreSpadesFive, sides.map((i) => String(d.spades[i])), sides.map((i) => (d.spades[i] >= 5 ? 1 : 0))]);
  else if (majorities) rows.push([t.scoreSpades, sides.map((i) => String(d.spades[i])), majority(d.spades, sides)]);
  if (!majorities) {
    rows.push([t.scoreCardsPlain, sides.map((i) => String(d.cards[i])), none]);
    if (!s.rules.spadesFivePlus) rows.push([t.scoreSpadesPlain, sides.map((i) => String(d.spades[i])), none]);
  }
  rows.push(
    [t.scoreTenD, sides.map((i) => (d.tenDiamonds === i ? '✓' : '')), sides.map((i) => (d.tenDiamonds === i ? 2 : 0))],
    [t.scoreTwoS, sides.map((i) => (d.twoSpades === i ? '✓' : '')), sides.map((i) => (d.twoSpades === i ? 1 : 0))],
    [t.scoreAces, sides.map((i) => String(d.aces[i])), sides.map((i) => d.aces[i])],
  );
  const best = Math.max(...d.points);
  const winners = sides.filter((i) => d.points[i] === best);
  let verdict: string;
  if (winners.length > 1) verdict = t.draw;
  else if (humanSeat < 0) verdict = t.wins(sideName(winners[0]));
  else if (n === 4 && count === 2) verdict = winners[0] === first ? t.partnerWins : t.partnerLoses;
  else verdict = winners[0] === first ? t.youWin : n === 2 ? t.youLose : t.wins(sideName(winners[0]));
  return (
    <div className="overlay">
      <div className="dialog summary" role="dialog" aria-label={t.gameOver}>
        <h2>{verdict}</h2>
        {lastCapturer >= 0 && <p className="muted">{lastCapturer === humanSeat ? t.lastCaptureYou : t.lastCapture(nameOf(lastCapturer))}</p>}
        <table>
          <thead>
            <tr>
              <th>{t.scoreTitle}</th>
              {sides.map((i) => (
                <th key={i} colSpan={2}>
                  {sideName(i)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, raw, pts]) => (
              <tr key={label}>
                <td>{label}</td>
                {sides.map((i, k) => [
                  <td key={`r${i}`} className="muted">
                    {raw[k]}
                  </td>,
                  <td key={`p${i}`} className="pts">
                    {fmt(pts[k])}
                  </td>,
                ])}
              </tr>
            ))}
            <tr className="total">
              <td>{t.total}</td>
              {sides.map((i) => [<td key={`r${i}`} />, <td key={`p${i}`} className="pts">{fmt(d.points[i])}</td>])}
            </tr>
          </tbody>
        </table>
        <div className="actions">
          <button type="button" className="primary" onClick={onRematch}>
            {t.rematch}
          </button>
          <button type="button" className="ghost" onClick={onExit}>
            {t.settings}
          </button>
        </div>
      </div>
    </div>
  );
}
