/* What the launch effects are doing at show-time t. Pure functions of t, so
 * recorded frames, scrubbing and the Blender bake always agree.
 *
 * Sources: FAA Nov 2023 re-evaluation (faa.gov/media/72816): deluge starts 5 s
 * before ignition; the observed exhaust cloud advanced to about 0.2 mile
 * (~320 m) around the pad. Timing inside those limits is tuned by eye.
 */
export const T_IGNITION = -3;
export const T_DELUGE = T_IGNITION - 5;
export const T_CATCH_BURN = 186.4; // when the landing flame reaches the ground

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const TOP_GIMBAL = Math.tan((9 * Math.PI) / 180);
const clampG = (v) => Math.max(-TOP_GIMBAL, Math.min(TOP_GIMBAL, v));

/** Lit fraction per booster ring [centre 3, middle 10, outer 20]. */
export function boosterEngines(t) {
  if (t < 60) {
    return [ss(-3, -2.5, t), ss(-2.6, -1.9, t), ss(-2.1, -1.1, t)]; // staggered start
  }
  if (t < 100) {
    return [1, 1 - ss(94, 95, t), 1 - ss(92.5, 94, t)];
  }
  if (t < 150) return [1, 1, 0]; // boostback: 13 engines
  return [1, 1 - ss(182, 183, t), 0]; // landing: 13, then 3 for the catch
}

/** Lit fraction per ship ring [3 sea level, 3 vacuum]. */
export function shipEngines(t) {
  return t < 150 ? [1, 1, 0] : [1, 0, 0];
}

/** Flame throttle: the flight track eases in long before ignition, so gate it. */
export function boosterThrottle(t, thr) {
  if (t < T_IGNITION) return 0;
  if (t < 0) return 0.45 + 0.55 * ss(-3, -0.6, t);
  return thr;
}

/** Steering deflection (tan of angle, vehicle x/z) from how hard the vehicle
 *  is turning, plus the small constant corrections every rocket makes. */
export function gimbalAt(pitchAt, t) {
  const h = 0.6;
  const acc = (pitchAt(t + h) - 2 * pitchAt(t) + pitchAt(t - h)) / (h * h);
  const wob = ss(0.2, 2.5, t);
  return [
    clampG(-acc * 0.035 + wob * (0.018 * Math.sin(t * 2.3) + 0.010 * Math.sin(t * 5.1 + 1))),
    clampG(wob * (0.020 * Math.sin(t * 1.9 + 2) + 0.009 * Math.sin(t * 4.3))),
  ];
}

/** Ground cloud: { radius, height, density, rise, drift, dust, age, grow, lift } */
export function cloudAt(t) {
  if (t >= T_CATCH_BURN) {
    const a = t - T_CATCH_BURN;
    return {
      radius: 14 + 120 * (1 - Math.exp(-a / 4)), height: 6 + 34 * (1 - Math.exp(-a / 5)),
      density: ss(0, 1.5, a) * 0.8, dust: 0.5, age: a, grow: 30 * Math.exp(-a / 4),
      lift: 6, dome: 0.1, drift: [a * 1.5, -a * 0.8],
    };
  }
  const w = Math.max(t - T_DELUGE, 0); // seconds of water
  const a = Math.max(t - T_IGNITION, 0); // seconds of exhaust
  if (w <= 0 || t > 110) return { radius: 1, height: 1, density: 0, dust: 0, age: 0, grow: 0, lift: 0, dome: 0, drift: [0, 0] };
  const mist = 1 - Math.exp(-w / 2.2);
  const blast = 1 - Math.exp(-Math.pow(a, 1.5) / 17);
  return {
    radius: 13 + 19 * mist + 330 * blast + 2.6 * Math.max(a - 8, 0),
    height: 5 + 9 * mist + 58 * (1 - Math.exp(-a / 4)) + 3.4 * Math.max(a - 9, 0),
    // the middle stays low while the jet drives gas outward, then domes up
    dome: -0.22 + 1.05 * ss(8, 24, t),
    density: (0.35 * mist + 0.65 * ss(0, 1.6, a)) * (1 - ss(38, 95, t)),
    dust: ss(0.3, 2.5, a) * (1 - 0.55 * ss(12, 40, a)),
    age: a,
    grow: a > 0 ? 6 + 62 * Math.exp(-a / 6) : 2,
    lift: 3 + 9 * ss(0, 4, a),
    drift: [Math.max(a - 6, 0) * 1.8, -Math.max(a - 6, 0) * 1.1],
  };
}
