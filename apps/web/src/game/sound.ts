// Small table sounds, made on the fly with Web Audio (no sound files): a card laid, a capture, a steal,
// a build, the end of the game. Off unless the player turns sound on.

type Cue = 'tap' | 'lay' | 'capture' | 'steal' | 'build' | 'win' | 'lose';

let ctx: AudioContext | null = null;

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
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(a, t + i * 0.12, f, 0.35, 0.07));
      break;
    case 'lose':
      [392, 330, 262].forEach((f, i) => tone(a, t + i * 0.16, f, 0.4, 0.06));
      break;
  }
}
