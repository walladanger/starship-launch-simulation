/* Remembers where in the code each 3D object, shape and page element was made.
 * Browsers only turn a captured Error into text when asked, so this is cheap
 * until something is picked. Import it before any module that builds the scene. */
import * as THREE from 'three';
import { mergeGeometries as merge } from 'three/addons/utils/BufferGeometryUtils.js';

const madeAt = new WeakMap(); // element or Object3D -> Error
const shapes = new WeakMap(); // BufferGeometry -> { made, type, parts }
const on = typeof document !== 'undefined' && !/[?&](shot|export)=/.test(location.search);

if (on) {
  Error.stackTraceLimit = Math.max(Error.stackTraceLimit, 18);

  const wrap = (proto, name, after) => {
    const original = proto[name];
    proto[name] = function (...a) {
      const out = original.apply(this, a);
      after(this, out, a);
      return out;
    };
  };
  const elements = (_doc, made) => madeAt.set(made, new Error());
  wrap(Document.prototype, 'createElement', elements);
  wrap(Document.prototype, 'createElementNS', elements);

  wrap(THREE.Object3D.prototype, 'add', (_parent, _out, kids) => {
    for (const k of kids) if (k && !madeAt.has(k)) madeAt.set(k, new Error());
  });
  wrap(THREE.BufferGeometry.prototype, 'setAttribute', (g, _out, [name]) => {
    if (name === 'position' && !shapes.has(g)) shapes.set(g, { made: new Error(), type: g.type });
  });
  // a converted copy is still the same piece; its triangles keep their order
  const same = (from, copy) => shapes.has(from) && shapes.set(copy, shapes.get(from));
  wrap(THREE.BufferGeometry.prototype, 'toNonIndexed', same);
  wrap(THREE.BufferGeometry.prototype, 'clone', same);
}

const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** Stands in for three's mergeGeometries (see build.mjs) and remembers the pieces. */
export function mergeGeometries(geos, groups) {
  const out = merge(geos, groups);
  if (on && out) {
    let end = 0;
    const parts = geos.map((g) => ({ end: (end += triangles(g)), shape: shapes.get(g) }));
    shapes.set(out, { ...shapes.get(out), parts });
  }
  return out;
}

export const originOf = (thing) => madeAt.get(thing)?.stack;

/** The single piece a triangle belongs to, even inside a merged mesh. */
export function pieceOf(geometry, face) {
  let s = shapes.get(geometry);
  let first = 0;
  while (s && s.parts && face != null) {
    const i = s.parts.findIndex((p) => face - first < p.end);
    if (i < 0 || !s.parts[i].shape) break;
    if (i > 0) first += s.parts[i - 1].end;
    s = s.parts[i].shape;
  }
  return s && { type: s.type, stack: s.made?.stack };
}
