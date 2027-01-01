/* Flame trench under the launch mount: its shape as plain numbers, shared by the
 * ground (terrain.js), the mount (olm.js) and the flame, smoke and water (fx/).
 *
 * The 84 by 18 m outline is the mapped footprint of the rebuilt Pad 1 trench
 * (OpenStreetMap, 2026). How deep it is, and the curve of the steel deflector,
 * have not been published: those are estimates.  It runs along WALL_DIR so that
 * the launch camera looks across it, which is art direction, not survey.
 *
 * Local frame: s along the trench, q across it, both from under the rocket.
 */
import { WALL_DIR } from './fx/launchState.js';

const C = Math.cos(WALL_DIR), S = Math.sin(WALL_DIR);

export const TRENCH = {
  half: 40, // m from the middle to each lip
  width: 7.7, // half the clear width
  wall: 1.5, // thickness of the side walls
  floor: -9,
  ridge: 2.4, // top of the steel ridge that splits the flame
  cap: 0.55, // half the width of its rounded top
  foot: 13, // where the deflector has turned the flame level
  ramp: 21, // where the floor starts to climb out
  lip: [0.2, -1.15], // ground at the far ends: the pad (s < 0) and the flats (s > 0)
};

/** World x, z -> [s, q]. */
export const toTrench = (x, z) => [x * C + z * S, z * C - x * S];
/** [s, q] -> world [x, z]. */
export const fromTrench = (s, q) => [s * C - q * S, s * S + q * C];

/** Height of the steel or concrete at s along the trench. */
export function trenchFloor(s) {
  const T = TRENCH, a = Math.abs(s);
  if (a < T.foot) return T.floor + (T.ridge - T.floor) * (1 - Math.max(a - T.cap, 0) / (T.foot - T.cap)) ** 2.2;
  if (a < T.ramp) return T.floor;
  return T.floor + (T.lip[s > 0 ? 1 : 0] - T.floor) * Math.min((a - T.ramp) / (T.half - T.ramp), 1) ** 1.35;
}

/** Is x, z over the trench? grow widens the outline, in metres. */
export function inTrench(x, z, grow = 0) {
  const [s, q] = toTrench(x, z);
  return Math.abs(s) < TRENCH.half + grow && Math.abs(q) < TRENCH.width + grow;
}

const f = (x) => x.toFixed(4);
/** The same floor for shaders. */
export const TRENCH_GLSL = /* glsl */ `
const float TRENCH_L = ${f(TRENCH.half)}, TRENCH_W = ${f(TRENCH.width)};
float trenchFloor(float s) {
  float a = abs(s);
  if (a < ${f(TRENCH.foot)}) return ${f(TRENCH.floor)} + ${f(TRENCH.ridge - TRENCH.floor)} * pow(1.0 - max(a - ${f(TRENCH.cap)}, 0.0) / ${f(TRENCH.foot - TRENCH.cap)}, 2.2);
  float lip = s > 0.0 ? ${f(TRENCH.lip[1])} : ${f(TRENCH.lip[0])};
  return ${f(TRENCH.floor)} + (lip - ${f(TRENCH.floor)}) * pow(clamp((a - ${f(TRENCH.ramp)}) / ${f(TRENCH.half - TRENCH.ramp)}, 0.0, 1.0), 1.35);
}
`;
