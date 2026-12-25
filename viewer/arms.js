/* What the tower arms do before the double catch, as numbers. A pure function
 * of the seconds left to the catch, no three.js.
 *
 * The real arms wait near the height they work at. Here they start at the foot
 * of the tower on purpose: they climb it while trying out their swing, together
 * and one at a time, and stand open at the top until the ship is between them.
 */
const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (u) => u * u * (3 - 2 * u);

/** Eased steps through [time, value] rows: it comes to rest on every one. */
function moves(rows, t) {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] <= t) i++;
  const [a, b] = [rows[i], rows[i + 1]];
  return a[1] + (b[1] - a[1]) * smooth(clamp01((t - a[0]) / (b[0] - a[0])));
}

export const ARM_TRAVEL = 72; // metres from the foot of the tower to catch height
export const OPEN = 0.44; // radians, the wait for the ship
const PARKED = 1.25; // swung aside, clear of the launch mount

/* share of the climb done; it stops twice on the way for the longer tests */
const LIFT = [[-191, 1], [-165, 0], [-66, 0], [-48, 0.44], [-45, 0.46], [-33, 0.86], [-30, 0.87], [-24, 1]];
/* radians outward: 0 is closed round a vehicle */
const LEFT = [
  [-191, 0.3], [-186, PARKED], [-55, PARKED], [-49.5, 0.3], [-47.8, 0.3], [-45.4, 0.05], [-44.6, 0.05], [-42, 0.5], [-39, 0.12],
  [-36.5, 0.5], [-34, 0.5], [-32, 0.16], [-30, 0.4], [-28.8, 0.4], [-26.6, 0.05], [-26, 0.05], [-23, OPEN], [-4.2, OPEN], [-1.1, 0.035], [0, 0],
];
const RIGHT = [
  [-191, 0.3], [-186, PARKED], [-54, PARKED], [-49, 0.3], [-47.8, 0.3], [-45.4, 0.05], [-44.6, 0.05], [-42, 0.5], [-39, 0.5],
  [-36.5, 0.12], [-34, 0.5], [-32, 0.5], [-30, 0.16], [-28.8, 0.4], [-26.6, 0.05], [-26, 0.05], [-23, OPEN], [-4.2, OPEN], [-1.1, 0.035], [0, 0],
];

/** { lift: 0 foot .. 1 catch height, left, right: radians open }, `t` seconds
 *  from the catch (negative before it). */
export const armsAt = (t) => ({ lift: moves(LIFT, t), left: moves(LEFT, t), right: moves(RIGHT, t) });
