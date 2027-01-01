#!/usr/bin/env node
/* Validate a built kit zip or unzipped folder.
 *
 *   node scripts/validate-video-render-kit.mjs starship-video-render-kit-3440x1440.zip
 *   node scripts/validate-video-render-kit.mjs path/to/unzipped-kit
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const target = process.argv[2];
if (!target) {
  console.error('usage: node scripts/validate-video-render-kit.mjs <zip-or-folder>');
  process.exit(2);
}

const REQUIRED = [
  'AGENT_PROMPT.md',
  'README.md',
  'manifest.json',
  'data/telemetry/flight15-telemetry.csv',
  'data/flight/flight15.js',
  'data/flight/flight15.data.js',
  'data/flight/trajectory-barge.csv',
  'data/flight/trajectory-tower.csv',
  'data/timeline/events-barge.json',
  'data/timeline/events-tower.json',
  'data/cameras/film-cameras-barge.json',
  'data/cameras/named-views.json',
  'data/vehicle/specs.json',
  'data/site/structures.json',
  'data/vfx/propellants.json',
  'data/vfx/launch-state.json',
  'data/sky/skies.json',
  'data/delivery/resolutions.json',
  'data/viewer/starship-viewer.html',
  'references/contact-sheet.jpg',
  'references/film/starship-launch.mp4',
  'references/CAPTURE_STATUS.json',
];

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

function walk(dir, prefix = '') {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) out.push(...walk(full, rel));
    else out.push(rel);
  }
  return out;
}

let kitDir = path.resolve(target);
let tmp = null;
if (statSync(kitDir).isFile()) {
  tmp = mkdtempSync(path.join(tmpdir(), 'ss-kit-val-'));
  execFileSync('unzip', ['-q', kitDir, '-d', tmp]);
  const kids = readdirSync(tmp);
  if (kids.length !== 1) fail(`zip should contain one folder, found: ${kids.join(', ')}`);
  kitDir = path.join(tmp, kids[0]);
}

try {
  for (const rel of REQUIRED) {
    const full = path.join(kitDir, rel);
    if (!existsSync(full)) fail(`missing ${rel}`);
    if (statSync(full).size <= 0) fail(`empty ${rel}`);
  }

  const manifest = JSON.parse(readFileSync(path.join(kitDir, 'manifest.json'), 'utf8'));
  if (!manifest.version) fail('manifest.version missing');
  if (!manifest.gitCommit) fail('manifest.gitCommit missing');
  if (!manifest.resolution?.width || !manifest.resolution?.height) fail('manifest.resolution incomplete');
  if (!manifest.resolution?.aspect) fail('manifest.resolution.aspect missing');
  if (!manifest.resolution?.askUserBeforeRender) fail('manifest.resolution.askUserBeforeRender must be true');
  if (!Array.isArray(manifest.resolution?.preselected) || manifest.resolution.preselected.length < 1) {
    fail('manifest.resolution.preselected missing');
  }
  if (!Array.isArray(manifest.resolution?.available) || manifest.resolution.available.length < 6) {
    fail('manifest.resolution.available must list every delivery raster');
  }
  const availableIds = manifest.resolution.available.map((o) => o.id);
  for (const need of ['3440x1440', '2340x1080', '1080x2340', '3120x1440', '1440x3120', '1920x1080']) {
    if (!availableIds.includes(need)) fail(`manifest missing available raster ${need}`);
  }
  if (!manifest.resolution.framing?.['21:9'] || !manifest.resolution.framing?.['19.5:9-portrait'] || !manifest.resolution.framing?.['19.5:9-landscape'] || !manifest.resolution.framing?.['16:9']) {
    fail('manifest.resolution.framing must cover 21:9, 19.5:9 portrait/landscape, and 16:9');
  }
  if (!manifest.targetTool) fail('manifest.targetTool missing');
  if (!Array.isArray(manifest.files) || manifest.files.length < 20) fail('manifest.files too short');

  const present = new Set(walk(kitDir));
  for (const entry of manifest.files) {
    if (!entry.path) fail('manifest file entry missing path');
    if (!present.has(entry.path)) fail(`manifest lists missing file ${entry.path}`);
    const size = statSync(path.join(kitDir, entry.path)).size;
    if (size <= 0) fail(`manifest file empty: ${entry.path}`);
    if (entry.bytes !== size) fail(`manifest size mismatch for ${entry.path}: ${entry.bytes} != ${size}`);
  }
  if (!present.has('manifest.json')) fail('manifest.json missing from walk');

  const prompt = readFileSync(path.join(kitDir, 'AGENT_PROMPT.md'), 'utf8');
  const { width, height } = manifest.resolution;
  if (!/MANDATORY FIRST STEP/.test(prompt)) fail('AGENT_PROMPT.md must start the work with a mandatory ask-before-render step');
  if (!/Do \*\*not\*\* generate a keyframe/.test(prompt) && !/before generating any video frames/i.test(prompt)) {
    fail('AGENT_PROMPT.md must forbid generating frames before the user answers');
  }
  if (!/portrait or landscape/i.test(prompt)) fail('AGENT_PROMPT.md must ask portrait vs landscape for S24');
  for (const token of ['3440x1440', '3440×1440', '21:9', '19.5:9', '1080x2340', '2340x1080', '1440x3120', '3120x1440', '1920x1080', '1920×1080', '16:9']) {
    if (!prompt.includes(token) && !prompt.includes(token.replace('x', '×'))) {
      fail(`AGENT_PROMPT.md does not name ${token}`);
    }
  }
  if (!/ComfyUI/.test(prompt) || !/Invoke/.test(prompt)) fail('AGENT_PROMPT.md must cover ComfyUI and Invoke');
  if (!/latest|currently recommended|run time/i.test(prompt)) fail('AGENT_PROMPT.md must tell the agent to research current models');

  const mentioned = [...prompt.matchAll(/`((?:data|references)\/[^`]+)`/g)].map((m) => m[1]);
  for (const rel of mentioned) {
    if (rel.endsWith('/')) {
      const dir = path.join(kitDir, rel);
      if (!existsSync(dir)) fail(`AGENT_PROMPT.md mentions missing folder ${rel}`);
      continue;
    }
    if (rel.includes('*')) continue;
    if (!existsSync(path.join(kitDir, rel))) fail(`AGENT_PROMPT.md mentions missing file ${rel}`);
  }

  const telemetry = readFileSync(path.join(kitDir, 'data/telemetry/flight15-telemetry.csv'), 'utf8');
  if (!telemetry.startsWith('t_s,ship_altitude_km')) fail('telemetry CSV header is wrong');
  if (!telemetry.includes('\n595,')) fail('telemetry CSV does not reach T+595');

  const events = JSON.parse(readFileSync(path.join(kitDir, 'data/timeline/events-barge.json'), 'utf8'));
  const labels = events.events.map((e) => e.label);
  for (const need of ['LIFTOFF', 'HOT-STAGING', 'BOOSTER CATCH', 'BARGE LANDING']) {
    if (!labels.includes(need)) fail(`barge events missing ${need}`);
  }

  const specs = JSON.parse(readFileSync(path.join(kitDir, 'data/vehicle/specs.json'), 'utf8'));
  if (specs.boosterHeight_m !== 72.3 || specs.shipHeight_m !== 52.1 || specs.diameter_m !== 9) {
    fail('vehicle specs do not match viewer/model.js');
  }

  const cycles = readdirSync(path.join(kitDir, 'references/cycles')).filter((n) => n.endsWith('.jpg'));
  if (cycles.length < 8) fail('expected at least 8 Cycles reference stills');

  console.log(`OK ${path.basename(kitDir)}  files=${present.size}  preset=${manifest.resolution.preset || manifest.resolution.id}  ${width}x${height}  tool=${manifest.targetTool}`);
} finally {
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}
