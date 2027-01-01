/* Heat shield: individual hexagonal tiles on the hull, nose and flaps. */
import * as THREE from 'three';

const HEX_R = 0.168; // centre to corner
const GAP = 0.004;
const THICK = 0.03;
const DX = Math.sqrt(3) * HEX_R;
const DS = 1.5 * HEX_R;

/* One tile: bevelled hexagon, flat faces, corners towards the nose. */
function tileGeometry() {
  const r = HEX_R - GAP;
  const top = THICK;
  const g = new THREE.LatheGeometry(
    [new THREE.Vector2(r, 0), new THREE.Vector2(r, top - 0.008), new THREE.Vector2(r - 0.01, top), new THREE.Vector2(0, top)],
    6
  ).toNonIndexed();
  // drop the zero-area half of the middle fan, then flat-shade
  const p = g.attributes.position.array;
  const keep = [];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.length; i += 9) {
    a.fromArray(p, i);
    b.fromArray(p, i + 3).sub(a);
    c.fromArray(p, i + 6).sub(a);
    if (b.cross(c).length() > 1e-8) for (let k = 0; k < 9; k++) keep.push(p[i + k]);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(keep), 3));
  out.computeVertexNormals();
  return out;
}

/** Collects tile placements, then builds one instanced mesh for the hull and one
 *  for each part that moves. */
export class TileField {
  constructor(rng) {
    this.rng = rng;
    this.items = [];
  }

  /** at: surface point, normal: outward, up: towards the nose; sx: width scale */
  place(at, normal, up, sx = 1) {
    const { rng } = this;
    const m = new THREE.Matrix4();
    const y = normal.clone();
    // hand-fitted: a fraction of a degree of tilt is what makes the skin glitter
    y.x += (rng() - 0.5) * 0.013;
    y.y += (rng() - 0.5) * 0.013;
    y.z += (rng() - 0.5) * 0.013;
    y.normalize();
    const x = new THREE.Vector3().crossVectors(y, up).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    m.makeBasis(x.multiplyScalar(sx), y, z);
    m.setPosition(at.x, at.y, at.z);
    this.items.push(m);
  }

  /** Surface of revolution between y0 and y1, over +-half radians about +Z.
   *  within(y) narrows that row by row, for a shield with a wandering edge. */
  revolve(y0, y1, rAt, slopeAt, half, within = null) {
    const at = new THREE.Vector3();
    const n = new THREE.Vector3();
    const up = new THREE.Vector3();
    let y = y0;
    let row = 0;
    let count = 0;
    while (y < y1) {
      const r = rAt(y);
      const fit = (2 * half * r) / DX;
      // keep the same number across while they still fit, so columns stay
      // straight; a new count starts a seam, as on the real nose
      if (!count || fit / count < 0.9) count = Math.floor(fit * 1.0001);
      if (count < 4) break;
      const step = (2 * half) / count;
      const s = slopeAt(y);
      const k = 1 / Math.sqrt(1 + s * s);
      const odd = row % 2;
      const edge = within ? within(y) : Infinity;
      for (let i = 0; i < count - odd; i++) {
        const th = -half + (i + 0.5 + odd * 0.5) * step;
        if (Math.abs(th) > edge) continue;
        const st = Math.sin(th);
        const ct = Math.cos(th);
        n.set(st * k, -s * k, ct * k);
        up.set(s * k * st, k, s * k * ct);
        at.set(r * st, y, r * ct).addScaledVector(n, 0.012);
        this.place(at, n, up, (step * r) / DX);
      }
      y += DS * k;
      row++;
    }
  }

  /** Flat polygon test region: inside(x, y) in the plane given by a matrix whose
   *  X/Y span the surface and Z points out. part: what the tiles move with. */
  plane(matrix, box, inside, zAt = () => 0, part = null) {
    const from = this.items.length;
    const n = new THREE.Vector3().setFromMatrixColumn(matrix, 2).normalize();
    const up = new THREE.Vector3().setFromMatrixColumn(matrix, 1).normalize();
    const at = new THREE.Vector3();
    let row = 0;
    for (let y = box[1]; y <= box[3]; y += DS, row++) {
      for (let x = box[0] + (row % 2) * DX * 0.5; x <= box[2]; x += DX) {
        if (!inside(x, y)) continue;
        this.place(at.set(x, y, zAt(x, y)).applyMatrix4(matrix), n, up);
      }
    }
    for (let i = from; i < this.items.length; i++) this.items[i].part = part;
  }

  /** The hull's mesh comes first. Those of moving parts are already added to them. */
  build(mat) {
    const { rng, items } = this;
    const geo = tileGeometry();
    const c = new THREE.Color();
    const parts = new Map([[null, []]]);
    for (const m of items) {
      const roll = rng();
      const v = 0.015 + 0.009 * rng();
      if (roll < 0.012) c.setRGB(0.045, 0.045, 0.047); // newer replacement
      else if (roll < 0.0135) c.setRGB(0.3, 0.295, 0.285); // white test tile
      else c.setRGB(v * 1.02, v, v * 0.98);
      const part = m.part || null;
      if (!parts.has(part)) parts.set(part, []);
      parts.get(part).push([m, c.clone()]);
    }
    return [...parts].map(([part, list]) => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.name = 'tileGeo';
      const home = part && part.matrixWorld.clone().invert();
      list.forEach(([m, color], i) => {
        mesh.setMatrixAt(i, home ? m.premultiply(home) : m);
        mesh.setColorAt(i, color);
      });
      mesh.castShadow = false; // the hull behind already casts it
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // instances reach far beyond one tile's bounds
      if (part) part.add(mesh);
      return mesh;
    });
  }
}
