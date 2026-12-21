// AI opponents, trained in the self-play lab (apps/lab). A bot only ever receives determinize(state, seat).
import { makeBot, type Bot, type BotSpec } from './bots.ts';
import { weightsToArray } from './features.ts';
import best from '../weights/best.json' with { type: 'json' };

export * from './bots.ts';
export * from './features.ts';
export * from './encoding.ts';
export * from './net.ts';

/** The levels offered in the game, weakest first. */
export type Level = 'rookie' | 'casual' | 'regular' | 'sharp';
export const LEVELS: Level[] = ['rookie', 'casual', 'regular', 'sharp'];

/** Weights tuned by self-play (apps/lab/weights/best.json, copied here as the shipped parameter file). */
export const BEST_WEIGHTS: number[] = Array.from(weightsToArray((best as { weights: Record<string, number> }).weights));

/** The bot behind each level. Sharp settings are the lab's best trade-off: worlds 20, top 4, about 25 ms a move. */
export function levelSpec(level: Level): BotSpec {
  switch (level) {
    case 'rookie':
      return { name: 'rookie', opts: {} };
    case 'casual':
      return { name: 'casual', opts: {} };
    case 'regular':
      return { name: 'regular', opts: {}, weights: BEST_WEIGHTS };
    case 'sharp':
      return { name: 'sharp', opts: { worlds: '20', top: '4' }, weights: BEST_WEIGHTS };
  }
}

export function levelBot(level: Level): Bot {
  return makeBot(levelSpec(level));
}
