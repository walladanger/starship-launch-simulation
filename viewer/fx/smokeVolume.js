/* The smoke's outline and its deep shade, worked out once per frame on a coarse
 * grid instead of again at every step of every pixel. Both pictures share it.
 * Live view only: recorded frames and the Blender bake use the full formulas. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { VOLUME_FRAG } from './shaders.js';

const VERT = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const SHAPE = [256, 48, 256]; // x, y, z // x, y, z
const SHADE = [112, 40, 112];

const target = ([x, y, z]) => {
  const rt = new THREE.WebGL3DRenderTarget(x, z, y, { type: THREE.HalfFloatType, depthBuffer: false });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.ClampToEdgeWrapping;
  rt.texture.generateMipmaps = false;
  return rt;
};

/** The box the cloud can reach: [low corner, high corner]. Same as in the march. */
export function cloudBox(cloud, centre, lo, hi) {
  const R = cloud.x * 1.75 + 30;
  lo.set(centre.x + Math.min(centre.z, 0) - R, 0, centre.y + Math.min(centre.w, 0) - R);
  hi.set(centre.x + Math.max(centre.z, 0) + R, cloud.y * 3.2 + 25, centre.y + Math.max(centre.w, 0) + R);
}

export class SmokeVolume {
  constructor(renderer, u) {
    this.u = u;
    this.key = '';
    this.shape = target(SHAPE);
    this.shade = target(SHADE);
    u.uVol.value = this.shape.texture;
    u.uShade.value = this.shade.texture;
    this.hi = new THREE.Vector3();
    const quad = (stage) => new FullScreenQuad(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: VOLUME_FRAG, uniforms: { ...u, uY: { value: 0 } },
      defines: stage, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    }));
    this.shapeQuad = quad({});
    this.shadeQuad = quad({ FAST: 1 });
    renderer.domElement.addEventListener('webglcontextrestored', () => { this.key = ''; });
  }

  /** Call before drawing; does nothing if this moment is already worked out.
   *  In steady play the two grids take turns, one a frame: each is stored in
   *  the box's own coordinates, so it grows and drifts with the cloud meanwhile. */
  update(renderer) {
    const { u } = this;
    const s = u.uSun.value;
    const c = u.uCloud.value;
    const t = u.uTime.value;
    // the effects menu can change the smoke while the time stands still
    const key = [t, ...s, ...c, ...u.uCloudC.value, ...u.uTuneA.value, u.uLayA.value[0].z, ...u.uBlast.value].join();
    if (key === this.key) return;
    const sun = [s.x, s.y, s.z].join();
    const next = t - this.t;
    const steady = this.key && sun === this.sun && next > 0 && next < 0.1;
    this.key = key;
    this.sun = sun;
    this.t = t;
    this.turn = !this.turn;
    cloudBox(c, u.uCloudC.value, u.uVLo.value, this.hi);
    // that box is roomy. Measured over the whole launch and landing, the smoke
    // stays within 1.3 radii (a little more while small) and twice the height
    const spare = c.x * (1.75 - 1.36) + 16;
    const lo = u.uVLo.value;
    const { hi } = this;
    const dome = Math.min(Math.max(u.uCloudB.value.w, 0) / 0.3, 1);
    // the fire along the pad is drawn inside this box too, and runs ahead of young smoke
    const f = u.uBlast.value;
    const run = f.x > 0 ? f.y * 2.7 : -Infinity;
    lo.x = Math.min(lo.x + spare, Math.max(lo.x, f.z - run));
    lo.z = Math.min(lo.z + spare, Math.max(lo.z, f.w - run));
    hi.x = Math.max(hi.x - spare, Math.min(hi.x, f.z + run));
    hi.z = Math.max(hi.z - spare, Math.min(hi.z, f.w + run));
    hi.y = Math.min(hi.y, Math.max(c.y * (2 + 0.8 * dome) + 20, f.x > 0 ? 60 : 0));
    u.uVSpan.value.copy(this.hi).sub(u.uVLo.value);
    const prev = renderer.getRenderTarget();
    if (!steady || this.turn) this.fill(renderer, this.shape, this.shapeQuad, SHAPE);
    if (!steady || !this.turn) this.fill(renderer, this.shade, this.shadeQuad, SHADE);
    renderer.setRenderTarget(prev);
  }

  warm(renderer) {
    this.fill(renderer, this.shape, this.shapeQuad, [1, 1]);
    this.fill(renderer, this.shade, this.shadeQuad, [1, 1]);
  }

  fill(renderer, rt, quad, dim) {
    for (let y = 0; y < dim[1]; y++) {
      quad.material.uniforms.uY.value = (y + 0.5) / dim[1];
      renderer.setRenderTarget(rt, y);
      quad.render(renderer);
    }
  }
}
