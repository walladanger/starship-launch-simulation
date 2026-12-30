/* The small site of the ships that flew alone: a steel stand on six legs, a
 * round landing pad, and the few things that stood next to them. They really
 * flew from pads a few hundred metres from here; those have since been built
 * over. Metres, scene axes. */
import * as THREE from 'three';
import { SITE } from './flights/hop.js';
import { merge } from './vehicle/parts.js';
import { paint, metreUV } from './olm.js';
import { mulberry32 } from './materials.js';

const TAU = Math.PI * 2;

/** Concrete seen from above: slabs, a ring to aim for, and burnt streaks. */
function padTexture(rng, aim) {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#8d8b86';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${rng() > 0.5 ? '30,28,26' : '215,212,205'},${0.03 + 0.05 * rng()})`;
    g.fillRect(rng() * S, rng() * S, 1 + rng() * 5, 1 + rng() * 5);
  }
  g.strokeStyle = 'rgba(45,43,40,.55)';
  g.lineWidth = 2;
  for (let i = 1; i < 6; i++) for (const [a, b, d, e] of [[i, 0, i, 6], [0, i, 6, i]]) { g.beginPath(); g.moveTo((a * S) / 6, (b * S) / 6); g.lineTo((d * S) / 6, (e * S) / 6); g.stroke(); }
  if (aim) {
    g.strokeStyle = 'rgba(238,236,230,.85)';
    for (const [r, w] of [[0.41, 12], [0.2, 9]]) { g.lineWidth = w; g.beginPath(); g.arc(S / 2, S / 2, r * S, 0, TAU); g.stroke(); }
  }
  for (let i = 0; i < 260; i++) {
    const a = rng() * TAU;
    const [r0, r1] = [rng() * 0.12, 0.12 + 0.34 * rng() * rng()];
    g.strokeStyle = `rgba(24,20,17,${0.05 + 0.09 * rng()})`;
    g.lineWidth = 3 + 16 * rng();
    g.beginPath();
    g.moveTo(S * (0.5 + r0 * Math.cos(a)), S * (0.5 + r0 * Math.sin(a)));
    g.lineTo(S * (0.5 + r1 * Math.cos(a)), S * (0.5 + r1 * Math.sin(a)));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function slab(rng, radius, aim) {
  const side = new THREE.MeshStandardMaterial({ color: 0x7d7a74, roughness: 0.95 });
  const top = new THREE.MeshStandardMaterial({ map: padTexture(rng, aim), roughness: 0.93 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.5, SITE.top + 2.5, 96), [side, top, side]);
  m.position.y = (SITE.top - 2.5) / 2;
  m.receiveShadow = true;
  return m;
}

/** hull: radius of the ship that stands on the stand; 0 for one that starts
 *  from the ground on its own legs. */
export function buildHopSite(hull, seed = 20190827) {
  const g = new THREE.Group();
  g.name = 'HopSite';
  const rng = mulberry32(seed);
  const steel = paint(rng, '#76777a', { scorch: 0.45, metalness: 0.4, roughness: 0.62 });
  const dark = paint(rng, '#3f4042', { scorch: 0.55, metalness: 0.45, roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe4e6e6, roughness: 0.45, metalness: 0.1 });

  const start = new THREE.Group();
  start.position.set(SITE.stand, 0, SITE.z);
  g.add(start);
  start.add(slab(rng, SITE.radius, false));
  const pad = slab(rng, SITE.radius, true);
  pad.position.x = SITE.pad;
  pad.position.z = SITE.z;
  g.add(pad);

  const beam = (p, q, r) => {
    const d = new THREE.Vector3().subVectors(q, p);
    const c = new THREE.CylinderGeometry(r, r, d.length(), 16);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return c.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
  };
  const add = (geos, mat, name, to = start) => {
    const m = merge(geos, mat, name);
    metreUV(m.geometry);
    to.add(m);
  };

  if (hull) {
    const [rIn, rOut] = [hull + 0.75, hull + 2.1];
    const top = SITE.table + 0.15;
    // a flat ring, closed on all sides
    const profile = [[rIn, top - 1.1], [rOut, top - 1.1], [rOut, top], [rIn, top], [rIn, top - 1.1]].map(([x, y]) => new THREE.Vector2(x, y));
    const ring = profile.slice(1).map((p, i) => new THREE.LatheGeometry([profile[i], p], 96));
    const legs = [];
    for (let i = 0; i < 6; i++) {
      // the ship's own legs hang down in between
      const a = (i / 6) * TAU;
      const at = (r, y, b = a) => new THREE.Vector3(r * Math.sin(b), y, r * Math.cos(b));
      legs.push(beam(at(rOut + 0.7, SITE.top - 0.1), at((rIn + rOut) / 2, top - 1), 0.34));
      legs.push(beam(at(rOut + 0.4, SITE.top + 1.2), at((rIn + rOut) / 2, top - 1, a + TAU / 6), 0.11));
      legs.push(new THREE.BoxGeometry(1.7, 0.35, 1.7).translate(0, SITE.top + 0.15, rOut + 0.7).rotateY(a));
      legs.push(new THREE.BoxGeometry(0.55, 0.6, 1.2).translate(0, SITE.table - 0.32, hull + 0.3).rotateY(a)); // it rests on these
    }
    add([...ring, ...legs], steel, 'HopStand');
    add([new THREE.ConeGeometry(3.4, 1.6, 4).rotateY(Math.PI / 4).translate(0, SITE.top + 0.8, 0)], dark, 'HopDeflector');
  }

  // a mast with the lines that fill the ship, and a camera on top
  const mast = [];
  const tall = hull ? 17 : 12;
  const [mx, mz] = [-10.5, -8.5];
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) mast.push(beam(new THREE.Vector3(mx + x, SITE.top, mz + z), new THREE.Vector3(mx + x, tall, mz + z), 0.09));
  for (let y = SITE.top; y < tall - 1; y += 1.9) {
    for (const [a, b] of [[[-0.8, -0.8], [0.8, -0.8]], [[0.8, -0.8], [0.8, 0.8]], [[0.8, 0.8], [-0.8, 0.8]], [[-0.8, 0.8], [-0.8, -0.8]]]) {
      mast.push(beam(new THREE.Vector3(mx + a[0], y, mz + a[1]), new THREE.Vector3(mx + b[0], y + 1.9, mz + b[1]), 0.05));
    }
  }
  add(mast, steel, 'HopMast');

  // two upright bottles and two lying tanks, well back
  const tanks = [];
  for (const [x, z] of [[-27, -20], [-27, -15.4]]) tanks.push(new THREE.CapsuleGeometry(1.7, 9, 10, 32).translate(x, 7.4, z));
  for (const z of [-26, -30.5]) tanks.push(new THREE.CapsuleGeometry(1.6, 13, 10, 32).rotateZ(Math.PI / 2).translate(-14, 2.9, z));
  add(tanks, white, 'HopTanks');
  const feet = [];
  for (const [x, z] of [[-27, -20], [-27, -15.4]]) for (let i = 0; i < 4; i++) feet.push(new THREE.BoxGeometry(0.25, 3, 0.25).translate(x + 1.3 * Math.cos((i + 0.5) * TAU / 4), 0.8, z + 1.3 * Math.sin((i + 0.5) * TAU / 4)));
  for (const z of [-26, -30.5]) for (const x of [-19, -9]) feet.push(new THREE.BoxGeometry(0.5, 2.4, 2.6).translate(x, 0.5, z));
  feet.push(beam(new THREE.Vector3(-27, 1.0, -17), new THREE.Vector3(mx, 1.0, mz), 0.16));
  feet.push(beam(new THREE.Vector3(-14, 1.0, -26), new THREE.Vector3(mx, 1.0, mz), 0.16));
  add(feet, dark, 'HopPipes');
  return g;
}
