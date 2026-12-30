/* What the tower arms do before the launch and before the double catch, as
 * numbers. Pure functions of time, no three.js.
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

/* ------------------------------------------------------- stacking the ship
 * Before the countdown Tower 1's arms do the catch the other way round: they
 * hold the ship beside the launch mount, carry it up past the booster, swing it
 * over, set it down, let go and ride back down to catch height. By T-12 all is
 * as the launch expects it. */
const TOWER = [-30.5, 9.5]; // Tower 1, which faces the pad at 0, 0
const HINGE = [5.5282, 10.2452]; // of the arms, in the tower's own axes (tower.bin)
let GRIP = 59.6; // the ship's base when it hangs in arms at catch height
let SEAT = 89.2; // and when it stands on the booster
const FACES = Math.atan2(-TOWER[0], -TOWER[1]);
const REACH = Math.hypot(...TOWER) - HINGE[1]; // hinges to the middle of the vehicle

export const STACK_FROM = -52; // show time
export const STACK_SET = -23; // the ship stands on the booster
export const STACK_END = -12;
let HEIGHT;
const ASIDE = [[-34, 0.9], [-28, 0]]; // radians the ship is swung away from the pad
const LET_GO = [[STACK_SET + 0.5, 0], [-20, 0.3]];
let DOWN; // metres below catch height
const PLUG = [[-17, 1], [-12.8, 0]]; // the quick-disconnect arm comes in last
/** Work with another vehicle: where the ship's base hangs, and where it stands. */
export function fitArms(grip, seat) {
  [GRIP, SEAT] = [grip, seat];
  HEIGHT = [[STACK_FROM, 6], [-50.5, 6], [-34, SEAT + 5], [-28, SEAT + 5], [STACK_SET, SEAT]];
  DOWN = [[-19.8, GRIP - SEAT], [-13.5, 0]];
}
fitArms(GRIP, SEAT);

/** { x, z, base, turn: of the ship; left, right, down, qd: of the tower } at
 *  show time t, or null once the countdown has begun. */
let inUse = true;
/** false for a vehicle that is not stacked or caught by the arms. */
export function setArms(on) { inUse = on; }
export function stackingAt(t) {
  if (t >= STACK_END || !inUse) return null;
  const base = moves(HEIGHT, t);
  const turn = moves(ASIDE, t);
  const open = moves(LET_GO, t);
  // middle of the ship seen from the tower
  const [px, pz] = [REACH * Math.sin(turn), HINGE[1] + REACH * Math.cos(turn)];
  // each arm lies against the hull, as far from its middle as at the catch
  const lie = (side) => {
    const [dx, dz] = [px - side * HINGE[0], pz - HINGE[1]];
    return side * Math.atan2(dx, dz) + Math.asin(HINGE[0] / Math.hypot(dx, dz)) + open;
  };
  const [s, c] = [Math.sin(FACES), Math.cos(FACES)];
  return {
    x: TOWER[0] + px * c + pz * s, z: TOWER[1] - px * s + pz * c, base, turn,
    left: lie(-1), right: lie(1), down: t < DOWN[0][0] ? GRIP - base : moves(DOWN, t), qd: moves(PLUG, t),
  };
}
