import { useCallback, useEffect, useRef, useState } from 'react';
import { apply, clone, dealFromDeck, fullDeck, legalMovesExhaustive, makeRules, exactMoveKey, mix, Rng, scoreDetail, teamOf, type Move, type State } from '@kassino/engine';
import { levelFor, type Level, type Order } from '@kassino/bots';
import { askBot } from './ai.ts';

export type Mode = 'solo' | 'local';

export interface GameConfig {
  mode: Mode;
  level: Level;
  preset: 'khasino' | 'pagat';
  /** 2 (default), 3 (you against two computers) or 4 (you and a computer partner, sitting opposite, against two). */
  players?: 2 | 3 | 4;
  /** Old name of the help mode, kept so saved settings still load. */
  aids?: boolean;
  /** "Aide activée" (Alex, 17:41Z): playable cards lit, possible moves explained, hint, card counter. On unless turned off. */
  help?: boolean;
  /** Table sounds. */
  sound?: boolean;
  /** Settings version: 2 once sound became on by default. */
  v?: number;
}

export interface LogEntry {
  seat: number;
  /** State before the move, so the move can be described later in any language. */
  before: State;
  move: Move;
  /** Notes after the move: the second deal started, or the game ended with the last capture. */
  secondDeal?: boolean;
  lastCapture?: number;
}

export interface GameView {
  s: State;
  log: LogEntry[];
  /** Seats a person plays. Solo: one seat. Local: both. */
  humans: number[];
  thinking: boolean;
  /** The level the computers really play at: Sharp when Master has no network for this game or could not load it. */
  level: Level;
  /** Games won per side in this session, indexed by side: 0 = you (or player 1), 1 = opponent (or player 2). */
  wins: [number, number];
  /** Seat of side 0 in the current game (the leader is always seat 0, so sides swap seats between games).
   * With three or four players, side 0 is the person's seat. */
  side0Seat: number;
  /** The computer's chosen move, shown for a moment before it is played. */
  pending: Move | null;
  play: (m: Move) => boolean;
  restart: () => void;
  /** Four players: what the computer partner was asked to do and still follows. */
  order: Order | null;
  setOrder: (o: Order | null) => void;
  legal: Move[];
}

function deal(cfg: GameConfig, seed: number): State {
  // Test hook: a position saved under kassino.debugState is played once instead of a fresh deal.
  try {
    const saved = localStorage.getItem('kassino.debugState');
    if (saved) {
      localStorage.removeItem('kassino.debugState');
      return JSON.parse(saved) as State;
    }
  } catch {
    /* no storage */
  }
  const deck = new Rng(seed).shuffle(fullDeck());
  return dealFromDeck(makeRules(cfg.preset), deck, playersOf(cfg));
}

export const playersOf = (cfg: GameConfig): 2 | 3 | 4 => (cfg.mode === 'local' ? 2 : cfg.players ?? 2);

/** The chosen level, or the one that stands in for it in this mode; the choice itself is kept in cfg.level. */
export const levelOf = (cfg: GameConfig): Level => levelFor(cfg.level, playersOf(cfg), cfg.preset);

/** Who won: 1 when seat's side has strictly the most points, -1 when another side has, 0 on a tie for the most. */
export function resultFor(s: State, seat: number): number {
  const pts = scoreDetail(s).points;
  const mine = pts[teamOf(s, seat)];
  const best = Math.max(...pts.filter((_, i) => i !== teamOf(s, seat)));
  return mine > best ? 1 : mine < best ? -1 : 0;
}

const botDelay = (m: Move) => (m.type === 'discard' ? 450 : 750);
/** How long the computer's move stays lit before it is played. */
const SHOW_MOVE = 900;

/**
 * What remains of an order after a move: "take it" is for the partner's next move, "leave it" lasts as long as the
 * person's build, "protect the points" until the game ends.
 */
export function orderAfter(order: Order | null, before: State, after: State, you: number): Order | null {
  if (!order || after.done) return null;
  if (order === 'take' && before.toMove !== you && teamOf(before, before.toMove) === teamOf(before, you)) return null;
  if (order === 'leave' && !after.builds.some((b) => b.owner === you)) return null;
  return order;
}

/** Can this order be given now? "Leave it" needs a build of yours, "take it" any build. */
export const orderFits = (order: Order, s: State, you: number): boolean =>
  order === 'protect' || (order === 'leave' ? s.builds.some((b) => b.owner === you) : s.builds.length > 0);

