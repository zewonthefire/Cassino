// Node-only helpers: read weight files and resolve file references in bot specs.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { BotSpec } from '../../../packages/bots/src/bots.ts';
import { encodingFor, unpackInputs } from '../../../packages/bots/src/encoding.ts';
import { weightsToArray } from '../../../packages/bots/src/features.ts';
import { RULES_SINCE_TRAINING } from '../../../packages/bots/src/master.ts';
import { NetEvaluator, parseNet } from '../../../packages/bots/src/net.ts';
import type { Net, NetManifest } from '../../../packages/bots/src/net.ts';
import { makeRules } from '../../../packages/engine/src/engine.ts';

/** The weights shipped with the game, `weights=best` in a bot spec, or for example `weights=regular-d4` for Regular's own at four players. */
const shipped = (file: string): string => fileURLToPath(new URL(`../../../packages/bots/weights/${file}.json`, import.meta.url));

/** Read a weights file: {"weights": {feature: value}} or {feature: value} or an array. */
export function loadWeights(path: string): number[] {
  const j = JSON.parse(readFileSync(path, 'utf8'));
  const w = j.weights ?? j;
  if (Array.isArray(w)) return w.map(Number);
  return Array.from(weightsToArray(w));
}

/**
 * Load an exported network: `name.json` and `name.bin` next to it. The file is refused if its hash differs, or if
 * the forward pass here does not give the outputs PyTorch computed for the sample positions in the manifest.
 */
export function loadNet(path: string): Net {
  const m = JSON.parse(readFileSync(path, 'utf8')) as NetManifest;
  const bytes = readFileSync(path.replace(/\.json$/, '') + '.bin');
  if (createHash('sha256').update(bytes).digest('hex') !== m.sha256) throw new Error(`${path} : le fichier .bin ne correspond pas au manifeste`);
  const net = parseNet(m, bytes, true);
  if (m.check) {
    const gap = checkGap(net, Buffer.from(m.check.records, 'base64'), m.check.outputs);
    if (!(gap < 1e-4)) throw new Error(`${path} : écart de ${gap} avec les sorties PyTorch`);
  }
  return net;
}

/** Largest difference between this forward pass and reference outputs on packed records. */
export function checkGap(net: Net, records: Uint8Array, outputs: number[]): number {
  const view = new DataView(records.buffer, records.byteOffset, records.byteLength);
  const enc = encodingFor(net.players);
  const x = new Float32Array(enc.ninputs);
  const e = new NetEvaluator(net);
  let gap = records.byteLength === outputs.length * enc.recordBytes ? 0 : Infinity;
  outputs.forEach((y, i) => {
    if (gap === Infinity) return;
    unpackInputs(view, i * enc.recordBytes, x, enc);
    gap = Math.max(gap, Math.abs(e.forward(x) - y));
  });
  return gap;
}

/**
 * A network only knows the number of players and the rules it was trained on. Flags are compared, not the name: "khasino" itself changes over
 * time. A flag missing on one side means off.
 */
export function checkNetRules(specs: BotSpec[], rules: string, players: number = 2): void {
  const want = { ...makeRules(rules) } as Record<string, unknown>;
  for (const s of specs) {
    if (!s.net) continue;
    if (s.net.players !== players) throw new Error(`Réseau entraîné à ${s.net.players} joueurs, la partie en a ${players} : il faut un autre réseau`);
    const had = s.net.ruleFlags ?? {};
    const diff = [...new Set([...Object.keys(want), ...Object.keys(had)])].filter((k) => (had[k] ?? false) !== (want[k] ?? false) && !(had[k] === undefined && RULES_SINCE_TRAINING.includes(k)));
    if (diff.length) {
      throw new Error(`Réseau entraîné avec d'autres règles (${diff.map((k) => `${k} : ${had[k] ?? false} → ${want[k] ?? false}`).join(', ')}) : il faut le réentraîner`);
    }
  }
}

/** Resolve file references in the main thread so workers get self-contained specs. */
export function resolveSpec(spec: BotSpec): BotSpec {
  const out = { ...spec };
  if (spec.opts.weights && spec.opts.weights !== 'default' && !spec.weights) {
    out.weights = loadWeights(/^(best|regular-[dp][234])$/.test(spec.opts.weights) ? shipped(spec.opts.weights) : spec.opts.weights);
  }
  if (spec.opts.net && !spec.net) out.net = loadNet(spec.opts.net);
  return out;
}
