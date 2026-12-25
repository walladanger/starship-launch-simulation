/* The sea itself, as numbers: which waves exist, and how a barge answers them.
 * Pure functions with no three.js, so the same sea can be carried to Blender
 * or Unity and any moment t can be recomputed exactly.
 *
 * Waves: JONSWAP spectra (Hasselmann 1973) for a long swell plus a wind sea,
 * moving at the deep-water speed w^2 = g k. Sum of many small waves, the
 * method in J. Tessendorf, "Simulating Ocean Water" (SIGGRAPH course notes).
 * Barge: first-order ship motion. Each wave pushes with the average of its
 * height and slope over the hull, through a damped spring (heave, pitch, roll).
 */
export const G = 9.81;
export const SEA_Y = -2.6; // sea level in the scene; 0 is the launch pad concrete

/** Hs height (m), Tp period (s), dir the way the waves travel, as [x, z]. */
export const SEA = {
  swell: { hs: 1.35, tp: 8.6, gamma: 4, dir: [-0.42, -0.91], spread: 14 },
  wind: { hs: 1.25, tp: 5.0, gamma: 2.2, dir: [-0.10, -0.995], spread: 4 },
  windSpeed: 8.5, // m/s, carries the spray
};

/** Barge at rest: the hull is centred on the splashdown point. */
export const BARGE = {
  x: 17000, z: 0, yaw: 0,
  halfL: 50, halfB: 26, // deck, m; the droneships are 91 x 52 m
  waterL: 47.4, // half length at the waterline, inside the raked ends
  freeboard: 4.3, draft: 3.4,
};

// three patches of sea, each tiling at its own size and holding its own waves
export const TILES = [
  { size: 500, kMin: 0, kMax: 0.52 },
  { size: 83, kMin: 0.52, kMax: 4.2 },
  { size: 13.7, kMin: 4.2, kMax: 58 },
];

function rand(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function jonswap(w, { hs, tp, gamma }) {
  if (w <= 0) return 0;
  const wp = (2 * Math.PI) / tp;
  const s = w <= wp ? 0.07 : 0.09;
  const r = Math.exp(-((w - wp) ** 2) / (2 * s * s * wp * wp));
  // Goda's normalisation, so the significant height really is hs
  const beta = (0.0624 / (0.23 + 0.0336 * gamma - 0.185 / (1.9 + gamma))) * (1.094 - 0.01915 * Math.log(gamma));
  return beta * hs * hs * tp ** -4 * (w / (2 * Math.PI)) ** -5 * Math.exp(-1.25 * (tp * w / (2 * Math.PI)) ** -4) * gamma ** r / (2 * Math.PI);
}

function spreadNorm(s) {
  let sum = 0;
  const n = 720;
  for (let i = 0; i < n; i++) sum += Math.abs(Math.cos(((i / n) * 2 - 1) * Math.PI / 2)) ** (2 * s);
  return 1 / ((sum / n) * 2 * Math.PI);
}
const NORM = new Map([[SEA.swell, spreadNorm(SEA.swell.spread)], [SEA.wind, spreadNorm(SEA.wind.spread)]]);

/** Wave energy per unit of wave-vector area. */
function energy(kx, kz) {
  const k = Math.hypot(kx, kz);
  if (k < 1e-4) return 0;
  const w = Math.sqrt(G * k);
  const dwdk = (0.5 * G) / w;
  let e = 0;
  for (const s of [SEA.swell, SEA.wind]) {
    const l = Math.hypot(...s.dir);
    const c = (kx * s.dir[0] + kz * s.dir[1]) / (k * l); // cos of angle off the wave direction
    // short waves scatter more widely than long ones
    const sp = s === SEA.wind ? Math.max(1.0, s.spread * Math.min(1, 1.6 / Math.sqrt(k))) : s.spread;
    const n = sp === s.spread ? NORM.get(s) : spreadCache(sp);
    e += jonswap(w, s) * n * Math.max(0, (1 + c) / 2) ** sp;
  }
  // fades out the shortest ripples, which the surface shading adds by itself
  return (e * dwdk / k) * Math.exp(-((k / 70) ** 2));
}
const cache = new Map();
function spreadCache(s) {
  const q = Math.round(s * 20) / 20;
  if (!cache.has(q)) cache.set(q, spreadNorm(q));
  return cache.get(q);
}

/** Starting wave amplitudes of one tile: Float32Array n*n*4 of
 *  [h0(k) re, im, conj h0(-k) re, im]. */
export function makeSpectrum(tile, n, seed) {
  const { size, kMin, kMax } = TILES[tile];
  const r = rand(seed);
  const dk = (2 * Math.PI) / size;
  const h = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const kx = (i < n / 2 ? i : i - n) * dk;
      const kz = (j < n / 2 ? j : j - n) * dk;
      const k = Math.hypot(kx, kz);
      const u = Math.max(r(), 1e-9);
      const a = Math.sqrt(-2 * Math.log(u));
      const b = 2 * Math.PI * r();
      if (k < kMin || k >= kMax || i === n / 2 || j === n / 2) continue;
      const s = Math.sqrt(energy(kx, kz) * dk * dk * 0.25); // two real normals make up |h0|^2
      h[(j * n + i) * 2] = a * Math.cos(b) * s;
      h[(j * n + i) * 2 + 1] = a * Math.sin(b) * s;
    }
  }
  const out = new Float32Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = j * n + i;
      const q = ((n - j) % n) * n + ((n - i) % n);
      out[p * 4] = h[p * 2];
      out[p * 4 + 1] = h[p * 2 + 1];
      out[p * 4 + 2] = h[q * 2];
      out[p * 4 + 3] = -h[q * 2 + 1];
    }
  }
  return out;
}

