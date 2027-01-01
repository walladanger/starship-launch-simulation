/* Stormpetrel: a slate-dark dart on a thin double-delta wing, with an engine at
 * each tip and the white band that the bird has above its tail. */
import * as THREE from 'three';
import { bareShip, back } from '../hull.js';
import { turned, patch, steps } from '../shell.js';
import { skin, metal, glow, shine, ring, rib, tube, legs, greebles, windows, sheet, merge, mark, TAU } from './kit.js';

export const ENGINE = { x: 12.4, low: 1.2, high: 21, r: 1.95 };
const SPAN = 17;
/* Edges of the wing at a distance from the middle: the strake runs far forward. */
const lead = steps([[0, 47], [3.4, 40], [7, 24.5], [12.4, 16], [SPAN, 8.5]]);
const trail = steps([[0, 5.5], [7, 5.2], [12.4, 4.2], [SPAN, 4.6]]);
const thick = steps([[0, 2.0], [4, 1.35], [12.4, 0.62], [SPAN, 0.16]]);

export function stormpetrel(MAT, H) {
  const g = new THREE.Group();
  const rAt = (y) => {
    const u = Math.max((y - 24) / (H - 24), 0);
    const nose = 4 * Math.max(1 - u ** 1.55, 0) ** 0.9;
    return y < 24 ? 4 - 1.5 * Math.max(1 - y / 13, 0) ** 1.7 : nose;
  };
  const slate = skin('PetrelSlate', 0x46566a, { seed: 71, cols: 14, rows: 8, rough: 0.33, metal: 0.55, coat: 0.8, tall: 14, around: 2, tone: 0.2 });
  const white = skin('PetrelWhite', 0xeef0ee, { seed: 72, cols: 12, rows: 5, rough: 0.35, metal: 0.05, coat: 0.9, tall: 8, around: 2 });
  const wingTop = skin('PetrelWing', 0x46566a, { seed: 73, cols: 11, rows: 9, rough: 0.34, metal: 0.55, coat: 0.8, tall: 1, around: 1, unit: 1, tone: 0.22 });
  const belly = skin('PetrelBelly', 0x15171a, { seed: 74, cols: 34, rows: 30, rough: 0.7, metal: 0.05, coat: 0, tall: 1, around: 1, unit: 1, dots: false });
  const alloy = metal('PetrelAlloy', 0xaab3bd, 0.24);
  const dark = metal('PetrelDark', 0x1b1d21, 0.45);
  const edge = new THREE.MeshStandardMaterial({ name: 'PetrelEdge', color: 0x6d6a67, roughness: 0.4, metalness: 0.5, emissive: 0xffffff, emissiveIntensity: 0 });

  // ---- hull
  g.add(turned(slate, 0.4, H, rAt, { steps: 170, ease: 1.2, seg: 128 }));
  g.add(turned(white, 12.5, 17.5, (y) => rAt(y) + 0.03, { steps: 12, ease: 1 }));
  g.add(patch('PetrelKeel', belly, 1, H - 4, rAt, () => 0.95, 0.05, 120, 40));
  const tip = mark(new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 30 }, (_, i) => { const y = H - 5 + (5 * i) / 29; return new THREE.Vector2(Math.max(rAt(y) + 0.03, 0.01), y); }), 64), edge));
  g.add(tip);
  g.add(merge([ring(0.5, rAt(0.5), 0.16), ring(12.5, rAt(12.5) + 0.03, 0.05), ring(17.5, 4.04, 0.05), ...greebles(rAt, 909, 19, 40, 40)], alloy, 'HullRings'));

  // ---- wing: one surface above, one below, and a glowing edge in front
  for (const side of [-1, 1]) {
    const face = (up) => (u, v) => {
      const x = SPAN * v;
      const c = 1 - Math.cos((u * Math.PI) / 2); // finer near the leading edge
      const y = lead(x) + (trail(x) - lead(x)) * c;
      const z = thick(x) * 0.5 * 2.6 * Math.sqrt(c) * (1 - c) + 0.02;
      return new THREE.Vector3(side * x, y, up * z);
    };
    const [top, low] = [sheet(face(-side), 40, 60), sheet(face(side), 40, 60)];
    g.add(mark(new THREE.Mesh(side > 0 ? top : low, side > 0 ? wingTop : belly)), mark(new THREE.Mesh(side > 0 ? low : top, side > 0 ? belly : wingTop)));
    // the sheets wind one way only; draw both sides of each
    const pts = Array.from({ length: 50 }, (_, i) => { const x = 3.2 + ((SPAN - 3.2) * i) / 49; return new THREE.Vector3(side * x, lead(x) + 0.02, 0); });
    g.add(mark(new THREE.Mesh(tube(pts, 0.17, 90, 10), edge)));
    const seams = [];
    for (const k of [0.68, 0.86]) for (const z of [-1, 1]) seams.push(tube(Array.from({ length: 24 }, (_, i) => { const x = 4.2 + (7 * i) / 23; const q = face(z)(Math.acos(1 - k) / (Math.PI / 2), x / SPAN); return q; }), 0.045, 40, 6));
    g.add(merge(seams, dark, 'WingSeams'));
  }
  for (const m of [wingTop, belly]) m.side = THREE.DoubleSide;

  // ---- engines: a spike in front that eats the shock, a lit mouth behind
  const mouth = glow('PetrelMouth');
  for (const side of [-1, 1]) {
    const pod = new THREE.Group();
    pod.name = side > 0 ? 'EngineR' : 'EngineL';
    pod.position.x = side * ENGINE.x;
    const rPod = steps([[1.2, 1.45], [5, 1.8], [9, 1.95], [17, 1.9], [20.2, 1.62], [21, 1.5]]);
    pod.add(turned(slate, ENGINE.low, ENGINE.high, rPod, { steps: 50, seg: 72, ease: 1 }));
    pod.add(turned(white, 12, 13.2, (y) => rPod(y) + 0.02, { steps: 3, seg: 72, ease: 1 }));
    const spike = [[0.01, 25.6], [0.35, 24.2], [0.95, 21.6], [1.12, 20.2], [0.9, 18]].map(([r, y]) => new THREE.Vector2(r, y)).reverse();
    pod.add(mark(new THREE.Mesh(new THREE.LatheGeometry(spike, 56), edge)));
    pod.add(merge([ring(21, 1.5, 0.09, 72), ring(1.25, 1.45, 0.12, 72), ring(8, 1.94, 0.05, 72), ...Array.from({ length: 10 }, (_, i) => new THREE.BoxGeometry(0.12, 2.6, 0.22).translate(0, 16.6, 1.95).rotateY((i / 10) * TAU))], alloy, 'PodRings'));
    const inner = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.4, 2.6, 56, 1, true), dark), false);
    inner.material = dark.clone(); inner.material.side = THREE.DoubleSide;
    inner.position.y = 2.5;
    pod.add(inner);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.86, 40).rotateX(Math.PI / 2), mouth);
    disc.position.y = 3.7;
    pod.add(disc);
    // a tall fin on each pod, leaning outward
    const fin = new THREE.Shape([[1.6, 1.6], [7.6, 1.0], [7.9, 3.6], [1.7, 13.5]].map(([x, y]) => new THREE.Vector2(x, y)));
    const f = merge([new THREE.ExtrudeGeometry(fin, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2 }).translate(0, 0, -0.11)], slate.clone(), 'TailFin');
    f.rotation.y = Math.PI / 2 - side * 0.32; // away from the belly
    pod.add(f);
    g.add(pod);
  }

  // ---- cockpit on the back, and lights on the tips
  g.add(back(patch('Cockpit', MAT.glass, 43.5, 47.5, rAt, (y) => 0.62 * Math.sqrt(Math.max(1 - ((y - 45.5) / 2.05) ** 2, 0)), 0.07, 30, 24)));
  const lamp = glow('PetrelWindows', 0xe8f2ff);
  g.add(merge(windows(rAt, 36, { n: 16, from: 2.1, to: TAU - 2.1, w: 0.3, h: 0.42 }), lamp, 'Windows'));
  const red = glow('PetrelRed', 0xff2a1a);
  const green = glow('PetrelGreen', 0x20ff70);
  g.add(merge([new THREE.SphereGeometry(0.17, 12, 8).translate(SPAN - 0.1, 6.6, 0)], green, 'LightR'), merge([new THREE.SphereGeometry(0.17, 12, 8).translate(0.1 - SPAN, 6.6, 0)], red, 'LightL'));

  const foot = 2.2;
  const stand = legs(g, alloy, dark, { n: 4, az: 45, r: 2.5, y: 7, foot, splay: 2.6, thick: 0.28, pad: 0.8 });

  function pose({ fx = {}, legsDown = 1, thr = 0, t = 0 }) {
    const { edge: hot = 0, breath = 0 } = fx;
    edge.emissive.setRGB(1, 0.20 + 0.22 * hot, 0.05 + 0.1 * hot);
    edge.emissiveIntensity = 5 * hot * hot;
    shine(mouth, breath ? [0.6, 0.72, 1] : [1, 0.9, 1], 0.05 + 9 * thr);
    const on = (t % 1.2 + 1.2) % 1.2 < 0.1 ? 10 : 1;
    shine(red, [1, 0.12, 0.08], on);
    shine(green, [0.1, 1, 0.4], on);
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 36, show: { fx: { edge: 0, breath: 1 }, thr: 0.1, legsDown: 1 } });
}
