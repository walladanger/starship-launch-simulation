/* What the launch effects are doing at show-time t. Pure functions of t, so
 * recorded frames, scrubbing and the Blender bake always agree.
 *
 * Sources: FAA Nov 2023 re-evaluation (faa.gov/media/72816): deluge starts 5 s
 * before ignition; the observed exhaust cloud advanced to about 0.2 mile
 * (~320 m), up to 0.3 mile (~480 m) around the pad.
 * Shape chosen for the game: two walls taller than the vehicle, as
 * in a liftoff photo, spread wider than the FAA figures, with a small gap at
 * the flame diverter where the fire shows. The sinking and long spread
 * afterwards are art direction too.
 */
export const T_IGNITION = -3;
export const T_DELUGE = T_IGNITION - 5;
// ground angle (atan2(z, x)) of the smoke walls: square to the launch camera
export const WALL_DIR = Math.PI * 0.29;
export let T_CATCH_BURN = 384; // when the booster's landing flame reaches the ground

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const TOP_GIMBAL = Math.tan((9 * Math.PI) / 180);
const clampG = (v) => Math.max(-TOP_GIMBAL, Math.min(TOP_GIMBAL, v));

/** Staggered start of the booster rings [centre 3, middle 10, outer 20]. Which
 *  engines burn after the climb is flight data: see viewer/flight.js. */
export function boosterEngines(t) {
  return [ss(-3, -2.5, t), ss(-2.6, -1.9, t), ss(-2.1, -1.1, t)];
}

/** Flame throttle: the flight track eases in long before ignition, so gate it. */
export function boosterThrottle(t, thr) {
  if (t < T_IGNITION) return 0;
  if (t < 0) return 0.45 + 0.55 * ss(-3, -0.6, t);
  return thr;
}

/** Show time at which the booster's catch burn blows on the pad; it depends on
 *  the ending. */
export function setCatchBurn(t) {
  if (t === T_CATCH_BURN) return;
  T_CATCH_BURN = t;
  launchFlow = catchFlow = null;
}

/** Steering deflection (tan of angle, along world x and z) from how hard the
 *  vehicle is turning, plus the small constant corrections every rocket makes.
 *  Turning the nose one way takes exhaust blown out to that same side. leanAt is
 *  the tilt towards z, where the flight has one. */
export function gimbalAt(pitchAt, t, leanAt = null) {
  const h = 0.6;
  const acc = (f) => (f(t + h) - 2 * f(t) + f(t - h)) / (h * h);
  const wob = ss(0.2, 2.5, t);
  return [
    clampG(acc(pitchAt) * 0.5 + wob * (0.018 * Math.sin(t * 2.3) + 0.010 * Math.sin(t * 5.1 + 1))),
    clampG((leanAt ? acc(leanAt) * 0.5 : 0) + wob * (0.020 * Math.sin(t * 1.9 + 2) + 0.009 * Math.sin(t * 4.3))),
  ];
}

/** The three middle engines, each steering on its own: [[x, z] x 3], tan of
 *  angle. `common` is what they all do; `hover` 0..1 adds the separate trims that
 *  hold a hovering vehicle still: they push against one another to roll it and
 *  to take up each other's error. `start` is the angle of the first one. */
export function engineGimbals(common, t, hover, start) {
  return [0, 1, 2].map((i) => {
    const a = start + (i * 2 * Math.PI) / 3;
    const roll = 0.045 * Math.sin(t * 1.3) + 0.02 * Math.sin(t * 3.1 + 0.5);
    const own = (p, q) => 0.05 * Math.sin(t * (1.7 + 0.37 * i) + p) + 0.028 * Math.sin(t * (4.1 - 0.53 * i) + q);
    return [
      clampG(common[0] + hover * (roll * Math.cos(a) + own(i * 2.1, i * 1.3))),
      clampG(common[1] + hover * (-roll * Math.sin(a) + own(i * 1.7 + 1, i * 2.9 + 2))),
    ];
  });
}

/* A ship that flies alone only blows up dust: once where it starts and once
 * where it lands. hop: { from: [x, z], to: [x, z], lands: show time, size }. */
