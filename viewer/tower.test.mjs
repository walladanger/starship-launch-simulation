/* The tower mesh is cut out of a diorama: nothing left over from it may float. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const bin = fs.readFileSync(new URL('./assets/tower/tower.bin', import.meta.url));
const hl = bin.readUInt32LE(0);
const head = JSON.parse(bin.subarray(4, 4 + hl));
const data = new Uint8Array(bin.subarray(4 + hl)).buffer;

/** Corner positions of a part's triangles, metres. */
function corners(key) {
  const p = head[key];
  const q = new Uint16Array(data, p.off[0], p.verts * 3);
  return Array.from(new Uint32Array(data, p.off[3], p.index), (v) => [0, 1, 2].map((a) => p.lo[a] + (q[v * 3 + a] / 65535) * (p.hi[a] - p.lo[a])));
}

test('both arms are the same truss, with nothing loose hanging beside one', () => {
  assert.equal(head.armR.index, head.armL.index);
});

test('no hook hangs from the top of the tower', () => {
  const hanging = corners('fixed').filter(([x, y, z]) => Math.abs(x) < 1.3 && y > 111 && y < 141 && z > 12);
  assert.equal(hanging.length, 0);
});
