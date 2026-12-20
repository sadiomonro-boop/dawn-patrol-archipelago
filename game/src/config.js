// Dawn Patrol Archipelago — tuning constants and the dawn palette.
// One place for every number the flight model, missions and renderer share,
// so balancing a sortie never means hunting through the drawing code.

export const WORLD = {
  seaLevel: 0,               // metres; islands rise above this
  worldRadius: 5200,         // soft edge of the patrol area, metres from origin
  gravity: 9.81,
  airDensityFalloff: 0.00008 // thinner air up high: less lift, less drag
};

export const AIRCRAFT = {
  name: 'Kestrel KP-2',
  stallSpeed: 24,            // m/s — below this the wing lets go
  cruiseSpeed: 58,
  maxSpeed: 96,
  minSpeed: 12,
  maxBank: 1.15,             // radians of roll the pilot can command
  maxPitch: 0.62,            // radians of climb / dive attitude
  turnRateAtFullBank: 0.55,  // rad/s of heading change at full bank, cruise
  throttleRate: 0.55,        // throttle travel per second on the keys
  fuelCapacity: 100,         // percent; a sortie is sized against this
  fuelBurnAtFull: 0.62,      // percent per second at full throttle
  hullMax: 100,
  gearSafeSink: 4.2,         // m/s sink at touchdown for a clean landing
  gearHardSink: 8.5          // above this the airframe takes real damage
};

export const MISSION = {
  ringRadius: 46,            // metres; generous early, tightens per sortie
  ringScore: 250,
  cargoScore: 600,
  landingScore: 800,
  smoothBonus: 300,
  fuelBonusPerPercent: 6,
  hullBonusPerPercent: 4,
  dropZoneRadius: 130
};

// Dawn palette: one coherent light story from sky to instruments.
// The sun sits low in the east (+x), so east faces glow and west faces shade.
export const PALETTE = {
  skyTop: '#1d2a5e',
  skyMid: '#5a4a8a',
  skyLow: '#e8764d',
  skyHorizon: '#ffb36b',
  sunCore: '#fff3c4',
  sunGlow: 'rgba(255,166,88,0.55)',
  cloudLit: 'rgba(255,205,170,0.85)',
  cloudShade: 'rgba(90,74,138,0.55)',
  seaDeep: '#173a63',
  seaMid: '#1f5a7d',
  seaGlitter: '#ffb36b',
  beach: '#e8c98f',
  grassLow: '#3f7d4a',
  grassHigh: '#5d9a52',
  rock: '#7a6a5e',
  peak: '#9a8a7a',
  treeDark: '#24543a',
  treeLit: '#3c7a4c',
  runway: '#3a3f4a',
  runwayEdge: '#ffd76b',
  ringNext: '#ffd76b',
  ringLater: 'rgba(120,220,255,0.75)',
  ringDone: 'rgba(120,255,170,0.5)',
  panel: '#141a26',
  panelEdge: '#2c3a52',
  gaugeFace: '#0d1420',
  gaugeInk: '#cfe8ff',
  amber: '#ffb340',
  danger: '#ff5a4d',
  good: '#5affa0',
  hudInk: '#eaf6ff'
};

// Dawn breeze off the sea: a steady push from the south-east that the pilot
// crabs against on the ring course and lands into on the home strip.
export const WIND = { fromHeading: Math.PI * 0.78, speed: 3.2 };

export const KEYS_HELP = [
  ['W / S or ↑ / ↓', 'pitch nose down / up (mouse steers too)'],
  ['A / D or ← / →', 'bank left / right'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Space or B', 'drop the cargo crate'],
  ['C', 'chase / cockpit camera'],
  ['P', 'pause'],
  ['R', 'restart the sortie'],
  ['M', 'mute the engine']
];
