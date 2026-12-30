/* Where the drones fly.  Each path is a smooth curve through hand-placed
 * points, and the drone's tilt is worked out from it: a multirotor can only
 * speed up, slow down or turn by leaning, so the lean always matches the move.
 *
 * Positions are pure functions of time.  With no launch running the drones work
 * close to the tower on closed loops.  For a launch they are already backing off
 * and film from outside the exhaust cloud (up to about 480 m, FAA re-evaluation,
 * November 2023).  The FAA papers say SpaceX flies drones here, to watch the
 * closure area and the deluge water; the models and routes are our own.
 *
 * No three.js in here; the tests run it on its own.
 */
const G = 9.81;

/* look: what the camera or nose points at.  loop: closed, `lap` seconds round.
 * launch: open, one point every `every` seconds from T-20.  [x, y, z] metres. */
export const ROUTES = {
  CinemaQuad: {
    look: 'stack', drag: 0.018, lap: 84,
    loop: [[120, 60, 85], [150, 92, -10], [105, 128, -100], [0, 138, -130], [-110, 112, -95], [-128, 74, 40], [-62, 46, 118], [44, 40, 125]],
    every: 12,
    launch: [[112, 77, -214], [124, 80, -226], [212, 84, -345], [292, 96, -452], [342, 118, -505], [352, 134, -520], [330, 140, -535], [290, 138, -548], [250, 128, -552]],
  },
  FpvQuad: {
    look: 'path', drag: 0.016, lap: 46,
    loop: [[70, 30, 60], [92, 58, -10], [58, 92, -66], [-14, 118, -76], [-86, 84, -52], [-98, 38, 14], [-72, 22, 72], [-8, 14, 92], [44, 18, 88]],
    every: 6,
    launch: [[95, 80, -205], [170, 72, -240], [262, 58, -300], [370, 42, -372], [470, 34, -440], [540, 40, -520], [560, 60, -610], [500, 78, -670], [410, 80, -660], [370, 66, -590], [420, 50, -520], [510, 44, -520], [560, 56, -590], [520, 72, -665], [430, 78, -668], [372, 66, -600]],
  },
  InspectionQuad: {
    look: 'tower', drag: 0.02, lap: 150,
    // rides slowly up and down two faces of the tower, stopping to look
    loop: [[-66, 24, 38], [-66, 40, 38], [-65, 66, 37], [-65, 92, 37], [-66, 122, 38], [-68, 146, 28], [-72, 140, 2], [-71, 110, -4], [-71, 84, -4], [-71, 58, -4], [-71, 34, -2], [-70, 24, 14]],
    every: 14,
    launch: [[-268, 62, 356], [-300, 60, 398], [-352, 58, 452], [-372, 62, 470], [-376, 70, 478], [-370, 74, 484], [-360, 70, 490]],
  },
  HeavyHex: {
    look: 'stack', drag: 0.02, lap: 132,
    loop: [[92, 26, 150], [150, 34, 92], [176, 40, 0], [152, 48, -88], [104, 40, -146], [150, 30, -84], [172, 26, 6], [146, 24, 96]],
    every: 14,
    launch: [[338, 34, 262], [366, 32, 296], [410, 32, 336], [436, 36, 352], [440, 42, 350], [436, 46, 344], [430, 46, 340]],
  },
  SurveyWing: {
    look: 'path', drag: 0, lap: 138, plane: true,
    loop: [[260, 92, 150], [330, 96, -90], [220, 100, -330], [-40, 104, -400], [-420, 100, -330], [-640, 96, -40], [-420, 92, 260], [-60, 90, 330]],
    every: 15,
    launch: [[-560, 120, 60], [-600, 122, 340], [-520, 124, 610], [-280, 124, 740], [0, 122, 720], [220, 122, 800], [220, 124, 1010], [0, 126, 1110], [-260, 126, 1060], [-420, 124, 880], [-300, 122, 700], [-30, 122, 690], [210, 122, 790], [225, 124, 1010], [0, 126, 1110], [-260, 126, 1060], [-420, 124, 880]],
  },
};
const LAUNCH_FROM = -20;

