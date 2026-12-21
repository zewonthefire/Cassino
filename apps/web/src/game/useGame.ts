import { useCallback, useEffect, useRef, useState } from 'react';
import { apply, clone, dealFromDeck, fullDeck, legalMovesExhaustive, makeRules, exactMoveKey, Rng, score, type Move, type State } from '@kassino/engine';
import type { Level } from '@kassino/bots';
import { askBot } from './ai.ts';

export type Mode = 'solo' | 'local';

export interface GameConfig {
  mode: Mode;
  level: Level;
  preset: 'khasino' | 'pagat';
  /** Teaching mode: card tracker, move history and hint button. Off by default, since remembering cards is part of the game. */
  aids?: boolean;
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
  /** Games won per side in this session, indexed by side: 0 = you (or player 1), 1 = opponent (or player 2). */
  wins: [number, number];
  /** Seat of side 0 in the current game (the leader is always seat 0, so sides swap seats between games). */
  side0Seat: number;
  /** The computer's chosen move, shown for a moment before it is played. */
  pending: Move | null;
  play: (m: Move) => boolean;
  restart: () => void;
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
  return dealFromDeck(makeRules(cfg.preset), deck);
}

const botDelay = (m: Move) => (m.type === 'discard' ? 450 : 750);
/** How long the computer's move stays lit before it is played. */
const SHOW_MOVE = 750;

export function useGame(cfg: GameConfig): GameView {
  const seedRef = useRef((Math.random() * 2 ** 32) >>> 0);
  // The first leader is random (random first dealer). After that the loser of a game leads.
  const [side0Seat, setSide0Seat] = useState(() => (seedRef.current & 1 ? 0 : 1));
  const [s, setS] = useState<State>(() => deal(cfg, seedRef.current));
  const [log, setLog] = useState<LogEntry[]>([]);
  const [thinking, setThinking] = useState(false);
  const [pending, setPending] = useState<Move | null>(null);
  const [wins, setWins] = useState<[number, number]>([0, 0]);
  const gameNo = useRef(0);
  const humans = cfg.mode === 'local' ? [0, 1] : [side0Seat];

  const doMove = useCallback((state: State, m: Move) => {
    const next = clone(state);
    apply(next, m);
    const entry: LogEntry = { seat: state.toMove, before: state, move: m };
    if (next.deal !== state.deal) entry.secondDeal = true;
    if (next.done) {
      entry.lastCapture = next.lastCapturer;
      const p = score(next);
      const side0 = p[side0Seat];
      const side1 = p[1 - side0Seat];
      if (side0 !== side1) setWins((w) => (side0 > side1 ? [w[0] + 1, w[1]] : [w[0], w[1] + 1]));
    }
    setLog((l) => [...l, entry]);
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

  // Bot turns.
  useEffect(() => {
    if (s.done || humans.includes(s.toMove)) return;
    let cancelled = false;
    setThinking(true);
    const started = performance.now();
    const game = gameNo.current;
    askBot(s, cfg.level, (seedRef.current + s.ply * 7919) >>> 0).then((m) => {
      // Let the cards be dealt before the computer plays its first card of a deal.
      const dealPause = log.length === 0 || log[log.length - 1].secondDeal ? 1500 : 0;
      const wait = Math.max(0, botDelay(m) + dealPause - (performance.now() - started));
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
  }, [s, cfg.level, cfg.mode, side0Seat]);

  const restart = useCallback(() => {
    // Winner deals, so the loser leads (seat 0). On a draw the same side leads again.
    let nextSide0 = side0Seat;
    if (s.done) {
      const p = score(s);
      if (p[side0Seat] > p[1 - side0Seat]) nextSide0 = 1;
      else if (p[side0Seat] < p[1 - side0Seat]) nextSide0 = 0;
    }
    gameNo.current++;
    seedRef.current = (Math.random() * 2 ** 32) >>> 0;
    setSide0Seat(nextSide0);
    setLog([]);
    setThinking(false);
    setPending(null);
    setS(deal(cfg, seedRef.current));
  }, [cfg, s, side0Seat]);

  return { s, log, humans, thinking, wins, side0Seat, pending, play, restart, legal };
}
