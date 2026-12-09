import * as THREE from 'three';

// Square diorama base: 20m x 20m centered at (0, 0, 0)
export const BASE_SIZE = 20;
export const BASE_HALF = BASE_SIZE / 2; // 10

// Z-axis macro zones (from -Z ocean to +Z inland)
export const SEA_Z_MIN = -10.0;
export const SEA_Z_MAX = -7.0;          // Concrete seawall face at z = -7.0
export const PROMENADE_Z_MAX = -6.25;   // Seaside walkway & coastal guardrail
export const ROAD_Z_MIN = -6.25;        // Coastal highway north edge
export const ROAD_Z_MAX = -3.15;        // Coastal highway south edge (3.1m wide)
export const WATER_Y = -0.82;           // Ocean surface elevation
export const SEABED_Y_NEAR = -1.68;     // Seabed near seawall
export const SEABED_Y_FAR = -2.18;      // Seabed at z = -10
export const PLINTH_BOTTOM_Y = -2.42;   // Bottom of cutaway earth/rock block
export const TRAY_BOTTOM_Y = -2.72;     // Bottom of dark display plinth rim

// Stone-brick paved path along X = 0
export const PATH_HALF_W = 1.38;        // x in [-1.38, +1.38] (width 2.76m)
export const PATH_Z_MIN = ROAD_Z_MAX;   // Meets coastal road cleanly at z = -3.15
export const PATH_Z_MAX = BASE_HALF;    // Extends to inland edge z = +10.0

// Inland-left raised terrace with graffiti retaining wall
export const TERRACE_X_MIN = -BASE_HALF;
export const TERRACE_X_MAX = -2.25;
export const TERRACE_Z_MIN = 6.95;
export const TERRACE_Z_MAX = BASE_HALF;
export const TERRACE_Y = 1.55;

// Diagonal single-track railway: z(x) = TRACK_Z0 + TRACK_SLOPE * x
export const TRACK_Z0 = 1.25;
export const TRACK_SLOPE = 0.29;        // ~16.17 deg diagonal across base
export const TRACK_ANGLE = Math.atan(TRACK_SLOPE); // radians, +X -> +Z
export const TRACK_COS = Math.cos(TRACK_ANGLE);
export const TRACK_SIN = Math.sin(TRACK_ANGLE);

// Track tangent T (pointing +X, +Z) and normal N (pointing inland -X, +Z)
export const TRACK_T = new THREE.Vector3(TRACK_COS, 0, TRACK_SIN);
export const TRACK_N = new THREE.Vector3(-TRACK_SIN, 0, TRACK_COS);

// Track vertical metrics (1 unit = 1 meter)
export const TRACK_GAUGE = 1.12;        // Narrow gauge Japanese railway
export const BALLAST_H = 0.14;
export const SLEEPER_H = 0.11;
export const RAIL_H = 0.13;
// Rail running top sits smoothly above crossing deck level
export const RAIL_TOP_Y = 0.27;
export const CROSSING_DECK_Y = 0.245;

// Sun / Golden cloud-break backlight direction (from ocean -Z/-X side!)
export const SUN_DIR = new THREE.Vector3(-0.46, 0.44, -0.77).normalize();
export const SUN_POS = SUN_DIR.clone().multiplyScalar(28);

// Diorama boundary clipping planes (used exclusively for the passing commuter train)
export const DIORAMA_CLIP_PLANES = [
  new THREE.Plane(new THREE.Vector3(1, 0, 0), BASE_HALF - 0.01),
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), BASE_HALF - 0.01),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), BASE_HALF - 0.01),
  new THREE.Plane(new THREE.Vector3(0, 0, -1), BASE_HALF - 0.01),
];

