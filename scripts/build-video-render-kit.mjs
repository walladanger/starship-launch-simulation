#!/usr/bin/env node
/* Assemble a self-contained ComfyUI / Invoke video kit from this repository.
 *
 *   node scripts/build-video-render-kit.mjs
 *   node scripts/build-video-render-kit.mjs --resolution ultrawide-and-s24 --target-tool both
 *   node scripts/build-video-render-kit.mjs --resolution 1920x1080 --target-tool invoke
 *   node scripts/build-video-render-kit.mjs --skip-capture
 *
 * Default preset preselects ultrawide 3440x1440 (21:9) and Samsung Galaxy S24
 * 19.5:9. 1920x1080 (16:9) stays available. The agent must ask which raster to
 * deliver before generating frames.
 *
 * Writes starship-video-render-kit-<preset>.zip next to --out (default: repo root).
 * Every number in the kit is copied or evaluated from viewer/ and tools/; nothing
 * is invented for the video.
 */
import { spawn, execFileSync } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { shipById } from '../viewer/ships/catalogue.js';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KIT_VERSION = '1.1.0';
const OUTPUTS = {
  '3440x1440': {
    id: '3440x1440', width: 3440, height: 1440, aspect: '21:9', orientation: 'landscape',
    family: 'ultrawide', label: 'Ultrawide widescreen', ratio: 3440 / 1440, preselected: true,
  },
  '2340x1080': {
    id: '2340x1080', width: 2340, height: 1080, aspect: '19.5:9', orientation: 'landscape',
    family: 's24', label: 'Samsung Galaxy S24 landscape', ratio: 2340 / 1080, preselected: true,
  },
  '1080x2340': {
    id: '1080x2340', width: 1080, height: 2340, aspect: '19.5:9', orientation: 'portrait',
    family: 's24', label: 'Samsung Galaxy S24 portrait', ratio: 1080 / 2340, preselected: true,
  },
  '3120x1440': {
    id: '3120x1440', width: 3120, height: 1440, aspect: '19.5:9', orientation: 'landscape',
    family: 's24-plus', label: 'Samsung Galaxy S24+/Ultra landscape', ratio: 3120 / 1440, preselected: false,
  },
  '1440x3120': {
    id: '1440x3120', width: 1440, height: 3120, aspect: '19.5:9', orientation: 'portrait',
    family: 's24-plus', label: 'Samsung Galaxy S24+/Ultra portrait', ratio: 1440 / 3120, preselected: false,
  },
  '1920x1080': {
    id: '1920x1080', width: 1920, height: 1080, aspect: '16:9', orientation: 'landscape',
    family: 'fullhd', label: '16:9 Full HD', ratio: 1920 / 1080, preselected: false,
  },
};
const PRESETS = {
  'ultrawide-and-s24': {
    id: 'ultrawide-and-s24',
    label: 'Ultrawide 21:9 and Samsung Galaxy S24 19.5:9',
    preselected: ['3440x1440', '2340x1080', '1080x2340'],
    available: Object.keys(OUTPUTS),
  },
  '3440x1440': {
    id: '3440x1440',
    label: 'Ultrawide 3440x1440 only',
    preselected: ['3440x1440'],
    available: Object.keys(OUTPUTS),
  },
  s24: {
    id: 's24',
    label: 'Samsung Galaxy S24 19.5:9',
    preselected: ['2340x1080', '1080x2340'],
    available: Object.keys(OUTPUTS),
  },
  '1920x1080': {
    id: '1920x1080',
    label: '16:9 Full HD 1920x1080',
    preselected: ['1920x1080'],
    available: Object.keys(OUTPUTS),
  },
  all: {
    id: 'all',
    label: 'All listed rasters',
    preselected: Object.keys(OUTPUTS),
    available: Object.keys(OUTPUTS),
  },
};
const TOOLS = new Set(['both', 'comfyui', 'invoke']);

const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? dflt : argv[i + 1];
};
const flag = (name) => argv.includes(`--${name}`);

const resolution = opt('resolution', 'ultrawide-and-s24');
const targetTool = opt('target-tool', 'both');
const outDir = path.resolve(opt('out', ROOT));
if (!PRESETS[resolution]) {
  console.error(`Unknown --resolution ${resolution}. Use ultrawide-and-s24, 3440x1440, s24, 1920x1080, or all.`);
  process.exit(2);
}
if (!TOOLS.has(targetTool)) {
  console.error(`Unknown --target-tool ${targetTool}. Use both, comfyui, or invoke.`);
  process.exit(2);
}

const preset = PRESETS[resolution];
const availableOutputs = preset.available.map((id) => OUTPUTS[id]);
const preselectedOutputs = preset.preselected.map((id) => OUTPUTS[id]);
const spec = preselectedOutputs.find((o) => o.orientation === 'landscape') || preselectedOutputs[0];
const kitName = `starship-video-render-kit-${resolution}`;
const zipName = `${kitName}.zip`;

function resolutionsManifest() {
  return {
    preset: preset.id,
    label: preset.label,
    askUserBeforeRender: true,
    preselected: preselectedOutputs,
    available: availableOutputs,
    framing: {
      '21:9': 'Wide horizon. Keep the stack and tower in a broad landscape. Do not crop a 16:9 plate and stretch it.',
      '19.5:9-landscape': 'Phone landscape. Keep the vehicle readable; favour the film camera and pad/tower wides over extreme long-lens barge shots that become thin strips.',
      '19.5:9-portrait': 'Phone portrait. Favour vertical subjects: stacked vehicle, tower, liftoff climb, re-entry streak. Reframe the film cameras so the stack stays in the tall frame; do not letterbox a landscape plate.',
      '16:9': 'Standard Full HD. Use the film cameras as authored.',
    },
  };
}

