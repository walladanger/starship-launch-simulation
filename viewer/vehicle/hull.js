/* Pieces every vehicle is put together from.  Metres, Y up, +Z the belly side. */
import * as THREE from 'three';
import { makeRaptor } from './engines.js';
import { merge } from './parts.js';

export const TAU = Math.PI * 2;
export const D2R = Math.PI / 180;

/* --------------------------------------------------------------- helpers */

export function mark(m, cast = true, recv = true) {
  m.castShadow = cast;
  m.receiveShadow = recv;
  return m;
}

export function cyl(rt, rb, h, seg, mat, open = false) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat);
}

/* Nose profile: tangent ogive with a rounded tip, L metres tall in all.
 * r(y) and dr/dy for a nose starting at yBase. */
export function bluntOgive(yBase, H, rBase, TIP_R = 0.75) {
  const L = H + 0.59 * (TIP_R / 0.75); // where the ogive would come to a point
  const yc = yBase + H - TIP_R; // centre of the tip sphere
  const rho = (rBase * rBase + L * L) / (2 * rBase);
  const body = (y) => {
    const x = Math.min(Math.max(y - yBase, 0), L);
    return Math.max(Math.sqrt(Math.max(rho * rho - x * x, 0)) + rBase - rho, 0);
  };
  const tip = (y) => (y < yc ? Infinity : Math.sqrt(Math.max(TIP_R * TIP_R - (y - yc) ** 2, 0)));
  const rAt = (y) => Math.min(body(y), tip(y));
  const slopeAt = (y) => {
    if (tip(y) < body(y)) return -(y - yc) / Math.max(tip(y), 1e-3);
    const x = Math.min(Math.max(y - yBase, 0), L);
    return -x / Math.sqrt(Math.max(rho * rho - x * x, 1e-6));
  };
  return { rAt, slopeAt };
}

export const at = (r, azDeg, y) => new THREE.Vector3(r * Math.sin(azDeg * D2R), y, r * Math.cos(azDeg * D2R));

/* Holder on the hull at an azimuth: local +X points outward. */
export function mount(parent, azDeg, r, y, child) {
  const h = new THREE.Group();
  h.position.copy(at(r, azDeg, y));
  h.rotation.y = azDeg * D2R - Math.PI / 2;
  if (child) h.add(child);
  parent.add(h);
  return h;
}

/* Engine bay: wall, thrust structure and a closeout above the engines, so
 * looking up the skirt never shows an empty tube. */
export function engineBay(g, MAT, top, rings, R = 4.5) {
  const wall = mark(cyl(R - 0.04, R - 0.04, top, 96, MAT.bayWall, true), false);
  wall.position.y = top / 2;
  g.add(wall);
  const deck = mark(cyl(R - 0.04, R - 0.04, 0.1, 96, MAT.bayWall), false);
  deck.position.y = top;
  g.add(deck);
  const geos = [];
  for (let i = 0; i < 24; i++) {
    const b = new THREE.BoxGeometry(0.06, top - 0.2, 0.16);
    b.translate(0, top / 2, R - 0.12);
    b.rotateY((i / 24) * TAU);
    geos.push(b);
  }
  for (const [n, r] of rings) {
    if (n < 6) continue;
    const t = new THREE.TorusGeometry(r, 0.11, 8, 96);
    t.rotateX(Math.PI / 2);
    t.translate(0, top - 0.2, 0);
    geos.push(t);
  }
  g.add(merge(geos, MAT.darkSteel, 'ThrustStructure'));
  // tank dome and the propellant lines down to each ring
  const feed = [new THREE.SphereGeometry(R - 0.3, 48, 10, 0, TAU, 0, Math.PI / 2).scale(1, -0.18, 1).translate(0, top, 0)];
  for (let i = 0; i < 12; i++) {
    const p = new THREE.CylinderGeometry(0.07, 0.07, 2.6, 12);
    p.rotateX(Math.PI / 2 + 0.16);
    p.translate(0, top - 0.75, 2.3 * (R / 4.5));
    feed.push(p.rotateY((i / 12) * TAU));
  }
  feed.push(new THREE.TorusGeometry(1.0, 0.13, 12, 48).rotateX(Math.PI / 2).translate(0, top - 0.95, 0));
  g.add(merge(feed, MAT.bayWall, 'FeedLines'));
  const lip = mark(new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 10, 128), MAT.fitting));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.04;
  g.add(lip);
}

/* rings: [count, radius, start angle, type, steers] — same as fx/index.js */
export function engineSet(g, rings, y = 0.02) {
  const gimbals = [];
  const bodies = [];
  for (const [n, r, start, type, steers] of rings) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + start;
      const e = makeRaptor(type, a + Math.PI);
      e.group.position.set(r * Math.sin(a), y, r * Math.cos(a));
      g.add(e.group);
      bodies.push(e.body);
      if (steers) gimbals.push({ obj: e.group, base: e.group.rotation.clone() });
    }
  }
  return { gimbals, bodies };
}

/** The same piece on the other side of the ship. */
export const back = (m) => { m.rotation.y = Math.PI; return m; };

/** What createDetail expects of every ship, for one with no tiles of its own. */
export function bareShip(group, extra = {}) {
  return { group, tiles: 0, tileMeshes: [], tileShell: null, gimbals: [], bodies: [], frost: [], soot: [], ...extra };
}

/** Flat panel with straight edges: points [out, up] in the mount's frame. */
export function panel(points, thick, mat, name) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
  g.translate(0, 0, -thick / 2);
  return merge([g], mat, name);
}