let hop = null;
export function setHop(plan) {
  hop = plan;
  T_CATCH_BURN = plan ? plan.lands : 384;
  launchFlow = catchFlow = null;
}
/** That plan, or null with a booster underneath. */
export const hopPlan = () => hop;
/** Where the cloud stands: [x, z]. */
export const cloudSpot = (t) => (!hop ? [0, 0] : t >= T_CATCH_BURN ? hop.to : hop.from);
function dustAt(t) {
  const lands = t >= T_CATCH_BURN;
  const a = t - (lands ? T_CATCH_BURN : -2);
  if (a <= 0 || a > 90) return { radius: 1, height: 1, density: 0, dust: 0, age: 0, grow: 0, lift: 0, dome: 0, drift: [0, 0] };
  const k = hop.size;
  return {
    radius: 9 + 62 * k * (1 - Math.exp(-a / 5)), height: 4 + 16 * k * (1 - Math.exp(-a / 5)),
    density: ss(0, 1.4, a) * 0.42 * (1 - ss(lands ? 7 : 12, lands ? 26 : 40, a)), dust: 0.85, age: a, grow: 26 * k * Math.exp(-a / 4),
    lift: 5, dome: 0.1, drift: [a * 1.4, -a * 0.8],
  };
}

/** Ground cloud: { radius, height, density, rise, drift, dust, age, grow, lift } */
export function cloudAt(t) {
  if (hop) return dustAt(t);
  if (t >= T_CATCH_BURN) {
    const a = t - T_CATCH_BURN;
    return {
      // scaled from the tower in the 2026 Pad 2 catch: 290 m across after 9 s
      radius: 17 + 147 * (1 - Math.exp(-a / 4)), height: 7 + 45 * (1 - Math.exp(-a / 5)),
      density: ss(0, 1.5, a) * 0.8 * (1 - ss(35, 90, a)), dust: 0.5, age: a, grow: 38 * Math.exp(-a / 4),
      lift: 6, dome: 0.1 - 0.85 * ss(0.3, 2, a) * (1 - ss(11, 20, a)), drift: [a * 1.5, -a * 0.8],
    };
  }
  const w = Math.max(t - T_DELUGE, 0); // seconds of water
  const a = Math.max(t - T_IGNITION, 0); // seconds of exhaust
  if (w <= 0 || t > 330) return { radius: 1, height: 1, density: 0, dust: 0, age: 0, grow: 0, lift: 0, dome: 0, drift: [0, 0] };
  const mist = 1 - Math.exp(-w / 2.2);
  const blast = 1 - Math.exp(-Math.pow(a, 1.5) / 17);
  // Two stages. First it boils up past the top of the vehicle (~145 m) while
  // the engines drive it. Then the heavy dust and droplets sink: the cloud
  // slumps, runs outward along the ground and thins as it takes in clean air.
  const settle = 1 - Math.exp(-Math.pow(Math.max(a - 21, 0) / 38, 1.4));
  const radius = 11 + 12 * mist + (365 + 135 * (1 - Math.exp(-Math.max(a - 4, 0) / 9))) * blast + 480 * settle;
  const height = (4 + 5 * mist + 178 * (1 - Math.exp(-Math.pow(a / 3.9, 1.5)))) * (1 - 0.76 * settle);
  const thin = 1 / (1 + 2.6 * settle);
  return {
    radius, height,
    // below 0: the jet keeps the middle swept low between tall walls;
    // above 0: the vehicle has gone and the middle domes up
    dome: (-ss(-2.8, -1.3, t) + 1.35 * ss(15, 32, t)) * (1 - settle),
    density: (0.14 * mist + 0.86 * ss(0, 1.4, a)) * thin * (1 - ss(90, 300, t)),
    dust: ss(0.3, 2.5, a) * (1 - 0.25 * ss(16, 55, a)),
    age: a,
    grow: a > 0 ? 5 + 66 * Math.exp(-a / 6) + 9 * settle * (1 - settle) * 4 : 2,
    lift: 3 + 13 * ss(0, 3, a) - 21 * ss(18, 40, a),
    drift: [Math.max(a - 6, 0) * 1.8, -Math.max(a - 6, 0) * 1.1],
  };
}

/** Pressure waves thrown off by the exhaust at launch, seen as faint arcs running
 *  sideways through smoke and dust, never in clear air. Flight 12 was filmed at 120
 *  pictures a second showing them. y: height they come from, just above the pad.
 *  from: when the engines started. power: 0 once the rocket has left the pad, and
 *  for the catch. */