function resolutionAskBlock() {
  const lines = availableOutputs.map((o) => {
    const mark = preset.preselected.includes(o.id) ? ' **(preselected)**' : '';
    return `- \`${o.id}\` — ${o.label}, ${o.aspect} ${o.orientation}${mark}`;
  });
  return `## MANDATORY FIRST STEP — ask before any render

Do **not** generate a keyframe, video frame, or upscale until Warwick answers this question. Waiting is required.

Ask him, in one message:

1. Which delivery resolution and screen ratio do you want?
2. If he picks a Samsung Galaxy S24 size, ask **portrait or landscape**.
3. Which ending: barge, tower, or both?

List these options clearly:

**Preselected for this kit**
- Ultrawide widescreen: \`3440x1440\` (21:9)
- Samsung Galaxy S24: \`19.5:9\`
  - S24 landscape: \`2340x1080\`
  - S24 portrait: \`1080x2340\`
  - S24+/Ultra landscape: \`3120x1440\`
  - S24+/Ultra portrait: \`1440x3120\`

**Also available**
- Full HD: \`1920x1080\` (16:9)

Full catalogue:
${lines.join('\n')}

This zip was built with preset **${preset.id}** (${preset.label}). That preset only preselects the recommended choices. It does **not** lock the delivery raster. After he answers, use **his** chosen width, height, aspect, and orientation for every later step. If he asks for more than one raster, finish one complete film per raster.`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const gitSha = () => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};

function copyInto(kitDir, fromRel, toRel) {
  const src = path.join(ROOT, fromRel);
  if (!existsSync(src)) throw new Error(`missing source file: ${fromRel}`);
  const dest = path.join(kitDir, toRel);
  mkdirSync(path.dirname(dest), { recursive: true });
  copyFileSync(src, dest);
}

function writeInto(kitDir, rel, contents) {
  const dest = path.join(kitDir, rel);
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, contents);
}

function walkFiles(dir, prefix = '') {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) out.push(...walkFiles(full, rel));
    else out.push(rel);
  }
  return out;
}

function extractSkies() {
  const src = readFileSync(path.join(ROOT, 'viewer/sky/index.js'), 'utf8');
  const block = src.match(/export const SKIES = (\{[\s\S]*?\n\});/);
  if (!block) throw new Error('could not read SKIES from viewer/sky/index.js');
  const skies = Function(`"use strict"; return (${block[1]});`)();
  const def = src.match(/export const DEFAULT_SKY = '([^']+)'/);
  return { defaultSky: def ? def[1] : 'morning', skies };
}

function extractVehicleSpecs() {
  const model = readFileSync(path.join(ROOT, 'viewer/model.js'), 'utf8');
  const num = (name) => {
    const m = model.match(new RegExp(`export const ${name} = ([0-9.]+)`));
    if (!m) throw new Error(`missing ${name} in viewer/model.js`);
    return Number(m[1]);
  };
  const { body } = shipById('v3'); // the ship the viewer opens with
  const radius = body.dia / 2;
  const olmTop = num('OLM_TOP');
  const boosterH = body.booster.height;
  const shipH = body.ship.height;
  const olm = readFileSync(path.join(ROOT, 'viewer/olm.js'), 'utf8');
  const deck = Number((olm.match(/const DECK = ([0-9.]+)/) || [])[1]);
  const tower = readFileSync(path.join(ROOT, 'viewer/tower.js'), 'utf8');
  const modelH = Number((tower.match(/const MODEL_H = ([0-9.]+)/) || [])[1]);
  // [count, ring radius, start angle, nozzle exit radius]
  const rings = (stage) => stage.engines.map(([n, r, a, kind]) => [n, r, a, kind === 'vac' ? 1.15 : 0.62]);
  const shield = readFileSync(path.join(ROOT, 'viewer/vehicle/shield.js'), 'utf8');
  const hexR = Number((shield.match(/const HEX_R = ([0-9.]+)/) || [])[1]);
  const structures = JSON.parse(readFileSync(path.join(ROOT, 'viewer/assets/site/structures.json'), 'utf8'));
  return {
    source: {
      model: 'viewer/model.js',
      olm: 'viewer/olm.js',
      tower: 'viewer/tower.js',
      engines: 'viewer/ships/catalogue.js',
      shield: 'viewer/vehicle/shield.js',
      site: 'viewer/assets/site/structures.json',
    },
    units: 'metres',
    frame: 'Y up, origin at launch mount 1, y = 0 at pad concrete, +X compass 103.4 deg (downrange over the Gulf)',
    diameter_m: radius * 2,
    radius_m: radius,
    boosterHeight_m: boosterH,
    shipHeight_m: shipH,
    olmTop_m: olmTop,
    shipBase_m: olmTop + boosterH,
    stackTop_m: olmTop + boosterH + shipH,
    olmDeck_m: deck,
    towerModelHeight_m: modelH,
    tower1: structures.tower1,
    tower2: structures.tower2,
    boosterEngines: { count: 33, rings: rings(body.booster), note: 'centre 3, middle 10, outer 20' },
    shipEngines: { count: 6, rings: rings(body.ship), note: '3 sea-level + 3 vacuum' },
    heatShieldTiles: { hexCentreToCorner_m: hexR, modelledCountApprox: 9000, realShipApprox: 18000 },
    notes: [
      'Starship V3 size from viewer/ships/catalogue.js: 72.3 m booster, 52.1 m ship, 9 m diameter.',
      'Pad 1 OLM deck is 21.2 m; booster base sits at 18.0 m on the clamps.',
      'Tower 1 lidar height 148 m; Tower 2 FAA plan height 146 m.',
      'Fin, flap, chine and tile shapes are estimates; no public figures were found.',
    ],
  };
}

async function loadFilm() {
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: [
        "export { filmOf, cutsNow, camAt } from './anim.js';",
        "export { setLanding, T_START, T_END, clockAt, showTimeOf, flightAt, boosterAt, shipAt, FLIGHT, landing } from './flight.js';",
        "export { eventsFor, formatClock, ACTIVE } from './timeline.js';",
        "export { VIEWS } from './cameras.js';",
        "export { PROPELLANTS, jetAt, ambientPressure } from './fx/plumePhysics.js';",
        "export { T_IGNITION, T_DELUGE, WALL_DIR, cloudAt, boosterEngines } from './fx/launchState.js';",
      ].join('\n'),
      resolveDir: path.join(ROOT, 'viewer'),
    },
    bundle: true,
    format: 'esm',
    target: 'node20',
    write: false,
    logLevel: 'error',
    loader: { '.woff2': 'empty', '.jpg': 'empty', '.png': 'empty', '.bin': 'binary' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
}

