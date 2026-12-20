// Dawn Patrol Archipelago — game loop and state machine.
// Wires input -> flight model -> sortie -> renderer/HUD/audio, and hosts
// the deterministic ?shot=1..4 scenes used for the entry screenshots
// (the same render code, posed at four moments of a sortie).

import { freshAircraft, stepAircraft } from './aircraft.js';
import { freshSortie, stepSortie, dropCargo, judgeTouchdown } from './missions.js';
import { freshInput, attachInput, readControls, takePressed } from './input.js';
import { drawWorld, drawPlaneChase, drawCockpitNose } from './render.js';
import { drawHud, drawTitle, drawEndPanel, drawPaused } from './hud.js';
import { freshAudio, startAudio, updateAudio, playEvent } from './audio.js';
import { RUNWAY } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const input = freshInput();
attachInput(input, canvas);
const audio = freshAudio();

const state = {
  mode: 'title',           // title | flying | paused | ended
  plane: freshAircraft(),
  sortie: freshSortie(1),
  particles: [],
  cameraMode: 'chase',
  now: 0,
  shot: null,
  stallBeepAt: 0
};

function resetSortie(number) {
  state.plane = freshAircraft();
  state.sortie = freshSortie(number);
  state.particles = [];
  state.mode = 'flying';
}

function spawnParticles(x, y, z, count, color, spread, rise) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * spread,
      y: y + (Math.random() - 0.5) * spread * 0.4,
      z: z + (Math.random() - 0.5) * spread,
      vx: (Math.random() - 0.5) * 9,
      vy: Math.random() * rise,
      vz: (Math.random() - 0.5) * 9,
      life: 0.9,
      size: 2.6,
      color
    });
  }
}

function stepParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.life -= dt * 0.75;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function handleActions() {
  if (takePressed(input, 'mute')) {
    audio.muted = !audio.muted;
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.windGain) audio.windGain.gain.value = 0;
  }
  if (takePressed(input, 'camera') && state.mode === 'flying') {
    state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
  }
  if (takePressed(input, 'pause')) {
    if (state.mode === 'flying') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'flying';
  }
  if (takePressed(input, 'restart') && state.mode !== 'title') {
    resetSortie(state.sortie.number);
  }
  if (takePressed(input, 'throttle-up')) state.plane.throttle = Math.min(1, state.plane.throttle + 0.08);
  if (takePressed(input, 'throttle-down')) state.plane.throttle = Math.max(0, state.plane.throttle - 0.08);
  if (takePressed(input, 'confirm')) {
    startAudio(audio);
    if (state.mode === 'title') resetSortie(1);
    else if (state.mode === 'ended') {
      resetSortie(state.sortie.phase === 'landed' ? state.sortie.number + 1 : state.sortie.number);
    }
  }
  if (takePressed(input, 'drop') && state.mode === 'flying') {
    if (dropCargo(state.sortie, state.plane, state.now)) playEvent(audio, 'drop');
  }
}

function stepGame(dt) {
  const plane = state.plane;
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const controls = readControls(input);
  const event = stepAircraft(plane, controls, dt);
  const happenings = stepSortie(state.sortie, plane, prev, state.now, dt);
  for (const h of happenings) {
    playEvent(audio, h);
    if (h === 'ring') {
      const ring = state.sortie.rings[state.sortie.nextRing - 1];
      if (ring) spawnParticles(ring.x, ring.y, ring.z, 42, '#ffd76b', 60, 7);
    }
    if (h === 'cargo-good') spawnParticles(state.sortie.crate.x, 6, state.sortie.crate.z, 30, '#5affa0', 40, 9);
  }

  if (event.kind) {
    playEvent(audio, event.kind);
    if (event.kind === 'splash') spawnParticles(plane.x, 3, plane.z, 60, '#bfe9ff', 26, 15);
    if (event.kind === 'crash') spawnParticles(plane.x, plane.y + 3, plane.z, 50, '#ff9a5a', 22, 11);
    if (event.kind === 'touchdown') spawnParticles(plane.x, plane.y, plane.z, 18, '#e8dcc4', 12, 4);
    const verdict = judgeTouchdown(state.sortie, plane, event, state.now);
    if (verdict) state.mode = 'ended';
  }
  if (plane.hull <= 0 && state.mode === 'flying') {
    state.sortie.phase = 'failed';
    state.mode = 'ended';
  }
  if (plane.stalled && state.now > state.stallBeepAt) {
    playEvent(audio, 'stall');
    state.stallBeepAt = state.now + 0.55;
  }

  // Exhaust puffs and low-over-water spray sell the speed.
  if (plane.throttle > 0.25 && Math.random() < 0.65) {
    spawnParticles(
      plane.x - Math.sin(plane.heading) * 9, plane.y - 0.5,
      plane.z - Math.cos(plane.heading) * 9, 1, 'rgba(220,225,235,0.8)', 1.6, 1.2);
  }
  if (plane.y < 26 && plane.speed > 42 && Math.random() < 0.8) {
    spawnParticles(plane.x, 2, plane.z, 2, '#dff2ff', 9, 6);
  }
  stepParticles(dt);
  updateAudio(audio, plane);
}

