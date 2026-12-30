/* Flight 15 (13 Nov 2026) as the game flies it. Swap this file, and the data
 * file it reads, to fly another flight; viewer/flight.js needs nothing else.
 *
 * Times are mission seconds. Up to T+510 the path, speed, engine counts and
 * propellant come from chart readings (tools/flight15). Later times are SpaceX's
 * planned ones, as listed by thespaceroad.com. Changed on purpose: the real
 * booster called off its catch and the tower caught the ship. Here the viewer
 * picks the ending: the tower catches the booster and the ship lands on a barge,
 * or two towers catch both at the same moment (`tower` below).
 * Attitudes, and everything about the ship's entry except its times, are
 * estimates.
 */
import { DATA } from './flight15.data.js';

const ENTRY = 79846; // T+22:10:46
const LAND = ENTRY + 1308; // T+22:32:34
const CAUGHT = ENTRY + 1317; // the tower ending: nine more seconds of hover

export const FLIGHT15 = {
  name: 'Flight 15',
  data: DATA,
  separation: 143,
  catch: 395,
  launchEnd: 508, // real time until here, then the coast is fast-forwarded
  deorbit: 77757,
  entry: ENTRY,
  touchdown: LAND,
  downrange: 17000, // where the ship lands, metres east of the pad

  /* [show time, mission time]. Between points the clock speeds up and slows
   * down smoothly. The coast lasts 22 hours; the two engine burns in it show. */
  warp: [
    [-52, -7200], [-23, -2400], [-16, -200], [-14, -14], // stacking and loading, fast-forwarded
    [-12, -12], [506, 506], [508, 508], [516, 1568], [524, 1592], [534, 77754], [541, 77770], [549, ENTRY - 20],
    [600, ENTRY + 600], [640, ENTRY + 1130], [664, ENTRY + 1254], [678, ENTRY + 1284], [680, ENTRY + 1286], [730, ENTRY + 1336],
  ],

  /* [mission time, lit share of the centre 3, middle 10, outer 20, thrust] */
  boosterEngines: [
    [-3, 1, 1, 1, 1], // staggered start-up is in fx/launchState.js
    [138.2, 1, 0.2, 0, 0.7], // most engines cut off, five stay lit
    [143, 1, 0.2, 0, 0.35],
    [149, 1, 1, 0.95, 0.9], // boostback, 32 engines
    [163, 1, 1, 0, 0.9],
    [172, 1, 0, 0, 0.8],
    [184, 0, 0, 0, 0],
    [371, 1, 1, 0, 0.9], // landing burn: 13, then 5, then 3
    [378, 1, 0.2, 0, 0.8],
    [387, 1, 0, 0, 0.65],
    [395.2, 0, 0, 0, 0],
  ],
  /* [mission time, lit share of the 3 sea-level and 3 vacuum engines, thrust] */
  shipEngines: [
    [141, 1, 1, 1],
    [489, 0, 0, 0],
    [1570, 1 / 3, 0, 0.6], // orbit insertion, one engine
    [1590, 0, 0, 0],
    [77757, 1 / 3, 0, 0.6], // deorbit
    [77767, 0, 0, 0],
    [ENTRY + 1290, 1, 0, 0.9], // landing burn: 3, 2, 1
    [ENTRY + 1300, 2 / 3, 0, 0.8],
    [ENTRY + 1306, 1 / 3, 0, 0.7],
    [LAND + 0.4, 0, 0, 0],
  ],

  /* [mission time, degrees from upright, + leans away from the pad] */
  boosterPitch: [ // before separation the climb sets it
    [146, 46], [154, -66], [158, -82], [184, -80], [192, -50], [206, -5], [222, 22], [260, 36], [300, 35], [330, 29],
    [350, 15], [368, 9], [376, -4], [384, -5], [390, -1], [394, 0], [396, 0],
  ],
  shipPitch: [[170, 60], [220, 68], [300, 78], [400, 87], [490, 91], [1000, 90], [70000, 90]],
  entryPitch: [ // seconds after entry interface; about 65 degrees to the airflow
    [-2200, -90], [-2076, -90], [-1200, 24], [0, 26], [600, 28], [900, 33], [1010, 45], [1128, 70], [1180, 87], [1288, 90],
    [1290.5, 86], [1296, -14], [1301, -6], [1306, 0], [1308, 0],
  ],
  /* heat of re-entry, 0 to 1, by seconds after entry interface */
  heat: [[20, 0], [150, 0.45], [330, 1], [620, 1], [800, 0.55], [950, 0.12], [1040, 0]],

  boosterTanks: [[-2400, 0], [-170, 1], [0, 1], [138, 0.14], [149, 0.13], [184, 0.03], [371, 0.03], [395, 0.005]],
  shipTanks: [[-2400, 0], [-200, 1], [143, 1], [200, 0.83], [300, 0.56], [400, 0.27], [489, 0.04], [LAND - 18, 0.035], [LAND, 0.005]],

  /* [mission time, whose story it is]: the main picture and the camera */
  focus: [[-7200, 'booster'], [187, 'ship'], [340, 'booster'], [400, 'ship']],

  /* The other ending: Pad 2's tower catches the ship while Tower 1 catches the
   * booster. Everything not listed here stays as above. */
  tower: {
    downrange: -363.3, // the point between Tower 2's arms (viewer/site.js)
    across: 11.1, // the same point, metres south of the pad's own axis
    hang: 59.6, // height of the ship's base once it hangs from the arms
    touchdown: CAUGHT,
    facing: 24.08, // compass turn of the tower's arms, degrees from +Z to +X
    // the booster has a clock of its own, [show time, booster's time]: it drifts
    // through the top of its arc while the ship goes round the Earth
    boosterClock: [
      [-52, -7200], [-23, -2400], [-16, -200], [-14, -14],
      [-12, -12], [250, 250], [262, 262], [630, 312], [641, 325], [642, 326], [711, 395], [745, 429],
    ],
    warp: [
      [-52, -7200], [-23, -2400], [-16, -200], [-14, -14], // stacking and loading, fast-forwarded
      [-12, -12], [506, 506], [508, 508], [516, 1568], [524, 1592], [534, 77754], [541, 77770], [549, ENTRY - 20],
      [600, ENTRY + 600], [640, ENTRY + 1130], [664, ENTRY + 1254], [678, ENTRY + 1284], [680, ENTRY + 1286], [745, ENTRY + 1351],
    ],
    shipEngines: [
      [141, 1, 1, 1],
      [489, 0, 0, 0],
      [1570, 1 / 3, 0, 0.6],
      [1590, 0, 0, 0],
      [77757, 1 / 3, 0, 0.6],
      [77767, 0, 0, 0],
      [ENTRY + 1290, 1, 0, 0.9], // all three steer through the hover
      [ENTRY + 1301, 1, 0, 0.72],
      [ENTRY + 1306, 1, 0, 0.6],
      [CAUGHT + 0.9, 0, 0, 0], // off once the arms carry the weight
    ],
    shipTanks: [[-2400, 0], [-200, 1], [143, 1], [200, 0.83], [300, 0.56], [400, 0.27], [489, 0.04], [LAND - 18, 0.035], [CAUGHT, 0.004]],
    focus: [[-7200, 'booster'], [187, 'ship']],
    /* metres above the catch height, by seconds after entry interface: it brakes
     * to a hover above the arms' grip, then lets itself down into them */
    hover: [
      [1301, 127], [1302, 94], [1303, 66.5], [1304, 45], [1305, 30], [1306, 20.5], [1307, 15.8], [1308, 13.6], [1310, 9.8],
      [1312, 5.6], [1314, 2.2], [1316, 0.3], [1317, 0], [1351, 0],
    ],
  },
};