function sampleCloud(cloudAt, times) {
  return times.map((t) => ({ t, ...cloudAt(t) }));
}

function samplePlume(jetAt, prop, alts) {
  return alts.map((alt) => ({ alt_m: alt, ...jetAt(alt, prop) }));
}

function filmCameras(filmOf, landing) {
  return filmOf(landing).map(([t, c]) => ({ t, ...c }));
}

function namedViews(VIEWS) {
  return VIEWS.map(({ id, name, vehicle, rides }) => ({ id, name, vehicle: vehicle || null, rides: !!rides }));
}

function eventsWithShowTime(film, landing) {
  film.setLanding(landing);
  return film.eventsFor(film.ACTIVE, landing).map((e) => ({
    ...e,
    showTime: e.time <= 508 ? e.time : Number(film.showTimeOf(e.time).toFixed(3)),
    clock: film.formatClock(e.time),
  }));
}

function sampleTrajectory(film, landing, tEnd) {
  film.setLanding(landing);
  const rows = ['show_s,mission_s,clock,booster_east_m,booster_alt_m,booster_kmh,booster_pitch_deg,booster_engines,booster_throttle,ship_east_m,ship_alt_m,ship_kmh,ship_pitch_deg,ship_engines,ship_throttle,ship_heat'];
  for (let t = film.T_START; t <= tEnd + 1e-9; t += 1) {
    const f = film.flightAt(t);
    const b = f.booster;
    const s = f.ship;
    rows.push([
      t.toFixed(0),
      film.clockAt(t).toFixed(3),
      film.formatClock(film.clockAt(t)),
      b.east.toFixed(2), b.alt.toFixed(2), b.kmh.toFixed(1), b.pitch.toFixed(2), b.engines, b.thr.toFixed(3),
      s.east.toFixed(2), s.alt.toFixed(2), s.kmh.toFixed(1), (s.pitch ?? 0).toFixed(2), s.engines, s.thr.toFixed(3), (s.heat ?? 0).toFixed(3),
    ].join(','));
  }
  return `${rows.join('\n')}\n`;
}

function shotListMarkdown(film, landing) {
  film.setLanding(landing);
  const cams = film.filmOf(landing);
  const events = eventsWithShowTime(film, landing);
  const lines = [];
  lines.push(`### ${landing === 'barge' ? 'Barge landing ending' : 'Double tower catch ending'} (show ${film.T_START} s to ${film.T_END} s)`);
  lines.push('');
  lines.push('Show time is the film clock in `viewer/anim.js`. Until about T+508 it matches the mission clock; the 22-hour coast is time-lapsed after that. Camera keys below are the real film cuts and moves.');
  lines.push('');
  lines.push('| Show time | Mission clock | Shot | Camera (az / el / dist / fov) | What must be on screen |');
  lines.push('|---|---|---|---|---|');
  for (let i = 0; i < cams.length; i++) {
    const [t, c] = cams[i];
    const next = cams[i + 1] ? cams[i + 1][0] : film.T_END;
    const clock = film.formatClock(film.clockAt(t));
    const near = events.filter((e) => e.showTime >= t - 0.6 && e.showTime < next).map((e) => e.label);
    const follow = c.follow ? `follow ${c.follow}` : `look ${c.look ?? '-'} m`;
    const cut = c.cut ? 'CUT. ' : '';
    const cam = `${c.az}° / ${c.el}° / ${c.dist} m / ${c.fov}°`;
    const action = near.length ? near.join(', ') : follow;
    lines.push(`| ${t.toFixed(1)}–${next.toFixed(1)} | ${clock} | ${cut}${follow} | ${cam} | ${action} |`);
  }
  lines.push('');
  lines.push('Mission events for this ending:');
  lines.push('');
  for (const e of events) {
    lines.push(`- Show ${e.showTime.toFixed(1)} s · ${e.clock} · **${e.label}** (${e.stage}, ${e.vehicle})`);
  }
  lines.push('');
  return lines.join('\n');
}

function toolSection(targetTool) {
  const comfy = `### ComfyUI end-to-end video pipeline
1. Inventory the installed custom nodes and models. Search for the current recommended video stack (as of your run date): text/image-to-video, first/last-frame video, ControlNet / depth / lineart / reference-only, IP-Adapter or equivalent identity lock, tiled or multi-pass upscalers, RIFE / FILM / GIMM frame interpolation, and colour-management nodes. Prefer the newest maintained checkpoints that actually fit in VRAM. Do **not** treat any model named in this prompt as mandatory if a newer equivalent is installed.
2. Build a graph that: (a) generates a locked keyframe still per shot at the working aspect; (b) conditions later frames on that still plus depth/edges from the reference; (c) animates the shot; (d) interpolates to 24 fps; (e) upscales in tiles to the delivery size; (f) concatenates shots on the film cuts listed below.
3. Keep a seed, model hash, and node list in \`delivery/PIPELINE.md\`.
4. If a video model cannot emit the chosen delivery raster natively, generate at the model's native size **with the same aspect ratio**, then upscale. Never stretch.`;
  const invoke = `### Invoke keyframe / image + video / compositing pipeline
1. Inventory Invoke's current image models, Control Adapters (depth, canny, reference), upscalers, and any video or frame tools installed at run time. Use the newest models that fit; do not freeze on an old checkpoint name.
2. For each shot, generate a hero keyframe in Invoke at the working aspect, using the reference stills and the vehicle/site specs as the look bible. Lock identity with the reference adapter.
3. Animate each shot with Invoke's current video or frame-sequence path if present. If Invoke cannot finish a shot as video, export the keyframes and motion notes and complete the motion in ComfyUI, then bring frames back for upscale and composite.
4. Upscale, interpolate to 24 fps, grade to Rec.709, and assemble on the film cuts.`;
  if (targetTool === 'comfyui') return `${comfy}\n\nInvoke is optional on this kit (\`target_tool=comfyui\`). Use it only if ComfyUI cannot finish a shot.`;
  if (targetTool === 'invoke') return `${invoke}\n\nComfyUI is optional on this kit (\`target_tool=invoke\`). Use it for motion or interpolation if Invoke lacks a current video path.`;
  return `${comfy}\n\n${invoke}\n\nThis kit was built with \`target_tool=both\`. Pick ComfyUI when a full video graph is available; pick Invoke when the machine is set up for stills and compositing. You may split work across both.`;
}

