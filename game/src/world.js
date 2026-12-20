// Emberwing world: a sunset volcanic archipelago, generated deterministically.
// One big island with a smoking cone, satellite islets, a harbour town, a
// runway on the south shore, ten sky-rings and three cargo-drop targets.
export const WORLD = 4200;            // metres, square, centred on origin
export const RUNWAY = { x: 0, z: 1150, len: 620, wid: 46, hdg: 0 }; // heading north (-z)

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rng = mulberry(20261220);

const ISLANDS = [
  { x: 0, z: -250, r: 1250, h: 150 },        // main island
  { x: -1350, z: 650, r: 620, h: 95 },       // west islet
  { x: 1400, z: 500, r: 700, h: 110 },       // east islet
  { x: 950, z: -1250, r: 560, h: 85 },       // north-east islet
  { x: -1150, z: -1150, r: 520, h: 75 },     // north-west islet
  { x: 250, z: 1500, r: 640, h: 60 },        // south shore (runway)
];
export const VOLCANO = { x: -180, z: -620, r: 620, h: 430 };

function smooth(t) { return t * t * (3 - 2 * t); }

export function terrainHeight(x, z) {
  let h = -26;
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z) / isl.r;
    if (d < 1) h = Math.max(h, -26 + (isl.h + 26) * Math.pow(smooth(1 - d), 1.35));
  }
  // volcanic cone with a crater bowl
  const vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (vd < VOLCANO.r) {
    const t = 1 - vd / VOLCANO.r;
    let cone = VOLCANO.h * Math.pow(t, 1.6);
    if (vd < 130) cone -= 95 * smooth(1 - vd / 130);   // crater dip
    h = Math.max(h, cone);
  }
  // gentle rolling detail, kept off the runway strip
  h += 7 * Math.sin(x * 0.011 + z * 0.006) * Math.cos(z * 0.009 - x * 0.004);
  h += 3.5 * Math.sin(x * 0.045) * Math.sin(z * 0.038);
  const rd = Math.max(Math.abs(x - RUNWAY.x) - RUNWAY.wid * 1.6, Math.abs(z - RUNWAY.z) - RUNWAY.len * 0.62);
  if (rd < 160) { const k = smooth(Math.max(0, rd) / 160); h = 6 * (1 - k) + h * k; }
  return h;
}

export function terrainColor(x, z, h, slope) {
  const n = 0.92 + 0.16 * Math.sin(x * 0.21 + z * 0.17) * Math.sin(z * 0.13 - x * 0.07);
  let c;
  if (h < 1.5) c = [0.93, 0.80, 0.55];                        // sand
  else if (h < 55) c = [0.32, 0.68, 0.32];                    // meadow
  else if (h < 130) c = [0.22, 0.56, 0.30];                   // forest green
  else if (h < 240) c = [0.42, 0.36, 0.30];                   // rock
  else if (h < 340) c = [0.30, 0.24, 0.24];                   // dark volcanic rock
  else c = [0.96, 0.94, 0.92];                                // snow cap
  const vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (vd < 150 && h > 250) c = [0.98, 0.42, 0.10];            // glowing crater rim
  if (slope > 0.85 && h > 20) c = [0.48, 0.42, 0.38];
  return [c[0] * n, c[1] * n, c[2] * n];
}

// Ten rings: a climbing tour — harbour, coast, volcano shoulder, islets, home.
export const RINGS = [
  { x: 0, y: 150, z: 620, name: 'Harbour Gate' },
  { x: -420, y: 190, z: 60, name: 'Palm Bend' },
  { x: -760, y: 260, z: -520, name: 'Ash Shoulder' },
  { x: -180, y: 520, z: -620, name: 'Crater Crown' },
  { x: 520, y: 380, z: -980, name: 'Ember Drift' },
  { x: 980, y: 240, z: -1250, name: 'North Light' },
  { x: 1420, y: 210, z: -420, name: 'Gull Pass' },
  { x: 1380, y: 180, z: 520, name: 'East Anchorage' },
  { x: 640, y: 160, z: 1020, name: 'Lagoon Turn' },
  { x: 0, y: 170, z: 1560, name: 'Home Final' },
];
export const RING_R = 34;

// Three cargo targets on beaches / clearings (drop a crate inside the circle).
export const TARGETS = [
  { x: -1330, z: 620, name: 'West Village' },
  { x: 1180, z: -1080, name: 'Lighthouse Camp' },
  { x: 520, z: 1330, name: 'South Farm' },
].map(t => ({ ...t, y: Math.max(4, terrainHeight(t.x, t.z)), r: 55 }));

export const TOWNS = [
  { x: 260, z: 880, n: 26 }, { x: -1330, z: 700, n: 14 },
  { x: 1400, z: 620, n: 16 }, { x: 900, z: -1150, n: 10 }, { x: 520, z: 1400, n: 8 },
];
export const LIGHTHOUSE = { x: 1150, z: -1420 };
export const CLOUDS = Array.from({ length: 46 }, () => ({
  x: (rng() - 0.5) * 5200, y: 720 + rng() * 380, z: (rng() - 0.5) * 5200,
  s: 105 + rng() * 190, drift: 2 + rng() * 4,
}));
