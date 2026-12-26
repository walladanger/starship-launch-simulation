import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const build = path.join(ROOT, 'scripts/build-video-render-kit.mjs');
const validate = path.join(ROOT, 'scripts/validate-video-render-kit.mjs');

function runKit(resolution, tool) {
  const out = mkdtempSync(path.join(tmpdir(), `ss-kit-${resolution}-`));
  execFileSync(process.execPath, [
    build, '--resolution', resolution, '--target-tool', tool, '--out', out, '--skip-capture',
  ], { cwd: ROOT, stdio: 'pipe' });
  const zip = path.join(out, `starship-video-render-kit-${resolution}.zip`);
  const report = execFileSync(process.execPath, [validate, zip], { encoding: 'utf8' });
  return { out, zip, report };
}

test('rejects an unknown resolution', () => {
  assert.throws(() => {
    execFileSync(process.execPath, [build, '--resolution', '1280x720', '--skip-capture'], { cwd: ROOT, stdio: 'pipe' });
  });
});

test('default kit preselects ultrawide and Galaxy S24 and asks before rendering', () => {
  const { out, zip, report } = runKit('ultrawide-and-s24', 'both');
  try {
    assert.match(report, /OK .* preset=ultrawide-and-s24/);
    const listing = execFileSync('unzip', ['-l', zip], { encoding: 'utf8' });
    assert.match(listing, /AGENT_PROMPT.md/);
    assert.match(listing, /manifest.json/);
    assert.match(listing, /data\/delivery\/resolutions.json/);
    const prompt = execFileSync('unzip', ['-p', zip, 'starship-video-render-kit-ultrawide-and-s24/AGENT_PROMPT.md'], { encoding: 'utf8' });
    assert.match(prompt, /MANDATORY FIRST STEP/);
    assert.match(prompt, /3440x1440/);
    assert.match(prompt, /21:9/);
    assert.match(prompt, /19\.5:9/);
    assert.match(prompt, /1080x2340/);
    assert.match(prompt, /2340x1080/);
    assert.match(prompt, /1440x3120/);
    assert.match(prompt, /3120x1440/);
    assert.match(prompt, /1920x1080/);
    assert.match(prompt, /16:9/);
    assert.match(prompt, /portrait or landscape/i);
    assert.match(prompt, /LIFTOFF/);
    assert.match(prompt, /BARGE LANDING/);
    assert.match(prompt, /DOUBLE CATCH/);
    const manifest = JSON.parse(execFileSync('unzip', ['-p', zip, 'starship-video-render-kit-ultrawide-and-s24/manifest.json'], { encoding: 'utf8' }));
    assert.equal(manifest.resolution.askUserBeforeRender, true);
    assert.deepEqual(manifest.resolution.preselected.map((o) => o.id), ['3440x1440', '2340x1080', '1080x2340']);
    const telemetry = execFileSync('unzip', ['-p', zip, 'starship-video-render-kit-ultrawide-and-s24/data/telemetry/flight15-telemetry.csv'], { encoding: 'utf8' });
    const source = readFileSync(path.join(ROOT, 'tools/flight15/telemetry.csv'), 'utf8');
    assert.equal(telemetry, source);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('builds and validates a 1920x1080 Invoke kit', () => {
  const { out, report } = runKit('1920x1080', 'invoke');
  try {
    assert.match(report, /OK .* preset=1920x1080/);
    assert.match(report, /tool=invoke/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