function buildPrompt({ film, skies, vehicle, captureNote }) {
  const bargeShots = shotListMarkdown(film, 'barge');
  const towerShots = shotListMarkdown(film, 'tower');
  film.setLanding('barge');
  return `# Agent prompt — Starship Flight 15 launch video

You are the rendering agent. Warwick will unzip this folder and hand it to you together with **ComfyUI**, **Invoke**, or both. Produce one high-quality launch film that matches this repository's simulation. Read every file named below before you generate a frame. Do not invent telemetry, event times, vehicle sizes, or camera angles.

${resolutionAskBlock()}

Preferred tool for this zip: **${targetTool}**.
Kit version: ${KIT_VERSION}. Git commit: ${gitSha()}.
Preset: **${preset.id}** — ${preset.label}.

The interactive viewer and a GPU frame-recorder already exist in the source repo (\`starship-viewer.html\`, \`tools/render-kit/\`). This kit is the AI-video path: use the data here as ground truth, and use ComfyUI or Invoke to paint a photoreal film at the target resolution.

## Folder layout

Read files in this order.

| Path | Role | How you must use it |
|---|---|---|
| \`README.md\` | Quick start for Warwick | Confirm the zip matches the requested resolution and tool. |
| \`AGENT_PROMPT.md\` | This prompt | Follow it exactly. |
| \`manifest.json\` | Machine index | Every listed file must exist and be non-empty. If a path is missing, stop and report it. Read \`resolution.preselected\`, \`resolution.available\`, and \`resolution.framing\`. |
| \`data/delivery/resolutions.json\` | Delivery rasters and framing | Same catalogue as the first-step question. Use it after Warwick answers. |
| \`data/timeline/events-barge.json\` | Flight 15 events, barge ending | Shot timing and on-screen labels. Times are mission seconds plus \`showTime\`. |
| \`data/timeline/events-tower.json\` | Flight 15 events, tower ending | Same, for the double catch. |
| \`data/timeline/timeline.js\` | Source event table | Cross-check labels and which events belong to one ending. |
| \`data/flight/flight15.js\` | Flight script | Engine counts, tanks, warp table, both endings. |
| \`data/flight/flight15.data.js\` | 1 Hz flown tracks | Position, altitude, speed. Built from the chart CSV. |
| \`data/flight/flight.js\` | Pose evaluator | How show time maps to both vehicles. |
| \`data/flight/trajectory-barge.csv\` | Sampled barge flight | One row per show-second. Use for altitude, speed, engines, heat. |
| \`data/flight/trajectory-tower.csv\` | Sampled tower flight | Same for the tower ending. |
| \`data/telemetry/flight15-telemetry.csv\` | Chart readings every 5 s to T+595 | Measured source. \`tools/flight15/build.mjs\` notes say ~0.5 km, 70 km/h, 1 s error. |
| \`data/telemetry/build.mjs\` | How tracks were built | What is measured vs estimated. Do not treat estimates as flight-proven. |
| \`data/cameras/film-cameras-barge.json\` | Film camera keys, barge | Azimuth, elevation, distance, FOV, cuts. |
| \`data/cameras/film-cameras-tower.json\` | Film camera keys, tower | Same for the double catch. |
| \`data/cameras/named-views.json\` | Named cameras 1–0 | Film, tracking, pad, tower top, wide, chase, onboard, engines, landing. |
| \`data/cameras/cameras.js\` | Named camera source | Implementation of the named views. |
| \`data/cameras/anim.js\` | Film camera source | The edited sequence, including cuts. |
| \`data/vehicle/specs.json\` | Vehicle, OLM, tower sizes | Keep these proportions in every shot. |
| \`data/site/structures.json\` | Starbase structures | Tower positions and heights, tanks, berm. |
| \`data/site/houses.json\` | Village houses | Background layout. |
| \`data/site/tiers.json\` | Ground photo tiers | Site extent. |
| \`data/site/ocean.json\` | Sea and barge | Barge 100×52 m at x=17000, sea level y=−2.6. |
| \`data/vfx/propellants.json\` | Methalox plume colours and chamber figures | Raptor flame colour and shock diamonds. |
| \`data/vfx/plume-samples.json\` | Jet expansion vs altitude | Diamonds stretch and the plume balloons as the stack climbs. |
| \`data/vfx/launch-state.json\` | Deluge, ignition, ground cloud | Cloud radius/height/density vs show time. |
| \`data/vfx/launchState.js\` | Launch FX source | Deluge at T−8 s, ignition at T−3 s. |
| \`data/vfx/plumePhysics.js\` | Plume physics source | Prandtl-Pack shock-cell spacing. |
| \`data/sky/skies.json\` | Sky presets | Default sky is morning: sun az 95°, el 23°. |
| \`data/sky/index.js\` | Sky source | Haze, cloud cover, cirrus per preset. |
| \`data/shots/shots.json\` | 32-shot Cycles plan | Vehicle portrait cameras. |
| \`data/quality/quality.js\` | Viewer quality levels | Ultra is the video-sharpness target. |
| \`data/viewer/starship-viewer.html\` | Built WebGL viewer | Open locally to inspect any show time. URL: \`?anim=1&shot=1&landing=barge\` or \`landing=tower\`. |
| \`data/viewer/README-viewer.md\` | How to open the viewer | file:// works. \`P\` pause, \`[\` \`]\` events, keys 1–0 cameras. |
| \`references/cycles/*.jpg\` | Path-traced stills | Look bible for steel, tiles, pad, smoke, catch. |
| \`references/contact-sheet.jpg\` | All 32 Cycles stills | Overview. |
| \`references/film/starship-launch.mp4\` | Recorded viewer film, 24 fps | Motion, cuts, and timing reference. Not the delivery master. |
| \`references/keyframes/\` | Optional viewer keyframes | Present only if headless capture succeeded. ${captureNote} |
| \`references/CAPTURE_STATUS.json\` | Capture result | If \`ok\` is false, use Cycles stills and the MP4; do not fail the job. |

## Latest models and tools — research at run time

Before you build a graph, look up what is **currently installed and currently recommended** for:

- video generation (text-to-video, image-to-video, first/last frame, video-to-video)
- keyframe / still image models
- ControlNet, depth, lineart, pose, and reference / IP-Adapter style identity locks
- tiled, latent, and pixel upscalers
- frame interpolation
- VFX compositing, colour, grain, and encode nodes

Use the newest maintained options that fit the GPU. If a model named in a blog post is gone, replace it with the current equivalent and write the replacement in \`delivery/PIPELINE.md\`. Do not hard-code an obsolete checkpoint as the only choice.

${toolSection(targetTool)}

## Resolution, aspect, framing, upscale

Use this section only **after** Warwick has answered the mandatory first-step question. Compose for the raster he chose.

### 21:9 ultrawide — \`3440x1440\`
- Delivery raster **3440×1440**, ratio 2.3889.
- Keep the stack and tower on a wide horizon. Pad, tank farm, and Gulf can sit left and right of the vehicle.
- Do not crop a 16:9 plate and stretch it to 21:9. Outpaint or reframe instead.
- Working stills may be 1720×720 if the model cannot emit 3440×1440.

### 19.5:9 Samsung Galaxy S24
- S24 landscape **2340×1080**; S24 portrait **1080×2340**.
- S24+/Ultra landscape **3120×1440**; S24+/Ultra portrait **1440×3120**.
- Landscape 19.5:9 is a tall phone widescreen. Keep the vehicle large enough to read; extreme long-lens barge shots can become thin strips, so favour pad, tower, and tracking cameras unless Warwick wants the barge plate.
- Portrait 19.5:9 is a vertical phone frame. Favour the stacked vehicle, tower, liftoff climb, and re-entry streak. Reframe the film cameras so the stack stays in the tall frame. Do not letterbox a landscape plate into portrait.
- Working stills must share 19.5:9 in the chosen orientation.

### 16:9 Full HD — \`1920x1080\`
- Delivery raster **1920×1080**, ratio 1.7778.
- Use the film cameras as authored.
- Working stills may be 1280×720.

### Shared rules
- After the choice, the delivery raster is exactly the chosen width and height.
- Upscale in **multiple passes or tiles** until that raster is exact. After the last pass, check a 100% crop of tiles, grid fins, and the tower lattice. If the upscaler softens steel, run a light sharpen that does not create halos.
- Letterbox or pillarbox is forbidden. Stretching is forbidden.
- Safe action: keep the vehicle clear of a 5% edge margin unless the film camera is a deliberate close-up (engines, onboard, barge-side waves).

## Continuity rules

- Super Heavy is **${vehicle.boosterHeight_m} m** tall, Starship is **${vehicle.shipHeight_m} m**, diameter **${vehicle.diameter_m} m**. Stack top is **${vehicle.stackTop_m} m** above the booster base; the booster base sits at **${vehicle.olmTop_m} m**.
- 33 Raptor engines on the booster (3+10+20). 6 on the ship (3 sea-level + 3 vacuum).
- Stainless rings, hexagonal heat-shield tiles on the ship's belly and flaps, four grid fins on the booster, four chines, hot-stage ring.
- Tower 1 at x ${vehicle.tower1.x}, z ${vehicle.tower1.z}, height ${vehicle.tower1.h} m, with chopsticks and QD arm. Tower 2 at x ${vehicle.tower2.x}, z ${vehicle.tower2.z}, height ${vehicle.tower2.h} m.
- Pad 1 OLM: deck ${vehicle.olmDeck_m} m, 20 hold-down clamps.
- Default lighting is the **${skies.defaultSky}** sky unless a night Cycles still is the reference for a night plate. Keep sun direction consistent within a shot.
- Methalox plume: translucent blue-violet at the bells, orange-white core, shock diamonds that lengthen with altitude. Ground cloud after deluge/ignition; smoke walls about 175 m high and 265 m out, scaled from the tower.
- Re-entry: heat-shield glow and torn plasma sheets driven by \`ship_heat\` in the trajectory CSV. Peak heat is 1.0 on the entry table in \`flight15.js\`.
- Two endings exist. Ask Warwick which film to make if he has not said. Default is **barge**: Tower 1 catches the booster, the ship lands on the barge 17 km east. **Tower**: both vehicles caught together. These endings differ from the real Flight 15 on purpose; follow the simulation, and say so in the delivery notes.

## Time-coded shot list

${bargeShots}

${towerShots}

VFX beats that must read on camera:

- Show −8 s: water deluge under the mount.
- Show −3 s: staggered ignition, centre then middle then outer ring.
- Show 2 s: liftoff; camera backs off because smoke swallows anything inside ~400 m.
- Show 58 s: Max Q.
- Show 138–143 s: MECO and hot-staging; ship engines light, booster flips into boostback.
- Barge ending show ~371–395 s: booster landing burn and catch; catch-burn cloud on the pad.
- Show ~549–640 s: re-entry plasma, then descent.
- Barge ending show ~684–730 s: long lens past the barge to the launch site; ship landing burn; waves on the hull.
- Tower ending show ~647–745 s: arms climb, ship hover, both catches.

## Quality bar

- Photoreal steel, heat tiles, concrete, Gulf haze, and volumetric exhaust. No toy-like plastic, no extra engines, no missing flaps.
- No HUD, webcast graphics, or watermarks unless Warwick asks.
- No melted towers, duplicated chopsticks, or a 9 m hull that changes diameter between shots.
- Temporal stability: tiles, weld rings, and tower lattice must not crawl.
- Match the film cuts. Do not invent a continuous orbit shot that the simulation time-lapses.
- If a generated shot disagrees with the trajectory CSV or a reference still, regenerate the shot.

## Delivery

Write:

- \`delivery/starship-flight15-<ending>-<chosen-raster>.mp4\` (for example \`3440x1440\`, \`2340x1080\`, \`1080x2340\`, or \`1920x1080\`)
- \`delivery/PIPELINE.md\` (models, nodes, seeds, working resolution, upscalers)
- \`delivery/SHOTLOG.md\` (one line per shot: show-time range, seed, pass/fail)

Encode:

- Codec: H.264 High or H.265 Main, yuv420p
- Frame rate: **24 fps** (the repo records the film at 24 fps)
- Colour: Rec.709 primaries, transfer, and matrix; TV range
- Audio: optional. If you add sound, use original or properly licensed foley only: deluge hiss, ignition rumble, distant crackle, catch thud, Gulf wind. No copyrighted SpaceX webcast audio.
- Duration: barge film is 12 min 22 s of show time (T−12 to 730). Tower film is 12 min 37 s (T−12 to 745). A shorter cut is allowed only if Warwick asks; keep event order.

When finished, give Warwick the delivery path, duration, resolution, ending, models used, and any shot that still misses the quality bar.
`;
}

