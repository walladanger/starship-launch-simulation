// Checks that keep the Android app in step with the Windows app and the viewer.
// No Android SDK needed: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { addShell } from '../build-web.mjs';
import { LEVELS } from '../../viewer/quality.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const menu = read('../shell/index.html');

test('version matches the Windows app', () => {
  const desktop = JSON.parse(read('../../desktop/package.json')).version;
  assert.equal(JSON.parse(read('../package.json')).version, desktop);
  const gradle = read('../android/app/build.gradle');
  assert.match(gradle, new RegExp(`versionName "${desktop.replaceAll('.', '\\.')}"`));
  const [a, b, c] = desktop.split('.').map(Number);
  assert.match(gradle, new RegExp(`versionCode ${a * 10000 + b * 100 + c}\\b`), 'versionCode is major*10000 + minor*100 + patch');
});

test('the shell script goes in just before the end of the viewer page', () => {
  assert.equal(addShell('<html><body><p>x</p></body></html>'), '<html><body><p>x</p><script src="shell.js"></script>\n</body></html>');
  assert.throws(() => addShell('<p>no body</p>'));
});

test('the menu opens the same scenes as the Windows app', () => {
  const main = read('../../desktop/main.cjs');
  const block = main.slice(main.indexOf('const SCENES = {') + 'const SCENES = '.length, main.indexOf('};', main.indexOf('const SCENES')) + 1);
  const desktop = Function(`return (${block})`)();
  const phone = Function(`return (${menu.slice(menu.indexOf('const SCENES = {') + 'const SCENES = '.length, menu.indexOf('};', menu.indexOf('const SCENES')) + 1)})`)();
  assert.deepEqual(Object.keys(phone).sort(), Object.keys(desktop).sort());
  for (const k in desktop) {
    assert.deepEqual(Object.fromEntries(new URLSearchParams(phone[k])), desktop[k], k);
    assert.ok(menu.includes(`data-scene="${k}"`), `button for ${k}`);
  }
});

test('the menu offers every quality level under the viewer\'s key', () => {
  assert.deepEqual([...menu.matchAll(/name="quality" value="(\w+)"/g)].map((m) => m[1]), LEVELS.map((l) => l.id));
  assert.ok(menu.includes("'starship.quality'"));
});

test('controllers can reach the page', () => {
  const activity = read('../android/app/src/main/java/io/github/walladanger/starship/MainActivity.java');
  // overriding these would swallow Bluetooth controller input before the WebView sees it
  assert.doesNotMatch(activity, /\bdispatch(KeyEvent|GenericMotionEvent)\s*\(/);
  assert.doesNotMatch(activity, /\bon(KeyDown|KeyUp|GenericMotionEvent)\s*\(/);
  const manifest = read('../android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android\.hardware\.gamepad" android:required="false"/);
  assert.doesNotMatch(manifest, /permission\.BLUETOOTH/, 'pairing is done by Android; the app needs no Bluetooth permission');
});