export function useGame(cfg: GameConfig): GameView {
  const seedRef = useRef((Math.random() * 2 ** 32) >>> 0);
  // The first leader is random (random first dealer). After that the loser of a game leads.
  const n = playersOf(cfg);
  const [side0Seat, setSide0Seat] = useState(() => (n === 2 ? (seedRef.current & 1 ? 0 : 1) : seedRef.current % n));
  const [s, setS] = useState<State>(() => deal(cfg, seedRef.current));
  const [log, setLog] = useState<LogEntry[]>([]);
  const [thinking, setThinking] = useState(false);
  const [pending, setPending] = useState<Move | null>(null);
  const [wins, setWins] = useState<[number, number]>([0, 0]);
  const [level, setLevel] = useState<Level>(() => levelOf(cfg));
  const [order, setOrder] = useState<Order | null>(null);
  const gameNo = useRef(0);
  const humans = cfg.mode === 'local' ? [0, 1] : [side0Seat];

  const doMove = useCallback((state: State, m: Move) => {
    const next = clone(state);
    apply(next, m);
    const entry: LogEntry = { seat: state.toMove, before: state, move: m };
    if (next.deal !== state.deal) entry.secondDeal = true;
    if (next.done) {
      entry.lastCapture = next.lastCapturer;
      const r = resultFor(next, side0Seat);
      if (r !== 0) setWins((w) => (r > 0 ? [w[0] + 1, w[1]] : [w[0], w[1] + 1]));
    }
    setLog((l) => [...l, entry]);
    setOrder((o) => orderAfter(o, state, next, side0Seat));
    setS(next);
  }, [side0Seat]);

  const legal = s.done ? [] : legalMovesExhaustive(s);

  const play = useCallback((m: Move) => {
    if (s.done || !humans.includes(s.toMove) || thinking) return false;
    const key = exactMoveKey(m);
    if (!legalMovesExhaustive(s).some((x) => exactMoveKey(x) === key)) return false;
    doMove(s, m);
    return true;
  }, [s, humans, thinking, doMove]);

  // Said aloud: the partner follows it, the opponents hear it too. Given while a computer thinks, it makes it think again.
  const heard = n === 4 && !s.done && s.toMove !== side0Seat ? order : null;

  // Bot turns.
  useEffect(() => {
    if (s.done || humans.includes(s.toMove)) return;
    let cancelled = false;
    setThinking(true);
    const started = performance.now();
    const game = gameNo.current;
    // Hashed: with a seed close to the deck's, the first deal the computer imagines looks like the real one.
    askBot(s, levelOf(cfg), mix(seedRef.current, s.ply, 0xb07), heard ? { order: heard, by: side0Seat } : undefined).then(({ move: m, level: played }) => {
      if (!cancelled) setLevel(played);
      // Let the cards be dealt before the computer plays its first card of a deal.
      const dealPause = log.length === 0 || log[log.length - 1].secondDeal ? 1500 : 0;
      // Let the last capture finish its flight to the pile before the next card is shown.
      const prev = log[log.length - 1];
      const capturePause = prev && prev.move.type === 'capture' ? 600 : 0;
      const wait = Math.max(0, botDelay(m) + dealPause + capturePause - (performance.now() - started));
      setTimeout(() => {
        if (cancelled || game !== gameNo.current) return;
        // Light up what the computer is about to use, then play it.
        const shows = m.take.length + m.steals.length + m.pre.length + m.preSteals.length > 0 || m.type !== 'discard';
        if (shows) setPending(m);
        setTimeout(() => {
          if (cancelled || game !== gameNo.current) return;
          setPending(null);
          setThinking(false);
          doMove(s, m);
        }, shows ? SHOW_MOVE : 0);
      }, wait);
    });
    return () => {
      cancelled = true;
      setPending(null);
      setThinking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, cfg.level, cfg.mode, side0Seat, heard]);

  const restart = useCallback(() => {
    // Winner deals, so the loser leads (seat 0). On a draw the same side leads again.
    // With three or four players the deal passes on each game, so the next player in turn order leads.
    let nextSide0 = side0Seat;
    if (n > 2) nextSide0 = (side0Seat + n - 1) % n;
    else if (s.done) {
      const r = resultFor(s, side0Seat);
      if (r > 0) nextSide0 = 1;
      else if (r < 0) nextSide0 = 0;
    }
    gameNo.current++;
    seedRef.current = (Math.random() * 2 ** 32) >>> 0;
    setSide0Seat(nextSide0);
    setLog([]);
    setOrder(null);
    setThinking(false);
    setPending(null);
    setS(deal(cfg, seedRef.current));
  }, [cfg, s, side0Seat, n]);

  return { s, log, humans, thinking, level, wins, side0Seat, pending, play, restart, legal, order, setOrder };
}
