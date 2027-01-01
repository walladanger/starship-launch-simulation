/* A launch stand for the boosters that do not fit the real mount: a ring of
 * steel on legs, over a flame deflector. The designs of 2016 to 2019 had the
 * booster come straight back down onto it. Its size follows the vehicle.
 * Metres; the booster's base stands at `top`. */
import * as THREE from 'three';
import { merge } from './vehicle/parts.js';
import { metreUV } from './kit.js';
import { mulberry32, paint } from './materials.js';

const TAU = Math.PI * 2;

export function buildBigStand(radius, top, seed = 20160927) {
  const g = new THREE.Group();
  g.name = 'BigStand';
  const rng = mulberry32(seed);
  const steel = paint(rng, [118, 122, 126], { scorch: 0.45, metalness: 0.45, roughness: 0.6 });
  const dark = paint(rng, [58, 60, 64], { scorch: 0.6, metalness: 0.5, roughness: 0.65 });
  const [rIn, rOut] = [radius + 0.7, radius + 4.4];
  const legs = radius > 7 ? 10 : 8;
  const deep = 2.6; // of the ring

  const tube = (r, y0, y1, open = true) => new THREE.CylinderGeometry(r, r, y1 - y0, 96, 1, open).translate(0, (y0 + y1) / 2, 0);
  const flat = (r0, r1, y, down = false) => new THREE.RingGeometry(r0, r1, 96).rotateX(down ? Math.PI / 2 : -Math.PI / 2).translate(0, y, 0);
  const inner = tube(rIn, top - deep + 0.6, top + 0.6);
  inner.index.array.reverse(); // seen from inside
  const n = inner.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.add(merge([tube(rOut, top - deep + 0.6, top + 0.6), flat(rIn, rOut, top + 0.6), flat(rIn, rOut, top - deep + 0.6, true)], steel, 'StandRing'));
  g.add(merge([inner], dark, 'StandThroat'));

  const parts = [];
  const pads = [];
  const ringFoot = top - deep + 0.6;
  for (let i = 0; i < legs; i++) {
    const a = ((i + 0.5) / legs) * TAU;
    const next = ((i + 1.5) / legs) * TAU;
    const at = (r, y, b = a) => new THREE.Vector3(r * Math.sin(b), y, r * Math.cos(b));
    const beam = (p, q, r) => {
      const d = new THREE.Vector3().subVectors(q, p);
      const c = new THREE.CylinderGeometry(r, r, d.length(), 18);
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      return c.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    };
    parts.push(beam(at(rOut + 2.2, 0), at(rOut - 1.2, ringFoot), 0.72));
    // cross ties high up, out of the way of the flame
    parts.push(beam(at(rOut + 0.6, ringFoot * 0.5), at(rOut - 0.9, ringFoot, next), 0.2));
    parts.push(beam(at(rOut + 0.6, ringFoot * 0.5, next), at(rOut - 0.9, ringFoot), 0.2));
    pads.push(new THREE.BoxGeometry(3.4, 1, 3.4).translate(0, 0.5, rOut + 2.2).rotateY(a));
    // arms the booster rests on
    pads.push(new THREE.BoxGeometry(0.9, 0.7, 1.5).translate(0, top - 0.36, radius + 0.15).rotateY(((i + 0.25) / legs) * TAU));
  }
  g.add(merge(parts, steel, 'StandLegs'), merge(pads, dark, 'StandPads'));
  // four-sided wedge that turns the flame outwards
  const wedge = new THREE.ConeGeometry(rIn, 4.6, 4, 1).rotateY(Math.PI / 4).translate(0, 2.3, 0);
  g.add(merge([wedge], dark, 'FlameDeflector'));
  for (const m of g.children) metreUV(m.geometry);
  return g;
}
