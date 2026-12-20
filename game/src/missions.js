// Sortie structure: ring course, cargo drop, then home before the fuel dies.
// A sortie is a small state machine; main.js feeds it plane positions and
// touchdown events, the HUD reads its banner and objective marker.

import { MISSION } from './config.js';
import { RING_ANCHORS, DROP_ZONE, RUNWAY } from './world.js';

export function freshSortie(sortieNumber) {
  const tightness = Math.min(0.45, (sortieNumber - 1) * 0.09);
  return {
    number: sortieNumber,
    phase: 'rings',              // rings -> cargo -> home -> landed | failed
    rings: RING_ANCHORS.map((a, i) => ({
      x: a.x, z: a.z,
      y: a.y - tightness * 60,
      heading: a.heading,
      radius: MISSION.ringRadius * (1 - tightness * 0.55),
      done: false,
      index: i
    })),
    nextRing: 0,
    cargoAboard: true,
    crate: null,                 // {x,y,z,vy} once dropped
    cargoDelivered: false,
    score: 0,
    startedAt: null,
    banner: '',
    bannerUntil: 0,
    log: []
  };
}

export function objective(sortie) {
  if (sortie.phase === 'rings') {
    const r = sortie.rings[sortie.nextRing];
    return { x: r.x, y: r.y, z: r.z, label: `RING ${sortie.nextRing + 1}/${sortie.rings.length}` };
  }
  if (sortie.phase === 'cargo') {
    return { x: DROP_ZONE.x, y: 60, z: DROP_ZONE.z, label: 'DROP ZONE' };
  }
  return { x: RUNWAY.x, y: RUNWAY.thresholdAlt + 40, z: RUNWAY.z, label: 'HOME STRIP' };
}

function say(sortie, text, now, seconds = 3.2) {
  sortie.banner = text;
  sortie.bannerUntil = now + seconds;
  sortie.log.push(text);
}

// Distance from the plane to the ring's disc, signed along the ring normal.
function ringCrossing(plane, prev, ring) {
  const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
  const before = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const after = (plane.x - ring.x) * nx + (plane.z - ring.z) * nz;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return null;
  const t = Math.abs(before) / (Math.abs(before) + Math.abs(after));
  const cx = prev.x + (plane.x - prev.x) * t;
  const cy = prev.y + (plane.y - prev.y) * t;
  const cz = prev.z + (plane.z - prev.z) * t;
  const offCentre = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  return offCentre <= ring.radius ? offCentre : -offCentre;
}

// Advance the sortie one step. Returns a list of happenings for sound/FX:
// 'ring' | 'ring-missed' | 'crate-splash' | 'cargo-good' | 'cargo-wide'.
export function stepSortie(sortie, plane, prev, now, dt) {
  const happenings = [];
  if (sortie.startedAt === null) sortie.startedAt = now;

  if (sortie.phase === 'rings') {
    const ring = sortie.rings[sortie.nextRing];
    const crossed = ringCrossing(plane, prev, ring);
    if (crossed !== null && crossed >= 0) {
      ring.done = true;
      const centreBonus = Math.round(120 * (1 - crossed / ring.radius));
      sortie.score += MISSION.ringScore + centreBonus;
      happenings.push('ring');
      sortie.nextRing++;
      if (sortie.nextRing >= sortie.rings.length) {
        sortie.phase = 'cargo';
        say(sortie, 'RING COURSE CLEAR — CARRY THE CRATE TO HARBOUR CAY', now, 4);
      } else {
        say(sortie, `RING ${sortie.nextRing} THREADED  +${MISSION.ringScore + centreBonus}`, now);
      }
    } else if (crossed !== null) {
      happenings.push('ring-missed');
      say(sortie, 'OUTSIDE THE RING — COME AROUND AND THREAD IT', now);
    }
  }

  if (sortie.crate && !sortie.crate.landed) {
    const c = sortie.crate;
    c.vy -= 9.81 * dt * 0.55;            // parachute drag
    c.vy = Math.max(c.vy, -7);
    c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
    c.vx *= (1 - 0.5 * dt); c.vz *= (1 - 0.5 * dt);
    if (c.y <= 1) {
      c.y = 1; c.landed = true;
      const off = Math.hypot(c.x - DROP_ZONE.x, c.z - DROP_ZONE.z);
      if (off <= MISSION.dropZoneRadius) {
        sortie.cargoDelivered = true;
        const accuracy = Math.round(300 * (1 - off / MISSION.dropZoneRadius));
        sortie.score += MISSION.cargoScore + accuracy;
        happenings.push('cargo-good');
        say(sortie, `CRATE IN THE ANCHORAGE  +${MISSION.cargoScore + accuracy} — NOW BRING HER HOME`, now, 4.5);
      } else {
        happenings.push('cargo-wide');
        say(sortie, 'CRATE WIDE OF THE ANCHORAGE — NO CARGO POINTS, FLY HOME', now, 4.5);
      }
      if (sortie.phase === 'cargo') sortie.phase = 'home';
    }
  }
  return happenings;
}

export function dropCargo(sortie, plane, now) {
  if (!sortie.cargoAboard || sortie.phase !== 'cargo') return false;
  sortie.cargoAboard = false;
  sortie.crate = {
    x: plane.x, y: plane.y - 3, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed * 0.85,
    vz: Math.cos(plane.heading) * plane.speed * 0.85,
    vy: plane.verticalSpeed, landed: false
  };
  say(sortie, 'CRATE AWAY — WATCH THE CHUTE', now, 2.4);
  return true;
}

// Touchdown verdict. Only the home phase can complete a sortie; an early
// landing is a rough-field stop the pilot can take off from again.
export function judgeTouchdown(sortie, plane, event, now) {
  if (event.kind === 'splash') {
    sortie.phase = 'failed';
    say(sortie, 'DITCHED IN THE SEA — THE KESTREL FLOATS, THE SORTIE DOES NOT', now, 6);
    return 'failed';
  }
  if (event.kind === 'crash' || plane.hull <= 0) {
    sortie.phase = 'failed';
    say(sortie, 'AIRFRAME BROKEN — SORTIE OVER', now, 6);
    return 'failed';
  }
  if (sortie.phase === 'home' && event.onStrip && plane.speed < 40) {
    const smooth = event.sink <= 2.2;
    const fuelBonus = Math.round(plane.fuel) * MISSION.fuelBonusPerPercent;
    const hullBonus = Math.round(plane.hull) * MISSION.hullBonusPerPercent;
    const elapsed = sortie.startedAt === null ? 999 : now - sortie.startedAt;
    const timeBonus = Math.max(0, Math.round((420 - elapsed) * 1.2));
    sortie.score += MISSION.landingScore + fuelBonus + hullBonus + timeBonus + (smooth ? MISSION.smoothBonus : 0);
    sortie.phase = 'landed';
    sortie.breakdown = { landing: MISSION.landingScore, fuelBonus, hullBonus, timeBonus, smooth };
    say(sortie, smooth ? 'GREASED IT ON — SORTIE COMPLETE' : 'DOWN AND STOPPED — SORTIE COMPLETE', now, 6);
    return 'landed';
  }
  if (!event.onStrip) say(sortie, 'ROUGH FIELD — THROTTLE UP AND ROTATE TO FLY AGAIN', now, 3.5);
  return null;
}
