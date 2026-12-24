// One sound per kind of move, made with Web Audio at the moment the card hits: laying, building, taking,
// stealing, taking over, sweeping; then a point counted, and a game won. Loudness stays within 6 dB, the slap is a little louder, and a limiter guards the output.
import type { Lang } from '../textes.ts';

export type Cue = 'pose' | 'construction' | 'prise' | 'vol' | 'reprise' | 'balayage' | 'point' | 'victoire';

/** From one note to the next: two semitones. */
const TONE = 2 ** (1 / 6);

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let enabled = true;
export const setSound = (on: boolean) => {
  enabled = on;
};

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  if (!ctx) {
    ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 4;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.12;
    limiter.connect(ctx.destination);
    out = limiter;
  }
  return ctx;
}

// Browsers start audio only inside a tap or a key press.
if (typeof window !== 'undefined') {
  const wake = () => {
    if (!enabled) return;
    const a = audio();
    if (a && a.state !== 'running') void a.resume().catch(() => {});
  };
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
}

/** Filtered noise: a card on wood. */
function hit(a: AudioContext, at: number, gain: number, freq: number, len = 0.08, q = 0.8) {
  const n = Math.floor(a.sampleRate * len);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(out!);
  src.start(at);
}

function note(a: AudioContext, at: number, from: number, to: number, dur: number, gain: number, type: OscillatorType = 'triangle') {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** `hard`: the township slap, for a big move against you. `step`: the same sound again, a tone higher each time. */
export function play(cue: Cue, hard = false, step = 0): void {
  if (!enabled) return;
  const a = audio();
  if (!a || a.state !== 'running') return;
  const t = a.currentTime;
  switch (cue) {
    case 'pose':
      hit(a, t, 1.5, 1300);
      break;
    case 'construction': // two knocks, wood on wood
      hit(a, t, 0.6, 1000);
      note(a, t, 196, 190, 0.14, 0.22);
      hit(a, t + 0.09, 0.5, 1500);
      note(a, t + 0.09, 262, 255, 0.16, 0.2);
      break;
    case 'prise': // a knock and two notes going up
      hit(a, t, 0.9, 1000);
      note(a, t + 0.03, 392, 392, 0.14, 0.2);
      note(a, t + 0.12, 587, 587, 0.2, 0.2);
      break;
    case 'vol': // a quick slide
      hit(a, t, 0.6, 2600, 0.12);
      note(a, t, 520 * TONE ** step, 1180 * TONE ** step, 0.16, 0.2, 'sine');
      break;
    case 'reprise': // a knock, then a note that climbs
      hit(a, t, 1.1, 1000);
      note(a, t + 0.02, 330, 660, 0.26, 0.26);
      break;
    case 'point': // a counter laid on the others, higher each time
      hit(a, t, 0.35, 1800, 0.04);
      note(a, t, 330 * TONE ** (step / 2), 330 * TONE ** (step / 2), 0.09, 0.13);
      break;
    case 'victoire': // four notes going up, the last one held
      [392, 494, 587, 784].forEach((f, i) => note(a, t + i * 0.1, f, f, i === 3 ? 0.7 : 0.16, 0.2));
      note(a, t + 0.3, 494, 494, 0.7, 0.1);
      break;
    case 'balayage': // the table brushed clean
      for (let i = 0; i < 5; i++) hit(a, t + i * 0.055, 0.25 + i * 0.03, 2400 - i * 300, 0.09, 0.6);
      break;
  }
  if (hard) {
    note(a, t, 150, 45, 0.22, 0.8, 'sine');
    hit(a, t, 2.6, 1100, 0.1, 0.6);
    hit(a, t + 0.012, 2.2, 2600, 0.07, 0.6);
  }
}

/** The beer glass of the old table, when a hand slaps it: two thin, high notes that die away. */
export function clink(): void {
  if (!enabled) return;
  const a = audio();
  if (!a || a.state !== 'running') return;
  const t = a.currentTime + 0.05;
  note(a, t, 2350, 2340, 0.5, 0.1, 'sine');
  note(a, t, 3720, 3700, 0.32, 0.06, 'sine');
  note(a, t + 0.09, 2350, 2340, 0.3, 0.045, 'sine');
}

/** The cries use the browser's own voice, a South African one when the device has it, until real recordings exist. */
export function cry(kind: 'haibo' | 'ebanah', lang: Lang): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();
  const za = voices.find((v) => /^(en|zu|xh|af)[-_]ZA/i.test(v.lang));
  const voice = za ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang));
  const spoken = za || lang === 'en' ? { ebanah: 'Eh, banaaaa!', haibo: 'High-boh!' } : { ebanah: 'Ébanaaaa !', haibo: 'Haï-bo !' };
  const u = new SpeechSynthesisUtterance(spoken[kind]);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? (lang === 'fr' ? 'fr-FR' : 'en-GB');
  u.rate = kind === 'ebanah' ? 0.75 : 1;
  u.pitch = kind === 'ebanah' ? 0.8 : 1.3;
  synth.cancel();
  synth.speak(u);
}