export const GRID = 256;
export const SEEDS = [9011, 4127, 7703];

/* The strongest single waves, for anything the processor has to know: how the
 * barge moves and where the sea hits it. */
let WAVES = null;
export function mainWaves() {
  if (WAVES) return WAVES;
  WAVES = [];
  for (const [tile, keep] of [[0, 260], [1, 70]]) {
    const n = GRID;
    const s = makeSpectrum(tile, n, SEEDS[tile]);
    const dk = (2 * Math.PI) / TILES[tile].size;
    const list = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const p = (j * n + i) * 4;
        const a = 2 * Math.hypot(s[p], s[p + 1]);
        if (a < 1e-5) continue;
        const kx = (i < n / 2 ? i : i - n) * dk;
        const kz = (j < n / 2 ? j : j - n) * dk;
        const k = Math.hypot(kx, kz);
        list.push({ a, ph: Math.atan2(s[p + 1], s[p]), kx, kz, k, w: Math.sqrt(G * k) });
      }
    }
    list.sort((p, q) => q.a - p.a);
    WAVES.push(...list.slice(0, keep));
  }
  return WAVES;
}

/** Sea at a point: height, vertical speed and forward (x, z) speed of the water. */
export function seaAt(x, z, t) {
  let h = 0;
  let vy = 0;
  let vx = 0;
  let vz = 0;
  for (const c of mainWaves()) {
    const p = c.kx * x + c.kz * z - c.w * t + c.ph;
    const cs = c.a * Math.cos(p);
    h += cs;
    vy += c.a * c.w * Math.sin(p);
    const u = (cs * c.w) / c.k;
    vx += u * c.kx;
    vz += u * c.kz;
  }
  return { h, vy, vx, vz };
}

/* ----------------------------------------------------------- barge motion */

const sinc = (u) => (Math.abs(u) < 1e-4 ? 1 : Math.sin(u) / u);
const tilt = (u) => (Math.abs(u) < 1e-2 ? 1 : (3 * (Math.sin(u) - u * Math.cos(u))) / u ** 3);
// natural period (s) and damping of a loaded barge this size (estimates)
const SPRING = { heave: [6.4, 0.32], pitch: [6.6, 0.3], roll: [7.2, 0.22] };
const STILL = 0.72; // thrusters and ballast hold it steadier than a free barge

function answer([period, damp], w) {
  const r = w / ((2 * Math.PI) / period);
  const re = 1 - r * r;
  const im = -2 * damp * r;
  const m = re * re + im * im;
  return [1 / Math.sqrt(m), Math.atan2(-im, re)]; // gain, delay
}

let RESPONSE = null;
function response() {
  if (RESPONSE) return RESPONSE;
  RESPONSE = mainWaves().map((c) => {
    const cy = Math.cos(BARGE.yaw);
    const sy = Math.sin(BARGE.yaw);
    const kl = c.kx * cy - c.kz * sy; // along the hull
    const kb = c.kx * sy + c.kz * cy; // across it
    const sl = sinc(kl * BARGE.halfL);
    const sb = sinc(kb * BARGE.halfB);
    const deep = c.a * Math.exp(-c.k * BARGE.draft * 0.6) * STILL;
    const [gh, dh] = answer(SPRING.heave, c.w);
    const [gp, dp] = answer(SPRING.pitch, c.w);
    const [gr, dr] = answer(SPRING.roll, c.w);
    return {
      ...c, p0: c.kx * BARGE.x + c.kz * BARGE.z + c.ph,
      heave: deep * sl * sb * gh, dh,
      pitch: deep * kl * tilt(kl * BARGE.halfL) * sb * gp, dp,
      roll: deep * kb * tilt(kb * BARGE.halfB) * sl * gr, dr,
      drift: deep * sl * sb * 0.55,
    };
  }).filter((c) => Math.abs(c.heave) + Math.abs(c.pitch) * 40 + Math.abs(c.roll) * 25 > 2e-5);
  return RESPONSE;
}

/** Where the barge is at show-time t. Metres and radians, world axes.
 *  pitch turns about z (+ lifts the +x end), roll about x (+ lifts the -z side). */
export function bargePose(t) {
  let heave = 0;
  let pitch = 0;
  let roll = 0;
  let sx = 0;
  let sz = 0;
  for (const c of response()) {
    const p = c.p0 - c.w * t;
    heave += c.heave * Math.cos(p + c.dh);
    pitch -= c.pitch * Math.sin(p + c.dp);
    roll += c.roll * Math.sin(p + c.dr);
    const s = c.drift * Math.sin(p);
    sx -= (s * c.kx) / c.k;
    sz -= (s * c.kz) / c.k;
  }
  // slow wander as the thrusters hold station
  const yaw = BARGE.yaw + 0.006 * Math.sin(t * 0.11) + 0.004 * Math.sin(t * 0.047 + 1.3);
  const deckY = SEA_Y + BARGE.freeboard + heave;
  return { x: BARGE.x + sx, z: BARGE.z + sz, deckY, restY: deckY + LEG, heave, pitch, roll, yaw };
}
export const LEG = 1.75; // ship's base above the deck when it stands on its legs
