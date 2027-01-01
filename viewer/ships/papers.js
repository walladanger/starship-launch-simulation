/* Papers about Tomorrow's Rockets. Invented, like the ships: the people and the
 * institutes do not exist, and every page that shows one says so. The physics is
 * real: each curve is worked out here from a formula that the text names, and
 * papers.test.mjs holds the text to it.
 *
 * { id, title, by, at, date, abstract, parts: [[heading, text]], formula,
 *   chart: { x, y, xs, f, mark: [x, text], note } } */
import { kick } from '../flights/tomorrow.js';

const G = 9.80665;
const SIGMA = 5.670e-8;
const steps = (a, b, n = 80) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** km/s: hydrogen leaving a plug at a chamber temperature in kelvin. */
export const exhaust = (T) => 10.6 * Math.sqrt(T / 3900);
/** Kelvin: skin that gives off all the heat it gets (Sutton and Graves), at a
 *  height in km and a speed in m/s, for a blunt end of radius R metres. */
export const skinHeat = (km, v = 7400, R = 7) => ((1.83e-4 * Math.sqrt((1.225 * Math.exp(-km / 7.6)) / R) * v ** 3) / (0.8 * SIGMA)) ** 0.25;
/** m/s gained from one pulse of 46 MN for a second, for a ship of so many tonnes. */
export const kickOf = (tonnes) => 46e6 / (tonnes * 1000);
/** Share of a glowing body's light between two wavelengths, in micrometres. */
export function lightBetween(T, a, b) {
  const upTo = (um) => { // the usual series for a black body
    const x = 14387.8 / (um * T);
    let s = 0;
    for (let n = 1; n < 60; n++) s += (Math.exp(-n * x) / n) * (x ** 3 + (3 * x * x) / n + (6 * x) / n ** 2 + 6 / n ** 3);
    return (15 / Math.PI ** 4) * s;
  };
  return upTo(b) - upTo(a);
}
export const throughSapphire = (T) => 100 * lightBetween(T, 0.15, 5.5);
/** Thrust over weight with some of the seven tubes lit. */
export const lift = (tubes, tonnes) => ((tubes / 7) * 10.8e6) / (tonnes * 1000 * G);

