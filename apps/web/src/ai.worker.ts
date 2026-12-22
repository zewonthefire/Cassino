// Bots think here, off the main thread. The worker only ever receives a determinized view:
// the opponent's hand and the stock re-dealt at random from the unseen cards.
import { Rng, type Move, type State } from '@kassino/engine';
import { BEST_WEIGHTS, levelBot, makeBot, masterNet, masterSpec, type Bot, type Level, type MasterNet } from '@kassino/bots';
import { loadMasterNet } from '@kassino/bots/master-net';

export interface AiRequest {
  id: number;
  view: State;
  seat: number;
  level: Level;
  seed: number;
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

const masters = new Map<MasterNet, Promise<Bot | null>>();
/** Networks that made a move wait too long: later moves use them only once they are there. */
const late = new Set<MasterNet>();

/** The Master bot, loaded once and kept; null when its network fails to load (asked again at the next move). */
async function master(entry: MasterNet): Promise<Bot | null> {
  let bot = masters.get(entry);
  if (!bot) {
    bot = loadMasterNet(entry).then(
      (net) => makeBot(masterSpec(entry, net, BEST_WEIGHTS)),
      (err) => {
        console.warn('Master network not loaded:', err);
        masters.delete(entry);
        return null;
      },
    );
    masters.set(entry, bot);
  }
  let timer = 0;
  const timeout = new Promise<null>((resolve) => {
    timer = self.setTimeout(() => {
      late.add(entry);
      resolve(null);
    }, late.has(entry) ? 0 : LOAD_WAIT);
  });
  const got = await Promise.race([bot, timeout]);
  clearTimeout(timer);
  return got;
}

async function think({ id, view, seat, level, seed }: AiRequest): Promise<AiAnswer> {
  const rng = new Rng(seed);
  if (level === 'master') {
    const entry = masterNet(view.hands.length, view.rules.preset);
    const bot = entry && (await master(entry));
    if (bot) return { id, move: bot.choose(view, seat, rng), level };
    level = 'sharp';
  }
  return { id, move: levelBot(level).choose(view, seat, rng), level };
}

self.onmessage = async (e: MessageEvent<AiRequest>) => {
  const answer = await think(e.data).catch((err): AiAnswer => {
    console.error(err);
    return { id: e.data.id, level: e.data.level };
  });
  (self as unknown as Worker).postMessage(answer);
};
