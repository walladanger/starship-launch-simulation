/* The camera while someone flies. It stays on the south side, so right on the
 * keyboard is always right on the screen, and moves with the vehicle instead of
 * cutting, because a cut costs the pilot their bearings.
 * Pure function of the state in the log: { az, el, dist, look, fov, tx, tz }. */
const D2R = Math.PI / 180;
const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const ss = (a, b, v) => { const u = clamp01((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;

/** s: pilot state; target: [x, y, z] when landing; east: the vehicle's x as drawn. */
export function pilotCam(s, target, east) {
  const y = s.y;
  if (!target) {
    // the launch: back from the smoke first, then closing in as it climbs
    const away = Math.hypot(s.x, s.z);
    const near = Math.max(ss(300, 5000, y), ss(800, 5000, away));
    const high = ss(30000, 80000, y);
    const alone = s.sep == null ? 0 : ss(0, 6, s.t - s.sep);
    const follow = Math.max(ss(60, 500, y), ss(20, 250, away)); // also when it goes sideways low down
    let dist = lerp(820, 430, near);
    dist = lerp(dist, 230, alone);
    return {
      az: lerp(lerp(322, 345, near), 340, alone), el: lerp(lerp(4, 3, near), 16, high), dist, fov: 34,
      tx: lerp(0, east, follow), tz: lerp(0, s.z, follow), look: Math.max(y - 0.05 * dist, 60 + 0.35 * y),
    };
  }
  // coming down: the target joins the picture near the end
  const up = y - target[1];
  const low = 1 - ss(150, 1500, up);
  const last = 1 - ss(40, 260, up);
  const ship = s.body === 'ship';
  const hold = 0.35 * last;
  const back = s.end?.kind === 'lost' ? 260 * ss(0, 1.2, s.t - s.end.t) : 0; // out of the fire
  return {
    az: lerp(ship ? 14 : 350, 24, low), el: lerp(12, 7, low), dist: lerp(ship ? 260 : 330, ship ? 170 : 250, low) + back, fov: 36,
    tx: lerp(east, target[0], hold), tz: lerp(s.z, target[2], hold), look: Math.max(lerp(y, target[1] + 30, hold) - 12, 14),
  };
}

/** A second picture from the east for the last part, to judge the other direction. */
export function sideCam(s, target, east) {
  const up = s.y - target[1];
  return { az: 100, el: 5, dist: lerp(320, 200, 1 - ss(60, 700, up)), fov: 34, tx: lerp(east, target[0], 0.4), tz: lerp(s.z, target[2], 0.4), look: Math.max(lerp(s.y, target[1] + 30, 0.25), 14) };
}
export const mirrorOf = (az) => (Math.cos(az * D2R) >= -0.05 ? 1 : -1);
