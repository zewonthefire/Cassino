// Loads a Master network in the browser. Import this from the worker only: the bundler then makes one script per
// network, fetched when that network is first needed. The weights are inlined as base64 in the script, so this
// works wherever the game's own scripts load (sub-path, strict CSP, app shell), without fetch().
import { parseNet, type Net, type NetManifest } from './net.ts';
import type { MasterNet } from './master.ts';

export async function loadMasterNet({ file }: MasterNet): Promise<Net> {
  const [manifest, weights] = await Promise.all([
    import(`../weights/neural-${file}.json`),
    import(`../weights/neural-${file}.bin?url&inline`),
  ]);
  const url = (weights as { default: string }).default;
  const text = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return parseNet((manifest as { default: NetManifest }).default, bytes);
}
