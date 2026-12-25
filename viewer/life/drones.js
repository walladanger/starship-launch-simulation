/* Flies the drone models along dronePaths.js: attitude, camera mounts that hold
 * steady on the rocket, spinning propellers and flashing lights. */
import * as THREE from 'three';
import { buildDrones } from './droneModel.js';
import { droneState } from './dronePaths.js';

const SHUTTER = 1 / 500; // seconds; sets how far the propeller blur stretches
const NEAR_PIXELS = 26; // narrower than this on screen, the plain model does

export function buildDroneFleet(rng, target) {
  const group = new THREE.Group();
  group.name = 'Drones';
  const fleet = buildDrones(rng);
  fleet.forEach((d) => { d.matrixAutoUpdate = true; group.add(d); });
  const m = new THREE.Matrix4();
  const [ax, ay, az] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const local = new THREE.Vector3();
  const inv = new THREE.Quaternion();
  const states = {};

  function pose(t, launch) {
    const aim = target ? target() : [0, 80, 0];
    for (const d of fleet) {
      const u = d.userData.drone;
      const s = droneState(d.name, t, launch, aim);
      states[d.name] = s;
      d.position.set(...s.pos);
      d.quaternion.setFromRotationMatrix(m.makeBasis(ax.set(...s.x), ay.set(...s.y), az.set(...s.z)));
      if (u.gimbal) {
        // point the lens at the subject in the drone's own frame, so the body
        // can lean as it likes while the picture stays put
        local.set(...s.look).sub(d.position).applyQuaternion(inv.copy(d.quaternion).invert());
        u.gimbal.yaw.rotation.y = Math.atan2(local.x, local.z);
        u.gimbal.pitch.rotation.x = -Math.atan2(local.y, Math.hypot(local.x, local.z));
      }
      const spin = u.spin * Math.sqrt(Math.max(s.thrust, 0.2)); // turns per second
      u.rotors.forEach((r, i) => {
        const { cw, disc, solid } = r.userData.rotor;
        const parked = u.plane && i < u.rotors.length - 1; // a wing's lift rotors stop in cruise
        if (parked) r.rotation.y = Math.PI / 2; // blades fore and aft, out of the airflow
        disc.visible = !parked;
        for (const c of solid) if (c.name.endsWith('_prop')) c.visible = parked;
        disc.material.uniforms.uSmear.value = Math.min(6.2832 * spin * SHUTTER, 3.0);
        // the angle is taken modulo one turn first, or it loses precision
        const turn = ((t * spin * 0.37 + i * 0.21) % 1) * 6.2832;
        disc.material.uniforms.uTurn.value = cw ? turn : -turn;
      });
      for (const l of u.lights) {
        const b = l.userData.blink;
        const on = !b || ((((t + b[2]) % b[0]) + b[0]) % b[0]) < b[1];
        l.material.emissiveIntensity = on ? (b ? 14 : 3) : 0;
      }
    }
  }

  function update(t, { camera, launchTime = null, height = 1080 }) {
    pose(launchTime == null ? t : launchTime, launchTime != null);
    const px = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const d of fleet) {
      const u = d.userData.drone;
      const wide = (u.span * px) / Math.max(d.position.distanceTo(camera.position), 0.1);
      d.visible = wide > 0.6;
      const near = wide > NEAR_PIXELS;
      u.plain.visible = !near;
      for (const c of u.detail) c.visible = near || c.name.includes('_Light') || c.name.includes('_Beacon');
      for (const r of u.rotors) for (const c of r.userData.rotor.solid) if (!near) c.visible = false; else if (!c.name.endsWith('_prop')) c.visible = true;
    }
  }

  return { group, fleet, update, pose, states };
}