function buildReadme(captureNote) {
  return `# Starship video render kit (${resolution})

This folder is a self-contained brief for an AI agent that will render a Starship Flight 15 launch film in **ComfyUI** or **Invoke**.

## What to do

1. Unzip so this \`README.md\` sits next to \`AGENT_PROMPT.md\`.
2. Open ComfyUI or Invoke on a machine that can run current video / image models (a graphics card is strongly recommended for that step).
3. Give the agent this folder and say: follow \`AGENT_PROMPT.md\`.
4. The agent must ask you which resolution and screen ratio you want **before** it renders anything. Preselected choices are ultrawide \`3440x1440\` (21:9) and Samsung Galaxy S24 \`19.5:9\` (\`2340x1080\` landscape or \`1080x2340\` portrait; S24+/Ultra \`3120x1440\` / \`1440x3120\`). \`1920x1080\` (16:9) is also available.
5. Ask for the barge ending, the tower ending, or both.

## What is inside

- \`AGENT_PROMPT.md\` — the full agent instructions, shot list, and quality bar.
- \`manifest.json\` — every file, with its role, plus the resolution catalogue.
- \`data/\` — real Flight 15 telemetry, timeline, cameras, vehicle and Starbase sizes, VFX numbers, sky presets, delivery rasters, and the built viewer.
- \`references/\` — Cycles stills, the contact sheet, the recorded viewer film, and viewer keyframes when capture succeeded.

Preset: **${preset.id}** — ${preset.label}.
Preferred tool: **${targetTool}**.

${captureNote}

The viewer film in \`references/film/\` is a motion reference. The delivery file is the new render the agent produces at the raster you pick.

Tower model source and licence in the original repo are unconfirmed. Keep this kit and the finished video private unless that is settled.
`;
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/opt/pw-browsers/chromium',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}, timeoutMs = 20000) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression, awaitPromise = false, timeoutMs = 20000) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true }, timeoutMs);
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
    }
    return r.result?.value;
  }
}

