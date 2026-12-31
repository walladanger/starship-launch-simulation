/* The key guide as real keys: the seven flying keys drawn as 3D mechanical
 * keycaps on a small keyboard plate, laid out as on a keyboard (Q and E, the
 * Space bar, the arrow cluster). What the colours and motion mean is in
 * rig.js; the falling bars (lanes.js) are the other view, G switches.
 * Its own small WebGL canvas, made the first time the view is shown. */
import * as THREE from 'three';
import { createRig, printed, lights, ringsFor, glowFor } from './rig.js';

const W = 344; // css pixels
const H = 168;
const TRAVEL = 0.21; // 4 mm of a 19 mm key pitch
const CAP_H = 0.44;
const STEM = 0.26; // switch housing the cap sits on

// seven keys, in the order of lanes.js: ← → ↑ ↓ Q E Space. [x, z] in key pitches, width
const LAYOUT = [
  [4.55, 1.05, 1], [6.65, 1.05, 1], [5.6, 0, 1], [5.6, 1.05, 1], [0, 0, 1], [1.05, 0, 1], [1.05, 1.05, 3.05],
];
const LEGEND = ['←', '→', '↑', '↓', 'Q', 'E', 'SPACE'];
const ACT = ['left', 'right', 'away', 'closer', 'less', 'more', ''];
export const KEY_MORE = [['G', 'falling bars'], ['F', 'landing help'], ['O', 'autopilot'], ['P', 'pause'], ['Backspace', 'back 10 s'], ['Enter', 'start again'], ['Y', 'stop flying']];

/** A rounded rectangle as points, the same count whatever its size. */
function ring(hw, hd, r, y, n = 5) {
  const pts = [];
  const corners = [[hw - r, hd - r, 0], [-hw + r, hd - r, 1], [-hw + r, -hd + r, 2], [hw - r, -hd + r, 3]];
  for (const [cx, cz, q] of corners) {
    for (let k = 0; k <= n; k++) {
      const a = ((q + k / n) * Math.PI) / 2;
      pts.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
    }
  }
  return pts;
}

/** A sculpted keycap: wider at the foot, a softly dished top. Group 0 is the
 *  sides, group 1 the top (with its legend). w: width in key pitches. */
function capGeometry(w) {
  const foot = [w * 0.47, 0.47];
  const top = [w * 0.47 - 0.15, 0.47 - 0.17];
  const steps = 6;
  const rings = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const e = 1 - (1 - t) ** 1.6; // sides bow out a little, like a real cap
    rings.push(ring(foot[0] + (top[0] - foot[0]) * e, foot[1] + (top[1] - foot[1]) * e, 0.06 + 0.05 * t, CAP_H * t));
  }
  const pos = [];
  const uv = [];
  const idx = [];
  const n = rings[0].length;
  for (let k = 0; k <= steps; k++) {
    rings[k].forEach((p, j) => { pos.push(...p); uv.push(j / n, k / steps); });
  }
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < n; j++) {
      const a = k * n + j;
      const b = k * n + ((j + 1) % n);
      const c = a + n;
      const d = b + n;
      idx.push(a, c, b, b, c, d);
    }
  }
  const sides = idx.length;
  // the top: a fan from a slightly lower middle (the dish), its own vertices so
  // the edge stays crisp
  const base = pos.length / 3;
  const dish = 0.035;
  pos.push(0, CAP_H - dish, 0);
  uv.push(0.5, 0.5);
  for (const [x, , z] of rings[steps]) {
    pos.push(x, CAP_H, z);
    uv.push(x / (2 * top[0]) + 0.5, 0.5 - z / (2 * top[1]));
  }
  for (let j = 0; j < n; j++) idx.push(base, base + 1 + ((j + 1) % n), base + 1 + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.addGroup(0, sides, 0);
  g.addGroup(sides, idx.length - sides, 1);
  g.computeVertexNormals();
  return g;
}

function build(canvas, dpr) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
  const mid = new THREE.Vector3(3.33, 0, 0.52);
  camera.position.set(mid.x, 6.6, mid.z + 5.9);
  camera.lookAt(mid.x, 0, mid.z + 0.1);
  lights(scene);

  // the plate the switches sit in
  const plate = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.16, 2.55), new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.7, roughness: 0.42 }));
  plate.position.set(3.33, -0.08, 0.52);
  scene.add(plate);

  const parts = LAYOUT.map(([x, z, w], i) => {
    const group = new THREE.Group();
    group.position.set(x + (w - 1) / 2, 0, z);
    scene.add(group);
    // switch housing, seen when the cap goes down
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.58, STEM, 0.58), new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.6 }));
    stem.position.y = STEM / 2;
    group.add(stem);
    const glowGeo = new THREE.PlaneGeometry(w * 0.98, 0.98);
    glowGeo.rotateX(-Math.PI / 2);
    const glow = glowFor(group, glowGeo);
    const side = new THREE.MeshStandardMaterial({ color: 0x262a31, roughness: 0.66, metalness: 0.02 });
    const top = new THREE.MeshStandardMaterial({ map: printed({ w, text: LEGEND[i], sub: ACT[i] }), roughness: 0.55 });
    top.userData.dim = 0.7;
    const cap = new THREE.Mesh(capGeometry(w), [side, top]);
    cap.position.y = STEM;
    group.add(cap);
    return {
      holder: group, mats: [side, top], glow, rings: ringsFor(group, w), span: w,
      press: (k) => { cap.position.y = STEM - TRAVEL * k; },
      tag: new THREE.Vector3(group.position.x, STEM + CAP_H + 0.12, z - 0.32),
      top, w,
    };
  });
  let space = '';
  return {
    renderer, scene, camera, parts, W, H,
    onAct(act) {
      if (act.short === space) return;
      space = act.short;
      parts[6].top.map.dispose();
      parts[6].top.map = printed({ w: parts[6].w, text: 'SPACE', sub: act.short });
    },
  };
}

export const createKeycaps = (root) => createRig(root, { className: 'keycaps', build, more: KEY_MORE });
