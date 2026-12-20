// world.js — the Ember Valley itself: terrain heights, the river, the sea,
// the village, the airfield and every placed landmark the renderer draws.
// Coordinates: x grows east, z grows north, y is altitude in metres.

export const WORLD = {
  seaLevel: 0,
  airfieldY: 24,
  bounds: 4600,          // soft edge of the flyable valley
  sunAzimuth: -0.62,     // radians west of north: the sun sets over the ridge
};

export const RUNWAY = {
  x: -180, zNear: 1980, zFar: 2920, width: 64, headingDeg: 360, name: "36",
};

// The five glowing rings of the evening sortie, flown south to north.
export const RING_COURSE = [
  { x: 140, y: 265, z: -720, r: 52, label: "River Gate" },
  { x: 560, y: 330, z: -140, r: 50, label: "Village Gate" },
  { x: -120, y: 395, z: 470, r: 50, label: "Bridge Gate" },
  { x: -820, y: 455, z: 1080, r: 54, label: "Turbine Gate" },
  { x: 330, y: 315, z: 1660, r: 50, label: "Harbour Gate" },
];

export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

// The river snakes down the valley floor from the northern ridge to the sea.
export function riverCenterX(z) {
  return 330 * Math.sin(z * 0.00042) + 150 * Math.sin(z * 0.0011 + 1.7) + 60;
}

function ridgeNoise(x, z) {
  return (
    0.55 * Math.sin(x * 0.0016 + z * 0.0009) +
    0.30 * Math.sin(x * 0.0037 - z * 0.0021 + 2.0) +
    0.15 * Math.sin(x * 0.009 + z * 0.006)
  );
}

export function terrainHeight(x, z) {
  // Gentle patchwork valley floor.
  let h = 30 + 14 * Math.sin(x * 0.0011 + 1.3) * Math.cos(z * 0.0009)
        + 9 * Math.sin(x * 0.004 - z * 0.0027);
  // Western ridge: the sunset mountains.
  const west = smoothstep(-650, -2500, x);
  h = lerp(h, 470 + 330 * (0.5 + ridgeNoise(x, z)), west);
  // Northern wall behind the airfield.
  const north = smoothstep(3150, 4400, z);
  h = lerp(h, 560 + 300 * (0.5 + ridgeNoise(z, x)), north);
  // Eastern shore falling into the sea.
  const shore = smoothstep(1850, 2650, x);
  h = lerp(h, -22, shore);
  // Southern hills closing the valley behind the start.
  const south = smoothstep(-2650, -4000, z);
  h = lerp(h, 300 + 170 * (0.5 + ridgeNoise(x * 1.3, z)), south);
  // Carve the river channel.
  const riverDist = Math.abs(x - riverCenterX(z));
  const channel = 1 - smoothstep(55, 210, riverDist);
  if (shore < 0.4) h = lerp(h, 4, channel * 0.92);
  // Flatten the airfield plateau so Runway 36 sits level.
  const dx = Math.abs(x - RUNWAY.x);
  const dz = Math.max(RUNWAY.zNear - 260 - z, z - (RUNWAY.zFar + 260), 0);
  const field = (1 - smoothstep(190, 520, dx)) * (1 - smoothstep(0, 420, dz));
  h = lerp(h, WORLD.airfieldY, field);
  // Soften the village terrace on the east bank.
  const village = Math.exp(-(((x - 720) / 520) ** 2 + ((z + 260) / 620) ** 2));
  h = lerp(h, 34, village * 0.75);
  return h;
}

export function isWater(x, z, h) {
  return h <= 6.5 && (x > 1750 || Math.abs(x - riverCenterX(z)) < 95);
}

// Patchwork field tint for one terrain cell, by its grid address.
export function fieldTint(gx, gz) {
  const hash = Math.abs(Math.sin(gx * 127.1 + gz * 311.7) * 43758.5453) % 1;
  const palette = [
    [92, 132, 64], [110, 146, 70], [148, 142, 78], [84, 122, 62],
    [132, 128, 74], [100, 140, 84], [156, 132, 80], [78, 114, 68],
  ];
  return palette[Math.floor(hash * palette.length)];
}