function render() {
  const W = canvas.width, H = canvas.height;
  const cam = drawWorld(ctx, W, H, state);
  if (state.cameraMode === 'chase') drawPlaneChase(ctx, W, H, state.plane, state.sortie, state.now);
  else drawCockpitNose(ctx, W, H, state.plane, state.now);
  drawHud(ctx, W, H, state, cam);
  if (state.mode === 'title') drawTitle(ctx, W, H, state);
  if (state.mode === 'paused') drawPaused(ctx, W, H);
  if (state.mode === 'ended') drawEndPanel(ctx, W, H, state);
}

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!state.shot) {
    state.now += dt;
    handleActions();
    if (state.mode === 'flying') stepGame(dt);
    else if (state.mode === 'title') {
      // Attract mode: the Kestrel circles the home island behind the title.
      state.plane.heading += dt * 0.16;
      state.plane.bank = 0.42;
      state.plane.x += Math.sin(state.plane.heading) * state.plane.speed * dt;
      state.plane.z += Math.cos(state.plane.heading) * state.plane.speed * dt;
      state.plane.propAngle += dt * 42;
      stepParticles(dt);
    }
  }
  render();
  requestAnimationFrame(frame);
}

// ---- Deterministic screenshot scenes (?shot=1..4) -------------------------
// Each poses the real game state at a legible moment of a sortie; physics
// is frozen so the render is identical on every load.
function poseShot(n) {
  state.shot = n;
  state.mode = 'flying';
  const p = state.plane, s = state.sortie;
  if (n === 1) {
    // Cover: chase view, first ring ahead, islands into the sunrise.
    Object.assign(p, { x: -1046, z: -946, y: 226, heading: Math.PI / 4, pitch: 0.05, bank: -0.18, speed: 57, throttle: 0.74, fuel: 93, hull: 100, verticalSpeed: 3 });
    s.score = 0;
    s.banner = 'THREAD THE GOLD RING COURSE';
    s.bannerUntil = 999;
    state.now = 12.4;
  } else if (n === 2) {
    // Cockpit on final approach: runway, PAPI and lit panel.
    const back = 880;
    Object.assign(p, {
      x: RUNWAY.x - Math.sin(RUNWAY.heading) * back,
      z: RUNWAY.z - Math.cos(RUNWAY.heading) * back,
      y: RUNWAY.thresholdAlt + 92, heading: RUNWAY.heading,
      pitch: -0.055, bank: 0.03, speed: 39, throttle: 0.34, fuel: 31, hull: 88, verticalSpeed: -2.4
    });
    s.phase = 'home'; s.nextRing = 5; s.cargoAboard = false; s.cargoDelivered = true;
    s.rings.forEach((r) => { r.done = true; });
    s.score = 2870;
    s.banner = 'FINAL APPROACH — WATCH THE PAPI LIGHTS';
    s.bannerUntil = 999;
    state.cameraMode = 'cockpit';
    state.now = 96.2;
  } else if (n === 3) {
    // Low pass over the harbour: cranes, boats, drop zone ahead.
    Object.assign(p, { x: -60, z: 980, y: 118, heading: 1.08, pitch: 0.02, bank: 0.34, speed: 61, throttle: 0.8, fuel: 58, hull: 94, verticalSpeed: 1 });
    s.phase = 'cargo'; s.nextRing = 5;
    s.rings.forEach((r) => { r.done = true; });
    s.score = 1910;
    s.banner = 'CARGO ABOARD — DROP IN THE GREEN ANCHORAGE';
    s.bannerUntil = 999;
    state.now = 58.7;
  } else if (n === 4) {
    // Sortie complete on the home strip, score panel over the dawn field.
    Object.assign(p, {
      x: RUNWAY.x + Math.sin(RUNWAY.heading) * 215,
      z: RUNWAY.z + Math.cos(RUNWAY.heading) * 215,
      y: RUNWAY.thresholdAlt + 2.2, heading: RUNWAY.heading + Math.PI,
      pitch: 0, bank: 0, speed: 0, throttle: 0, fuel: 27, hull: 88, verticalSpeed: 0, onGround: true
    });
    s.phase = 'landed'; s.nextRing = 5; s.cargoAboard = false; s.cargoDelivered = true;
    s.rings.forEach((r) => { r.done = true; });
    s.score = 3422;
    s.breakdown = { landing: 800, fuelBonus: 162, hullBonus: 352, smooth: true };
    state.mode = 'ended';
    state.now = 141.3;
  }
  p.propAngle = 0.7;
}

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) poseShot(Number(shotParam));

requestAnimationFrame(frame);
