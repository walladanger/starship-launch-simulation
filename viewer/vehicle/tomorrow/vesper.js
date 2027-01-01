/* Vesper: a silver spearhead on a gold truss, with four pairs of arms that throw
 * and catch the curtains of molten tin. */
import * as THREE from 'three';
import { bareShip, cyl, bluntOgive } from '../hull.js';
import { turned, patch, steps } from '../shell.js';
import { skin, metal, glow, shine, ring, rib, bar, pt, legs, greebles, windows, merge, mark, mount, TAU } from './kit.js';

/** One curtain: from y = high down to y = low, and out to `reach`. */
export const CURTAIN = { low: 15, high: 59, reach: 30, from: 3.4, az: [45, 135, 225, 315] };
const R = 4.5;

function curtain() {
  return new THREE.ShaderMaterial({
    name: 'VesperDrops', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uFall: { value: 0 }, uHot: { value: 0.5 } },
    vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>
      varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>
      varying vec2 vUv; uniform float uT, uFall, uHot;
      float h(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = h(i.x + i.y * 57.0), b = h(i.x + 1.0 + i.y * 57.0), c = h(i.x + i.y * 57.0 + 57.0), d = h(i.x + i.y * 57.0 + 58.0); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        float fall = 1.0 - vUv.y; // 0 at the arm that throws
        if (fall > uFall) discard;
        // one stream to every 20 cm, drops a third of a metre apart
        vec2 q = vec2(vUv.x * 130.0, vUv.y * 120.0), px = fwidth(q);
        float id = floor(q.x), own = h(id);
        float y = q.y + uT * (16.0 + 3.0 * own) + own * 9.0;
        float drop = smoothstep(0.5, 0.12, length(vec2(fract(q.x) - 0.5, (fract(y) - 0.5) * 0.9)));
        float stream = smoothstep(0.5, 0.05, abs(fract(q.x) - 0.5));
        float seen = mix(drop, mix(stream * 0.42, 0.20, smoothstep(0.4, 1.1, px.x)), smoothstep(0.25, 0.8, px.y));
        float wave = 0.62 + 0.76 * n(vec2(vUv.x * 9.0, vUv.y * 5.0 + uT * 0.75)) * (0.6 + 0.8 * n(vec2(vUv.x * 42.0, vUv.y * 3.0 + uT * 0.6)));
        // what they still shine after losing heat all the way down
        float T = mix(0.45, 1.0, uHot) * (1.0 - 0.34 * fall);
        vec3 c = vec3(1.0, 0.40 * T * T, 0.10 * T * T * T) * pow(T, 4.0);
        float edge = smoothstep(0.0, 0.02, vUv.x) * smoothstep(1.0, 0.985, vUv.x);
        float front = 1.0 + 3.0 * smoothstep(0.05, 0.0, uFall - fall) * step(uFall, 0.999);
        gl_FragColor = vec4(c * seen * wave * edge * front * 5.5, 1.0);
      }`,
  });
}

export function vesper(MAT, H) {
  const g = new THREE.Group();
  const nose = bluntOgive(72, H - 72, R, 0.28);
  const rAt = (y) => (y < 62 ? R : y < 72 ? R : nose.rAt(y));
  const silver = skin('VesperSilver', 0xd3d9e2, { seed: 91, cols: 12, rows: 9, rough: 0.2, metal: 0.95, coat: 0.5, tall: 16, around: 2, tone: 0.13 });
  const tile = skin('VesperShield', 0x1a1b1f, { seed: 92, cols: 26, rows: 60, rough: 0.68, metal: 0.05, coat: 0, tall: 1, around: 1, unit: 1, dots: false, side: THREE.DoubleSide });
  const gold = metal('VesperGold', 0xf0bd55, 0.17);
  const dark = metal('VesperDark', 0x24262b, 0.42);
  const ice = metal('VesperTank', 0xe9eef5, 0.1);

  // ---- spearhead: crew and magnetic bottle
  g.add(turned(silver, 61, H, rAt, { steps: 150, ease: 1.25, seg: 128 }));
  g.add(merge([ring(61, R, 0.2), ring(66, R + 0.02, 0.08), ring(78, rAt(78) + 0.02, 0.07), ...greebles(rAt, 505, 63, 84, 40)], gold, 'SpearRings'));
  const floor = mark(cyl(R - 0.05, R - 0.4, 0.8, 96, dark));
  floor.position.y = 60.8;
  g.add(floor);
  const lamp = glow('VesperWindows', 0xffe4b4);
  g.add(merge([75, 79, 83].flatMap((y, k) => windows(rAt, y, { n: 14 - 2 * k, from: 1.8, to: TAU - 1.8, w: 0.36, h: 0.6 })), lamp, 'Windows'));
  const bottle = glow('VesperBottle');
  g.add(Object.assign(new THREE.Mesh(merge([90, 92, 94].map((y) => ring(y, rAt(y) + 0.015, 0.05)), bottle, 'x').geometry, bottle), { name: 'BottleLights' }));

  // ---- truss with the water tanks inside
  const frame = [];
  const [y0, y1, n] = [12, 60.5, 12];
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TAU;
    frame.push(bar(pt(3.9, a, y0), pt(3.9, a, y1), 0.15));
    for (let i = 0; i < n; i++) {
      const [p, q] = [y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n];
      frame.push(bar(pt(3.9, a, p), pt(3.9, a + TAU / 8, q), 0.07, 0.07, 6), bar(pt(3.9, a + TAU / 8, p), pt(3.9, a, q), 0.07, 0.07, 6));
    }
  }
  for (let i = 0; i <= n; i++) frame.push(ring(y0 + ((y1 - y0) * i) / n, 3.9, 0.11, 64, 8));
  g.add(merge(frame, gold, 'Truss'));
  for (const [a, b] of [[17, 29], [30.5, 42.5], [44, 58]]) g.add(turned(ice, a, b, (y) => 3.25 * Math.sqrt(Math.max(1 - Math.max(Math.abs(y - (a + b) / 2) - ((b - a) / 2 - 2.6), 0) ** 2 / 6.8, 0.0002)), { steps: 70, seg: 80, ease: 1 }));
  // the shield lies along the belly, outside the truss
  g.add(patch('VesperBelly', tile, 10, H - 3, rAt, (y) => (y < 62 ? 0.62 : 1.15), 0.16, 160, 60));
  g.add(merge([-0.62, 0.62].map((a) => bar(pt(R + 0.16, a, 10), pt(R + 0.16, a, 61), 0.16)), silver.clone(), 'ShieldRails'));

  // ---- shadow shield and the magnetic nozzle
  const shade = mark(new THREE.Mesh(new THREE.LatheGeometry([[0.01, 12.3], [3.2, 12.3], [4.3, 11.5], [4.3, 10.9], [2.4, 10.1], [0.01, 9.9]].map(([r, y]) => new THREE.Vector2(r, y)), 96), dark));
  g.add(shade);
  const coils = [[8.6, 1.7], [6.6, 2.2], [4.4, 2.9], [1.9, 3.8]];
  const cage = coils.map(([y, r]) => ring(y, r, 0.34, 96, 16));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; cage.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[10.3, 2.2], ...coils].map(([y, r]) => pt(r + 0.34, a, y))), 30, 0.14, 8)); }
  g.add(merge(cage, silver.clone(), 'Nozzle'));
  const wire = glow('VesperCoils');
  const lit = merge(coils.flatMap(([y, r]) => [ring(y + 0.16, r - 0.3, 0.05, 96, 6), ring(y - 0.16, r - 0.3, 0.05, 96, 6)]), wire, 'CoilLights');
  lit.castShadow = false;
  g.add(lit);

  // ---- arms: the upper ones throw the drops, the lower ones catch them
  const arms = [];
  const hot = new THREE.MeshStandardMaterial({ name: 'VesperArm', color: 0x3c3a3b, roughness: 0.45, metalness: 0.9, emissive: 0xffffff, emissiveIntensity: 0 });
  for (const az of CURTAIN.az) for (const up of [1, 0]) {
    const h = mount(g, az, CURTAIN.from + 0.9, up ? CURTAIN.high : CURTAIN.low);
    const pivot = new THREE.Group();
    pivot.name = `Arm${az}${up ? 'u' : 'l'}`;
    pivot.position.z = up ? 0.42 : -0.42;
    h.add(pivot);
    const L = CURTAIN.reach - CURTAIN.from - 0.9;
    const s = up ? -1 : 1; // side the drops are on
    const beam = [new THREE.BoxGeometry(L, 0.34, 0.5).translate(L / 2, 0, 0), new THREE.CylinderGeometry(0.4, 0.4, 1.1, 20).rotateX(Math.PI / 2)];
    for (let i = 0; i < 20; i++) beam.push(new THREE.BoxGeometry(0.5, up ? 0.5 : 0.7, up ? 0.5 : 0.8).translate(((i + 0.7) * L) / 20.5, s * 0.25, 0));
    pivot.add(merge(beam, hot, 'Arm'));
    pivot.add(merge([bar(new THREE.Vector3(0.2, -s * 0.7, 0), new THREE.Vector3(L * 0.95, -s * 0.25, 0), 0.07), bar(new THREE.Vector3(0.2, -s * 0.7, 0), new THREE.Vector3(0, 0, 0), 0.1)], gold, 'ArmStay'));
    arms.push([pivot, up]);
  }

  // ---- the curtains: thousands of falling drops, hot where they start
  const drops = curtain();
  for (const az of CURTAIN.az) {
    const h = mount(g, az, CURTAIN.from, CURTAIN.low);
    const w = CURTAIN.reach - CURTAIN.from - 0.6;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, CURTAIN.high - CURTAIN.low).translate(w / 2 + 0.6, (CURTAIN.high - CURTAIN.low) / 2, 0), drops);
    m.name = 'Curtain';
    m.renderOrder = 3;
    h.add(m);
  }

  const foot = 2.4;
  const stand = legs(g, gold, dark, { n: 4, az: 0, r: 3.9, y: 12.5, foot, splay: 3.6, thick: 0.34, pad: 1.1 });
  // two small wings near the tail and two near the nose
  for (const [az, y, k] of [[90, 62.5, 1], [-90, 62.5, 1], [90, 13, 1.3], [-90, 13, 1.3]]) {
    const h = mount(g, az, y > 60 ? R - 0.2 : 3.9, y);
    const f = new THREE.Shape([[0, 0], [3.4 * k, 0.5], [3.1 * k, 4.6 * k], [0, 8 * k]].map(([x, q]) => new THREE.Vector2(x, q)));
    h.add(merge([new THREE.ExtrudeGeometry(f, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 }).translate(0, 0, -0.13)], silver.clone(), 'Fin'));
  }

  function pose({ fx = {}, legsDown = 1, thr = 0, t = 0 }) {
    const { curtain = 0, needle = 0, hot: k = 0 } = fx;
    const out = Math.min(curtain * 1.6, 1); // the arms first, then the drops
    for (const [p, up] of arms) p.rotation.z = (up ? -1 : 1) * (1 - out) * (Math.PI / 2 - 0.02);
    hot.emissive.setRGB(1, 0.34, 0.07);
    hot.emissiveIntensity = curtain * (0.35 + 1.5 * k);
    drops.uniforms.uT.value = t;
    drops.uniforms.uFall.value = Math.min(Math.max((curtain - 0.6) / 0.4, 0), 1);
    drops.uniforms.uHot.value = k;
    drops.visible = curtain > 0.6;
    shine(wire, [1, 0.72, 0.32], 0.1 + 6 * Math.max(needle, thr * 0.6));
    shine(bottle, [0.7, 0.85, 1], 0.5 + 0.35 * Math.sin(t * 2.2));
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 62, show: { fx: { curtain: 1, hot: 0.6, needle: 0.3 }, legsDown: 0 } });
}
