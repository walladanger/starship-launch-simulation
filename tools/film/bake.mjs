/* What Blender needs from the simulation. render.mjs calls these.
 *
 * exportScene: the launch site and both stages as one GLB.
 * bake: for each moment, smoke and flame as voxels, where both stages are, and
 *       the film's camera and sun. Moments already in the folder are kept.
 * bakeSky: the simulation's clouds.
 * record: the simulation's own picture of each moment, to compare with. */
import { closeSync, existsSync, mkdirSync, openSync, renameSync, writeFileSync, writeSync } from 'node:fs';
import path from 'node:path';
import { openViewer } from './browser.mjs';

const PIECE = 48 * 1024 * 1024; // a multiple of 3, so the pieces join up
const SHAKE = 'shakerate=0.35'; // slow enough for 24 pictures a second
const film = async (v) => { await v.go; await v.ready(); await v.page.evaluate(() => { BRAIN.anim.play(); BRAIN.anim.pause(); BRAIN.anim.showGraphics(false); }); };

export async function exportScene(html, file, { software }) {
  const v = await openViewer(html, 'export=glb&ship=v1', { width: 320, height: 240, software });
  try {
    const saved = await v.page.waitForEvent('download', { timeout: 600000 });
    await saved.saveAs(`${file}.part`);
    renameSync(`${file}.part`, file);
  } finally { await v.browser.close(); }
}

// what window.__bake holds under this name, in pieces: too long for one string
async function save(page, name, bytes, to) {
  const file = openSync(to, 'w');
  for (let at = 0; at < bytes; at += PIECE) writeSync(file, Buffer.from(await page.evaluate(([k, a, b]) => window.__bake.base64(k, a, b), [name, at, at + PIECE]), 'base64'));
  closeSync(file);
}

/* The clouds, once for a whole shot: they only drift. Finest around the camera. */
export async function bakeSky(html, out, t, { size: [W, H], landing, software }) {
  const done = path.join(out, 'sky.json');
  if (existsSync(done)) return;
  mkdirSync(out, { recursive: true });
  const v = await openViewer(html, `anim=1&fxq=0.2&skyq=0.2&${SHAKE}&landing=${landing}`, { width: Math.round((120 * W) / H), height: 120, software });
  try {
    await film(v);
    const meta = await v.page.evaluate((t) => {
      BRAIN.anim.seek(t);
      const m = BRAIN.view().matrix;
      window.__bake = BRAIN.sky.bake({ at: [m[12], m[14]] });
      return window.__bake.meta;
    }, t);
    for (const g of [...meta.grids, meta.cirrus].filter(Boolean)) await save(v.page, g.name, meta.bytes[g.name], path.join(out, g.file = `${g.name}.u8`));
    writeFileSync(`${done}.part`, JSON.stringify(meta));
    renameSync(`${done}.part`, done);
  } finally { await v.browser.close(); }
}

export async function bake(html, out, frames, { size: [W, H], voxel, landing, software }) {
  const todo = frames.filter((f) => !existsSync(path.join(out, `frame_${f.name}.json`)));
  if (!todo.length) return;
  mkdirSync(out, { recursive: true });
  // nothing drawn on screen is used, so the window is tiny; only its shape matters
  const v = await openViewer(html, `anim=1&fxq=0.2&skyq=0.2&${SHAKE}&landing=${landing}`, { width: Math.round((120 * W) / H), height: 120, software });
  try {
    await film(v);
    for (const { t, name } of todo) {
      const meta = await v.page.evaluate(({ t, voxel }) => {
        BRAIN.anim.seek(t);
        window.__bake = BRAIN.fx.bake({ voxel, maxDim: 2400, bricks: true });
        return { ...window.__bake.meta, view: BRAIN.view() };
      }, { t, voxel });
      for (const g of meta.grids) await save(v.page, g.name, meta.bytes[g.name], path.join(out, g.file = `${g.name}_${name}.${g.bricks ? 'u8' : 'f16'}`));
      // written last and in one go: a moment with this file is complete
      const done = path.join(out, `frame_${name}.json`);
      writeFileSync(`${done}.part`, JSON.stringify({ t, fps: 24, ...meta }));
      renameSync(`${done}.part`, done);
    }
  } finally { await v.browser.close(); }
}

export async function record(html, out, frames, { size: [width, height], landing, software }) {
  const todo = frames.filter((f) => !existsSync(path.join(out, `f${f.name}.png`)));
  if (!todo.length) return;
  mkdirSync(out, { recursive: true });
  const v = await openViewer(html, `anim=1&quality=ultra&${SHAKE}&landing=${landing}`, { width, height, software });
  try {
    await film(v);
    await v.page.waitForTimeout(3000); // ground photos finish decoding
    for (const { t, name } of todo) {
      await v.page.evaluate((t) => { BRAIN.anim.seek(t); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);
      const file = path.join(out, `f${name}.png`);
      await v.page.screenshot({ path: `${file}.part`, type: 'png' });
      renameSync(`${file}.part`, file);
    }
  } finally { await v.browser.close(); }
}
