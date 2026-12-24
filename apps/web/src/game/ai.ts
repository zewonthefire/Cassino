import { determinize, Rng, type Move, type State } from '@kassino/engine';
import { levelBot, needsNet, type Level, type Said } from '@kassino/bots';
import type { AiAnswer, AiRequest } from '../ai.worker.ts';

export interface BotMove {
  move: Move;
  /** The level that really chose the move: Sharp when Master could not play. */
  level: Level;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { req: AiRequest; done: (m: BotMove) => void }>();

/** The worker did not answer: choose the move on this thread, so that the game goes on. */
function answerHere(id: number): void {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  const { view, seat, seed, said } = p.req;
  const level = needsNet(p.req.level) ? 'sharp' : p.req.level;
  p.done({ move: levelBot(level, view.hands.length, view.rules.preset).choose(view, seat, new Rng(seed), said), level });
}

function getWorker(): Worker {
  if (!worker) {
    const w = new Worker(new URL('../ai.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<AiAnswer>) => {
      const { id, move, level } = e.data;
      if (!move) return answerHere(id);
      const p = pending.get(id);
      pending.delete(id);
      p?.done({ move, level });
    };
    // The worker's script did not load, or it crashed: the next request starts a new one.
    w.onerror = () => {
      w.terminate();
      if (worker === w) worker = null;
      for (const id of [...pending.keys()]) answerHere(id);
    };
    worker = w;
  }
  return worker;
}

/**
 * Asks a bot for a move. The real state never leaves this thread; the worker gets a determinized view.
 * `said`: what the person asked of their computer partner aloud; every computer at the table hears it.
 */
export function askBot(real: State, level: Level, seed: number, said?: Said): Promise<BotMove> {
  const seat = real.toMove;
  const view = determinize(real, seat, new Rng(seed ^ 0x9e3779b9));
  const id = nextId++;
  const req: AiRequest = { id, view, seat, level, seed, said };
  return new Promise((done) => {
    pending.set(id, { req, done });
    getWorker().postMessage(req);
  });
}
