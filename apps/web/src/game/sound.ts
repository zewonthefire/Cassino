// Small table sounds, made on the fly with Web Audio (no sound files): a card laid, a capture, a steal,
// a build, the end of the game, the township slap and the cries. On by default; the ⋯ menu turns it off.

type Cue = 'tap' | 'lay' | 'capture' | 'steal' | 'build' | 'win' | 'lose' | 'bigslap';

let ctx: AudioContext | null = null;

/**
 * Browsers keep audio silent until it is started inside a tap or key press. Sounds here play after a move,
 * outside any tap, so every tap or key press (until audio runs) creates and resumes the audio context and
 * primes the speech voice.
 */
function unlock(): void {
  const a = audio();
  if (a && a.state !== 'running') void a.resume().catch(() => {});
  if (!voicePrimed && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    voicePrimed = true;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  }
  if (a?.state === 'running' && voicePrimed) {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  }
}
let voicePrimed = false;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** A short burst of filtered noise: the slap of a card on felt. */
function slap(a: AudioContext, at: number, gain: number, freq: number) {
  const len = Math.floor(a.sampleRate * 0.09);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

/** A low, fast-dying thump: the table under the slap. */
function thump(a: AudioContext, at: number, gain: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(140, at);
  o.frequency.exponentialRampToValueAtTime(45, at + 0.18);
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + 0.25);
}

function tone(a: AudioContext, at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'triangle') {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

export function play(cue: Cue): void {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  switch (cue) {
    case 'tap':
      slap(a, t, 0.12, 2400);
      break;
    case 'lay':
      slap(a, t, 0.35, 1400);
      break;
    case 'build':
      slap(a, t, 0.3, 1400);
      slap(a, t + 0.08, 0.25, 1700);
      break;
    case 'capture':
      slap(a, t, 0.45, 1100);
      tone(a, t + 0.05, 660, 0.18, 0.06);
      tone(a, t + 0.13, 880, 0.22, 0.06);
      break;
    case 'steal':
      slap(a, t, 0.4, 1800);
      tone(a, t + 0.02, 1200, 0.12, 0.04, 'sine');
      tone(a, t + 0.08, 900, 0.16, 0.04, 'sine');
      break;
    case 'bigslap':
      // The township slap: a card banged down hard on the table, with a wooden thump under it.
      thump(a, t, 0.9);
      slap(a, t, 1.0, 900);
      slap(a, t + 0.012, 0.7, 2600);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(a, t + i * 0.12, f, 0.35, 0.07));
      break;
    case 'lose':
      [392, 330, 262].forEach((f, i) => tone(a, t + i * 0.16, f, 0.4, 0.06));
      break;
  }
}

/**
 * The cries, said by the browser's own voice (no recordings yet): "Ebanaaah !" when a computer gets
 * burned, "Haïbo !" for a surprise. A South African English voice is used when the device has one.
 */
export type Cry = 'ebanah' | 'haibo';

const SPOKEN: Record<'fr' | 'en', Record<Cry, string>> = {
  fr: { ebanah: 'Ébanaaaa !', haibo: 'Haï-bo !' },
  en: { ebanah: 'Eh, banaaaa!', haibo: 'High-boh!' },
};

export function cry(kind: Cry, lang: 'fr' | 'en'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();
  const za = voices.find((v) => /^(en|zu|xh|af)[-_]ZA/i.test(v.lang));
  const voice = za ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang));
  const useLang = za ? 'en' : lang;
  const u = new SpeechSynthesisUtterance(SPOKEN[useLang][kind]);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? (lang === 'fr' ? 'fr-FR' : 'en-GB');
  u.rate = kind === 'ebanah' ? 0.75 : 1;
  u.pitch = kind === 'ebanah' ? 0.8 : 1.3;
  u.volume = 1;
  synth.cancel();
  synth.speak(u);
}
