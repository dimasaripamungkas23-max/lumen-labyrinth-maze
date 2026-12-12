// All sound is synthesised with WebAudio — no files, no network.
// A soft two-oscillator pad hums under the maze; every event the player
// causes (step, shard, pulse, breaker, hurt, clear) answers with a tone,
// so movement and danger are audible before they are visible.

let ctx = null;
let master = null;
let muted = false;
let padNodes = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startPad();
}

function startPad() {
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  for (const freq of [110, 164.8, 220]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(filter);
    osc.start();
  }
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 160;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start();
  filter.connect(gain);
  gain.connect(master);
  padNodes = { gain, filter };
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, freq) {
  if (!ctx || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start();
}

export const sfx = {
  step: () => noiseBurst(0.05, 0.05, 700),
  bump: () => tone(90, 0.08, 'triangle', 0.12, 60),
  shard: (n = 0) => { tone(880 + n * 90, 0.22, 'sine', 0.22); tone(1320 + n * 90, 0.3, 'sine', 0.14, null, 0.06); },
  tool: () => { tone(660, 0.14, 'triangle', 0.2); tone(990, 0.2, 'triangle', 0.18, null, 0.08); },
  heart: () => { tone(523, 0.18, 'sine', 0.2); tone(784, 0.26, 'sine', 0.2, null, 0.1); },
  pulse: () => tone(340, 0.55, 'sine', 0.22, 1180),
  breaker: () => { noiseBurst(0.32, 0.4, 320); tone(70, 0.35, 'triangle', 0.3, 45); },
  trap: () => { tone(220, 0.25, 'sawtooth', 0.14, 110); noiseBurst(0.15, 0.16, 1800); },
  hurt: () => { tone(392, 0.3, 'sawtooth', 0.2, 147); noiseBurst(0.2, 0.2, 500); },
  guardianNear: () => tone(196, 0.4, 'triangle', 0.1, 185),
  unseal: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'sine', 0.2, null, i * 0.11)),
  clear: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.55, 'triangle', 0.22, null, i * 0.13)),
  gameOver: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.2, null, i * 0.18)),
  click: () => tone(740, 0.07, 'sine', 0.12),
};
