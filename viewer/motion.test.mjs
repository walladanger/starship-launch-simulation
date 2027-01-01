import test from 'node:test';
import assert from 'node:assert/strict';
import { upOf, toScreen, attitude, push, stickOf, turnOf, createMotion, TILT } from './input/motion.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const nearAll = (a, b, e) => a.forEach((v, i) => near(v, b[i], e));

test('up points out of the screen flat on a table and along the top held upright', () => {
  nearAll(upOf(0, 0), [0, 0, 1]);
  nearAll(upOf(90, 0), [0, 1, 0]);
  // right edge down (gamma +): up leans to the phone's left
  assert.ok(upOf(0, 20)[0] < 0);
});

test('landscape turns the phone frame into the screen frame', () => {
  // turned left into landscape: the phone's right edge is the screen's top
  nearAll(toScreen([1, 0, 0], 90), [0, 1, 0]);
  nearAll(toScreen([0, 1, 0], 90), [-1, 0, 0]);
  nearAll(toScreen([1, 0, 0], 270), [0, -1, 0]);
  nearAll(toScreen([0.2, 0.3, 0.9], 0), [0.2, 0.3, 0.9]);
});

test('nothing in the dead zone, all of it past full, and the sign kept', () => {
  assert.equal(push(TILT.dead * 0.9), 0);
  assert.equal(push(TILT.full + 5), 1);
  assert.equal(push(-TILT.full - 5), -1);
  const half = push((TILT.dead + TILT.full) / 2);
  assert.ok(half > 0 && half < 0.5, 'gentle start');
});

test('tilting against however it was held steers like the stick', () => {
  // held in landscape, tipped back 45 degrees, as people hold a phone to play
  // poses built in the screen's frame, so they hold for any screen angle
  const pose = (towards, rightDown) => {
    // up vector in screen frame: tipped back 45 degrees, then the extra tilts
    const p = (45 + towards) * Math.PI / 180;
    const r = rightDown * Math.PI / 180;
    return attitude([-Math.sin(r), Math.sin(p) * Math.cos(r), Math.cos(p) * Math.cos(r)]);
  };
  const level = pose(0, 0);
  assert.deepEqual(stickOf(level, level), { x: 0, y: 0 });
  const right = stickOf(pose(0, 30), level);
  assert.ok(right.x > 0.9 && Math.abs(right.y) < 0.05, `right ${JSON.stringify(right)}`);
  const left = stickOf(pose(0, -12), level);
  assert.ok(left.x < 0 && left.x > -1);
  const away = stickOf(pose(-30, 0), level);
  assert.ok(away.y > 0.9 && Math.abs(away.x) < 0.05, `away ${JSON.stringify(away)}`);
  const towards = stickOf(pose(30, 0), level);
  assert.ok(towards.y < -0.9);
});

test('turning the phone flat reads as a turn about the vertical', () => {
  // flat on a table, spinning about its screen's normal
  near(turnOf({ alpha: 40, beta: 0, gamma: 0 }, [0, 0, 1]), 40);
  // upright, the vertical is the phone's y
  near(turnOf({ alpha: 0, beta: 0, gamma: -25 }, [0, 1, 0]), -25);
  assert.equal(turnOf(null, [0, 0, 1]), 0);
});

/** A page with a screen that can turn and a phone that can be tilted. */
function fakeWindow() {
  const on = {};
  const screenOn = {};
  const win = {
    addEventListener: (t, f) => { (on[t] ||= []).push(f); },
    screen: { orientation: { angle: 0, addEventListener: (t, f) => { (screenOn[t] ||= []).push(f); } } },
    fire: (t, e) => (on[t] || []).forEach((f) => f(e)),
    turnScreen: (angle) => { win.screen.orientation.angle = angle; (screenOn.change || []).forEach((f) => f()); },
  };
  return win;
}

test('the first reading counts as level, and recenter takes a new one', () => {
  const win = fakeWindow();
  const m = createMotion({ win, smooth: 1 });
  assert.equal(m.on, false);
  assert.deepEqual(m.read(), { x: 0, y: 0, turn: 0 });
  win.fire('deviceorientation', { beta: 50, gamma: 0 });
  assert.equal(m.on, true);
  assert.deepEqual(m.read(), { x: 0, y: 0, turn: 0 });
  // upright phone, right edge down 25 degrees: steer right
  win.fire('deviceorientation', { beta: 50, gamma: 25 });
  assert.ok(m.read().x > 0.5, JSON.stringify(m.read()));
  m.recenter();
  assert.equal(m.read().x, 0);
  // a null reading (no sensor) changes nothing
  win.fire('deviceorientation', { beta: null, gamma: null });
  assert.equal(m.read().x, 0);
});

test('turning the screen to landscape takes a new level', () => {
  const win = fakeWindow();
  const m = createMotion({ win, smooth: 1 });
  win.fire('deviceorientation', { beta: 10, gamma: -60 });
  win.turnScreen(90);
  win.fire('deviceorientation', { beta: 10, gamma: -60 });
  assert.deepEqual(m.read(), { x: 0, y: 0, turn: 0 });
});

test('iPhones ask before sending readings; others need not', async () => {
  const win = fakeWindow();
  assert.equal(await createMotion({ win }).ask(), true);
  win.DeviceOrientationEvent = { requestPermission: async () => 'denied' };
  assert.equal(await createMotion({ win }).ask(), false);
});
