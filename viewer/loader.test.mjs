// The intro and loading animation (viewer/loader/loader.js): the scene names it
// shows, and its particle picture run without a browser on a stand-in canvas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const here = new URL('.', import.meta.url);
const code = readFileSync(new URL('loader/loader.js', here), 'utf8');

function load() {
  const window = {};
  vm.runInNewContext(code, { window, URLSearchParams, performance, setTimeout, clearTimeout, Math, Float32Array, String, Number, Promise });
  return window.StarshipLoader;
}

// a 2D context that only checks what it is given
function fakeContext(seen) {
  const grad = { addColorStop() {} };
  const num = (...a) => a.forEach((v) => { if (!Number.isFinite(v)) seen.bad = true; });
  return new Proxy({}, {
    get: (_t, k) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return (...a) => { num(...a); return grad; };
      if (k === 'arc' || k === 'fillRect' || k === 'moveTo' || k === 'lineTo' || k === 'quadraticCurveTo') {
        return (...a) => { num(...a.slice(0, 4)); seen.draws++; };
      }
      return () => {};
    },
    set: () => true,
  });
}

test('every scene of the desktop app has a name, read from its page address', () => {
  const L = load();
  // the table in desktop/main.cjs, read as the Android repo's sync-viewer.mjs reads it
  const main = readFileSync(new URL('../desktop/main.cjs', here), 'utf8');
  const from = main.indexOf('const SCENES = {') + 'const SCENES = '.length;
  const SCENES = Function(`return (${main.slice(from, main.indexOf('};', from) + 1)})`)();
  for (const [name, query] of Object.entries(SCENES)) {
    assert.equal(L.sceneOf('?' + new URLSearchParams(query)), name, name);
    assert.ok(L.SCENES[name], name);
  }
});

for (const look of ['liftoff', 'orbit']) {
  for (const intro of [true, false]) {
    test(`the ${look} ${intro ? 'intro' : 'loop'} draws finite shapes and keeps its particles`, async () => {
      const L = load();
      const seen = { bad: false, draws: 0 };
      const port = {};
      L.picture(port);
      const canvas = { width: 0, height: 0, getContext: () => fakeContext(seen) };
      port.onmessage({ data: { type: 'start', canvas, look, intro, calm: false, size: 512 } });
      assert.equal(canvas.width, 512);
      const first = port.probe();
      await new Promise((r) => setTimeout(r, 1800)); // the picture runs on its own clock
      port.onmessage({ data: { type: 'size', size: 300 } }); // the screen turned
      assert.equal(canvas.width, 300);
      await new Promise((r) => setTimeout(r, 300));
      port.onmessage({ data: { type: 'stop' } });
      const p = port.probe();
      assert.equal(seen.bad, false, 'a shape got a value that is not a number');
      assert.equal(p.bad, false, 'a particle went wrong');
      assert.ok(seen.draws > 500, `only ${seen.draws} shapes drawn`);
      assert.ok(p.n > 20 && p.n <= 1100, `${p.n} particles`);
      if (look === 'liftoff' && intro) assert.ok(p.rocketY < first.rocketY, 'the rocket lifts off');
    });
  }
}
