// Bots think here, off the main thread. The worker only ever receives a determinized view:
// the opponent's hand and the stock re-dealt at random from the unseen cards.
import { Rng, type Move, type State } from '@kassino/engine';
import { BEST_WEIGHTS, levelBot, makeBot, masterNet, masterSpec, needsNet, type Level, type MasterNet, type Net, type Said } from '@kassino/bots';
import { loadMasterNet } from '@kassino/bots/master-net';

export interface AiRequest {
  id: number;
  view: State;
  seat: number;
  level: Level;
  seed: number;
  /** What the person asked of their computer partner aloud (four players). */
  said?: Said;
}

export interface AiAnswer {
  id: number;
  /** Missing when the bot failed. */
  move?: Move;
  /** The level that really chose the move: Sharp when Master could not. */
  level: Level;
}

/** How long a move waits for the network the first time; it goes on loading after that. */
const LOAD_WAIT = 12_000;

const nets = new Map<MasterNet, Promise<Net | null>>();
/** Networks that made a move wait too long: later moves use them only once they are there. */
const late = new Set<MasterNet>();

/** A network, loaded once and kept; null when it fails to load (asked again at the next move). */
async function network(entry: MasterNet): Promise<Net | null> {
  let net = nets.get(entry);
  if (!net) {
    net = loadMasterNet(entry).catch((err) => {
      console.warn('Master network not loaded:', err);
      nets.delete(entry);
      return null;
    });
    nets.set(entry, net);
  }
  let timer = 0;
  const timeout = new Promise<null>((resolve) => {
    timer = self.setTimeout(() => {
      late.add(entry);
      resolve(null);
    }, late.has(entry) ? 0 : LOAD_WAIT);
  });
  const got = await Promise.race([net, timeout]);
  clearTimeout(timer);
  return got;
}

async function think({ id, view, seat, level, seed, said }: AiRequest): Promise<AiAnswer> {
  const rng = new Rng(seed);
  if (needsNet(level)) {
    const entry = masterNet(view.hands.length, view.rules.preset);
    const net = entry && (await network(entry));
    if (net) return { id, move: makeBot(masterSpec(entry, net, BEST_WEIGHTS, level === 'deep')).choose(view, seat, rng, said), level };
    level = 'sharp';
  }
  return { id, move: levelBot(level, view.hands.length, view.rules.preset).choose(view, seat, rng, said), level };
}

self.onmessage = async (e: MessageEvent<AiRequest>) => {
  const answer = await think(e.data).catch((err): AiAnswer => {
    console.error(err);
    return { id: e.data.id, level: e.data.level };
  });
  (self as unknown as Worker).postMessage(answer);
};
