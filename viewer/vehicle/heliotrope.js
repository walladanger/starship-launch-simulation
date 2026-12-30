/* Heliotrope: a black dart with magnet rings where the engine bells would be
 * and four radiator petals that lie flat until it reaches space. */
import * as THREE from 'three';
import { merge } from './parts.js';
import { TAU, mark, bluntOgive, mount, bareShip, panel } from './hull.js';
import { turned } from './shell.js';
import { HELIO, blackbody, petalTemp } from '../ships/heliotrope.js';

const R = HELIO.radius;
const SKIRT = 6; // the hull starts here; below it hang the magnet rings
const HINGE = 9;
export const MAGNETS = [[4.9, 4.7], [2.8, 4.0], [0.8, 3.3]]; // height, radius

const glow = (name, color) => new THREE.MeshBasicMaterial({ name, color, toneMapped: true });

export function heliotrope(MAT, H) {
  const g = new THREE.Group();
  const nose = bluntOgive(24, H - 24, R, 0.32);
  const rAt = (y) => (y < 24 ? R - 0.9 * Math.max(1 - (y - SKIRT) / 9, 0) ** 2 : nose.rAt(y));
  const black = new THREE.MeshPhysicalMaterial({
    name: 'HelioHull', color: 0x0b0c10, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08,
    iridescence: 0.75, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 420], envMapIntensity: 1.35,
  });
  g.add(turned(black, SKIRT, H, rAt, { steps: 160, ease: 1.35, seg: 160 }));

  // thin lines of light, where the magnet coils run under the skin
  const seam = glow('HelioSeam', 0x39d6e8);
  const lines = [];
  for (const y of [11.5, 33, 45, 54]) lines.push(new THREE.TorusGeometry(rAt(y) + 0.005, 0.035, 6, 160).rotateX(Math.PI / 2).translate(0, y, 0));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const y = 33 + ((H - 1.2 - 33) * i) / 40;
      pts.push(new THREE.Vector3((rAt(y) + 0.01) * Math.sin(a), y, (rAt(y) + 0.01) * Math.cos(a)));
    }
    lines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.03, 6));
  }
  g.add(merge(lines, seam, 'CoilLines'));
  g.getObjectByName('CoilLines').castShadow = false;

  // cockpit: one dark wrap of glass on the side away from the belly
  const pane = [];
  const cols = 32;
  const rows = 14;
  const at = (i, j) => {
    const u = (i / cols) * 2 - 1;
    const y = 47.5 + (4.6 * j) / rows * (1 - 0.55 * u * u);
    const a = Math.PI + u * 0.95;
    return new THREE.Vector3((rAt(y) + 0.035) * Math.sin(a), y, (rAt(y) + 0.035) * Math.cos(a));
  };
  const pos = [];
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) pos.push(...at(i, j).toArray());
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const k = i * (rows + 1) + j;
      pane.push(k, k + rows + 1, k + 1, k + 1, k + rows + 1, k + rows + 2);
    }
  }
  const glassG = new THREE.BufferGeometry();
  glassG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  glassG.setIndex(pane);
  glassG.computeVertexNormals();
  const glass = new THREE.Mesh(glassG, MAT.glass);
  glass.name = 'Cockpit';
  g.add(glass);

  // ---- three magnet rings held by eight curved spars
  const frame = [];
  const coil = [];
  for (const [y, r] of MAGNETS) {
    frame.push(new THREE.TorusGeometry(r, 0.42, 20, 128).rotateX(Math.PI / 2).translate(0, y, 0));
    for (const s of [-1, 1]) coil.push(new THREE.TorusGeometry(r - 0.36, 0.07, 8, 128).rotateX(Math.PI / 2).translate(0, y + s * 0.17, 0));
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    const spar = new THREE.CatmullRomCurve3([[SKIRT + 0.5, rAt(SKIRT) - 0.2], ...MAGNETS.map(([y, r]) => [y, r + 0.42])].map(([y, r]) => new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a))));
    frame.push(new THREE.TubeGeometry(spar, 24, 0.17, 10));
  }
  g.add(merge(frame, MAT.carbon, 'MagnetRings'));
  const ringGlow = glow('HelioRings', 0x39d6e8);
  g.add(merge(coil, ringGlow, 'MagnetCoils'));
  const deck = mark(new THREE.Mesh(new THREE.CylinderGeometry(rAt(SKIRT) - 0.05, 2.2, 0.9, 96), MAT.bayWall), false);
  deck.position.y = SKIRT + 0.3;
  g.add(deck);
  const throat = mark(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.1, 1.0, 64, 1, true), MAT.finSteel));
  throat.position.y = SKIRT - 0.4;
  g.add(throat);

  // ---- petals: heat pipes under a thin skin, glowing at the heat they shed
  const { length, width, count } = HELIO.petals;
  const hot = new THREE.MeshStandardMaterial({ name: 'HelioPetal', color: 0x15161a, roughness: 0.55, metalness: 0.3, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide });
  const petals = [];
  for (let k = 0; k < count; k++) {
    const h = mount(g, 45 + k * 90, R - 0.05, HINGE);
    const pivot = new THREE.Group(); // turn about Z to open
    pivot.name = `Petal${k + 1}`;
    pivot.position.x = 0.3;
    h.add(pivot);
    // rounded ends; the skin follows the hull so it lies flush when shut
    const nx = 14;
    const ny = 60;
    const v = [];
    const ix = [];
    for (let j = 0; j <= ny; j++) {
      const y = (length * j) / ny;
      const w = (width / 2) * Math.min(1, Math.sqrt(Math.max(1 - Math.max((y - length + 3) / 3, 0) ** 2, 0.0004)), 0.45 + y);
      for (let i = 0; i <= nx; i++) {
        const z = -w + (2 * w * i) / nx;
        const back = R - Math.sqrt(R * R - z * z);
        v.push(rAt(HINGE + y) - R - back, y, z);
        if (i < nx && j < ny) {
          const q = j * (nx + 1) + i;
          ix.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2);
        }
      }
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    pg.setIndex(ix);
    pg.computeVertexNormals();
    pivot.add(mark(new THREE.Mesh(pg, hot)));
    const pipes = [];
    for (const z of [-1.2, -0.6, 0, 0.6, 1.2]) {
      const p = [];
      for (let j = 0; j <= 20; j++) {
        const y = 0.6 + ((length - 2.2) * j) / 20;
        p.push(new THREE.Vector3(rAt(HINGE + y) - R - (R - Math.sqrt(R * R - z * z)) + 0.05, y, z));
      }
      pipes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, 0.045, 6));
    }
    pivot.add(merge(pipes, MAT.finSteel, 'HeatPipes'));
    h.add(merge([new THREE.CylinderGeometry(0.26, 0.26, width + 0.5, 24).rotateX(Math.PI / 2).translate(0.2, 0, 0)], MAT.finSteel, 'PetalHinge'));
    petals.push(pivot);
  }

  // ---- four slim legs between the petals
  const foot = 2.4;
  const legs = [];
  for (let k = 0; k < 4; k++) {
    const h = mount(g, k * 90, rAt(9) - 0.25, 11);
    const pivot = new THREE.Group();
    pivot.name = `Leg${k + 1}`;
    h.add(pivot);
    pivot.add(panel([[-0.1, 0.6], [0.45, 0], [2.6, -11 - foot + 0.4], [2.0, -11 - foot + 0.4], [-0.1, -3.4]], 0.5, black, 'Leg'));
    const pad = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 0.4, 32), MAT.finSteel));
    pad.position.set(2.3, -11 - foot + 0.2, 0);
    pivot.add(pad);
    legs.push(pivot);
  }

  /** open: petals 0 shut, 1 spread. heat: watts to shed. rings: 0..1 current in
   *  the magnets. legs: 0 folded, 1 down. */
  function pose({ open = 0, heat = 0, rings = 0.25, legsDown = 1 }) {
    for (const p of petals) p.rotation.z = -open * 1.92; // 110 degrees, well clear of the flame
    const [r, gr, b] = blackbody(petalTemp(heat, open));
    hot.emissive.setRGB(r, gr, b);
    hot.emissiveIntensity = heat > 0 ? 0.95 : 0;
    ringGlow.color.setRGB(0.10, 0.75, 0.90).multiplyScalar(0.15 + rings * 0.85);
    seam.color.setRGB(0.10, 0.75, 0.90).multiplyScalar(0.08 + rings * 0.4);
    for (const l of legs) {
      l.rotation.z = -(1 - legsDown) * 0.2; // flat against the hull
      l.position.y = (1 - legsDown) * 9; // and drawn up beside it
    }
  }
  pose({});
  return bareShip(g, { foot, pose, petals, hot });
}
