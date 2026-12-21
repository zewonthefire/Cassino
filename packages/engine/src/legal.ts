// The move generator the game and the bots call. For now it is the exhaustive generator; the lab's
// fast capped generator plugs in here, and exhaustive.ts stays as the validator for human input and
// as the test oracle.
import type { Move, State } from './engine.ts';
import { legalMovesExhaustive } from './exhaustive.ts';

export function legalMoves(s: State): Move[] {
  return legalMovesExhaustive(s);
}