// Anime rainy-day cohesive color palette
export const PALETTE = {
  ink: 0x2b2238,            // Deep indigo-plum anime outline ink
  shadowTint: 0x6f558c,     // Cool lavender-violet shadow bounce
  sunWarm: 0xffe4b8,        // Golden-peach cloud-break sunlight
  skyZenith: 0x7384ad,      // Misty rainy-day slate-blue sky
  skyHorizon: 0xf7cfa9,     // Warm golden horizon glow over sea
  sakuraLight: 0xfff4f8,    // Sunlit cream-blush sakura top
  sakuraMid: 0xffc4d8,      // Classic soft luminous anime sakura pink
  sakuraShade: 0xea9ec0,    // Soft rose-pink mid-shaded clusters
  sakuraDeep: 0xc286b6,     // Dreamy warm lavender-rose shadow undersides (never dark muddy purple)
  foliageLight: 0x7aa382,   // Rain-washed coastal sage green
  foliageMid: 0x527d65,     // Deep anime teal-green shrub
  foliageDark: 0x39554d,    // Shaded damp foliage
  hazardYellow: 0xf4c430,   // Fumikiri warning yellow
  hazardBlack: 0x262130,    // Soft anime charcoal-black
  concrete: 0xc8c5cc,       // Damp weathered light concrete
  concreteDark: 0x8e8b99,   // Wet lower concrete / seawall
  asphalt: 0x4b4c5a,        // Rain-darkened seaside asphalt
  stoneBase: 0x9d9ba8,      // Flagstone grey-lavender
  vanYellow: 0xf2bf49,      // Vintage mustard-yellow minibus
  vanCream: 0xf8f2e4,       // Retro cream roof & trim
  trainCream: 0xf4eee0,     // Short-consist cream-white commuter
  trainTeal: 0x4b776b,      // Classic Enoden-inspired vintage coastal green-teal
  trainGold: 0xdba952,      // Thin gold pinstripe
  lampWarm: 0xffcf77,       // Cozy warm amber streetlamp / headlight glow
};

/**
 * Convert track-local (s = distance along track from crossing center, d = perpendicular offset inland)
 * to world (x, y, z) coordinates.
 */
export function trackToWorld(s, d = 0, y = 0) {
  return new THREE.Vector3(
    s * TRACK_COS - d * TRACK_SIN,
    y,
    TRACK_Z0 + s * TRACK_SIN + d * TRACK_COS
  );
}

/**
 * Convert world (x, z) to track-local { s, d } coordinates.
 * d > 0 is inland (+Z side), d < 0 is seaside (-Z side).
 */
export function worldToTrack(x, z) {
  const dz = z - TRACK_Z0;
  return {
    s: x * TRACK_COS + dz * TRACK_SIN,
    d: -x * TRACK_SIN + dz * TRACK_COS,
  };
}

/**
 * Exact track Z for a given X.
 */
export function trackZAtX(x) {
  return TRACK_Z0 + TRACK_SLOPE * x;
}

/**
 * Compute wave elevation at (x, z, t) — mirrored in GLSL water & cutaway shaders
 * so water surface and side cross-section stay 100% sealed with zero gaps.
 */
export function getWaveHeight(x, z, t) {
  const w1 = Math.sin(x * 0.65 + z * 0.45 + t * 1.45) * 0.032;
  const w2 = Math.cos(x * 0.42 - z * 0.92 + t * 1.15) * 0.022;
  const w3 = Math.sin((x - z) * 1.15 + t * 2.05) * 0.011;
  return WATER_Y + w1 + w2 + w3;
}

/**
 * Smooth elevation of the stone-brick crossing path so it ramps cleanly
 * from flat ground (0.018) up to the crossing deck (CROSSING_DECK_Y) over |d| in [1.05, 2.55].
 */
export function getPathElevation(x, z) {
  const { d } = worldToTrack(x, z);
  const ad = Math.abs(d);
  if (ad <= 1.05) return CROSSING_DECK_Y;
  if (ad >= 2.55) return 0.018;
  const u = (ad - 1.05) / (2.55 - 1.05); // 0 at deck -> 1 at flat path
  const smooth = 0.5 - 0.5 * Math.cos(Math.PI * (1 - u));
  return 0.018 + (CROSSING_DECK_Y - 0.018) * smooth;
}

/**
 * Deterministic PRNG for reproducible natural placement (ballast, petals, foliage, stones).
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
