/* Where moving things are at a given moment.  Pure functions of time, so a
 * recorded frame can be drawn again exactly.  No three.js here: unit-tested. */

const mod = (a, n) => ((a % n) + n) % n;

/** Closed or open path with distances: { at(s) -> [x, z, dirX, dirZ], length }. */
export function track(points, closed = false) {
  const p = closed ? [...points, points[0]] : points;
  const d = [0];
  for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const length = d[d.length - 1];
  const at = (s) => {
    const q = closed ? mod(s, length) : Math.min(Math.max(s, 0), length);
    let lo = 0, hi = d.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (d[m] <= q) lo = m; else hi = m - 1; }
    const L = d[lo + 1] - d[lo] || 1e-6, t = (q - d[lo]) / L;
    const [a, b] = [p[lo], p[lo + 1]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L];
  };
  return { at, length };
}

/** Distance along a haul road at time t: out, wait, back, wait.
 *  Speeds rise and fall smoothly at the ends; the last seconds of each wait
 *  are spent turning round.  Returns { s, dir, v, turn } with turn 0..1. */
export function shuttle(t, { length, speed, wait, phase = 0 }) {
  const run = (length / speed) * 1.25; // the ramps cost a quarter more time
  const period = 2 * (run + wait);
  let u = mod(t + phase * period, period);
  const back = u >= run + wait;
  if (back) u -= run + wait;
  const f = Math.min(u / run, 1);
  const r = 0.2; // share of the run spent speeding up, and slowing down
  const vmax = 1 / (1 - r);
  const x = f < r ? (vmax * f * f) / (2 * r) : f > 1 - r ? 1 - (vmax * (1 - f) ** 2) / (2 * r) : vmax * (f - r / 2);
  const v = f >= 1 ? 0 : (f < r ? f / r : f > 1 - r ? (1 - f) / r : 1) * speed;
  const q = Math.min(Math.max((u - run - wait + 9) / 8, 0), 1);
  return { s: (back ? 1 - x : x) * length, dir: back ? -1 : 1, v, turn: q * q * (3 - 2 * q) };
}

/** A person walking between spots, standing a while at each.
 *  spots: [[x, z], ...]; stay: seconds.  Returns { x, z, heading, gait } where
 *  gait is metres walked in this leg (0 when standing) for the leg swing. */
export function stroll(t, { spots, stay, speed = 1.25, phase = 0, face }) {
  const legs = spots.map((a, i) => {
    const b = spots[(i + 1) % spots.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, d, walk: d / speed };
  });
  const period = legs.reduce((s, l) => s + l.walk + stay, 0);
  let u = mod(t + phase * period, period);
  for (const l of legs) {
    if (u < stay) return { x: l.a[0], z: l.a[1], heading: Math.atan2(face[1] - l.a[1], face[0] - l.a[0]), gait: 0, still: u };
    u -= stay;
    if (u < l.walk) {
      const f = u / l.walk;
      return { x: l.a[0] + (l.b[0] - l.a[0]) * f, z: l.a[1] + (l.b[1] - l.a[1]) * f, heading: Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]), gait: f * l.d, still: 0 };
    }
    u -= l.walk;
  }
  return { x: spots[0][0], z: spots[0][1], heading: 0, gait: 0, still: 0 };
}

/** Double flash of a warning beacon, 0..1. */
export const beacon = (t) => { const u = mod(t, 1.3); return u < 0.09 || (u > 0.2 && u < 0.29) ? 1 : 0.06; };
