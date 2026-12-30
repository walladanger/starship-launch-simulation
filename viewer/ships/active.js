/* The ship on show. Chosen once, before the scene is built (?ship=v2);
 * importers always see the current value, like `landing` in flight.js. */
import { shipById } from './catalogue.js';

export let SHIP = shipById('v3');
export function setShip(id) {
  SHIP = shipById(id);
  return SHIP;
}
export const boosterH = () => (SHIP.body.booster ? SHIP.body.booster.height : 0);
export const shipH = () => SHIP.body.ship.height;
export const stackH = () => boosterH() + shipH();
