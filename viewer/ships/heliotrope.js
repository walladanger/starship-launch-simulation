/* Heliotrope, the invented ship: what its engines, petals and magnets can do.
 * Pure functions, no three.js. The reactor is made up; everything that follows
 * from its power is ordinary physics, and the effects read their size, colour
 * and brightness from here. SI units. */
const SIGMA = 5.670374e-8; // W/m2/K4
const MU0 = 4e-7 * Math.PI;

export const HELIO = {
  height: 62, radius: 6,
  dry: 420e3, payload: 100e3, prop: 1060e3, // kg; the propellant is liquid methane
  // methane heated to about 6,000 K, held off the walls by magnets
  launch: { ve: 9000, thrust: 21.7e6, chamber: 6000 },
  // its hydrogen alone, far hotter and far less of it
  cruise: { ve: 200e3, thrust: 36e3, heat: 400e6 },
  petals: { count: 4, length: 22, width: 3.2, emissivity: 0.9 },
  field: 1.5, // tesla at the hull
};

/** Power carried by the exhaust, W. */
export const jetPower = (thrust, ve) => 0.5 * thrust * ve;
/** Speed gained by burning from mass m0 down to m1. */
export const deltaV = (ve, m0, m1) => ve * Math.log(m0 / m1);

/* Both faces of every petal. Folded shut, only the outer face sees the sky. */
const area = (open) => {
  const { count, length, width } = HELIO.petals;
  return count * length * width * (1 + Math.min(Math.max(open, 0), 1));
};
/** Heat the petals shed as light at temperature T, W. */
export const radiated = (T, open) => HELIO.petals.emissivity * SIGMA * area(open) * T ** 4;
/** How hot the petals get when that is the only way out for the heat. */
export const petalTemp = (watts, open) => (Math.max(watts, 0) / (HELIO.petals.emissivity * SIGMA * area(open))) ** 0.25;

/** Linear RGB of a glowing body, 1 = red at 1,930 K. Wien's law at the middle
 *  of each colour band, so both colour and brightness follow the temperature. */
export function blackbody(T) {
  if (T < 600) return [0, 0, 0]; // nothing the eye can see
  const band = (nm, t) => nm ** -5 * Math.exp(-1.4388e7 / (nm * t));
  const top = band(610, 1930);
  return [610, 545, 465].map((nm) => band(nm, T) / top);
}

/** Distance from the ship's axis to the shock, metres. The field falls with the
 *  cube of distance; the shock sits where its pressure balances the air's. */
export function standoff(q, radius) {
  const edge = Math.sqrt(2 * MU0 * Math.max(q, 1)); // tesla that holds back q
  return Math.max(radius * Math.cbrt(HELIO.field / edge), radius);
}

/** Colour of the exhaust. air: 1 at sea level, 0 in space. In air, glowing C2
 *  (516 nm) and CH (431 nm); in space, hydrogen's lines at 656 and 486 nm. */
export function flameTint(air) {
  const k = Math.min(Math.max(air, 0), 1) ** 0.35;
  const inAir = [0.10, 0.86, 0.80];
  const inSpace = [1.0, 0.16, 0.72];
  return inSpace.map((v, i) => v + (inAir[i] - v) * k);
}
