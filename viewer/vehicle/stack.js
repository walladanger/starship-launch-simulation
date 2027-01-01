/* One way in for every vehicle: give it a ship from the catalogue, get its
 * stages back. booster is null for a ship that flies alone. */
import { FLAPS } from '../pilot/physics.js';
import { boosterV1, shipV1 } from './v1.js';
import { boosterV3, shipLong } from './v3.js';
import { hopper, tankShip, tallProto } from './prototypes.js';
import { its, bfr2017, bfr2018, starship2019, starship18 } from './concepts.js';
import { heliotrope } from './heliotrope.js';
import { emberlance } from './tomorrow/emberlance.js';
import { thunderhead } from './tomorrow/thunderhead.js';
import { lantern } from './tomorrow/lantern.js';
// models only, not in the catalogue yet: kestrel, meridian, perseus, tricorn, selene, parasol
import { kestrel } from './tomorrow/kestrel.js';
import { meridian } from './tomorrow/meridian.js';
import { perseus } from './tomorrow/perseus.js';
import { tricorn } from './tomorrow/tricorn.js';
import { selene } from './tomorrow/selene.js';
import { parasol } from './tomorrow/parasol.js';

const LOOKS = {
  v1: (M, rng) => ({ booster: boosterV1(M), ship: shipV1(M, rng) }),
  v2: (M, rng, b) => ({ booster: boosterV1(M), ship: shipLong(M, rng, b.ship.height, b.ship.engines, false) }),
  v3: (M, rng, b) => ({ booster: boosterV3(M, b.booster.height, b.booster.engines), ship: shipLong(M, rng, b.ship.height, b.ship.engines, true) }),
  hopper: (M, rng, b) => ({ ship: hopper(M, b.ship.height, b.ship.engines) }),
  tank: (M, rng, b) => ({ ship: tankShip(M, b.ship.height, b.ship.engines) }),
  proto: (M, rng, b, id) => ({ ship: tallProto(M, b.ship.height, b.ship.engines, id === 'sn15') }),
  its: (M, rng, b) => its(M, b),
  bfr2017: (M, rng, b) => bfr2017(M, b),
  bfr2018: (M, rng, b) => bfr2018(M, b),
  s2019: (M, rng, b) => starship2019(M, b),
  big: (M, rng, b) => starship18(M, rng, b),
  heliotrope: (M, rng, b) => ({ ship: heliotrope(M, b.ship.height) }),
  ...Object.fromEntries(Object.entries({ emberlance, thunderhead, lantern, kestrel, meridian, perseus, tricorn, selene, parasol }).map(([id, make]) => [id, (M, rng, b) => ({ ship: make(M, b.ship.height, b.ship.engines) })])),
};

export function buildVehicle(MAT, rng, { id, body }) {
  const { booster = null, ship } = LOOKS[body.look](MAT, rng, body, id);
  ship.height = body.ship.height;
  ship.radius = body.dia / 2;
  ship.nose = body.nose || body.ship.height - 1.4 * body.dia; // where the hull starts to taper
  ship.foot = ship.foot || 0;
  const pivots = FLAPS.map((f) => ship.group.getObjectByName(f.name));
  /** Folds the flaps back, in degrees, in the order of FLAPS; flat without. */
  ship.setFlaps = (folds) => pivots.forEach((o, i) => {
    if (!o) return;
    o.rotation.y = ((o.name.endsWith('A') ? 1 : -1) * (folds ? folds[i] : 0) * Math.PI) / 180;
  });
  ship.group.name = 'Ship';
  if (booster) booster.group.name = 'Booster'; // Blender finds the stages by name
  return { booster, ship };
}
