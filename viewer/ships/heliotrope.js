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
  /* The hot gas is split into single atoms (CH4 -> C + 4 H), so it is light: 3.2
   * g/mol. `gamma` stands for the heat the atoms give back as they join again,
   * an estimate. `exit` is where the last magnet ring lets go of the flame, and
   * `pinch` the pressure of the current that runs down it, both chosen here. */
  gas: { molar: 3.2e-3, gamma: 1.25, exit: 1.8, pinch: 50e3 },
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

/* ---- the launch engine's jet: one-dimensional gas flow, as for any rocket.
 * Exhaust speed and thrust fix what leaves the last ring; the rest follows. */
const GAS = 8.314462;
const AIR = 101325; // Pa at sea level
/** Area of the flow at Mach M, as a multiple of the throat's. */
const spread = (M, g) => ((2 / (g + 1)) * (1 + ((g - 1) / 2) * M * M)) ** ((g + 1) / (2 * (g - 1))) / M;

export const ENGINE = (() => {
  const { ve, thrust, chamber } = HELIO.launch;
  const { molar, gamma: g, exit } = HELIO.gas;
  const R = GAS / molar;
  const flow = thrust / ve; // kg/s
  const exitTemp = chamber - (ve * ve) / 2 / ((g * R) / (g - 1));
  const mach = ve / Math.sqrt(g * R * exitTemp);
  const exitPressure = (flow / (ve * Math.PI * exit * exit)) * R * exitTemp;
  const pressure = exitPressure * (chamber / exitTemp) ** (g / (g - 1));
  const throat = exit / Math.sqrt(spread(mach, g));
  return {
    flow, exitTemp, mach, exitPressure, pressure, throat,
    field: Math.sqrt(2 * MU0 * pressure), // tesla whose pressure equals the chamber's
    // amperes along a jet `r` metres wide whose own field squeezes it with `pinch`
    current: (r) => (2 * Math.PI * r * Math.sqrt(2 * MU0 * HELIO.gas.pinch)) / MU0,
  };
})();

/** The jet once it has settled to the pressure round it. air: 1 at sea level, 0
 *  in space. thr: share of full thrust. Metres. The spacing of the diamonds is
 *  Prandtl and Pack's; the air and the current's own field hold the jet in. */
export function launchJet(air, thr = 1) {
  const { gamma: g, exit, pinch } = HELIO.gas;
  const ratio = (ENGINE.pressure * Math.min(Math.max(thr, 0.15), 1)) / (AIR * Math.max(air, 0) + pinch);
  const mach = Math.sqrt((2 / (g - 1)) * (ratio ** ((g - 1) / g) - 1));
  const radius = exit * Math.sqrt(spread(mach, g) / spread(ENGINE.mach, g));
  return {
    mach, radius, cell: 2.612 * radius * Math.sqrt(mach * mach - 1),
    core: 2 * radius * (4.2 + 1.1 * mach * mach), // how far before the air has mixed in to the middle (Lau)
  };
}

/* The first light. The magnets first fill with cold gas; the current that turns
 * it into plasma lets the whole charge shine at once. How long and how bright is
 * a choice, not a calculation. */
const FLASH = { rise: 0.06, hold: 0.28, fade: 0.34, over: 2.2 }; // seconds
const LIT = 0.02;
/** How far `u` seconds after first light the flash still blinds, 0..1. */
export const flashOf = (u) => (u <= 0 || u >= FLASH.over ? 0 : u < FLASH.rise ? u / FLASH.rise : Math.exp(-Math.max(u - FLASH.hold, 0) / FLASH.fade));
/** The flash at show time t. at: the ship at any show time. Only for a start
 *  from standing: in flight the engine keeps a spark of plasma to relight with. */
export function flashAt(t, at) {
  const then = at(t - FLASH.over);
  const now = at(t);
  if (!(now.thr > LIT) || then.thr > LIT || then.alt > 200) return 0;
  let [a, b] = [t - FLASH.over, t];
  for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (at(m).thr > LIT) b = m; else a = m; }
  return Math.abs(at(b).alt - then.alt) < 0.1 ? flashOf(t - b) : 0;
}
