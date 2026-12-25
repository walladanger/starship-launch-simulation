// The film's camera: between two cuts the view must glide, never jump.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

// The flight script imports the broadcast fonts, so it is bundled before import.
const { outputFiles } = await esbuild.build({
  stdin: { contents: "export { camAt, cutsNow } from './anim.js'; export { setLanding, T_START, T_END, shipAt, boosterAt } from './flight.js';", resolveDir: fileURLToPath(new URL('.', import.meta.url)) },
  bundle: true, format: 'esm', target: 'node20', write: false, logLevel: 'error', loader: { '.woff2': 'empty', '.jpg': 'empty', '.png': 'empty', '.bin': 'binary' },
});
const film = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
const { camAt, cutsNow, setLanding } = film;

const D2R = Math.PI / 180;
const eye = (c) => {
  const az = c.az * D2R;
  const el = c.el * D2R;
  return [
    c.tx + c.dist * Math.cos(el) * Math.sin(az),
    c.look + c.dist * Math.tan(el),
    c.tz + c.dist * Math.cos(el) * Math.cos(az),
  ];
};
const aim = (c) => {
  const e = eye(c);
  const d = [c.tx - e[0], c.look - e[1], c.tz - e[2]];
  const n = Math.hypot(...d);
  return d.map((x) => x / n);
};

for (const landing of ['barge', 'tower']) {
  test(`${landing}: the camera never jumps except at a cut`, () => {
    setLanding(landing);
    try {
      const cuts = cutsNow();
      const dt = 1 / 30;
      // The aim point, in picture heights, seen from the ground, the ship and
      // the booster: a good shot moves evenly against at least one of them.
      let last = null;
      for (let t = film.T_START; t < film.T_END - 0.1; t += dt) {
        const c = camAt(t);
        const height = 2 * c.dist * Math.tan((c.fov / 2) * D2R);
        const refs = [{ alt: 0, east: 0 }, film.shipAt(t), film.boosterAt(t)];
        const now = { t, dir: aim(c), at: refs.map((r) => [c.look - r.alt, c.tx - r.east]) };
        if (last && !cuts.some((q) => q > last.t && q <= t)) {
          now.step = now.at.map((p, i) => p.map((x, j) => (x - last.at[i][j]) / height));
          if (last.step) {
            const kick = Math.min(...now.step.map((p, i) => Math.hypot(p[0] - last.step[i][0], p[1] - last.step[i][1])));
            assert.ok(kick < 0.02, `view kicks by ${(kick * 100).toFixed(1)}% of the picture at ${t.toFixed(2)}`);
          }
          const turn = Math.acos(Math.min(1, now.dir[0] * last.dir[0] + now.dir[1] * last.dir[1] + now.dir[2] * last.dir[2])) / D2R;
          assert.ok(turn < 1.5, `view turns ${turn.toFixed(2)} deg in one frame at ${t.toFixed(2)}`);
        }
        last = now;
      }
    } finally {
      setLanding('barge');
    }
  });
}
