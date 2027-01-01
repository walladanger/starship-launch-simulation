/* Lantern: seven tubes of sapphire in an open waist, each with a thread of
 * white-hot gas. Steel and titanium, with shutters that slide down for re-entry. */
import * as THREE from 'three';
import { bareShip, cyl, bluntOgive } from '../hull.js';
import { turned, patch } from '../shell.js';
import { metal, glow, shine, plasma, ring, bar, pt, legs, windows, sheet, merge, mark, TAU } from './kit.js';
import { alloy, tiles, flaps, thrusters, frame, raceway, lettering } from './real.js';

export const WAIST = { low: 13, high: 29, tubes: 7, at: 4.25, r: 1.28 };
const R = 6.5;

export function lantern(MAT, H) {
  const g = new THREE.Group();
  const nose = bluntOgive(56, H - 56, R, 0.5);
  const rAt = (y) => (y < WAIST.low ? R - 1.5 * Math.max(1 - y / 6, 0) ** 2 : y < 56 ? R : nose.rAt(y));
  const brass = alloy(MAT, 'LanternTitanium', 0x8f8880);
  brass.side = THREE.DoubleSide;
  const night = MAT.hull;
  const tile = tiles('LanternTiles');
  tile.side = THREE.DoubleSide;
  const dark = metal('LanternDark', 0x22242a, 0.42);
  const bright = metal('LanternBright', 0xa9a49c, 0.3);

  // ---- hull below and above the waist
  g.add(turned(night, 2.6, WAIST.low, rAt, { steps: 50, ease: 1 }));
  g.add(turned(night, WAIST.high, H, rAt, { steps: 150, ease: 1.3, seg: 144 }));
  for (const [a, b] of [[WAIST.low - 2.2, WAIST.low], [WAIST.high, WAIST.high + 1.6], [46, 46.8]]) g.add(turned(brass, a, b, (y) => rAt(y) + 0.06, { steps: 6, ease: 1 }));
  g.add(merge([ring(WAIST.low, R - 0.05, 0.28), ring(WAIST.high, R - 0.05, 0.28), ring(2.6, rAt(2.6), 0.24), ring(WAIST.low - 2.2, R + 0.08, 0.1), ring(WAIST.high + 1.6, R + 0.08, 0.1)], bright, 'WaistRings'));
  g.add(merge([...frame(rAt, 180, 50.6, 2.0, 2.8, 0.07), ...frame(rAt, 215, 38, 4.2, 5.2, 0.07), ...frame(rAt, 150, 34, 1.5, 1.8, 0.06), ...frame(rAt, 190, 7, 1.6, 1.6, 0.06)], bright, 'Doors'));
  thrusters(g, dark, rAt, [[57, 112], [57, 248], [32.4, 112], [32.4, 248]]);
  raceway(g, MAT.fitting, 196, R, 31, 46, 0.7);
  for (const az of [128, -128]) lettering(g, 'LANTERN', { rAt, az, y: 39, size: 2.4 });
  // dark tiles over the belly, with a soft edge
  g.add(patch('LanternBelly', tile, WAIST.high + 1.7, H - 1.5, rAt, (y) => 1.42 + 0.4 * Math.max((y - 56) / 22, 0), 0.11));
  g.add(patch('LanternSkirt', tile, 2.8, WAIST.low - 0.1, rAt, () => 1.42, 0.14));
  const lamp = glow('LanternWindows', 0xfff0c8);
  g.add(merge([50, 53.4].flatMap((y) => windows(rAt, y, { n: 14, from: 1.95, to: TAU - 1.95, w: 0.42, h: 0.62 })), lamp, 'Windows'));

  // ---- floors of the waist, mirrors behind the tubes, struts between them
  for (const [y, s] of [[WAIST.low, 1], [WAIST.high, -1]]) {
    const d = mark(cyl(R - 0.1, R - 0.1, 0.4, 96, dark));
    d.position.y = y - 0.2 * s;
    g.add(d);
  }
  const mirror = metal('LanternMirror', 0xdfe6f2, 0.05);
  const star = (u) => 2.3 + 0.62 * Math.cos(7 * u * TAU); // a dish facing every tube
  g.add(mark(new THREE.Mesh(sheet((u, v) => pt(star(u), -u * TAU, WAIST.high - v * (WAIST.high - WAIST.low)), 196, 2, true), mirror)));
  const cage = [];
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * TAU;
    for (const da of [-0.045, 0.045]) cage.push(bar(pt(R - 0.35, a + da, WAIST.low), pt(R - 0.35, a + da, WAIST.high), 0.14));
    for (let k = 0; k < 6; k++) cage.push(bar(pt(R - 0.35, a - 0.045, WAIST.low + 1.3 + k * 2.6), pt(R - 0.35, a + 0.045, WAIST.low + 2.6 + k * 2.6), 0.06));
  }
  g.add(merge(cage, bright, 'Cage'));

  // ---- the seven lamps
  const glass = new THREE.MeshPhysicalMaterial({ name: 'Sapphire', color: 0xbfd0ff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.20, clearcoat: 1, envMapIntensity: 2.4, depthWrite: false, side: THREE.DoubleSide });
  const fire = plasma('LanternFire', { power: 1.4, streak: 0.35, flow: 5, scale: 0.9 });
  const halo = plasma('LanternHalo', { power: 3.2, streak: 0.25, flow: 2.4, scale: 0.6 });
  const wire = glow('LanternThread');
  const [tubes, caps, threads, fires, halos] = [[], [], [], [], []];
  const len = WAIST.high - WAIST.low;
  for (let i = 0; i < 7; i++) {
    const p = pt(WAIST.at, (i / 7) * TAU, 0);
    const put = (q) => q.translate(p.x, (WAIST.low + WAIST.high) / 2, p.z);
    tubes.push(put(new THREE.CylinderGeometry(WAIST.r, WAIST.r, len - 1.8, 48, 1, true)));
    for (const s of [-1, 1]) {
      caps.push(put(new THREE.CylinderGeometry(s > 0 ? 1.5 : 1.34, s > 0 ? 1.34 : 1.5, 1.0, 40).translate(0, s * (len / 2 - 0.5), 0)));
      caps.push(put(new THREE.TorusGeometry(1.36, 0.1, 10, 40).rotateX(Math.PI / 2).translate(0, s * (len / 2 - 1.1), 0)));
    }
    const belly = (r) => new THREE.LatheGeometry(Array.from({ length: 25 }, (_, k) => { const u = k / 24; return new THREE.Vector2(Math.max(r * Math.sin(Math.PI * u) ** 0.45, 0.02), (u - 0.5) * (len - 2.2)); }), 32);
    threads.push(put(belly(0.17)));
    fires.push(put(belly(0.52)));
    halos.push(put(belly(1.14)));
  }
  g.add(merge(caps, bright, 'LampCaps'));
  const wireMesh = merge(threads, wire, 'Threads');
  wireMesh.castShadow = false;
  g.add(wireMesh);
  for (const [list, m, name] of [[fires, fire, 'LampFire'], [halos, halo, 'LampHalo']]) { const q = merge(list, m, name); q.castShadow = false; q.renderOrder = 2; g.add(q); }
  const sapphire = merge(tubes, glass, 'SapphireTubes');
  sapphire.castShadow = false;
  sapphire.renderOrder = 3;
  g.add(sapphire);

  // ---- seven nozzles below, one for each lamp
  const bells = [];
  for (let i = 0; i < 7; i++) {
    const p = pt(3.4, (i / 7) * TAU, 0);
    const line = [[0.55, 3.4], [0.5, 2.9], [0.72, 2.2], [1.02, 1.2], [1.22, 0.05], [1.27, 0.05], [1.07, 1.2], [0.8, 2.3], [0.62, 3.4]].map(([r, y]) => new THREE.Vector2(r, y));
    bells.push(new THREE.LatheGeometry(line, 40).translate(p.x, 0, p.z), new THREE.TorusGeometry(1.25, 0.07, 8, 40).rotateX(Math.PI / 2).translate(p.x, 0.06, p.z));
  }
  g.add(merge(bells, metal('LanternBells', 0x9a7a66, 0.34), 'Nozzles'));
  const deck = mark(cyl(rAt(3), rAt(3), 0.3, 96, dark));
  deck.position.y = 3.3;
  g.add(deck);

  // ---- shutters: seven shells that wait above the waist and slide down over it
  const shutters = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a0 = (i / 7) * TAU;
    const shell = sheet((u, v) => pt(R + 0.16 + 0.03 * Math.sin(Math.PI * u), a0 + (u - 0.5) * (TAU / 7 - 0.02), WAIST.low - 0.1 + v * (len + 0.4)), 14, 6);
    const { uv, position } = shell.attributes;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (R * TAU * uv.getX(k)) / 7, position.getY(k)); // metres, as the tiles want them
    shutters.add(mark(new THREE.Mesh(shell, i === 0 || i === 1 || i === 6 ? tile : brass)));
  }
  g.add(shutters);

  const foot = 2.6;
  const stand = legs(g, bright, dark, { n: 4, az: 45, r: 5.4, y: 8, foot, splay: 2.6, thick: 0.4, pad: 1.1 });
  flaps(g, MAT, rAt, [[36, 7.6, 3.6, 'FlapAft'], [61.5, 5.2, 2.8, 'FlapFwd']]);

  function pose({ fx = {}, legsDown = 1, t = 0 }) {
    const { lamp: L = 0.1, shut = 0 } = fx;
    const flick = 1 + 0.05 * Math.sin(t * 23) + 0.04 * Math.sin(t * 37 + 1);
    shine(wire, [0.86, 0.84, 1], (1.5 + 22 * L) * flick);
    fire.uniforms.uColor.value.setRGB(0.42, 0.22, 1).multiplyScalar(0.5 + 5 * L);
    fire.uniforms.uCore.value.setRGB(0.95, 0.85, 1).multiplyScalar((0.8 + 12 * L) * flick);
    halo.uniforms.uColor.value.setRGB(0.22, 0.10, 0.9).multiplyScalar(0.10 + 0.9 * L);
    halo.uniforms.uCore.value.setRGB(0.5, 0.3, 1).multiplyScalar(0.15 + 1.5 * L);
    fire.uniforms.uT.value = halo.uniforms.uT.value = t;
    // parked above the waist they are part of the hull
    shutters.position.y = (len + 0.5) * (1 - shut);
    shutters.visible = shut > 0.001;
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 20, show: { fx: { lamp: 0.5, shut: 0 }, legsDown: 1 } });
}
