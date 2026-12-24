// The Master level: the neural bot, one network per number of players and rules preset.
// This file is data only, so that the menu can use it without loading a network (see master-net.ts).
import type { BotSpec } from './bots.ts';
import type { Net } from './net.ts';

export interface MasterNet {
  players: 2 | 3 | 4;
  preset: string;
  /** packages/bots/weights/neural-<file>.json and .bin, copies of the lab's apps/lab/weights. */
  file: string;
  /** Sampled worlds and candidate moves per decision. */
  worlds: number;
  top: number;
}

// With three players a wider search helps a little: 34.3 % [32.8, 35.9] against two copies at 20/4 (normal share 33.3 %),
// +0.08 [0.01, 0.15] points a game, 1,500 games, p3.
/** To add a network: copy its two files, then add a line here. The level then shows up for that game. */
export const MASTER_NETS: MasterNet[] = [
  { players: 2, preset: 'khasino', file: 'd2', worlds: 20, top: 4 },
  { players: 3, preset: 'khasino', file: 'd3', worlds: 40, top: 8 },
  { players: 4, preset: 'khasino', file: 'd4', worlds: 20, top: 4 },
  { players: 2, preset: 'pagat', file: 'p2', worlds: 20, top: 4 },
  { players: 3, preset: 'pagat', file: 'p3', worlds: 40, top: 8 },
  { players: 4, preset: 'pagat', file: 'p4', worlds: 20, top: 4 },
];

/**
 * Rule options added since these networks were trained, which they still play: they change the moves on offer, not
 * what a position is made of. Empty this list once the networks are trained again.
 */
export const RULES_SINCE_TRAINING: readonly string[] = ['takeoverStealNeedsJoin', 'stealFromView'];

export function masterNet(players: number, preset: string): MasterNet | undefined {
  return MASTER_NETS.find((n) => n.players === players && n.preset === preset);
}

/**
 * The experimental level: the same networks, looking a full round of moves ahead while cards are hidden. Second deal
 * of two players, where nothing is hidden: a much larger search.
 */
const DEEP: Record<MasterNet['players'], Record<string, string>> = {
  2: { worlds: '40', top: '8', look: '4', tree: '4000' },
  3: { worlds: '40', top: '8', look: '3' },
  4: { worlds: '40', top: '8', look: '4' },
};

export function masterSpec(entry: MasterNet, net: Net, weights: number[], deep = false): BotSpec {
  const opts = deep ? DEEP[entry.players] : { worlds: String(entry.worlds), top: String(entry.top) };
  return { name: 'neural', opts, weights, net };
}
