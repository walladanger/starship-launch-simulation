/* Birds and drones around Starbase.
 *
 *   const life = buildLife({ ground, seed, target });
 *   scene.add(life.group);
 *   life.update(t, { camera, launchTime, height });   // once per drawn frame
 *
 * t is any steadily rising clock in seconds; launchTime is seconds from liftoff,
 * or null when no launch is running.  Everything is a pure function of those
 * two, so recorded frames repeat exactly.
 */
import * as THREE from 'three';
import { buildBirds } from './birds.js';
import { buildDroneFleet } from './drones.js';
import { SPECIES } from './birdModel.js';

export const CEILING = 5000; // metres; nothing here is visible from higher up

const LABEL = { CinemaQuad: 'Film-crew drone', FpvQuad: 'Racing drone', InspectionQuad: 'Inspection drone', HeavyHex: 'Heavy-lift drone', SurveyWing: 'Mapping drone' };

export function buildLife({ ground, seed, target }) {
  const group = new THREE.Group();
  group.name = 'Life';
  const birds = buildBirds({ ground, seed });
  const drones = buildDroneFleet(seed(73), target);
  group.add(birds.group, drones.group);
  let last = [0, null];

  function update(t, { camera, launchTime = null, height = 1080 }) {
    last = [t, launchTime];
    group.visible = camera.position.y < CEILING;
    if (!group.visible) return;
    birds.update(t, { camera, launchTime, height });
    drones.update(t, { camera, launchTime, height });
  }

  /* Things worth following: the middle bird of each flock, then each drone. */
  const flocks = [...new Set(birds.roster.map((b) => b.flock))];
  const subjects = [
    ...flocks.map((f) => {
      const all = birds.roster.map((b, i) => [b, i]).filter(([b]) => b.flock === f);
      const [b, i] = all[Math.floor(all.length / 2)];
      return { id: `${b.kind}-${f}`, kind: 'bird', label: SPECIES[b.kind].name, span: SPECIES[b.kind].span, i };
    }),
    ...drones.fleet.map((d) => ({ id: d.name, kind: 'drone', label: LABEL[d.name], span: d.userData.drone.span, d })),
  ];

  /** Position and heading of a subject at a given time, before drawing it. */
  function locate(subject, t, launchTime = null) {
    if (subject.kind === 'bird') {
      birds.sampleAt(t, launchTime);
      const { pos, heading } = birds.at(subject.i);
      return { pos, heading };
    }
    drones.pose(launchTime == null ? t : launchTime, launchTime != null);
    const s = drones.states[subject.d.name];
    return { pos: subject.d.position.clone(), heading: Math.atan2(s.z[0], s.z[2]) };
  }

  return { group, update, subjects, locate, birds, drones, last: () => last };
}
