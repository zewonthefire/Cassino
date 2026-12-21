// Node-only helpers: read weight files and resolve file references in bot specs.

import { readFileSync } from 'node:fs';
import type { BotSpec } from '../../../packages/bots/src/bots.ts';
import { weightsToArray } from '../../../packages/bots/src/features.ts';

/** Read a weights file: {"weights": {feature: value}} or {feature: value} or an array. */
export function loadWeights(path: string): number[] {
  const j = JSON.parse(readFileSync(path, 'utf8'));
  const w = j.weights ?? j;
  if (Array.isArray(w)) return w.map(Number);
  return Array.from(weightsToArray(w));
}

/** Resolve file references in the main thread so workers get self-contained specs. */
export function resolveSpec(spec: BotSpec): BotSpec {
  if (spec.opts.weights && !spec.weights) {
    if (spec.opts.weights === 'default') return spec;
    return { ...spec, weights: loadWeights(spec.opts.weights) };
  }
  return spec;
}