/* They show only inside the cloud, which is mostly hot steam: sound runs at about
 * 525 m/s in steam at 180 C, against 350 in the air outside.  The temperature is
 * an estimate.  spacing: metres between crests, estimated from Falcon 9 photos. */
export const WAVE = { speed: 525, spacing: 20 };
export function wavesAt(t, alt, thr, share) {
  return {
    y: 12,
    from: T_IGNITION + 0.15,
    power: t > 100 ? 0 : thr * Math.sqrt(share) * (1 - ss(150, 700, alt)),
    start: 1, // the thumps as each ring of engines lights
  };
}

/* ------------------------------------------------------------ smoke motion
 * The billows have to travel with the gas. Wrapping their motion on a short
 * loop reads as a jolt every loop, so each layer of billows instead rides the
 * cloud's own growth and is slowly wound up by eddies. A layer is replaced only
 * once the gas has been stretched or stirred enough to have lost its old shape
 * anyway; `strain` counts how often that has happened. Two layers overlap.
 */
const STEP = 0.05;
const TURNOVER = 0.13; // layers per second from stirring alone, at full strength
const STRETCH = 1.25; // e-folds of stretching per layer

function flowTable(cloud, t0, t1) {
  const n = Math.round((t1 - t0) / STEP) + 1;
  const rows = [];
  let strain = 0;
  let eddy = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * STEP;
    const c = cloud(t);
    const p = rows[i - 1];
    if (p && !c.density) { rows.push(p); continue; } // smoke gone: hold still
    const sx = Math.max(c.radius, 1);
    const sy = Math.max(c.height, 1);
    if (p) {
      const stir = 1 / (1 + Math.max(c.age - 8, 0) / 45); // eddies die down
      eddy += stir * STEP;
      strain += (Math.abs(Math.log(sx / p.sx)) + Math.abs(Math.log(sy / p.sy))) / STRETCH + TURNOVER * stir * STEP;
    }
    rows.push({ sx, sy, eddy, strain, age: c.age });
  }
  return { t0, rows };
}
const mixRow = (a, b, u) => {
  const o = {};
  for (const k in a) o[k] = a[k] + (b[k] - a[k]) * u;
  return o;
};
function rowAt(tab, t) {
  const x = Math.min(Math.max((t - tab.t0) / STEP, 0), tab.rows.length - 1);
  const i = Math.min(Math.floor(x), tab.rows.length - 2);
  return mixRow(tab.rows[i], tab.rows[i + 1], x - i);
}
function rowAtStrain(tab, e) {
  const r = tab.rows;
  if (e <= 0) return r[0];
  if (e >= r[r.length - 1].strain) return r[r.length - 1];
  let lo = 0;
  let hi = r.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (r[m].strain <= e) lo = m;
    else hi = m;
  }
  return mixRow(r[lo], r[hi], (e - r[lo].strain) / Math.max(r[hi].strain - r[lo].strain, 1e-9));
}

let launchFlow = null;
let catchFlow = null;
/** The two overlapping billow layers at time t. sx, sy: how to scale a position
 *  back to where that gas was at the layer's own moment. turn: seconds of
 *  stirring since then (negative before it). w: weight, adds to 1. */
export function smokeLayers(t) {
  const late = t >= T_CATCH_BURN;
  launchFlow ||= flowTable(cloudAt, T_DELUGE, Math.min(T_CATCH_BURN - 0.1, 400));
  catchFlow ||= late && flowTable(cloudAt, T_CATCH_BURN, T_CATCH_BURN + 95);
  const tab = late ? catchFlow : launchFlow;
  const now = rowAt(tab, t);
  const k = Math.floor(now.strain);
  const w = ss(0.12, 0.88, now.strain - k);
  return [k, k + 1].map((id, i) => {
    const ref = rowAtStrain(tab, id);
    const s = id * 1.7 + (late ? 40 : 0);
    const f = (x) => (x - Math.floor(x)) * 230;
    return {
      id, sx: ref.sx / now.sx, sy: ref.sy / now.sy, turn: now.eddy - ref.eddy, w: i ? w : 1 - w,
      seed: [f(Math.sin(s + 1) * 437.5), f(Math.sin(s + 2) * 437.5), f(Math.sin(s + 3) * 437.5)],
      grown: clamp01((ref.age - 9) / 18),
    };
  });
}