async function tryCapture(kitDir) {
  const status = {
    ok: false,
    attempted: true,
    resolution,
    aspect: spec.aspect,
    preset: preset.id,
    captureSize: null,
    frames: [],
    reason: null,
  };
  const chrome = findChrome();
  const viewer = path.join(kitDir, 'data/viewer/starship-viewer.html');
  if (!chrome) {
    status.reason = 'No Chrome/Chromium binary found. Keyframes skipped; Cycles stills and the MP4 remain.';
    writeInto(kitDir, 'references/CAPTURE_STATUS.json', json(status));
    return status;
  }
  // Same aspect as delivery, smaller raster so software WebGL can finish on ubuntu-latest.
  const capW = spec.width >= 3000 ? 1720 : 1280;
  const capH = Math.round(capW / spec.ratio);
  status.captureSize = `${capW}x${capH}`;
  const shots = [
    { file: 'barge-film-tm8.jpg', landing: 'barge', t: -8 },
    { file: 'barge-film-t5.jpg', landing: 'barge', t: 5 },
    { file: 'barge-film-t141.jpg', landing: 'barge', t: 141 },
    { file: 'barge-film-t560.jpg', landing: 'barge', t: 560 },
    { file: 'barge-film-t705.jpg', landing: 'barge', t: 705 },
    { file: 'tower-film-t717.jpg', landing: 'tower', t: 717 },
  ];
  const profile = mkdtempSync(path.join(tmpdir(), 'ss-kit-'));
  const port = 9600 + Math.floor(Math.random() * 300);
  let proc = spawn(chrome, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--disable-gpu-watchdog',
    '--no-sandbox',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--disable-extensions',
    `--window-size=${capW},${capH}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const deadline = Date.now() + 120000;
  const killer = setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} }, 125000);
  try {
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let i = 0; i < 80; i++) {
      try {
        const r = await fetch(`${base}/json/version`);
        if (r.ok) { ready = true; break; }
      } catch {}
      await sleep(120);
    }
    if (!ready) throw new Error('Chrome DevTools did not start');
    const list = await (await fetch(`${base}/json/list`)).json();
    const page = list.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });
    const cdp = new CDP(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: capW, height: capH, deviceScaleFactor: 1, mobile: false,
    });
    mkdirSync(path.join(kitDir, 'references/keyframes'), { recursive: true });
    let landingOpen = null;
    for (const shot of shots) {
      if (Date.now() > deadline) throw new Error('capture timed out');
      if (landingOpen !== shot.landing) {
        const url = `${pathToFileURL(viewer).href}?anim=1&shot=1&ui=0&fxq=0.5&landing=${shot.landing}`;
        await cdp.send('Page.navigate', { url });
        let booted = false;
        for (let i = 0; i < 160; i++) {
          if (Date.now() > deadline) throw new Error('capture timed out while loading the viewer');
          const state = await cdp.eval('window.BRAIN && (BRAIN.ready || BRAIN.error) ? (BRAIN.error || "ready") : ""', false, 45000);
          if (state === 'ready') { booted = true; break; }
          if (state && state !== 'ready') throw new Error(`viewer failed: ${state}`);
          await sleep(250);
        }
        if (!booted) throw new Error('viewer did not become ready');
        await cdp.eval('BRAIN.anim.play(); BRAIN.anim.pause(); BRAIN.anim.setView("film");');
        landingOpen = shot.landing;
        await sleep(1500);
      }
      await cdp.eval(`BRAIN.anim.seek(${shot.t}); new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`, true);
      const pic = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
      const dest = path.join(kitDir, 'references/keyframes', shot.file);
      writeFileSync(dest, Buffer.from(pic.data, 'base64'));
      status.frames.push({ file: `references/keyframes/${shot.file}`, ...shot, bytes: statSync(dest).size });
    }
    ws.close();
    status.ok = status.frames.length === shots.length;
    status.reason = status.ok ? 'Headless SwiftShader capture succeeded at the target aspect ratio.' : 'Incomplete capture.';
  } catch (err) {
    status.ok = false;
    status.reason = `Headless capture skipped: ${err.message}. Cycles stills and the MP4 are the references.`;
  } finally {
    clearTimeout(killer);
    try { proc.kill('SIGKILL'); } catch {}
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
  writeInto(kitDir, 'references/CAPTURE_STATUS.json', json(status));
  if (!status.ok) {
    writeInto(kitDir, 'references/keyframes/README.md', 'No viewer keyframes in this build. See ../CAPTURE_STATUS.json.\n');
    writeInto(kitDir, 'references/CAPTURE_FALLBACK.md', `# Keyframe capture fallback

Headless WebGL capture did not finish on this machine.

${status.reason}

Use \`references/cycles/\`, \`references/contact-sheet.jpg\`, and \`references/film/starship-launch.mp4\` as the look and motion references. Open \`data/viewer/starship-viewer.html?anim=1&shot=1\` locally if you need a specific show time.
`);
  }
  return status;
}

