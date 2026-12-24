/* Plume physics + propellant looks. Plain data and pure functions with no
 * three.js import, so the same numbers can be carried to Blender or Unity.
 *
 * Shock-cell spacing is the Prandtl-Pack relation, 1.306 * Dj * sqrt(Mj^2-1),
 * where Mj and Dj are the Mach number and diameter of the exhaust once it has
 * expanded to the surrounding air pressure (isentropic). That one relation
 * makes the diamonds stretch and the plume balloon as the rocket climbs.
 */
export const PROPELLANTS = {
  // chamber pressure (bar), nozzle area ratio, gamma: approximate public figures
  methalox: {
    label: 'Liquid methane (Raptor)', pc: 300, areaRatio: 34, gamma: 1.2,
    nozzle: [0.42, 0.36, 1.0],   // translucent blue-violet at the bell
    core: [1.0, 0.74, 0.42],
    after: [1.0, 0.37, 0.085],
    edge: [0.95, 0.17, 0.05],
    high: [0.50, 0.40, 1.0],     // violet once the air is too thin to afterburn
    glow: [1.0, 0.36, 0.09],
    soot: 0.05, afterburn: 1.0, diamonds: 1.0,
  },
  kerolox: {
    label: 'RP-1 kerosene (Merlin)', pc: 97, areaRatio: 16, gamma: 1.22,
    nozzle: [1.0, 0.50, 0.16],
    core: [1.0, 0.68, 0.30],
    after: [1.0, 0.33, 0.05],
    edge: [0.72, 0.11, 0.015],
    high: [0.9, 0.62, 0.42],
    glow: [1.0, 0.33, 0.06],
    soot: 0.45, afterburn: 1.35, diamonds: 0.25,
  },
  hydrolox: {
    label: 'Liquid hydrogen', pc: 206, areaRatio: 69, gamma: 1.2,
    nozzle: [0.45, 0.55, 1.0],
    core: [0.75, 0.70, 1.0],
    after: [0.62, 0.36, 0.62],
    edge: [0.42, 0.20, 0.42],
    high: [0.35, 0.45, 1.0],
    glow: [0.75, 0.62, 0.95],
    soot: 0.0, afterburn: 0.22, diamonds: 1.25,
  },
};

/** Air pressure in bar at altitude (m). */
export const ambientPressure = (alt) => 1.013 * Math.exp(-Math.max(alt, 0) / 7400);

function areaOverThroat(M, g) {
  const e = (g + 1) / (2 * (g - 1));
  return Math.pow((2 / (g + 1)) * (1 + ((g - 1) / 2) * M * M), e) / M;
}

/** Fully expanded jet for one nozzle: { mach, expansion: Dj/De, cell: spacing/De }.
 *  Expansion is capped, because in near vacuum the true value runs away. */
export function jetAt(alt, prop, maxExpansion = 7) {
  const { pc, gamma: g, areaRatio } = prop;
  const pr = pc / Math.max(ambientPressure(alt), 1e-4);
  const mach = Math.sqrt((2 / (g - 1)) * (Math.pow(pr, (g - 1) / g) - 1));
  const expansion = Math.min(Math.sqrt(areaOverThroat(mach, g) / areaRatio), maxExpansion);
  return { mach, expansion, cell: 1.306 * expansion * Math.sqrt(mach * mach - 1) };
}
