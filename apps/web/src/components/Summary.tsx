import { scoreDetail, type State } from '@kassino/engine';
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

export function Summary({ s, nameOf, humanSeat, lastCapturer, onRematch, onExit }: Props) {
  const { t } = useI18n();
  const d = scoreDetail(s);
  const seats = humanSeat >= 0 ? [humanSeat, 1 - humanSeat] : [0, 1];
  const [a, b] = seats;
  const major = (xs: number[], pts: number) => seats.map((i) => (xs[i] > xs[1 - i] ? pts : xs[i] === xs[1 - i] ? pts / 2 : 0));
  const spadesPts = s.rules.spadesFivePlus ? seats.map((i) => (d.spades[i] >= 5 ? 1 : 0)) : major(d.spades, 2);
  const rows: [string, string[], number[]][] = [
    [t.scoreCards, seats.map((i) => String(d.cards[i])), major(d.cards, 2)],
    [s.rules.spadesFivePlus ? t.scoreSpadesFive : t.scoreSpades, seats.map((i) => String(d.spades[i])), spadesPts],
    [t.scoreTenD, seats.map((i) => (d.tenDiamonds === i ? '✓' : '')), seats.map((i) => (d.tenDiamonds === i ? 2 : 0))],
    [t.scoreTwoS, seats.map((i) => (d.twoSpades === i ? '✓' : '')), seats.map((i) => (d.twoSpades === i ? 1 : 0))],
    [t.scoreAces, seats.map((i) => String(d.aces[i])), seats.map((i) => d.aces[i])],
  ];
  const pa = d.points[a];
  const pb = d.points[b];
  const verdict =
    pa === pb ? t.draw : humanSeat >= 0 ? (pa > pb ? t.youWin : t.youLose) : t.wins(nameOf(pa > pb ? a : b));
  return (
    <div className="overlay">
      <div className="dialog summary" role="dialog" aria-label={t.gameOver}>
        <h2>{verdict}</h2>
        {lastCapturer >= 0 && <p className="muted">{lastCapturer === humanSeat ? t.lastCaptureYou : t.lastCapture(nameOf(lastCapturer))}</p>}
        <table>
          <thead>
            <tr>
              <th>{t.scoreTitle}</th>
              <th colSpan={2}>{nameOf(a)}</th>
              <th colSpan={2}>{nameOf(b)}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, raw, pts]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="muted">{raw[0]}</td>
                <td className="pts">{fmt(pts[0])}</td>
                <td className="muted">{raw[1]}</td>
                <td className="pts">{fmt(pts[1])}</td>
              </tr>
            ))}
            <tr className="total">
              <td>{t.total}</td>
              <td />
              <td className="pts">{fmt(pa)}</td>
              <td />
              <td className="pts">{fmt(pb)}</td>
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