// ---- placed landmarks (deterministic, built once) -------------------------

function buildVillage() {
  const rand = seededRandom(20261220);
  const houses = [];
  const roofTones = ["#a63d2e", "#8c4a34", "#b5542f", "#7c3b3b", "#96502e"];
  const wallTones = ["#f3e2c2", "#ecd3ac", "#f7ecd4", "#e6c9a0", "#efe0c8"];
  for (let i = 0; i < 64; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 60 + rand() * 430;
    const x = 730 + Math.cos(angle) * radius * 0.82;
    const z = -260 + Math.sin(angle) * radius;
    if (Math.abs(x - riverCenterX(z)) < 130) continue;
    houses.push({
      x, z, w: 26 + rand() * 22, d: 22 + rand() * 18, h: 15 + rand() * 13,
      rot: (rand() - 0.5) * 0.7,
      roof: roofTones[i % roofTones.length],
      wall: wallTones[i % wallTones.length],
      lit: 0.45 + rand() * 0.55,
    });
  }
  // The church tower anchors the village skyline.
  houses.push({ x: 735, z: -235, w: 30, d: 30, h: 74, rot: 0.1, roof: "#5d4a68", wall: "#f1e3c4", lit: 1, tower: true });
  // Farmsteads scattered through the fields.
  for (let i = 0; i < 22; i++) {
    const x = -1050 + rand() * 2400;
    const z = -2300 + rand() * 4300;
    if (Math.abs(x - riverCenterX(z)) < 170 || x > 1700) continue;
    if (Math.abs(x - RUNWAY.x) < 320 && z > 1600) continue;
    houses.push({
      x, z, w: 30 + rand() * 26, d: 24 + rand() * 18, h: 14 + rand() * 8,
      rot: rand() * Math.PI, roof: roofTones[(i + 2) % roofTones.length],
      wall: wallTones[i % wallTones.length], lit: 0.5 + rand() * 0.5,
    });
  }
  return houses;
}

function buildTrees() {
  const rand = seededRandom(77123);
  const trees = [];
  for (let i = 0; i < 900 && trees.length < 520; i++) {
    const x = -1900 + rand() * 3900;
    const z = -2900 + rand() * 6100;
    const h = terrainHeight(x, z);
    if (h < 10 || h > 430 || x > 1780) continue;
    if (Math.abs(x - riverCenterX(z)) < 105) continue;
    if (Math.abs(x - RUNWAY.x) < 260 && z > 1650 && z < 3250) continue;
    if (Math.hypot(x - 730, z + 260) < 330) continue;
    trees.push({ x, z, y: h, s: 0.75 + rand() * 0.9, tone: rand() });
  }
  return trees;
}

function buildTurbines() {
  const turbines = [];
  for (let i = 0; i < 7; i++) {
    const z = 420 + i * 235;
    const x = -1180 - 90 * Math.sin(i * 1.4);
    turbines.push({ x, z, y: terrainHeight(x, z), phase: i * 1.13 });
  }
  return turbines;
}

function buildClouds() {
  const rand = seededRandom(4451);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: -3200 + rand() * 6800,
      z: -3400 + rand() * 7600,
      y: 780 + rand() * 460,
      s: 85 + rand() * 165,
      puffs: 4 + Math.floor(rand() * 4),
      seed: rand() * 100,
    });
  }
  return clouds;
}

export const HOUSES = buildVillage();
export const TREES = buildTrees();
export const TURBINES = buildTurbines();
export const CLOUDS = buildClouds();

// The stone bridge carrying the coast road over the river by the village.
export const BRIDGE = { z: -120, deckY: 46 };
// The lighthouse on the eastern headland.
export const LIGHTHOUSE = { x: 2080, z: 760 };
// Sailboats drifting on the evening sea.
export const BOATS = [
  { x: 2450, z: 240, rot: 0.5 }, { x: 2620, z: 980, rot: -0.4 },
  { x: 2380, z: 1520, rot: 0.9 }, { x: 2750, z: -420, rot: 0.2 },
];
