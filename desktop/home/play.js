/* What can be started for a ship. The scenes themselves are in ../scenes.cjs. */
import { hasHop, endingsOf } from '../../viewer/flights/hop.js';

const REAL = {
  starhopper: 'The 150 metre hop of 27 August 2019.',
  sn5: 'One engine, set off centre: up 150 metres, crooked, and down.',
  sn6: 'The same hop, a month later and a little straighter.',
  sn8: 'Up 12.5 km, the first belly flop, and a landing that was too fast.',
  sn9: 'Up 10 km. One engine does not light for the landing.',
  sn10: 'Up 10 km and down in one piece, for a few minutes.',
  sn11: 'Up 10 km. It never got to land.',
  sn15: 'Up 10 km, over on its belly, and a landing that held.',
};

const FILM = {
  heliotrope: 'One stage, a flame held by magnets, and an aurora on the way home.',
  emberlance: 'Fire down a glowing plug, a nose that opens, and home tail first.',
  thunderhead: 'A blast every second, all the way to orbit and back.',
  lantern: 'Seven lamps lit, a burn on light alone, and shutters for the way home.',
};
const TAIL = new Set(['emberlance', 'thunderhead']); // they never flip

export function playFor(ship) {
  const hop = hasHop(ship.id);
  const alone = !ship.body.booster;
  const stand = ship.group === 'paper';
  const tall = hop && ship.body.ship.height > 45;
  const list = (...items) => items.filter(Boolean);
  const item = (scene, name, text) => ({ scene, name, text });
  const watch = hop
    ? list(item('launch', 'The real flight', REAL[ship.id]), endingsOf(ship.id).length > 1 && item('safe', 'If it had landed', 'The same flight with the ending they hoped for.'))
    : alone ? [item('launch', 'To orbit and back', FILM[ship.id])]
      : list(item('launch', 'Barge landing', `The booster ${stand ? 'comes back to its stand' : 'is caught by the tower'}, then the ship lands at sea.`), !stand && item('tower', 'Double catch', 'Two towers catch both stages at the same moment.'));
  const flip = TAIL.has(ship.id) ? item('pilotFlip', 'Land on the tail', 'It falls engine first. Brake late and set it on the pad.') : item('pilotFlip', 'Flip and land', 'Start on its belly, just above the pad.');
  const fly = hop
    ? list(item('pilotHop', tall ? 'Fly the high flight' : 'Fly the hop', tall ? 'Climb, fall on your belly, flip and land.' : 'Up 150 metres, across, and down on the other pad.'), tall && flip)
    : alone ? [item('pilotOrbit', 'Fly to orbit', 'One stage, all the way up.'), flip]
      : list(item('pilotLaunch', 'Fly the launch', 'From liftoff to orbit, you steer.'),
        item('pilotCatch', 'Fly the booster home', stand ? 'Down on the stand it left from.' : 'Into the arms of the tower.'),
        item('pilotBarge', 'Land on the barge', 'Flip the ship and touch down at sea.'),
        !stand && item('pilotArms', 'Land in the arms', 'Bring the ship to the second tower.'));
  return [
    { group: 'Watch', items: watch },
    { group: 'Fly it yourself', items: fly },
    { group: 'Explore', items: [
      item('fly', 'Look around the launch', 'Go anywhere, pause, slow it down, ride along.'),
      item('look', alone ? 'Look over the ship' : 'Look over the rocket', 'On its pad. Drag to turn, scroll to zoom.'),
      item('walk', 'Walk around Starbase', 'W A S D to move, F to fly.'),
    ] },
  ];
}

/** Where the app lets it fly, when that is not where it really did. */
export const PLACE = {
  proto: 'It flies from today’s Starbase here. The real one flew from the simpler site that stood there then.',
  paper: 'It was never built, so this flight is worked out from the published size, weight and engines.',
  tomorrow: 'This ship is invented. It flies by its own thrust and weight and the real laws of motion.',
  fantasy: 'Nobody has built this. Its flight is worked out from its thrust, weight and the real laws of motion and heat.',
};
