// Forward pass of the value network, written by hand: no dependency, runs in Node and in the browser.
// Weights are trained in Python (apps/lab/nn) and exported as raw little-endian float32 plus a JSON manifest.

import { encodingFor } from './encoding.ts';

/** Plain data, so that it can be sent to a worker. */
export interface Net {
  /** SHA-256 of the weights file. */
  id: string;
  /** Layer sizes, input first, 1 last. */
  sizes: number[];
  /** For each layer: the matrix, one row of outputs per input, then the biases. */
  weights: Float32Array;
  /** Number of players it was trained for; this also tells the encoding. */
  players: number;
  /** Rules text the training games were played with, and what each flag was worth at that time. */
  rules: string;
  ruleFlags: Record<string, unknown>;
}

/** The part of the exported manifest that the forward pass needs. */
export interface NetManifest {
  format: string;
  encoding: number;
  /** Missing in the first two-player networks. */
  players?: number;
  sizes: number[];
  sha256: string;
  rules: string;
  ruleFlags: Record<string, unknown>;
  /** Packed records and the outputs PyTorch computed for them, to check an import. */
  check?: { records: string; outputs: number[] };
}

export function weightCount(sizes: number[]): number {
  let n = 0;
  for (let l = 1; l < sizes.length; l++) n += (sizes[l - 1] + 1) * sizes[l];
  return n;
}

/** Validates a manifest and its weights bytes. `shared` puts the weights in shared memory (Node workers). */
export function parseNet(m: NetManifest, bytes: Uint8Array, shared = false): Net {
  if (m.format !== 'kassino-net-1') throw new Error(`Réseau : format inconnu (${m.format})`);
  const players = m.players ?? 2;
  const e = encodingFor(players);
  if (m.encoding !== e.version) throw new Error(`Réseau : encodage v${m.encoding}, le code attend v${e.version} à ${players} joueurs`);
  if (m.sizes[0] !== e.ninputs || m.sizes[m.sizes.length - 1] !== 1) throw new Error(`Réseau : tailles inattendues (${m.sizes.join(', ')})`);
  const n = weightCount(m.sizes);
  if (bytes.byteLength !== n * 4) throw new Error(`Réseau : ${bytes.byteLength} octets de poids au lieu de ${n * 4}`);
  const weights = shared ? new Float32Array(new SharedArrayBuffer(n * 4)) : new Float32Array(n);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < n; i++) weights[i] = view.getFloat32(i * 4, true);
  return { id: m.sha256, sizes: m.sizes.slice(), weights, players, rules: m.rules, ruleFlags: m.ruleFlags };
}

/** Evaluates a network; keeps its work buffers between calls. */
export class NetEvaluator {
  net: Net;
  private bufs: Float64Array[];

  constructor(net: Net) {
    this.net = net;
    this.bufs = net.sizes.slice(1).map((n) => new Float64Array(n));
  }

  /** ReLU between layers, linear output. Zero inputs are skipped: most of the encoding is zeros. */
  forward(x: ArrayLike<number>): number {
    const { sizes, weights } = this.net;
    let input = x;
    let at = 0;
    for (let l = 1; l < sizes.length; l++) {
      const nin = sizes[l - 1];
      const nout = sizes[l];
      const out = this.bufs[l - 1];
      const bias = at + nin * nout;
      for (let j = 0; j < nout; j++) out[j] = weights[bias + j];
      // Rows are added four at a time: about twice as fast as one by one.
      let i = 0;
      const next = (): number => {
        while (i < nin && input[i] === 0) i++;
        return i++;
      };
      for (;;) {
        const a = next(), b = next(), c = next(), d = next();
        if (d >= nin) {
          for (const r of [a, b, c]) {
            if (r >= nin) break;
            const v = input[r];
            const row = at + r * nout;
            for (let j = 0; j < nout; j++) out[j] += v * weights[row + j];
          }
          break;
        }
        const va = input[a], vb = input[b], vc = input[c], vd = input[d];
        const ra = at + a * nout, rb = at + b * nout, rc = at + c * nout, rd = at + d * nout;
        for (let j = 0; j < nout; j++) out[j] += va * weights[ra + j] + vb * weights[rb + j] + vc * weights[rc + j] + vd * weights[rd + j];
      }
      if (l < sizes.length - 1) for (let j = 0; j < nout; j++) if (out[j] < 0) out[j] = 0;
      input = out;
      at = bias + nout;
    }
    return input[0];
  }
}
