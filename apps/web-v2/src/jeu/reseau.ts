// The two hardest levels need a network, loaded by the worker the first time it is asked. Asking early, as soon
// as the character is chosen, keeps the first turn from waiting for the download.
import { needsNet, type Level } from '@kassino/bots';
import { Rng, dealFromDeck, fullDeck, makeRules, type Preset } from '@kassino/engine';
import { askBot } from '../../../web/src/game/ai.ts';
import type { Players } from './convives.ts';

const asked = new Set<string>();

/** A move on a deal nobody will see. */
export function warmUp(level: string, players: Players, preset: Preset): void {
  const key = `${level}${players}${preset}`;
  if (!needsNet(level as Level) || asked.has(key)) return;
  asked.add(key);
  void askBot(dealFromDeck(makeRules(preset), new Rng(1).shuffle(fullDeck()), players), level as Level, 1).then((x) => {
    // It did not load: another choice of the same character tries again.
    if (x.level !== level) asked.delete(key);
  });
}
