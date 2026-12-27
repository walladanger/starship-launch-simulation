/* Voxels that are mostly empty, kept as 32-voxel cubes: only cubes with
 * something in them, one byte a value. Fine smoke and clouds stay small. */
import * as THREE from 'three';

export const BRICK = 32;
let half = null;

/** slice(y) draws one level into rt (nx by nz, half floats). scale: the value
 * that becomes 255, one for each channel. Channel 0 decides what is empty. */
export function packBricks(renderer, rt, [nx, ny, nz], channels, scale, slice) {
  half ||= Float32Array.from({ length: 65536 }, (_, i) => { const v = THREE.DataUtils.fromHalfFloat(i); return v > 0 ? v : 0; });
  const B = BRICK;
  const row = B * channels;
  const [bx, bz] = [Math.ceil(nx / B), Math.ceil(nz / B)];
  const buf = new Uint16Array(nx * nz * 4);
  const at = [];
  const full = [];
  for (let y0 = 0; y0 < ny; y0 += B) {
    const slab = new Array(bx * bz).fill(null);
    for (let y = y0; y < Math.min(ny, y0 + B); y++) {
      slice(y);
      renderer.readRenderTargetPixels(rt, 0, 0, nx, nz, buf);
      for (let z = 0, i = 0; z < nz; z++) for (let x = 0; x < nx; x++, i += 4) {
        const v = Math.min(255, Math.round((half[buf[i]] / scale[0]) * 255));
        if (!v) continue;
        const k = Math.floor(z / B) * bx + Math.floor(x / B);
        const cube = (slab[k] ||= new Uint8Array(B * B * row));
        const o = (((y - y0) * B + (z % B)) * B + (x % B)) * channels;
        cube[o] = v;
        for (let c = 1; c < channels; c++) cube[o + c] = Math.min(255, Math.round((half[buf[i + c]] / scale[c]) * 255));
      }
    }
    slab.forEach((cube, k) => { if (cube) { at.push([(k % bx) * B, y0, Math.floor(k / bx) * B]); full.push(cube); } });
  }
  const data = new Uint8Array(full.length * B * B * row);
  full.forEach((cube, i) => data.set(cube, i * cube.length));
  return { data, bricks: at }; // each cube is [y][z][x][channel]
}

/** bytes from..to of an array as text, to hand it to another program */
export function base64(array, from = 0, to = Infinity) {
  const b = new Uint8Array(array.buffer).subarray(from, to);
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
  return btoa(s);
}
