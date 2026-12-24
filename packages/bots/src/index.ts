// AI opponents, trained in the self-play lab (apps/lab). A bot only ever receives determinize(state, seat).
import { makeBot, type Bot, type BotSpec } from './bots.ts';
import { weightsToArray } from './features.ts';
import { masterNet } from './master.ts';
import best from '../weights/best.json' with { type: 'json' };
import best4 from '../weights/best4.json' with { type: 'json' };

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

/** Weights tuned by self-play (apps/lab/weights/best.json, copied here as the shipped parameter file). */
export const BEST_WEIGHTS: number[] = Array.from(weightsToArray((best as { weights: Record<string, number> }).weights));

/**
 * Regular's weights for four players, tuned in teams of two (apps/lab, `train --players 4`): it guards the whole team's
 * points. Sharp and Master keep BEST_WEIGHTS: their playouts and network were made with those, and play worse with these.
 */
export const TEAM_WEIGHTS: number[] = Array.from(weightsToArray((best4 as { weights: Record<string, number> }).weights));

/** The bot behind each level but those that need a network (masterSpec). Sharp settings are the lab's best trade-off: worlds 20, top 4, about 25 ms a move. */
export function levelSpec(level: Exclude<Level, NetLevel>, players = 2): BotSpec {
  switch (level) {
    case 'rookie':
      return { name: 'rookie', opts: {} };
    case 'casual':
      return { name: 'casual', opts: {} };
    case 'regular':
      return { name: 'regular', opts: {}, weights: players === 4 ? TEAM_WEIGHTS : BEST_WEIGHTS };
    case 'sharp':
      return { name: 'sharp', opts: { worlds: '20', top: '4' }, weights: BEST_WEIGHTS };
  }
}

export function levelBot(level: Exclude<Level, NetLevel>, players = 2): Bot {
  return makeBot(levelSpec(level, players));
}
