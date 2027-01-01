/* Heliotrope: a black dart with magnet rings where the engine bells would be
 * and four radiator petals that lie flat until it reaches space. */
import * as THREE from 'three';
import { merge } from './parts.js';
import { TAU, mark, bluntOgive, mount, bareShip, panel } from './hull.js';
import { turned } from './shell.js';
import { HELIO, blackbody, petalTemp } from '../ships/heliotrope.js';
import { ENGINES, COUNT, glowOf } from '../ships/ions.js';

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

  // the ion engines: every thin line is one, and lights by itself
  const ion = { uIon: { value: new Float32Array(COUNT) }, uIdle: { value: 0.3 } };
  const seam = glow('HelioIons', 0xffffff);
  seam.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ion);
    sh.vertexShader = `attribute float aIon; uniform float uIon[${COUNT}]; varying float vIon;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvIon = uIon[int(aIon + 0.5)];');
    sh.fragmentShader = `uniform float uIdle; varying float vIon;\n${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = vec3(0.006, 0.022, 0.020) + vec3(0.004, 0.045, 0.036) * uIdle + vec3(0.30, 3.2, 2.5) * vIon + vec3(2.2, 1.2, 1.5) * vIon * vIon * vIon;`);
  };
  const lines = ENGINES.map((e) => {
    const n = 20;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      const y = e.kind === 'ring' ? e.y : e.y + u * e.half;
      const a = e.kind === 'ring' ? e.a + u * e.half : e.a;
      pts.push(new THREE.Vector3((rAt(y) + 0.008) * Math.sin(a), y, (rAt(y) + 0.008) * Math.cos(a)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, 0.035, 6);
  });
  const engines = mark(merge(lines, seam, 'IonEngines'), false);
  const each = engines.geometry.attributes.position.count / COUNT;
  engines.geometry.setAttribute('aIon', new THREE.Float32BufferAttribute(Float32Array.from({ length: each * COUNT }, (_, i) => Math.floor(i / each)), 1));
  g.add(engines);
  /** power: share of full thrust of each engine. idle: 0 bright day to 1 night. */
  function setIons(power, idle) {
    for (let i = 0; i < COUNT; i++) ion.uIon.value[i] = power ? glowOf(power[i]) : 0;
    ion.uIdle.value = idle;
    return ion.uIon.value;
  }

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
  /* Five heat pipes up each petal. From afar they are thinner than a pixel, where
   * real tubes flicker and crawl, so they are painted on: every pixel takes the
   * exact share of pipe that lies within it. */
  hot.onBeforeCompile = (sh) => {
    sh.vertexShader = `varying vec2 vPipe;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPipe = position.zy;');
    sh.fragmentShader = `varying vec2 vPipe; float pipe = 0.0;\n${sh.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wide = max(fwidth(vPipe.x), 1e-4);
        for (int i = -2; i <= 2; i++) {
          float from = float(i) * 0.6 - 0.05;
          pipe += clamp((min(vPipe.x + 0.5 * wide, from + 0.10) - max(vPipe.x - 0.5 * wide, from)) / wide, 0.0, 1.0);
        }
        float soft = max(fwidth(vPipe.y), 0.02);
        pipe *= smoothstep(0.6 - soft, 0.6 + soft, vPipe.y) * (1.0 - smoothstep(${(length - 1.6).toFixed(1)} - soft, ${(length - 1.6).toFixed(1)} + soft, vPipe.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.165, 0.18), pipe);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, pipe);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.8, pipe);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - 0.75 * pipe;');
  };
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
    ringGlow.color.setRGB(0.10, 0.75, 0.90).multiplyScalar(0.03 + 0.97 * rings * rings);
    for (const l of legs) {
      l.rotation.z = -(1 - legsDown) * 0.2; // flat against the hull
      l.position.y = (1 - legsDown) * 9; // and drawn up beside it
    }
  }
  pose({});
  return bareShip(g, { foot, pose, petals, hot, setIons, hullAt: rAt });
}
