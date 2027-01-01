/* Samples the live flame and cloud into voxel grids so Blender can render the
 * same launch with Cycles. Slices are drawn on the GPU and read back. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SLICE_FRAG } from './shaders.js';
import { packBricks, base64 } from './bricks.js';

const VERT = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export function bakeFields(renderer, field, groups, { voxel = 2.5, maxDim = 420, bricks = false } = {}) {
  const u = {
    ...field, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uY: { value: 0 }, uMode: { value: 0 }, uWhich: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    defines: field.uGas.value ? { FAST: 1, GAS: 1 } : {},
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: SLICE_FRAG, uniforms: u,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  const quad = new FullScreenQuad(mat);
  const prev = renderer.getRenderTarget();
  const data = {};
  const grids = [];

  function run(name, lo, hi, channels, mode, which, vox) {
    const dim = lo.map((a, i) => Math.min(maxDim, Math.max(2, Math.ceil((hi[i] - a) / vox[i]))));
    const [nx, ny, nz] = dim;
    const rt = new THREE.WebGLRenderTarget(nx, nz, { type: THREE.HalfFloatType, depthBuffer: false });
    u.uLo.value.set(...lo);
    u.uHi.value.set(...hi);
    u.uMode.value = mode;
    u.uWhich.value = which;
    if (bricks && mode === 0) { // fine smoke: only the parts with smoke in them
      const scale = [1, 1, 2];
      const { data: d, bricks: at } = packBricks(renderer, rt, dim, channels, scale, (y) => {
        u.uY.value = (y + 0.5) / ny;
        renderer.setRenderTarget(rt);
        quad.render(renderer);
      });
      rt.dispose();
      data[name] = d;
      grids.push({ name, lo, hi, dim, channels, scale, bricks: at });
      return;
    }
    const out = new Uint16Array(nx * ny * nz * channels);
    const buf = new Uint16Array(nx * nz * 4);
    for (let y = 0; y < ny; y++) {
      u.uY.value = (y + 0.5) / ny;
      renderer.setRenderTarget(rt);
      quad.render(renderer);
      renderer.readRenderTargetPixels(rt, 0, 0, nx, nz, buf);
      const base = y * nx * nz * channels;
      for (let i = 0; i < nx * nz; i++) for (let c = 0; c < channels; c++) out[base + i * channels + c] = buf[i * 4 + c];
    }
    rt.dispose();
    data[name] = out;
    // layout: [y][z][x][channel], half floats, three.js axes (y up)
    grids.push({ name, lo, hi, dim, channels });
  }

  const c = field.uCloud.value;
  if (c.z > 0.002 && field.uGas.value) { // the gas simulation has a box of its own
    const lo = field.uGLo.value.toArray();
    run('cloud', lo, field.uGSpan.value.toArray().map((v, i) => lo[i] + v), 3, 0, 0, [voxel, voxel, voxel]);
  } else if (c.z > 0.002) {
    const o = field.uCloudC.value;
    const R = c.x * 1.75 + 30;
    run('cloud',
      [o.x + Math.min(o.z, 0) - R, 0, o.y + Math.min(o.w, 0) - R],
      [o.x + Math.max(o.z, 0) + R, c.y * 3.2 + 25, o.y + Math.max(o.w, 0) + R], 3, 0, 0, [voxel, voxel, voxel]);
  }
  field.uP.value.forEach((P, i) => {
    if (P.a.y <= 0.01) return;
    const len = P.a.x * 1.15;
    const B = P.b.w;
    run(i ? 'plumeShip' : 'plumeBooster', [-B, -len, -B], [B, 0, B], 4, 1, i, [B / 64, len / 400, B / 64]);
  });
  if (data.cloud && c.z > 0.05 && !data.cloud.some((v) => v)) {
    throw new Error('smoke baked empty: the noise texture is blank, reload the page and bake again');
  }
  renderer.setRenderTarget(prev);
  mat.dispose();
  quad.dispose();

  const stages = {};
  for (const [k, g] of Object.entries(groups)) {
    g.updateMatrixWorld(true);
    stages[k] = g.matrixWorld.toArray(); // column-major, three.js axes
  }
  return {
    meta: { stages, grids, bytes: Object.fromEntries(Object.entries(data).map(([k, d]) => [k, d.byteLength])), glow: field.uGlow.value.toArray(), fire: field.uAfter.value.toArray() },
    base64: (name, from, to) => base64(data[name], from, to),
  };
}
