// AI opponents, trained in the self-play lab (apps/lab). A bot only ever receives determinize(state, seat).
import { makeBot, type Bot, type BotSpec } from './bots.ts';
import { weightsToArray } from './features.ts';
import { masterNet } from './master.ts';
import best from '../weights/best.json' with { type: 'json' };
import d3 from '../weights/regular-d3.json' with { type: 'json' };
import d4 from '../weights/regular-d4.json' with { type: 'json' };
import p2 from '../weights/regular-p2.json' with { type: 'json' };
import p3 from '../weights/regular-p3.json' with { type: 'json' };
import p4 from '../weights/regular-p4.json' with { type: 'json' };

export * from './bots.ts';
export * from './features.ts';
export * from './encoding.ts';
export * from './net.ts';
export * from './master.ts';
export * from './orders.ts';

/** The levels offered in the game, weakest first. `deep` is Master looking further ahead, on trial. */
export type Level = 'rookie' | 'casual' | 'regular' | 'sharp' | 'master' | 'deep';
export const LEVELS: Level[] = ['rookie', 'casual', 'regular', 'sharp', 'master', 'deep'];
/** The levels that need a network. */
export type NetLevel = 'master' | 'deep';
export const needsNet = (level: Level): level is NetLevel => level === 'master' || level === 'deep';

/** Master needs a network trained for this game; without one it is not offered. */
export function levelsFor(players: number, preset: string): Level[] {
  return LEVELS.filter((l) => !needsNet(l) || masterNet(players, preset));
}

/** The level that plays when `level` is asked for: Sharp stands in for Master where Master has no network. */
export function levelFor(level: Level, players: number, preset: string): Level {
  return levelsFor(players, preset).includes(level) ? level : 'sharp';
}

const array = (file: { weights: Record<string, number> }): number[] => Array.from(weightsToArray(file.weights));

/** Weights tuned by self-play with two players (apps/lab/weights/best.json, copied here as the shipped parameter file). */
export const BEST_WEIGHTS: number[] = array(best);

/**
 * Regular's own weights for some games, tuned with that many players (apps/lab, retrain.sh); BEST_WEIGHTS elsewhere.
 * Sharp and Master keep BEST_WEIGHTS everywhere: with these as playouts, or as the training games of a network, they
 * play worse.
 */
export const REGULAR_WEIGHTS: Record<string, number[]> = {
  'khasino 3': array(d3), 'khasino 4': array(d4),
  'pagat 2': array(p2), 'pagat 3': array(p3), 'pagat 4': array(p4),
};

/** The bot behind each level but those that need a network (masterSpec). Sharp settings are the lab's best trade-off: worlds 20, top 4, about 25 ms a move. */
export function levelSpec(level: Exclude<Level, NetLevel>, players = 2, preset = 'khasino'): BotSpec {
  switch (level) {
    case 'rookie':
      return { name: 'rookie', opts: {} };
    case 'casual':
      return { name: 'casual', opts: {} };
    case 'regular':
      return { name: 'regular', opts: {}, weights: REGULAR_WEIGHTS[`${preset} ${players}`] ?? BEST_WEIGHTS };
    case 'sharp':
      return { name: 'sharp', opts: { worlds: '20', top: '4' }, weights: BEST_WEIGHTS };
  }
}

export function levelBot(level: Exclude<Level, NetLevel>, players = 2, preset = 'khasino'): Bot {
  return makeBot(levelSpec(level, players, preset));
}
