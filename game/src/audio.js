// Engine and event sound, synthesised with WebAudio — no audio files.
// Starts only after the pilot's first interaction, per browser policy.

export function freshAudio() {
  return { ctx: null, engineOsc: null, engineGain: null, windGain: null, muted: false };
}

export function startAudio(audio) {
  if (audio.ctx) { audio.ctx.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  audio.ctx = ctx;
  // A gentle compressor keeps engine + blips from clipping together.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.connect(ctx.destination);
  audio.out = comp;

  // Propeller engine: two detuned saws through a low-pass, pitch by throttle.
  const oscA = ctx.createOscillator(); oscA.type = 'sawtooth';
  const oscB = ctx.createOscillator(); oscB.type = 'square';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420;
  const gain = ctx.createGain(); gain.gain.value = 0.0;
  oscA.connect(filter); oscB.connect(filter);
  filter.connect(gain); gain.connect(audio.out || ctx.destination);
  oscA.start(); oscB.start();
  audio.engineOsc = [oscA, oscB];
  audio.engineGain = gain;
  audio.engineFilter = filter;

  // Slipstream: filtered noise that grows with airspeed.
  const noiseLen = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass'; noiseFilter.frequency.value = 900;
  const windGain = ctx.createGain(); windGain.gain.value = 0;
  noise.connect(noiseFilter); noiseFilter.connect(windGain);
  windGain.connect(audio.out || ctx.destination);
  noise.start();
  audio.windGain = windGain;
}

export function updateAudio(audio, plane) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  const rpm = 38 + plane.throttle * 74;
  audio.engineOsc[0].frequency.setTargetAtTime(rpm, t, 0.08);
  audio.engineOsc[1].frequency.setTargetAtTime(rpm * 1.5 + 2, t, 0.08);
  audio.engineFilter.frequency.setTargetAtTime(300 + plane.throttle * 700, t, 0.1);
  audio.engineGain.gain.setTargetAtTime(0.028 + plane.throttle * 0.05, t, 0.1);
  audio.windGain.gain.setTargetAtTime(Math.min(0.05, plane.speed / 2200), t, 0.15);
}

function blip(audio, freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (!audio.ctx || audio.muted) return;
  const ctx = audio.ctx, t = ctx.currentTime;
  const osc = ctx.createOscillator(); osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain); gain.connect(audio.out || ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export function playEvent(audio, kind) {
  if (kind === 'ring') { blip(audio, 880, 0.16); setTimeout(() => blip(audio, 1318, 0.22), 90); }
  else if (kind === 'ring-missed') blip(audio, 220, 0.25, 'triangle', 0.1, 160);
  else if (kind === 'cargo-good') { blip(audio, 659, 0.15); setTimeout(() => blip(audio, 988, 0.3), 110); }
  else if (kind === 'cargo-wide') blip(audio, 330, 0.35, 'triangle', 0.1, 210);
  else if (kind === 'drop') blip(audio, 520, 0.4, 'sine', 0.08, 240);
  else if (kind === 'touchdown') blip(audio, 120, 0.18, 'triangle', 0.16, 70);
  else if (kind === 'crash' || kind === 'splash') blip(audio, 90, 0.7, 'sawtooth', 0.18, 40);
  else if (kind === 'stall') blip(audio, 1046, 0.12, 'square', 0.045);
}
