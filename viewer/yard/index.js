/* The working yards round the launch pads.
 *
 *   buildYard()          still things; called once by buildLaunchSite
 *   yardLife()           vehicles, people, traffic, dust
 *   updateYard(t, view)  once per picture
 */
import * as THREE from 'three';
import { buildYardSite } from './site.js';
import { buildYardLife } from './life.js';

let site = null, life = null;

export function buildYard() {
  site = buildYardSite();
  const solids = [];
  site.traverse((o) => { if (o.userData.solids) solids.push(...o.userData.solids); });
  life = buildYardLife(solids);
  life.field.group.userData.solids = life.field.list.map((v) => new THREE.Box3(new THREE.Vector3(-2.5, 0, -0.95), new THREE.Vector3(2.5, 1.6, 0.95)).applyMatrix4(v.matrix)); // parked cars stop a walk too
  site.add(life.group);
  site.userData.yard = true;
  return site;
}

export const yardLife = () => life;

const SMALL = /Yard_(BuildYard|FenceStrip|PadTwo|CarPark|Roadside)$/;
export function updateYard(t, view) {
  if (!site) return;
  const { camera, set } = view;
  const d = Math.hypot(camera.position.x + 200, camera.position.y, camera.position.z + 40);
  for (const o of site.children) {
    if (o === life.group) continue;
    if (SMALL.test(o.name)) o.visible = !set.clear && d < 9000;
    else if (o.name === 'Yard_Grass') o.visible = d < 1400 && camera.position.y < 260;
    else o.visible = d < 9000;
  }
  life.update(t, view);
}
