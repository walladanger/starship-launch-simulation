/* How the ground squares of different sharpness meet without a gap.
 *
 * A coarse square dips out of sight under the finer ones laid over it.  Its grid
 * does not line up with their edges, so the dip used to start up to one cell
 * outside them and showed as a dark or blue-green line round the finer square.
 * Here the last points before the dip are moved onto the finer square's edge,
 * at its height, and the dip starts there. */

const EPS = 1e-6;
const within = (t, x, z, m = EPS) => x > t.x0 + m && x < t.x0 + t.size - m && z > t.z0 + m && z < t.z0 + t.size - m;

/** What a coarse grid point has to do about the finer squares over it:
 *  null = nothing, 'under' = dip, [x, z] = move to this point on their outline. */
export function seamPoint(finer, x, z, step) {
  const over = finer.filter((t) => within(t, x, z));
  if (!over.length) return null;
  const near = (v, a, size) => [a, a + size].filter((e) => Math.abs(e - v) < step);
  const open = ([px, pz]) => !finer.some((t) => within(t, px, pz));
  const sides = over.map((t) => [near(x, t.x0, t.size), near(z, t.z0, t.size)]);
  const nearest = (list) => list.filter(open).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
  const xs = sides.flatMap((s) => s[0]), zs = sides.flatMap((s) => s[1]);
  return nearest(sides.flatMap(([a, b]) => a.flatMap((ex) => b.map((ez) => [ex, ez])))) // a square's own corner
    || nearest([...xs.map((ex) => [ex, z]), ...zs.map((ez) => [x, ez])]) // straight to a side
    || nearest(xs.flatMap((ex) => zs.map((ez) => [ex, ez]))) // the inner corner between two squares
    || 'under';
}

/** Grid indices once round the outside of an n by n grid. */
export function rim(n) {
  const out = [];
  for (let i = 0; i < n - 1; i++) out.push(i);
  for (let j = 0; j < n - 1; j++) out.push(j * n + n - 1);
  for (let i = n - 1; i > 0; i--) out.push((n - 1) * n + i);
  for (let j = n - 1; j > 0; j--) out.push(j * n);
  return out;
}
