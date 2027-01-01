/* The air the rocket flies through: the day's wind at every height, and its
 * gusts. A fixed function of height and time, so a flight can be worked out
 * again and the replay meets the same air.
 *
 * The profile is an estimate of an ordinary winter day at the coast of south
 * Texas: a breeze at the ground that carries the launch smoke the way the film
 * shows it, and the west wind of the jet stream around 11 km. Gusts are a sum of
 * waves from 60 m to 2 km long; longer ones are stronger, as in real turbulence.
 */
const PROFILE = [ // height m, wind towards the east, towards the south, size of the gusts (all m/s)
  [0, 2.5, -1.5, 0.6], [10, 4, -2.4, 0.8], [100, 6, -3.5, 1], [600, 8, -4, 1], [2000, 10, -1, 0.8], [5000, 15, 2, 0.9],
  [9000, 25, 3, 1.3], [12000, 30, 3, 1.5], [16000, 18, 2, 1], [22000, 6, 0, 0.5], [50000, 10, 0, 0],
];

function level(y) {
  if (y >= 50000) return PROFILE[PROFILE.length - 1];
  const i = Math.max(PROFILE.findIndex((r) => r[0] > y), 1);
  const [a, b] = [PROFILE[i - 1], PROFILE[i]];
  const u = Math.max((y - a[0]) / (b[0] - a[0]), 0);
  return a.map((v, k) => v + (b[k] - v) * u);
}

/** The wind a weather balloon would have measured: [east, south] m/s. A flight
 *  computer knows this one. */
export const windOf = (y) => level(y).slice(1, 3);

// wave length m, share of the gusts, phase for each direction
const WAVES = [[61, 0.28, 1.1, 4.0], [137, 0.37, 2.9, 0.4], [313, 0.49, 5.2, 2.2], [769, 0.66, 0.3, 3.3], [1933, 0.9, 3.7, 5.6]];

/** Wind with its gusts at that moment: [east, south] m/s. */
export function windAt(y, t) {
  const [, e, s, size] = level(y);
  if (!size) return [e, s];
  const past = Math.hypot(e, s) * t * 0.7 + y; // the gusts blow past, and it climbs through them
  let [a, b] = [0, 0];
  for (const [long, share, p, q] of WAVES) {
    const k = (2 * Math.PI * past) / long;
    a += share * Math.sin(k + p);
    b += share * Math.sin(k * 1.13 + q);
  }
  return [e + size * a, s + size * b];
}
