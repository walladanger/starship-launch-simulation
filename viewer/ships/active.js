/* The ship on show. Chosen once, before the scene is built (?ship=v2);
 * importers always see the current value, like `landing` in flight.js. */
import { shipById } from './catalogue.js';
import { fitFlight, fitSolo } from '../flight.js';

export let SHIP;
export function setShip(id) {
  SHIP = shipById(id);
  if (SHIP.body.booster) fitFlight(SHIP.body);
  else fitSolo(SHIP);
  return SHIP;
}
setShip('v3');
export const boosterH = () => (SHIP.body.booster ? SHIP.body.booster.height : 0);
export const shipH = () => SHIP.body.ship.height;
export const stackH = () => boosterH() + shipH();
