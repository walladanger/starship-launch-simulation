/* Extra finishes for the working yards; the rest come from kit.js. */
import * as THREE from 'three';
import { mulberry32 } from '../materials.js';

function tile(size, draw, repeat, o) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size, mulberry32(size + repeat * 7));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat); // kit texture coordinates: one unit is 7 m
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, envMapIntensity: 0.7, ...o });
}

const speckle = (g, s, rng, n, cols, a, max = 3) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${cols[Math.floor(rng() * cols.length)]},${rng() * a})`;
    const r = 0.6 + rng() * max;
    g.fillRect(rng() * s, rng() * s, r, r);
  }
};

let cached = null;
export function yardMaterials() {
  if (cached) return cached;
  const flat = (name, color, o = {}) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.8, ...o });
  const painted = (name, base) => tile(256, (g, s, rng) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    speckle(g, s, rng, 1400, ['60,48,36', '255,250,240', '110,90,66'], 0.16);
    for (let i = 0; i < 40; i++) { // dust runs
      g.fillStyle = `rgba(150,132,106,${rng() * 0.16})`;
      g.fillRect(rng() * s, rng() * s, 1 + rng() * 5, 20 + rng() * 90);
    }
  }, 3, { name, roughness: 0.55, metalness: 0.15 });
  cached = {
    catYellow: painted('MachineYellow', '#d29a1e'),
    orange: painted('LiftOrange', '#d1571d'),
    liftRed: painted('LiftRed', '#a8322a'),
    skyBlue: painted('LiftBlue', '#3f7fb0'),
    machineGrey: painted('MachineGrey', '#a3a7a6'),
    craneYellow: painted('CraneYellow', '#dda022'),
    boomBlack: painted('BoomBlack', '#30343a'),
    boxWhite: painted('TrailerWhite', '#d9d8d2'),
    boxGrey: painted('TrailerGrey', '#8c9192'),
    boxRed: painted('ContainerRed', '#a04c42'),
    boxBlue: painted('ContainerBlue', '#4a7fa6'),
    boxTan: painted('ContainerTan', '#c79c58'),
    boxNavy: painted('ContainerNavy', '#3b4452'),
    frameGreen: painted('FrameGreen', '#5f7f6c'),
    rust: tile(256, (g, s, rng) => {
      g.fillStyle = '#6b4a35';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 5200, ['120,70,38', '50,34,26', '150,92,52'], 0.4, 6);
    }, 4, { name: 'RustySteel', roughness: 0.9, metalness: 0.2 }),
    rebar: flat('Rebar', 0x5a4a42, { roughness: 0.8, metalness: 0.35 }),
    wood: tile(512, (g, s, rng) => {
      g.fillStyle = '#b7996b';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(${rng() < 0.6 ? '96,70,40' : '225,200,158'},${rng() * 0.14})`;
        g.fillRect(rng() * s, rng() * s, 40 + rng() * 200, 1 + rng() * 2);
      }
      g.fillStyle = 'rgba(70,50,28,0.45)';
      for (let y = 0; y < s; y += 32) g.fillRect(0, y, s, 1.6);
    }, 3, { name: 'Timber', roughness: 0.9, metalness: 0 }),
    dirt: tile(512, (g, s, rng) => {
      g.fillStyle = '#8d7a62';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 26000, ['60,48,36', '168,150,122', '112,95,74'], 0.35, 5);
    }, 1, { name: 'Dirt', roughness: 1, metalness: 0 }),
    gravel: tile(512, (g, s, rng) => {
      g.fillStyle = '#b3aa9a';
      g.fillRect(0, 0, s, s);
      speckle(g, s, rng, 26000, ['90,84,74', '226,220,208', '140,132,120'], 0.45, 6);
    }, 1.4, { name: 'Gravel', roughness: 1, metalness: 0 }),
    tarpBlue: flat('TarpBlue', 0x3d86ba, { roughness: 0.7, metalness: 0 }),
    hiVis: flat('HiVisGreen', 0xb6d13a, { roughness: 0.75, metalness: 0 }),
    hiVisOrange: flat('HiVisOrange', 0xe2622b, { roughness: 0.7, metalness: 0 }),
    amber: new THREE.MeshStandardMaterial({ name: 'AmberBeacon', color: 0xff9a1f, emissive: 0xff8a10, emissiveIntensity: 1.2, roughness: 0.3 }),
    water: flat('StandingWater', 0x4a4a40, { roughness: 0.06, metalness: 0.1, envMapIntensity: 1.2 }),
    stripe: tile(128, (g, s) => {
      g.fillStyle = '#e9e7e0';
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#d4581f';
      g.fillRect(0, 0, s, s * 0.5);
    }, 28, { name: 'SafetyStripe', roughness: 0.6 }),
    marking: flat('RoadMarking', 0xd9d6cb, { roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    markingYellow: flat('RoadMarkingYellow', 0xc79a2c, { roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  return cached;
}