function convertStills(kitDir) {
  const picks = [
    '01-front-heat-shield.png',
    '09-hero-low.png',
    '11-engine-bay.png',
    '13-ship-portrait.png',
    '14-grid-fins.png',
    '18-wide-site.png',
    '20-pad-a-three-quarter.png',
    '27-catch.png',
    '30-liftoff.png',
    '31-smoke-billow.png',
    '32-night-launch.png',
  ];
  mkdirSync(path.join(kitDir, 'references/cycles'), { recursive: true });
  for (const name of picks) {
    const src = path.join(ROOT, 'renders/final', name);
    if (!existsSync(src)) throw new Error(`missing Cycles still ${name}`);
    const dest = path.join(kitDir, 'references/cycles', name.replace(/\.png$/, '.jpg'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-q:v', '3', dest]);
  }
  copyInto(kitDir, 'renders/contact-sheet.jpg', 'references/contact-sheet.jpg');
  copyInto(kitDir, 'renders/starship-launch.mp4', 'references/film/starship-launch.mp4');
}

function roleFor(rel) {
  if (rel === 'AGENT_PROMPT.md') return 'Main agent prompt';
  if (rel === 'README.md') return 'Quick start';
  if (rel === 'manifest.json') return 'Package index';
  if (rel.startsWith('data/telemetry/')) return 'Flight 15 telemetry';
  if (rel.startsWith('data/flight/')) return 'Flight trajectory and script';
  if (rel.startsWith('data/timeline/')) return 'Mission timeline';
  if (rel.startsWith('data/cameras/')) return 'Camera presets and film cuts';
  if (rel.startsWith('data/vehicle/')) return 'Vehicle and pad dimensions';
  if (rel.startsWith('data/site/')) return 'Starbase site data';
  if (rel.startsWith('data/vfx/')) return 'Plume, deluge, and cloud parameters';
  if (rel.startsWith('data/sky/')) return 'Sky and lighting presets';
  if (rel.startsWith('data/shots/')) return 'Cycles shot plan';
  if (rel.startsWith('data/quality/')) return 'Viewer quality levels';
  if (rel.startsWith('data/delivery/')) return 'Delivery resolution catalogue';
  if (rel.startsWith('data/viewer/')) return 'Built WebGL viewer';
  if (rel.startsWith('references/cycles/')) return 'Path-traced reference still';
  if (rel.startsWith('references/keyframes/')) return 'Viewer keyframe at target aspect';
  if (rel.startsWith('references/film/')) return 'Recorded viewer film';
  if (rel.startsWith('references/')) return 'Reference image or capture note';
  return 'Kit file';
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const stageRoot = path.join(outDir, `.kit-stage-${resolution}`);
  const kitDir = path.join(stageRoot, kitName);
  rmSync(stageRoot, { recursive: true, force: true });
  mkdirSync(kitDir, { recursive: true });

  const film = await loadFilm();
  const skies = extractSkies();
  const vehicle = extractVehicleSpecs();
  const { PROPELLANTS, jetAt } = await import(pathToFileURL(path.join(ROOT, 'viewer/fx/plumePhysics.js')).href);
  const { T_IGNITION, T_DELUGE, WALL_DIR, cloudAt } = await import(pathToFileURL(path.join(ROOT, 'viewer/fx/launchState.js')).href);
  const { SEA, SEA_Y, BARGE } = await import(pathToFileURL(path.join(ROOT, 'viewer/ocean/seastate.js')).href);

  const copies = [
    ['tools/flight15/telemetry.csv', 'data/telemetry/flight15-telemetry.csv'],
    ['tools/flight15/build.mjs', 'data/telemetry/build.mjs'],
    ['viewer/flights/flight15.js', 'data/flight/flight15.js'],
    ['viewer/flights/flight15.data.js', 'data/flight/flight15.data.js'],
    ['viewer/flight.js', 'data/flight/flight.js'],
    ['viewer/timeline.js', 'data/timeline/timeline.js'],
    ['viewer/cameras.js', 'data/cameras/cameras.js'],
    ['viewer/anim.js', 'data/cameras/anim.js'],
    ['viewer/assets/site/structures.json', 'data/site/structures.json'],
    ['viewer/assets/site/houses.json', 'data/site/houses.json'],
    ['viewer/assets/site/tiers.json', 'data/site/tiers.json'],
    ['viewer/fx/launchState.js', 'data/vfx/launchState.js'],
    ['viewer/fx/plumePhysics.js', 'data/vfx/plumePhysics.js'],
    ['viewer/sky/index.js', 'data/sky/index.js'],
    ['viewer/shots.json', 'data/shots/shots.json'],
    ['viewer/quality.js', 'data/quality/quality.js'],
    ['starship-viewer.html', 'data/viewer/starship-viewer.html'],
  ];
  for (const [from, to] of copies) copyInto(kitDir, from, to);

  writeInto(kitDir, 'data/vehicle/specs.json', json(vehicle));
  writeInto(kitDir, 'data/sky/skies.json', json(skies));
  writeInto(kitDir, 'data/site/ocean.json', json({
    source: 'viewer/ocean/seastate.js and viewer/ocean/barge.js',
    seaLevel_m: SEA_Y,
    sea: SEA,
    barge: { ...BARGE, length_m: BARGE.halfL * 2, beam_m: BARGE.halfB * 2, name: 'JUST ADD WATER' },
  }));
  writeInto(kitDir, 'data/vfx/propellants.json', json({ source: 'viewer/fx/plumePhysics.js', default: 'methalox', propellants: PROPELLANTS }));
  writeInto(kitDir, 'data/vfx/plume-samples.json', json({
    source: 'viewer/fx/plumePhysics.js jetAt()',
    methalox: samplePlume(jetAt, PROPELLANTS.methalox, [0, 1000, 5000, 10000, 20000, 40000, 80000]),
  }));
  film.setLanding('barge');
  writeInto(kitDir, 'data/vfx/launch-state.json', json({
    source: 'viewer/fx/launchState.js',
    T_DELUGE,
    T_IGNITION,
    WALL_DIR,
    notes: 'Deluge starts 5 s before ignition. FAA Nov 2023: exhaust cloud ~0.2 mile. Wall shape scaled from a liftoff photo and the 146 m tower.',
    cloud: sampleCloud(cloudAt, [-12, -8, -3, 0, 2, 8, 15, 22, 40, 90, 180, 330, 384, 400]),
  }));
  writeInto(kitDir, 'data/timeline/events-barge.json', json({ landing: 'barge', profile: film.ACTIVE, events: eventsWithShowTime(film, 'barge') }));
  writeInto(kitDir, 'data/timeline/events-tower.json', json({ landing: 'tower', profile: film.ACTIVE, events: eventsWithShowTime(film, 'tower') }));
  writeInto(kitDir, 'data/cameras/named-views.json', json({ source: 'viewer/cameras.js', views: namedViews(film.VIEWS) }));
  writeInto(kitDir, 'data/cameras/film-cameras-barge.json', json({ landing: 'barge', keys: filmCameras(film.filmOf, 'barge') }));
  writeInto(kitDir, 'data/cameras/film-cameras-tower.json', json({ landing: 'tower', keys: filmCameras(film.filmOf, 'tower') }));
  film.setLanding('barge');
  writeInto(kitDir, 'data/flight/trajectory-barge.csv', sampleTrajectory(film, 'barge', 730));
  writeInto(kitDir, 'data/flight/trajectory-tower.csv', sampleTrajectory(film, 'tower', 745));
  writeInto(kitDir, 'data/delivery/resolutions.json', json(resolutionsManifest()));
  writeInto(kitDir, 'data/viewer/README-viewer.md', `# Open the viewer

Open \`starship-viewer.html\` in Chrome or Edge. file:// works.

- Orbit: drag
- Launch film: \`starship-viewer.html?anim=1&autoplay=1&free=1\`
- Barge ending (default) or \`&landing=tower\`
- Hide graphics: \`&ui=0\`
- Named cameras: keys 1–0
- Pause: P. Previous/next event: [ ]

A graphics card makes playback smooth. Software WebGL can open the file slowly.
`);

  convertStills(kitDir);
  mkdirSync(path.join(kitDir, 'references/keyframes'), { recursive: true });

  let capture = { ok: false, attempted: false, reason: 'Capture skipped by --skip-capture.' };
  if (flag('skip-capture')) {
    writeInto(kitDir, 'references/CAPTURE_STATUS.json', json(capture));
    writeInto(kitDir, 'references/CAPTURE_FALLBACK.md', `# Keyframe capture fallback

This kit was built with \`--skip-capture\`. Use the Cycles stills, contact sheet, and recorded film as references.
`);
    writeInto(kitDir, 'references/keyframes/README.md', 'No viewer keyframes in this build. See ../CAPTURE_STATUS.json.\n');
  } else {
    capture = await tryCapture(kitDir);
  }
  const captureNote = capture.ok
    ? `Viewer keyframes were captured at ${capture.captureSize} (${spec.aspect}).`
    : `Viewer keyframes were not captured (${capture.reason}). Cycles stills and the MP4 are included instead.`;

  writeInto(kitDir, 'AGENT_PROMPT.md', buildPrompt({ film, skies, vehicle, captureNote }));
  writeInto(kitDir, 'README.md', buildReadme(captureNote));

  const files = walkFiles(kitDir).filter((rel) => rel !== 'manifest.json');
  const manifest = {
    name: kitName,
    version: KIT_VERSION,
    gitCommit: gitSha(),
    builtAt: new Date().toISOString(),
    resolution: {
      id: resolution,
      width: spec.width,
      height: spec.height,
      aspect: spec.aspect,
      label: spec.label,
      ...resolutionsManifest(),
    },
    targetTool,
    capture,
    files: files.map((rel) => ({
      path: rel,
      role: roleFor(rel),
      bytes: statSync(path.join(kitDir, rel)).size,
      description: roleFor(rel),
    })),
  };
  writeInto(kitDir, 'manifest.json', json(manifest));

  const zipPath = path.join(outDir, zipName);
  rmSync(zipPath, { force: true });
  execFileSync('zip', ['-r', '-X', '-q', zipPath, kitName], { cwd: stageRoot });
  rmSync(stageRoot, { recursive: true, force: true });
  const zipBytes = statSync(zipPath).size;
  console.log(`Wrote ${zipPath} (${zipBytes} bytes)`);
  console.log(`resolution=${resolution} target_tool=${targetTool} capture=${capture.ok ? 'ok' : 'fallback'}`);
}

await main();
