// Bots think here, off the main thread. The worker only ever receives a determinized view:
// the opponent's hand and the stock re-dealt at random from the unseen cards.
import { Rng, type State } from '@kassino/engine';
import { makeBot, type Level } from '@kassino/bots';

export interface AiRequest {
  id: number;
  view: State;
  seat: number;
  level: Level;
  seed: number;
}

self.onmessage = (e: MessageEvent<AiRequest>) => {
  const { id, view, seat, level, seed } = e.data;
  const move = makeBot(level).choose(view, seat, new Rng(seed));
  (self as unknown as Worker).postMessage({ id, move });
};