export const PAPERS = {
  emberlance: [
    {
      id: 'dilution', title: 'Cooling a fuel that is too good: metallic hydrogen thinned with liquid hydrogen', by: 'R. Oduya-Lindqvist and T. Marchetti', at: 'Halden Propulsion Institute', date: 'March 2046',
      abstract: 'Metallic hydrogen turning back to gas runs hotter than any wall survives. We show that mixing about one part of metal with two parts of plain liquid hydrogen brings the chamber down to 3,900 K and keeps an exhaust speed of 10.6 km/s.',
      parts: [
        ['The problem', 'The change back to ordinary hydrogen releases 216 MJ per kilogram. Undiluted, the gas would pass 6,000 K. Hafnium carbonitride, the best wall we have, melts at 4,110 °C (4,383 K).'],
        ['What speed costs', 'For one gas the exhaust speed goes with the square root of its temperature. Cooling from 6,500 K to 3,900 K therefore gives up only 23 percent of the speed, while the walls go from impossible to difficult.'],
        ['What is left open', 'Everything rests on metal that stays metal at low pressure. We assume it does below 91 K. If it does not, this paper describes a very good engine for a fuel that cannot exist.'],
      ],
      formula: 'v = 10.6 km/s × √(T / 3,900 K)',
      chart: { x: 'Chamber temperature, K', y: 'Exhaust speed, km/s', xs: steps(1000, 7000), f: exhaust, mark: [3900, 'Emberlance'], note: 'Above about 4,380 K the plug itself would melt.' },
    },
    {
      id: 'tailfirst', title: 'Coming home on the engine: heat on a 7 metre plug nozzle', by: 'I. Vasterholm', at: 'Cape Verde School of Flight', date: 'November 2048',
      abstract: 'A ship that lands on its engine might as well re-enter on it. We estimate the temperature of an uncooled plug for a fall from orbit and compare it with what the cooling channels already handle in powered flight.',
      parts: [
        ['Method', 'Heating at the blunt end follows the rule of Sutton and Graves: it grows with the cube of speed and the square root of air density. The skin is taken to give off every watt it receives.'],
        ['Result', 'At 70 km and 7.4 km/s the skin would settle near 1,600 K with no cooling at all. In powered flight the same channels face gas at 3,900 K, so re-entry is the easier half of the job.'],
        ['Cost', 'The ship needs hydrogen to spare on the way home. A steady leak of a few kilograms a second through the plug is enough; it also keeps the hottest air a hand\'s width away.'],
      ],
      formula: 'T⁴ = 1.83×10⁻⁴ √(ρ / R) v³ ÷ 0.8 σ',
      chart: { x: 'Height, km', y: 'Skin temperature, K', xs: steps(50, 100), f: (km) => skinHeat(km), mark: [70, 'hottest part of the fall'], note: 'Speed held at 7.4 km/s. In flight the ship has slowed down by 55 km.' },
    },
  ],
  thunderhead: [
    {
      id: 'stroke', title: 'Seven metres of mercy: turning a blast into a push', by: 'M. Achterberg, S. Nwosu and P. Ilves', at: 'Korsvik Laboratory for Pulsed Flight', date: 'June 2058',
      abstract: 'Each pulse throws the plate upwards in well under a fifth of a second. We describe the two-step absorber, gas bags first and then pistons, that spreads this over the whole second until the next pulse.',
      parts: [
        ['The stroke', 'The plate rises 7 metres in 0.16 seconds and takes 0.74 seconds to come back. It is at rest for a tenth of a second before the next pulse, which is all the time the guns have to fire a new bead.'],
        ['What the crew feels', 'A push that swells and fades once a second, 1.4 g on average at liftoff. Test riders called it a swing. Below 0.5 pulses a second they called it other things.'],
        ['When a pulse fails', 'The worst case is not a strong blast but a missing one: the plate comes down with nothing to meet it. The pistons must be able to stop it by themselves, once.'],
      ],
      formula: 'One pulse a second, 46 MN on average',
      chart: { x: 'Time after the pulse, s', y: 'Plate travel, m', xs: steps(0, 0.999, 160), f: (t) => kick(t, 1).up, mark: [0.16, 'top of the stroke'], note: 'This is the same motion that the model in this app makes.' },
    },
    {
      id: 'bigger', title: 'Why pulse ships should be large', by: 'D. Farrokhzad', at: 'Korsvik Laboratory for Pulsed Flight', date: 'January 2060',
      abstract: 'A pulse unit cannot be made as small as one likes. With the size of the blast fixed, the only way to a gentle ride is a heavier ship. We show where comfort begins.',
      parts: [
        ['The argument', 'One pulse gives 46 million newton seconds. Divide by the mass of the ship and you have the speed it gains in one kick.'],
        ['Numbers', 'A ship of 1,000 tonnes gains 46 m/s from each pulse, which no absorber of sensible length can smooth. At 3,300 tonnes it is 14 m/s, and at 10,000 tonnes under 5.'],
        ['The other side', 'Heavy ships climb slowly and a pulse must still beat gravity, 9.8 m/s for every second. At this pulse size a ship of 4,700 tonnes would only hover.'],
      ],
      formula: 'Δv = 46 MN s ÷ m',
      chart: { x: 'Mass of the ship, t', y: 'Speed gained per pulse, m/s', xs: steps(1000, 10000), f: kickOf, mark: [3300, 'Thunderhead, full'], note: 'Gravity takes back 9.8 m/s between two pulses.' },
    },
  ],
  lantern: [
    {
      id: 'window', title: 'How much starlight passes through sapphire?', by: 'H. Aaltonen-Reyes and C. Dube', at: 'Rask Observatory of Applied Light', date: 'August 2054',
      abstract: 'A gas-core reactor behind a clear wall only works if its light gets through. We add up the light of a glowing body over the range that sapphire passes, 0.15 to 5.5 micrometres, for core temperatures up to 40,000 K.',
      parts: [
        ['Result', 'Up to about 10,000 K nearly everything passes. At 22,000 K, where Lantern runs, two thirds do. The rest is ultraviolet too short for the crystal and would heat it.'],
        ['What to do with the other third', 'A trace of heavier gas in the spinning neon soaks up the hard ultraviolet before the wall and gives it off again as softer light. The NASA studies of the 1960s proposed the same trick.'],
        ['Why not stay cooler', 'Light grows with the fourth power of temperature. At 10,000 K the glass would be safe and the engine would give a twentieth of the power.'],
      ],
      formula: 'Planck\'s law, summed from 0.15 to 5.5 µm',
      chart: { x: 'Core temperature, K', y: 'Light that passes, %', xs: steps(4000, 40000), f: throughSapphire, mark: [22000, 'Lantern'], note: 'Sapphire taken as perfectly clear inside its range and black outside it.' },
    },
    {
      id: 'sixofseven', title: 'Flying home with a dark tube', by: 'L. Brannigan-Sato', at: 'Meridian Flight Safety Board', date: 'October 2060',
      abstract: 'After tube 4 clouded over on the fifth flight we asked how many of seven tubes the ship really needs. For landing the answer is three.',
      parts: [
        ['On the way up', 'With full tanks the ship weighs 780 tonnes. Seven tubes lift it with 1.41 times its weight and six with 1.21. With five it barely climbs, and the rules call for a return.'],
        ['On the way down', 'Nearly empty it weighs 420 tonnes. Three tubes hold it up with 1.12 times its weight; two do not.'],
        ['Advice', 'Shut a cloudy tube down at once and its opposite neighbours to half, so the push stays in the middle. A wall that soaks up light fails within seconds.'],
      ],
      formula: 'Thrust ÷ weight = (n / 7) × 10.8 MN ÷ m g',
      chart: { x: 'Tubes lit', y: 'Thrust over weight, landing', xs: [1, 2, 3, 4, 5, 6, 7], f: (n) => lift(n, 420), mark: [3, 'enough to land'], note: 'Below 1 the ship cannot hold itself up.' },
    },
  ],
};
export const papersOf = (id) => (Object.hasOwn(PAPERS, id) ? PAPERS[id] : []);
