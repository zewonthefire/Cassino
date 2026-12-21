import { determinize, Rng, type Move, type State } from '@kassino/engine';
import type { Level } from '@kassino/bots';
import type { AiRequest } from '../ai.worker.ts';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (m: Move) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../ai.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; move: Move }>) => {
      const done = pending.get(e.data.id);
      pending.delete(e.data.id);
      done?.(e.data.move);
    };
  }
  return worker;
}

/** Asks a bot for a move. The real state never leaves this thread; the worker gets a determinized view. */
export function askBot(real: State, level: Level, seed: number): Promise<Move> {
  const seat = real.toMove;
  const view = determinize(real, seat, new Rng(seed ^ 0x9e3779b9));
  const id = nextId++;
  const req: AiRequest = { id, view, seat, level, seed };
  return new Promise((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage(req);
  });
}
