import { useEffect, useMemo, useState } from 'react';
import { RANK, SPADE, moveKey, unseenCards, type Build, type Move, type State } from '@kassino/engine';
import { useI18n } from '../i18n.ts';
import { describeMove, moveItems } from '../game/describe.ts';
import { askBot } from '../game/ai.ts';
import { useGame, type GameConfig } from '../game/useGame.ts';
import { Card } from './Card.tsx';
import { Summary } from './Summary.tsx';

interface Props {
  cfg: GameConfig;
  onExit: () => void;
  fourColours: boolean;
}

export function Game({ cfg, onExit, fourColours }: Props) {
  const { t } = useI18n();
  const g = useGame(cfg);
  const { s } = g;
  const [selCard, setSelCard] = useState<number | null>(null);
  const [selItems, setSelItems] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<Move | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [tracker, setTracker] = useState(() => localStorage.getItem('kassino.tracker') === '1');
  const [hint, setHint] = useState<Move | null>(null);
  const [readySeat, setReadySeat] = useState<number | null>(cfg.mode === 'local' ? null : -1);

  const side0 = g.side0Seat;
  const nameOf = (seat: number) => {
    if (cfg.mode === 'local') return t.player(seat === side0 ? 1 : 2);
    return g.humans.includes(seat) ? t.you : t.computer;
  };
  // The seat shown at the bottom: the human in solo play, the player to move in local play.
  const me = cfg.mode === 'local' ? s.toMove : g.humans[0];
  const opp = 1 - me;
  const myTurn = !s.done && s.toMove === me && g.humans.includes(me) && !g.thinking;
  const hidden = cfg.mode === 'local' && !s.done && readySeat !== s.toMove;

  // Reset the selection whenever the position changes.
  useEffect(() => {
    setSelCard(null);
    setSelItems(new Set());
    setHover(null);
    setHint(null);
  }, [s]);

  useEffect(() => localStorage.setItem('kassino.tracker', tracker ? '1' : '0'), [tracker]);

  const moves = myTurn ? g.legal : [];
  const itemsOf = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const m of moves) map.set(moveKey(m), moveItems(s, m));
    return map;
  }, [moves, s]);

  const cardMoves = selCard === null ? [] : moves.filter((m) => m.card === selCard);
  const candidates = cardMoves.filter((m) => {
    const items = itemsOf.get(moveKey(m))!;
    for (const it of selItems) if (!items.has(it)) return false;
    return true;
  });
  const exact = (m: Move) => itemsOf.get(moveKey(m))!.size === selItems.size;
  candidates.sort((a, b) => Number(exact(b)) - Number(exact(a)));
  const tappable = new Set<string>();
  for (const m of candidates) for (const it of itemsOf.get(moveKey(m))!) tappable.add(it);
  const glowItems = hover ? moveItems(s, hover) : hint ? moveItems(s, hint) : new Set<string>();
  const playableCards = new Set(moves.map((m) => m.card));

  const toggleItem = (key: string) => {
    setSelItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const pickHand = (c: number) => {
    if (!myTurn) return;
    setSelItems(new Set());
    setSelCard((prev) => (prev === c ? null : c));
  };

  const play = (m: Move) => {
    g.play(m);
  };

  const askHint = async () => {
    if (!myTurn) return;
    const m = await askBot(s, 'regular', (Math.random() * 2 ** 32) >>> 0);
    setHint(m);
    setSelCard(m.card);
    setSelItems(new Set());
  };

  const last = g.log[g.log.length - 1];
  const lastText = last
    ? g.humans.includes(last.seat) && cfg.mode === 'solo'
      ? t.youDid(describeMove(last.before, last.move, t))
      : t.botDid(nameOf(last.seat), describeMove(last.before, last.move, t))
    : '';
  const freshBuildValue = last && (last.move.type === 'build' || last.move.type === 'takeover') ? last.move.value : last?.move.preValue || -1;
  const freshLoose = last && last.move.type === 'discard' ? last.move.card : -1;

  const status = s.done
    ? t.gameOver
    : g.thinking
      ? t.theirTurn(nameOf(s.toMove))
      : myTurn
        ? cfg.mode === 'local'
          ? t.turnOf(nameOf(me))
          : t.yourTurn
        : t.turnOf(nameOf(s.toMove));

  return (
    <div className={`game ${fourColours ? 'four' : ''}`}>
      <header className="topbar">
        <button type="button" className="ghost" onClick={onExit} aria-label={t.back}>
          ←
        </button>
        <div className="status">
          <strong>{status}</strong>
          <span>
            {t.deal(s.deal)}
            {s.stock.length ? ` · ${t.stock(s.stock.length)}` : ''}
          </span>
        </div>
        <div className="match" title={t.matchScore}>
          {g.wins[0]} – {g.wins[1]}
        </div>
      </header>

      <section className="seat opponent" aria-label={nameOf(opp)}>
        <div className="who">
          <span className="name">{nameOf(opp)}</span>
          {cfg.mode === 'solo' && <span className="badge">{t.levels[cfg.level]}</span>}
        </div>
        <div className="backs" aria-label={`${s.hands[opp].length}`}>
          {s.hands[opp].map((_, i) => (
            <Card key={i} faceDown small style={{ marginLeft: i ? -26 : 0 }} />
          ))}
          <span className="count">{s.hands[opp].length}</span>
        </div>
        <Pile s={s} seat={opp} stealable={tappable} glow={glowItems} selected={selItems} onSteal={toggleItem} label={t.pile} t={t} />
      </section>

      <section className="table" aria-label={t.table}>
        {s.loose.length === 0 && s.builds.length === 0 && <p className="empty">{t.emptyTable}</p>}
        {s.builds.map((b) => (
          <BuildView
            key={`${b.owner}-${b.value}`}
            b={b}
            ownerName={nameOf(b.owner)}
            mine={b.owner === me}
            active={tappable.has(`B:${b.value}`)}
            selected={selItems.has(`B:${b.value}`)}
            glow={glowItems.has(`B:${b.value}`)}
            fresh={b.value === freshBuildValue}
            onClick={() => toggleItem(`B:${b.value}`)}
          />
        ))}
        {s.loose
          .slice()
          .sort((a, b) => RANK[a] - RANK[b] || a - b)
          .map((c) => {
            const key = `L:${c}`;
            const active = tappable.has(key);
            return (
              <Card
                key={c}
                id={c}
                active={active}
                selected={selItems.has(key)}
                glow={glowItems.has(key)}
                fresh={c === freshLoose}
                onClick={active || selItems.has(key) ? () => toggleItem(key) : undefined}
              />
            );
          })}
      </section>

      {lastText && (
        <p className="lastmove" aria-live="polite">
          {lastText}
          {last?.secondDeal && <em> · {t.secondDeal}</em>}
        </p>
      )}

      <section className="seat me" aria-label={nameOf(me)}>
        <div className="who">
          <span className="name">{nameOf(me)}</span>
          <button type="button" className="ghost small" onClick={() => setShowLog((v) => !v)}>
            {t.history}
          </button>
          <button type="button" className="ghost small" onClick={() => setTracker((v) => !v)} aria-pressed={tracker}>
            {t.tracker}
          </button>
          {cfg.mode === 'solo' && (
            <button type="button" className="ghost small" onClick={askHint} disabled={!myTurn}>
              {t.hint}
            </button>
          )}
        </div>
        <Pile s={s} seat={me} stealable={new Set()} glow={new Set()} selected={new Set()} onSteal={() => {}} label={t.pile} t={t} />
      </section>

      {tracker && !hidden && <Tracker s={s} seat={me} />}

      <section className="moves" aria-live="polite">
        {myTurn && selCard === null && <p className="help">{t.pickCard}</p>}
        {myTurn && selCard !== null && (
          <>
            {hint && hint.card === selCard && <p className="help hint">{t.hintText(describeMove(s, hint, t))}</p>}
            {candidates.length === 0 ? (
              <p className="help">{t.noMoveForSelection}</p>
            ) : (
              <>
                {selItems.size === 0 && cardMoves.length > 1 && <p className="help">{t.pickTargets}</p>}
                <ul>
                  {candidates.map((m) => (
                    <li key={moveKey(m)}>
                      <button
                        type="button"
                        className={`move ${exact(m) ? 'exact' : ''} ${hint && moveKey(hint) === moveKey(m) ? 'hinted' : ''}`}
                        onMouseEnter={() => setHover(m)}
                        onMouseLeave={() => setHover(null)}
                        onFocus={() => setHover(m)}
                        onBlur={() => setHover(null)}
                        onClick={() => play(m)}
                      >
                        {describeMove(s, m, t)}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {selItems.size > 0 && (
              <button type="button" className="ghost small" onClick={() => setSelItems(new Set())}>
                {t.clear}
              </button>
            )}
          </>
        )}
      </section>

      <section className="hand" aria-label={t.you}>
        {hidden ? (
          s.hands[me].map((_, i) => <Card key={i} faceDown />)
        ) : (
          s.hands[me]
            .slice()
            .sort((a, b) => RANK[a] - RANK[b] || a - b)
            .map((c) => (
              <Card
                key={c}
                id={c}
                selected={selCard === c}
                active={myTurn && playableCards.has(c)}
                glow={hint?.card === c}
                onClick={myTurn ? () => pickHand(c) : undefined}
              />
            ))
        )}
      </section>

      {showLog && <Log entries={g.log} nameOf={nameOf} onClose={() => setShowLog(false)} />}

      {hidden && (
        <div className="overlay">
          <div className="dialog">
            <p>{t.passDevice(nameOf(s.toMove))}</p>
            {lastText && <p className="muted">{lastText}</p>}
            <button type="button" className="primary" onClick={() => setReadySeat(s.toMove)}>
              {t.ready}
            </button>
          </div>
        </div>
      )}

      {s.done && <Summary s={s} nameOf={nameOf} humanSeat={cfg.mode === 'solo' ? g.humans[0] : -1} lastCapturer={s.lastCapturer} onRematch={g.restart} onExit={onExit} />}
    </div>
  );
}

function Pile({
  s,
  seat,
  stealable,
  glow,
  selected,
  onSteal,
  label,
  t,
}: {
  s: State;
  seat: number;
  stealable: Set<string>;
  glow: Set<string>;
  selected: Set<string>;
  onSteal: (key: string) => void;
  label: string;
  t: ReturnType<typeof useI18n>['t'];
}) {
  const pile = s.piles[seat];
  const shown = pile.slice(-4);
  const spades = pile.reduce((n, c) => n + SPADE[c], 0);
  return (
    <div className="pile" aria-label={label}>
      <div className="stack">
        {shown.length === 0 && <div className="card small placeholder" />}
        {shown.map((c, i) => {
          const key = `P:${c}`;
          const active = stealable.has(key);
          return (
            <Card
              key={c}
              id={c}
              small
              active={active}
              glow={glow.has(key)}
              selected={selected.has(key)}
              onClick={active || selected.has(key) ? () => onSteal(key) : undefined}
              style={{ marginLeft: i ? -30 : 0, zIndex: i }}
            />
          );
        })}
      </div>
      <span className="muted">{t.cardsTaken(pile.length, spades)}</span>
    </div>
  );
}

function BuildView({
  b,
  ownerName,
  mine,
  active,
  selected,
  glow,
  fresh,
  onClick,
}: {
  b: Build;
  ownerName: string;
  mine: boolean;
  active: boolean;
  selected: boolean;
  glow: boolean;
  fresh: boolean;
  onClick: () => void;
}) {
  const { t } = useI18n();
  const cls = ['build', mine ? 'mine' : 'theirs', active && 'active', selected && 'selected', glow && 'glow', fresh && 'fresh'].filter(Boolean).join(' ');
  const body = (
    <>
      <span className="value">{b.value}</span>
      <span className="cards">
        {b.cards.map((c, i) => (
          <Card key={c} id={c} small style={{ marginLeft: i ? -34 : 0 }} />
        ))}
      </span>
      <span className="meta">
        {t.owner(ownerName)}
        {b.sets >= 2 ? ` · 🔒 ${t.locked}` : ''}
      </span>
    </>
  );
  return active || selected ? (
    <button type="button" className={cls} onClick={onClick} aria-label={`${t.build(b.value)}, ${t.owner(ownerName)}`}>
      {body}
    </button>
  ) : (
    <div className={cls} aria-label={`${t.build(b.value)}, ${t.owner(ownerName)}`}>
      {body}
    </div>
  );
}

function Tracker({ s, seat }: { s: State; seat: number }) {
  const { t } = useI18n();
  const unseen = unseenCards(s, seat);
  const counts = Array.from({ length: 10 }, (_, r) => unseen.filter((c) => RANK[c] === r + 1).length);
  return (
    <div className="tracker" title={t.trackerHint} aria-label={t.trackerHint}>
      {counts.map((n, r) => (
        <span key={r} className={n === 0 ? 'gone' : ''}>
          <b>{r === 0 ? 'A' : r + 1}</b>
          {n}
        </span>
      ))}
    </div>
  );
}

function Log({ entries, nameOf, onClose }: { entries: ReturnType<typeof useGame>['log']; nameOf: (seat: number) => string; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog log" onClick={(e) => e.stopPropagation()}>
        <h2>{t.history}</h2>
        <ol>
          {entries.map((e, i) => (
            <li key={i}>
              <b>{nameOf(e.seat)}</b> — {describeMove(e.before, e.move, t)}
              {e.secondDeal && <div className="muted">{t.secondDeal}</div>}
            </li>
          ))}
        </ol>
        <button type="button" className="primary" onClick={onClose}>
          {t.back}
        </button>
      </div>
    </div>
  );
}
