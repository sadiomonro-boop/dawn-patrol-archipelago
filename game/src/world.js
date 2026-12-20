// The archipelago: islands, harbour, runway and ring course geometry.
// Everything here is deterministic data plus height sampling; the renderer
// turns it into polygons, the flight model asks it "how high is the ground?".

import { WORLD } from './config.js';

// Home island sits south-west of origin; the patrol sweeps north and east
// into the sunrise, then comes home to land into the dawn breeze.
export const ISLANDS = [
  { name: 'Kestrel Home', x: -1500, z: -1400, r: 780, h: 120, seed: 11, home: true },
  { name: 'Tern Rock',    x: -420,  z: -260,  r: 430, h: 150, seed: 23 },
  { name: 'Gull Shoal',   x: 620,   z: 240,   r: 520, h: 96,  seed: 37 },
  { name: 'Lantern Isle', x: 1500,  z: 980,   r: 610, h: 185, seed: 41, lighthouse: true },
  { name: 'Harbour Cay',  x: 420,   z: 1480,  r: 700, h: 110, seed: 53, harbour: true },
  { name: 'Widow Peak',   x: -980,  z: 1180,  r: 560, h: 265, seed: 67 },
  { name: 'Salt Pan',     x: 2050,  z: -620,  r: 480, h: 74,  seed: 71 },
  { name: 'Far Sister',   x: -2300, z: 420,   r: 640, h: 170, seed: 83 },
  { name: 'Ember Atoll',  x: 1150,  z: -1550, r: 560, h: 88,  seed: 97 },
  { name: 'North Watch',  x: -260,  z: 2350,  r: 500, h: 140, seed: 103 },
  { name: 'Pip Islet',    x: 2780,  z: 420,   r: 300, h: 58,  seed: 109 },
  { name: 'Low Sister',   x: -3050, z: -1150, r: 380, h: 82,  seed: 127 }
];

// Runway on the home island's flat south shelf, heading 045 (into the dawn).
export const RUNWAY = {
  x: -1620, z: -1650, heading: Math.PI / 4, length: 620, width: 46,
  thresholdAlt: 34
};

// Cargo drop zone: the harbour cay's lit anchorage.
export const DROP_ZONE = { x: 520, z: 1290, y: 0, name: 'Harbour Cay anchorage' };

// Ring course for sortie 1; later sorties reuse the anchors, flown tighter
// and lower (missions.js scales radius and altitude).
export const RING_ANCHORS = [
  { x: -760,  z: -760,  y: 210, heading: Math.PI / 4 },
  { x: -120,  z: -60,   y: 260, heading: Math.PI / 3 },
  { x: 640,   z: 430,   y: 300, heading: Math.PI / 5 },
  { x: 1330,  z: 900,   y: 340, heading: Math.PI / 6 },
  { x: 760,   z: 1420,  y: 250, heading: -Math.PI / 2.4 }
];

// A tiny deterministic hash so trees, houses and wave flecks land in the
// same place every frame and every load — no flicker, honest screenshots.
export function hash01(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Island silhouette wobble: radius multiplier by bearing, per island seed.
export function coastWobble(island, bearing) {
  const s = island.seed;
  return 1
    + 0.16 * Math.sin(bearing * 3 + s)
    + 0.10 * Math.sin(bearing * 5 + s * 1.7)
    + 0.06 * Math.sin(bearing * 9 + s * 0.6);
}

// Ground height at a world point: the tallest island cone wins, smoothed
// near the coast so beaches slope into the sea instead of cliffing.
export function terrainHeight(x, z) {
  let best = WORLD.seaLevel;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.hypot(dx, dz);
    const rr = isl.r * coastWobble(isl, Math.atan2(dz, dx));
    if (d >= rr) continue;
    const t = 1 - d / rr;                       // 1 at centre, 0 at coast
    const h = isl.h * Math.pow(t, 1.35);
    if (h > best) best = h;
  }
  // Flatten the home shelf so the runway sits on honest flat ground.
  const rd = distanceToRunwayCentreline(x, z);
  if (rd.along > -RUNWAY.length * 0.62 && rd.along < RUNWAY.length * 0.62 && Math.abs(rd.across) < 190) {
    const k = Math.min(1, Math.abs(rd.across) / 190);
    best = RUNWAY.thresholdAlt * (1 - k) + best * k;
  }
  return best;
}

export function distanceToRunwayCentreline(x, z) {
  const dx = x - RUNWAY.x, dz = z - RUNWAY.z;
  const fx = Math.sin(RUNWAY.heading), fz = Math.cos(RUNWAY.heading);
  return { along: dx * fx + dz * fz, across: dx * fz - dz * fx };
}

export function onRunway(x, z) {
  const d = distanceToRunwayCentreline(x, z);
  return Math.abs(d.along) <= RUNWAY.length / 2 && Math.abs(d.across) <= RUNWAY.width / 2;
}

// Trees and houses are placed once, here, so render and minimap agree.
export function islandScatter(island, count, kind) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = hash01(island.seed * 100 + i * 3 + (kind === 'house' ? 500 : 0)) * Math.PI * 2;
    const rr = island.r * (0.25 + 0.62 * hash01(island.seed * 77 + i * 7)) * coastWobble(island, a);
    const x = island.x + Math.cos(a) * rr;
    const z = island.z + Math.sin(a) * rr;
    const y = terrainHeight(x, z);
    if (y < 6) continue;
    if (island.home && onRunway(x, z)) continue;
    out.push({ x, z, y, s: 0.7 + hash01(i * 13 + island.seed) * 0.8, tone: hash01(i * 29 + island.seed) });
  }
  return out;
}

// Cloud deck: fixed billboards drifting slowly east on the dawn breeze.
export const CLOUDS = Array.from({ length: 46 }, (_, i) => ({
  x: (hash01(i * 3 + 1) - 0.5) * 9000,
  z: (hash01(i * 5 + 2) - 0.5) * 9000,
  y: 520 + hash01(i * 7 + 3) * 380,
  r: 180 + hash01(i * 11 + 4) * 320,
  puff: 3 + Math.floor(hash01(i * 13 + 5) * 4)
}));

// Boats riding at anchor in the harbour, plus two under way.
export const BOATS = [
  { x: 300, z: 1240, heading: 0.6, hull: '#c8553d' },
  { x: 640, z: 1180, heading: -0.4, hull: '#3d6bc8' },
  { x: 470, z: 1080, heading: 1.9, hull: '#e8e3d5' },
  { x: 820, z: 1360, heading: 2.6, hull: '#3f7d4a' },
  { x: 180, z: 1420, heading: -1.2, hull: '#c8a03d' }
];