/* Uniform cubic B-spline: position, speed and lean are all continuous. */
function spline(P, x, closed, runUp) {
  const n = P.length;
  const i = Math.floor(x);
  const u = x - i;
  // `runUp`: before the first point it comes in on a straight line
  const at = (k) => (runUp && k < 0 ? P[0].map((v, d) => v + k * (P[1][d] - v)) : closed ? P[((k % n) + n) % n] : P[Math.min(Math.max(k, 0), n - 1)]);
  const w = [(1 - u) ** 3, 3 * u ** 3 - 6 * u * u + 4, -3 * u ** 3 + 3 * u * u + 3 * u + 1, u ** 3];
  return [0, 1, 2].map((d) => w.reduce((s, wk, k) => s + wk * at(i - 1 + k)[d], 0) / 6);
}

function pathAt(name, t, launch) {
  const r = ROUTES[name];
  let p;
  if (!launch) p = spline(r.loop, (t / r.lap) * r.loop.length, true);
  else {
    const x = (t - LAUNCH_FROM) / r.every;
    const n = r.launch.length;
    // after the last point, keep going round the final stretch
    if (r.plane || r.look === 'path') {
      const tail = r.plane ? 8 : 6;
      p = x < n - 2 ? spline(r.launch, x, false, true) : spline(r.launch.slice(n - tail), x - (n - tail), true);
    } else p = spline(r.launch, x, false);
  }
  if (r.plane) return p;
  // wind: small, slow drift that the flight controller keeps correcting
  const s = name.length * 1.7;
  const k = r.look === 'path' ? 0.25 : 0.12;
  return [
    p[0] + k * (Math.sin(t * 0.83 + s) + 0.4 * Math.sin(t * 2.1 + s * 2)),
    p[1] + k * 0.6 * (Math.sin(t * 0.67 + s * 3) + 0.4 * Math.sin(t * 1.9 + s)),
    p[2] + k * (Math.sin(t * 0.71 + s * 4) + 0.4 * Math.sin(t * 2.3 + s * 5)),
  ];
}

const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const norm = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Full state of one drone.  target = world point the 'stack' cameras film.
 * Returns pos, vel, axes x (left), y (up), z (nose), thrust in g, look point.
 */
export function droneState(name, t, launch, target = [0, 80, 0]) {
  const r = ROUTES[name];
  const h = 0.12;
  const p = pathAt(name, t, launch);
  const a = pathAt(name, t - h, launch);
  const b = pathAt(name, t + h, launch);
  const vel = b.map((v, i) => (v - a[i]) / (2 * h));
  const acc = p.map((v, i) => (b[i] - 2 * v + a[i]) / (h * h));
  const speed = len(vel);
  let look = target;
  if (r.look === 'tower') look = launch ? target : [-30.5, p[1] - 3, 9.5];
  if (r.look === 'path') look = p.map((v, i) => v + vel[i]);
  // the rotors must cancel gravity, push the turn and beat the air's drag
  const push = r.plane ? [acc[0], G, acc[2]] : [acc[0] + vel[0] * speed * r.drag, G + acc[1], acc[2] + vel[2] * speed * r.drag];
  const up = norm(push);
  const flat = r.look === 'path' ? [vel[0], 0, vel[2]] : [look[0] - p[0], 0, look[2] - p[2]];
  let nose = norm(flat);
  if (r.plane) {
    // a wing points where it flies, slightly nose up, and banks into the turn
    nose = norm([vel[0], vel[1] + speed * 0.045, vel[2]]);
    const x = norm(cross(up, nose));
    return { pos: p, vel, x, y: cross(nose, x), z: nose, thrust: len(push) / G, look };
  }
  const x = norm(cross(up, nose));
  return { pos: p, vel, x, y: up, z: cross(x, up), thrust: len(push) / G, look };
}
