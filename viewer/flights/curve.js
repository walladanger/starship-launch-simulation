/* Curves the flights are made of. Pure functions. */
export const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => u * u * (3 - 2 * u);
/** 0 before a, 1 after b, eased in between. */
export const ramp = (a, b, t) => smooth(clamp((t - a) / (b - a)));

/** Smooth curve through [t, v] points that never overshoots them. */
export function curve(p, t) {
  const n = p.length - 1;
  if (t <= p[0][0]) return p[0][1];
  if (t >= p[n][0]) return p[n][1];
  let i = 0;
  while (p[i + 1][0] <= t) i++;
  const d = (j) => (p[j + 1][1] - p[j][1]) / (p[j + 1][0] - p[j][0]);
  const slope = (j) => {
    if (j === 0) return d(0);
    if (j === n) return d(n - 1);
    const [a, b] = [d(j - 1), d(j)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = p[i + 1][0] - p[i][0];
  const u = (t - p[i][0]) / h;
  const v = 1 - u;
  return lerp(p[i][1], p[i + 1][1], smooth(u)) + h * u * v * (v * slope(i) - u * slope(i + 1));
}

/** Evenly spaced samples, read as a smooth curve. */
export function series(a, i) {
  const n = a.length - 1;
  const k = clamp(Math.floor(i), 0, n - 1);
  const u = clamp(i - k);
  const m = (j) => (a[Math.min(j + 1, n)] - a[Math.max(j - 1, 0)]) / (Math.min(j + 1, n) - Math.max(j - 1, 0));
  return lerp(a[k], a[k + 1], smooth(u)) + u * (1 - u) * ((1 - u) * m(k) - u * m(k + 1));
}

/* World x of something this far down range. Beyond 110 km the scene stops
 * stretching: the globe turns underneath instead (see `down`), which keeps the
 * numbers small enough to draw without jitter. */
const NEAR = 110000;
const FAR = 40000;
export const squeeze = (d) => (Math.abs(d) <= NEAR ? d : Math.sign(d) * (NEAR + FAR * Math.tanh((Math.abs(d) - NEAR) / FAR)));
