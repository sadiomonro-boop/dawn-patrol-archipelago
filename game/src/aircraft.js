// The Kestrel KP-2 flight model: throttle, bank, pitch, stall, fuel, hull.
// Deliberately readable physics — every force the pilot feels is named here,
// and the HUD instruments read straight from this state.

import { AIRCRAFT, WORLD, WIND } from './config.js';
import { RUNWAY, terrainHeight, onRunway } from './world.js';

export function freshAircraft() {
  // Rolling start on the home runway, already at flying speed: the sortie
  // begins in the air over the coast so the first ring is a minute away.
  return {
    x: RUNWAY.x + Math.sin(RUNWAY.heading) * 520,
    z: RUNWAY.z + Math.cos(RUNWAY.heading) * 520,
    y: RUNWAY.thresholdAlt + 95,
    heading: RUNWAY.heading,
    pitch: 0.06,
    bank: 0,
    speed: 52,
    throttle: 0.72,
    fuel: AIRCRAFT.fuelCapacity,
    hull: AIRCRAFT.hullMax,
    verticalSpeed: 0,
    stalled: false,
    onGround: false,
    propAngle: 0,
    gLoad: 1
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const approach = (v, target, rate, dt) =>
  v + clamp(target - v, -rate * dt, rate * dt);

// One physics step. `controls` is {pitch, bank, throttleDelta} in -1..1,
// already merged from keyboard and mouse by input.js.
// Returns events: 'touchdown' | 'crash' | 'splash' | null, with detail.
export function stepAircraft(plane, controls, dt) {
  const event = { kind: null, sink: 0, onStrip: false };

  plane.throttle = clamp(plane.throttle + controls.throttleDelta * AIRCRAFT.throttleRate * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * AIRCRAFT.fuelBurnAtFull * dt);

  // Attitude chases the stick; a stalled wing drops the nose on its own.
  plane.stalled = plane.speed < AIRCRAFT.stallSpeed && !plane.onGround;
  const pitchTarget = plane.stalled ? -0.34 : controls.pitch * AIRCRAFT.maxPitch;
  plane.pitch = approach(plane.pitch, pitchTarget, 1.5, dt);
  plane.bank = approach(plane.bank, controls.bank * AIRCRAFT.maxBank, 2.4, dt);

  // Speed: engine thrust against drag, gravity helping or taxing the climb.
  const thrust = plane.throttle * 26;
  const drag = 0.0038 * plane.speed * plane.speed * (1 - plane.y * WORLD.airDensityFalloff);
  const gravityAlongPath = -WORLD.gravity * Math.sin(plane.pitch);
  plane.speed = clamp(plane.speed + (thrust - drag + gravityAlongPath) * dt,
    AIRCRAFT.minSpeed, AIRCRAFT.maxSpeed);

  // Banked lift turns the nose; slow flight turns wider and wallows.
  const turnAuthority = clamp(plane.speed / AIRCRAFT.cruiseSpeed, 0.35, 1.25);
  plane.heading += Math.sin(plane.bank) * AIRCRAFT.turnRateAtFullBank * turnAuthority * dt;
  plane.gLoad = 1 / Math.max(0.35, Math.cos(plane.bank));

  // Velocity along the flight path; stall bleeds lift so the plane mushes down.
  const liftFactor = plane.stalled ? 0.45 : 1;
  plane.verticalSpeed = plane.speed * Math.sin(plane.pitch) * liftFactor
    - (plane.stalled ? 7 : 0);
  const groundSpeed = plane.speed * Math.cos(plane.pitch);
  plane.x += Math.sin(plane.heading) * groundSpeed * dt;
  plane.z += Math.cos(plane.heading) * groundSpeed * dt;
  if (!plane.onGround) {
    // Wind drift: the air mass itself is moving; crab or be carried.
    plane.x += Math.sin(WIND.fromHeading + Math.PI) * WIND.speed * dt;
    plane.z += Math.cos(WIND.fromHeading + Math.PI) * WIND.speed * dt;
  } else if (plane.speed > 4) {
    // Rudder steering while rolling: A/D taxis the Kestrel around.
    plane.heading += controls.bank * 0.35 * dt * Math.min(1, plane.speed / 18);
  }
  plane.y += plane.verticalSpeed * dt;
  plane.propAngle += dt * (6 + plane.throttle * 55);

  // Soft world edge: a gentle headwind turns you home instead of a wall.
  const fromOrigin = Math.hypot(plane.x, plane.z);
  if (fromOrigin > WORLD.worldRadius) {
    const homeBearing = Math.atan2(-plane.x, -plane.z);
    let diff = homeBearing - plane.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    plane.heading += clamp(diff, -0.25 * dt, 0.25 * dt);
  }

  // Ground contact: runway, rough island, or sea — each reads differently.
  const ground = terrainHeight(plane.x, plane.z);
  const gearHeight = 2.2;
  if (plane.y <= ground + gearHeight) {
    const sink = -plane.verticalSpeed;
    const strip = onRunway(plane.x, plane.z);
    event.sink = sink;
    event.onStrip = strip;
    if (ground <= 0.5) {
      event.kind = 'splash';
      plane.hull = Math.max(0, plane.hull - 55);
    } else if (sink > AIRCRAFT.gearHardSink || plane.speed > 78) {
      event.kind = 'crash';
      plane.hull = Math.max(0, plane.hull - (strip ? 38 : 60));
    } else {
      event.kind = 'touchdown';
      if (sink > AIRCRAFT.gearSafeSink) plane.hull = Math.max(0, plane.hull - 12);
      if (!strip) plane.hull = Math.max(0, plane.hull - 9); // rough field
    }
    plane.y = ground + gearHeight;
    plane.onGround = true;
    plane.pitch = approach(plane.pitch, 0, 3, dt);
    plane.bank = approach(plane.bank, 0, 3, dt);
    plane.verticalSpeed = 0;
    // Rolling: brakes bite, and enough throttle + speed lifts off again.
    plane.speed = Math.max(0, plane.speed - (plane.throttle > 0.75 ? 2 : 16) * dt);
    if (plane.speed > AIRCRAFT.stallSpeed + 6 && controls.pitch > 0.25 && plane.throttle > 0.6) {
      plane.onGround = false;
      plane.y += 1.5;
    }
  } else {
    plane.onGround = false;
  }
  return event;
}

export function headingDegrees(plane) {
  const deg = (plane.heading * 180 / Math.PI) % 360;
  return (deg + 360) % 360;
}

export function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}
