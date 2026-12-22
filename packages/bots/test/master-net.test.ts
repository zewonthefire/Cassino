// The browser's loader, through the bundler: it must give the same network as the files.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MASTER_NETS, parseNet } from '../src/index.ts';
import { loadMasterNet } from '../src/master-net.ts';

it.each(MASTER_NETS)('loads the network for $players players, $preset', async (entry) => {
  const file = new URL(`../weights/neural-${entry.file}`, import.meta.url).pathname;
  const want = parseNet(JSON.parse(readFileSync(`${file}.json`, 'utf8')), readFileSync(`${file}.bin`));
  const got = await loadMasterNet(entry);
  expect({ ...got, weights: null }).toEqual({ ...want, weights: null });
  expect(Buffer.from(got.weights.buffer).equals(Buffer.from(want.weights.buffer))).toBe(true);
  expect(got.players).toBe(entry.players);
});

it('fails when the network is not in the build', async () => {
  await expect(loadMasterNet({ players: 2, preset: 'khasino', file: 'absent', worlds: 20, top: 4 })).rejects.toThrow();
});
