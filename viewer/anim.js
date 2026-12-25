/* Launch-cycle animation: deterministic, seekable flight sequence with a
 * webcast-style HUD.
 *
 * Everything is a pure function of show-time t (seek(t) fully re-derives the
 * scene state), so the CDP recorder can step frame-by-frame without drift.
 * Vehicle paths are authored waypoints (east downrange, altitude, pitch,
 * throttle, mission clock, speed) — compressed where the real mission coasts.
 *
 * Flame scaling follows the photo-measured curve: bright core ≈ 1.2× booster
 * at sea level, ≈ 1.8-3× with heavy expansion at altitude.
 */
import { eventsFor } from './timeline.js';
import { createWebcast } from './webcast.js';
import { boosterEngines as litRings } from './fx/launchState.js';
import { setTowerArms, setTowerQD } from './tower.js';
import { setOLMRelease } from './olm.js';

const D2R = Math.PI / 180;

/* [t, east(m), alt(m), pitchDeg(from vertical, toward +X east), throttle,
 *    missionT(s), speedKm/h] */
export const BOOSTER = [
  [-12, 0, 18, 0, 0, -12, 0],
  [-3, 0, 18, 0, 0.25, -3, 0],
  [0, 0, 18, 0, 1, 0, 40],
  [10, 2, 110, 0, 1, 10, 180],
  [25, 60, 1400, 18, 1, 34, 850],
  [45, 900, 11000, 42, 1, 72, 2300],
  [70, 5800, 34000, 62, 1, 120, 4900],
  [95, 13600, 56000, 72, 1, 159, 7600], // MECO
  [100, 15400, 60500, 74, 0, 167, 7650], // stage separation, engines off
  [104, 16300, 62500, 10, 0, 172, 7400], // flipping back toward the pad
  [107, 16800, 63200, -62, 1, 178, 7200], // boostback ignition
  [130, 15200, 68000, -68, 0, 231, 2400], // boostback cutoff
  [148, 11200, 71500, -38, 0, 300, 900], // apogee drift
  [166, 4200, 42000, -8, 0, 372, 3600], // descending engines-first
  [176, 900, 12000, 5, 1, 400, 4300], // landing burn
  [184, 18, 1200, 3, 1, 414, 900],
  [188, 0, 27, 0, 1, 420, 60], // catch — hot-stage ring into the arms
  [195, 0, 27, 0, 0, 420, 0],
];

// until separation the ship sits STACK metres up the booster's tilted axis
const STACK = 71;
const T_SEPARATION = 100;

export const SHIP = [
  ...BOOSTER.filter(([t]) => t < T_SEPARATION).map(([t, east, alt, pitch, , mt, kmh]) => [
    t, east + STACK * Math.sin(pitch * D2R), alt + STACK * Math.cos(pitch * D2R), pitch, 0, mt, kmh,
  ]),
  [98.6, 15020, 59449, 73.7, 0, 164.9, 7645], // hot staging: engines light while still attached
  // separation: starts exactly on the booster's nose, then pulls ahead of it
  ...BOOSTER.filter(([t]) => t === T_SEPARATION).map(([t, east, alt, pitch, , mt, kmh]) => [
    t, east + STACK * Math.sin(pitch * D2R), alt + STACK * Math.cos(pitch * D2R), pitch, 1, mt, kmh,
  ]),
  [104, 16640, 62665, 73, 1, 172, 7750],
  [107, 17900, 63900, 72, 1, 178, 7900],
  [112, 19400, 67000, 70, 1, 200, 8300],
  [130, 25000, 88000, 58, 1, 330, 26800], // SECO
  [131, 25400, 88800, 55, 0, 336, 26900],
  [150, 38000, 104000, 30, 0, 1500, 27400], // coast (compressed)
  [162, 56000, 86000, 92, 0, 2640, 27300], // entry interface, belly forward
  [172, 47000, 40000, 97, 0, 2820, 25500], // plasma peak
  [180, 30000, 9000, 88, 1, 3060, 1800], // landing burn
  [188, 18500, 300, 84, 1, 3720, 320],
  [190, 17150, 170, 14, 1, 3860, 190], // flipped upright for the last seconds
  [192.5, 17000, 0, 0, 0.6, 3900, 0], // splashdown
  [193.2, 17000, 0, 0, 0, 3901, 0],
  [195, 17000, 0, 0, 0, 3903, 0],
];

/* [t, phase label, hud focus vehicle] */
const PHASES = [
  [-12, 'T-MINUS · TERMINAL COUNT', 'booster'],
  [0, 'LIFTOFF', 'booster'],
  [42, 'MAX-Q', 'booster'],
  [93, 'MECO · BOOSTER CUTOFF', 'booster'],
  [99, 'STAGE SEPARATION', 'booster'],
  [104, 'BOOSTBACK BURN', 'booster'],
  [131, 'BOOSTER COAST · GRID FINS', 'booster'],
  [150, 'SHIP COAST', 'ship'],
  [160, 'SHIP RE-ENTRY', 'ship'],
  [168, 'BOOSTER LANDING BURN', 'booster'],
  [186, 'BOOSTER CATCH', 'booster'],
  [190, 'SHIP SPLASHDOWN', 'ship'],
  [194, 'MISSION COMPLETE', 'ship'],
];

/* [t, camera params; follow:'booster'|'ship' anchors tx/tz/look to the vehicle] */
const CAMS = [
  [-12, { az: 150, el: 5, dist: 280, look: 55, fov: 34, tx: -12, tz: -6 }],
  [-4, { az: 142, el: 5, dist: 250, look: 62, fov: 34, tx: -12, tz: -6 }],
  // back off faster than the smoke, which swallows anything within 400 m
  [2, { az: 128, el: 4, dist: 760, look: 105, fov: 30, tx: 0, tz: 0 }],
  [9, { az: 116, el: 8, dist: 980, look: 70, fov: 33, follow: 'booster' }],
  // then from below, the way a tracking camera sees it, so the sky is behind it
  [26, { az: 100, el: 6, dist: 620, fov: 34, follow: 'booster' }],
  [48, { az: 78, el: -7, dist: 520, fov: 34, follow: 'booster' }],
  [70, { az: 64, el: 3, dist: 620, fov: 35, follow: 'booster' }],
  [93, { az: 48, el: 6, dist: 480, fov: 34, follow: 'booster' }],
  [99, { az: 30, el: 5, dist: 420, fov: 33, follow: 'booster' }],
  [105, { az: -10, el: 9, dist: 460, fov: 36, follow: 'booster' }],
  [128, { az: -40, el: 14, dist: 400, fov: 36, follow: 'booster' }],
  [142, { az: 20, el: 20, dist: 300, fov: 36, follow: 'booster' }],
  // the ship coasts and re-enters, then back to the booster coming home
  [149, { az: 160, el: 14, dist: 300, fov: 34, follow: 'ship', cut: true }],
  [158, { az: 172, el: 3, dist: 230, fov: 34, follow: 'ship' }],
  [168, { az: 82, el: 12, dist: 380, fov: 34, follow: 'booster', cut: true }],
  [178, { az: 118, el: 6, dist: 330, fov: 34, follow: 'booster' }],
  // wide on the tower as the booster drops in; stay until the arms have closed
  [186.1, { az: 140, el: 3, dist: 950, look: 330, fov: 40, tx: -12, tz: -6, cut: true }],
  [188, { az: 142, el: 6, dist: 420, look: 95, fov: 34, tx: -12, tz: -6 }],
  [189.9, { az: 138, el: 9, dist: 300, look: 75, fov: 34, tx: -12, tz: -6 }],
  [190, { az: 76, el: 7, dist: 420, fov: 35, follow: 'ship', cut: true }],
  [193, { az: 86, el: 5, dist: 300, fov: 33, follow: 'ship' }],
];

const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);

/* Slope at waypoint i, column k: the Fritsch-Carlson weighted harmonic mean.
 * Zero at turning points, so the curve never overshoots. The ends run straight,
 * which keeps the countdown clock at one second per second. */
function slope(track, i, k) {
  if (i === 0 || i === track.length - 1) {
    const [p, q] = i === 0 ? [track[0], track[1]] : [track[i - 1], track[i]];
    return (q[k] - p[k]) / (q[0] - p[0]);
  }
  const [p, q, r] = [track[i - 1], track[i], track[i + 1]];
  const h0 = q[0] - p[0];
  const h1 = r[0] - q[0];
  const d0 = (q[k] - p[k]) / h0;
  const d1 = (r[k] - q[k]) / h1;
  if (d0 * d1 <= 0) return 0;
  const w0 = 2 * h1 + h0;
  const w1 = h1 + 2 * h0;
  return (w0 + w1) / (w0 / d0 + w1 / d1);
}

const THROTTLE = 4; // column; engines ease between settings instead of carrying momentum

/* Vehicles keep their speed through each waypoint (monotone cubic curve). */
function sample(track, t) {
  if (t <= track[0][0]) return track[0].slice(1); // drop the time column
  const last = track[track.length - 1];
  if (t >= last[0]) return last.slice(1);
  let i = 1;
  while (track[i][0] < t) i++;
  const a = track[i - 1];
  const b = track[i];
  const h = b[0] - a[0];
  const u = (t - a[0]) / h;
  const e = smooth(u);
  const out = [];
  for (let k = 1; k < a.length; k++) {
    let v = lerp(a[k], b[k], e);
    if (k !== THROTTLE) {
      v += h * u * (1 - u) * ((1 - u) * slope(track, i - 1, k) - u * slope(track, i, k));
    }
    out.push(v);
  }
  return out; // [east, alt, pitch, thr, mt, kmh]
}

export function vehicleAt(track, t) {
  const v = sample(track, t);
  return { east: v[0], alt: v[1], pitch: v[2], thr: v[3], mt: v[4], kmh: v[5] };
}

function phaseIndex(t) {
  let i = 0;
  while (i + 1 < PHASES.length && PHASES[i + 1][0] <= t) i++;
  return i;
}

/* ------------------------------------------------- broadcast telemetry */

const SEPARATION = 167; // mission time, s
const PAD_ALT = 18; // the booster stands this high on the launch mount

// The two tracks run on different mission clocks (the ship's coast is
// compressed), so a vehicle that is off camera is looked up by the time on the
// displayed clock, not by show-time.
function atMissionTime(track, mt) {
  let lo = track[0][0];
  let hi = track[track.length - 1][0];
  if (vehicleAt(track, hi).mt <= mt) return vehicleAt(track, hi);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (vehicleAt(track, mid).mt <= mt) lo = mid;
    else hi = mid;
  }
  return vehicleAt(track, lo);
}

// Tank levels over mission time. Estimates: no propellant figures are published.
const BOOSTER_TANKS = [[0, 1], [159, 0.1], [173, 0.1], [223, 0.035], [378, 0.035], [420, 0.005]];
const SHIP_TANKS = [[SEPARATION, 1], [330, 0.05], [2849, 0.05], [3900, 0.01]];

function tankLevel(curve, mt) {
  if (mt <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [t1, v1] = curve[i];
    const [t0, v0] = curve[i - 1];
    if (mt <= t1) return v0 + ((v1 - v0) * (mt - t0)) / (t1 - t0);
  }
  return curve[curve.length - 1][1];
}

const burning = (v) => v.thr > 0.04;

function boosterEngines(v) {
  if (v.mt < 159) { // staggered start, exactly as the flame shows it
    const [centre, middle, outer] = litRings(Math.min(v.mt, 0));
    return Math.round(3 * centre + 10 * middle + 20 * outer);
  }
  if (!burning(v)) return 0;
  if (v.mt < 172) return 3; // MECO leaves the centre three lit through hot-staging
  if (v.mt < 300) return 13; // boostback
  return v.mt < 408 ? 13 : 3; // landing burn, then the centre three for the catch
}

function shipEngines(v) {
  if (v.mt < SEPARATION || !burning(v)) return 0;
  return v.mt < 1000 ? 6 : 3; // landing burn uses the sea-level three
}

/** Everything the broadcast graphics show at show-time t (see webcast.js). */
export function broadcastFrame(t) {
  const pi = phaseIndex(t);
  const focus = PHASES[pi][2];
  const onCamera = vehicleAt(focus === 'ship' ? SHIP : BOOSTER, t);
  const clock = onCamera.mt;
  const b = focus === 'booster' ? onCamera : atMissionTime(BOOSTER, clock);
  const s = focus === 'ship' ? onCamera : atMissionTime(SHIP, clock);
  const separated = clock >= SEPARATION;

  const readout = (v, engines, tanks) => ({
    kmh: v.mt < 0 ? 0 : v.kmh * Math.min(v.mt / 2, 1), // stands still until liftoff
    altKm: Math.max(v.alt - PAD_ALT, 0) / 1000,
    pitch: v.pitch,
    engines,
    throttle: engines ? v.thr : 0,
    lox: tankLevel(tanks, clock),
    ch4: tankLevel(tanks, clock),
  });
  const booster = { ...readout(b, boosterEngines(b), BOOSTER_TANKS), done: clock > 420 };
  const ship = { ...readout(s, shipEngines(s), SHIP_TANKS), done: clock >= 3900 };
  if (!separated) Object.assign(ship, { kmh: booster.kmh, altKm: booster.altKm, pitch: booster.pitch });

  return {
    clock,
    focus,
    separated,
    // the film shows the ship's coast before it returns to the booster's landing
    earlier: focus === 'booster' && PHASES.slice(0, pi).some((p) => p[2] === 'ship'),
    booster,
    ship,
  };
}

export function createLaunchAnim(ctx) {
  const { booster, ship, plasma, boiloff, earth, tower, olm, dome, water, applyCam, view, dirtyFn, shakeFn, fx, setFly, flyHeight } = ctx;

  const S = { playing: false, t: -12, dur: 195, free: !!ctx.free, ended: false, rate: 1, fly: false };

  /* ------------------------------------------------------------------ HUD */
  const hud = {};
  function buildHud() {
    if (hud.root) return;
    const root = document.createElement('div');
    root.id = 'launchHud';
    root.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:40;display:none;font-family:Segoe UI,Arial,sans-serif;color:#fff';
    const chip = (css) => {
      const d = document.createElement('div');
      d.style.cssText = css + ';background:rgba(8,10,14,.55);padding:6px 14px;border-radius:4px;letter-spacing:.14em';
      root.appendChild(d);
      return d;
    };
    hud.webcast = createWebcast(root, eventsFor('film'));
    hud.bar = document.createElement('div');
    hud.bar.style.cssText = 'position:absolute;bottom:0;left:0;height:3px;width:0;background:#ff5a3c';
    root.appendChild(hud.bar);
    // camera: AUTO follows the film, ORBIT circles the vehicle, FLY goes anywhere
    const camCss = 'position:absolute;top:18px;font-size:12px;font-weight:600;pointer-events:auto;cursor:pointer;user-select:none;';
    hud.cams = [['fly', 'FLY', 18], ['orbit', 'ORBIT', 86], ['auto', 'AUTO', 172]].map(([mode, label, right]) => {
      const c = chip(`${camCss}right:${right}px`);
      c.textContent = label;
      c.dataset.cam = mode;
      c.onclick = () => setCamera(mode);
      return c;
    });
    // slow motion, for looking closely at smoke, staging and the catch
    hud.rate = chip(`${camCss}right:254px`);
    hud.rate.dataset.rate = '1';
    hud.rate.onclick = cycleRate;
    // playback cluster: play/pause + restart, under the camera chip
    hud.play = chip(
      'position:absolute;top:56px;right:146px;font-size:13px;font-weight:600;pointer-events:auto;cursor:pointer;user-select:none'
    );
    hud.play.onclick = () => (S.playing ? doPause() : doPlay());
    hud.restart = chip(
      'position:absolute;top:56px;right:18px;font-size:13px;font-weight:600;pointer-events:auto;cursor:pointer;user-select:none'
    );
    hud.restart.textContent = '↺ RESTART';
    hud.restart.onclick = doRestart;
    // end-of-mission overlay
    hud.replay = chip(
      'position:absolute;top:42%;left:50%;transform:translateX(-50%);font-size:24px;font-weight:700;pointer-events:auto;cursor:pointer;user-select:none;display:none;padding:12px 26px;border-radius:6px;border:1px solid rgba(255,90,60,.55);background:rgba(8,10,14,.78);letter-spacing:.18em'
    );
    hud.replay.onclick = doRestart;
    // click-to-scrub strip over the progress bar
    hud.scrub = document.createElement('div');
    hud.scrub.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:16px;pointer-events:auto;cursor:pointer';
    hud.scrub.addEventListener('pointerdown', (e) => scrubTo(e.clientX));
    root.appendChild(hud.scrub);
    document.body.appendChild(root);
    hud.root = root;
    showCamera();
    showRate();
  }

  const RATES = [1, 0.5, 0.25, 0.1];
  function cycleRate() {
    S.rate = RATES[(RATES.indexOf(S.rate) + 1) % RATES.length];
    showRate();
  }
  function showRate() {
    if (hud.rate) hud.rate.textContent = `${S.rate}× SPEED`;
  }
  function showCamera() {
    const mode = S.fly ? 'fly' : S.free ? 'orbit' : 'auto';
    for (const c of hud.cams || []) c.style.background = c.dataset.cam === mode ? 'rgba(255,90,60,.85)' : 'rgba(8,10,14,.55)';
  }
  function setCamera(mode) {
    S.free = mode === 'orbit' || (mode === 'fly' && S.free);
    if (setFly) setFly(mode === 'fly'); // reports back through api.flying()
    showCamera();
    if (hud.root && mode !== 'fly') apply(S.t);
  }

  function setFree(v) {
    S.free = v;
    showCamera();
  }

  function seekTo(t) {
    S.t = Math.min(Math.max(t, -12), S.dur);
    S.ended = S.t >= S.dur - 0.01;
    apply(S.t);
  }

  function showHud() {
    buildHud();
    hud.root.style.display = 'block';
    // the viewer's own controls sit where the graphics go; H brings the panel back
    for (const id of ['ui', 'views', 'hint']) {
      const n = document.getElementById(id);
      if (n) n.style.display = 'none';
    }
  }

  function syncPlay() {
    if (hud.play) hud.play.textContent = S.playing ? '❚❚ PAUSE' : '▶ PLAY';
  }

  function doPlay() {
    showHud();
    if (S.t >= S.dur) seekTo(-12);
    S.ended = false;
    S.playing = true;
    syncPlay();
    dirtyFn();
  }

  function doPause() {
    S.playing = false;
    syncPlay();
    dirtyFn();
  }

  function doRestart() {
    seekTo(-12);
    S.ended = false;
    S.playing = true;
    syncPlay();
    dirtyFn();
  }

  function scrubTo(clientX) {
    const f = Math.min(Math.max(clientX / window.innerWidth, 0), 1);
    doPause();
    seekTo(-12 + f * (S.dur + 12));
  }

  function updateHud(t) {
    hud.webcast.update(broadcastFrame(t));
    hud.bar.style.width = `${((t + 12) / (S.dur + 12)) * 100}%`;
  }

  /* ------------------------------------------------------------- sampling */
  function camAt(t) {
    let i = 1;
    while (i < CAMS.length - 1 && CAMS[i][0] <= t) i++;
    const a = CAMS[Math.max(0, i - 1)];
    const b = CAMS[i];
    const pa = a[1];
    const pb = b[1];
    // a cut key holds the previous params until its own timestamp, then the
    // camera jumps — that's how the film switches shots mid-flight
    if (pb.cut && t < b[0]) {
      const out = { ...pa };
      if (pa.follow) {
        const v = vehicleAt(pa.follow === 'ship' ? SHIP : BOOSTER, t);
        out.tx = v.east;
        out.tz = 0;
        out.look = Math.max(v.alt, 12); // the hold must keep tracking its vehicle
      }
      return out;
    }
    const u = smooth(Math.min(Math.max((t - a[0]) / Math.max(b[0] - a[0], 1e-6), 0), 1));
    const out = {};
    for (const k of ['az', 'el', 'dist', 'look', 'fov']) out[k] = lerp(pa[k], pb[k], u);
    const follow = pb.follow || pa.follow;
    const track = follow === 'ship' ? SHIP : BOOSTER;
    if (follow) {
      const v = vehicleAt(track, t);
      // ease from a fixed shot onto the vehicle, so the view never jumps
      const k = pa.follow || pb.cut ? 1 : u;
      out.tx = lerp(pa.tx || 0, v.east, k);
      out.tz = lerp(pa.tz || 0, 0, k);
      out.look = lerp(pa.look || 0, Math.max(v.alt, 12), k); // aim at the vehicle itself
    } else {
      out.tx = lerp(pa.tx, pb.tx, u);
      out.tz = lerp(pa.tz, pb.tz, u);
    }
    return out;
  }

  /* ------------------------------------------------------- state (pure fn) */
  function apply(t) {
    S.t = t;
    const b = vehicleAt(BOOSTER, t);
    const s = vehicleAt(SHIP, t);

    // chopsticks: open from the count, closing on the descending booster
    setTowerArms(tower, 0.3 * (1 - smooth(Math.min(Math.max((t - 185) / 3, 0), 1))));
    // quick-disconnect arm lets go in the last seconds and is clear by liftoff
    setTowerQD(tower, smooth(Math.min(Math.max((t + 5) / 5, 0), 1)));
    setOLMRelease(olm, smooth(Math.min(Math.max((t + 0.8) / 0.8, 0), 1)));

    booster.position.set(b.east, b.alt, 0);
    booster.rotation.z = -b.pitch * D2R;

    // before separation the SHIP track rides the booster's tilted axis; follow
    // it exactly there, since interpolation would drift between waypoints
    if (t < T_SEPARATION) {
      const pr = b.pitch * D2R;
      ship.group.position.set(b.east + STACK * Math.sin(pr), b.alt + STACK * Math.cos(pr), 0);
      ship.group.rotation.z = -pr;
    } else {
      ship.group.position.set(s.east, s.alt, 0);
      ship.group.rotation.z = -s.pitch * D2R;
    }
    // roll the heat shield to face down for re-entry, and back for the landing
    const roll = smooth(Math.min(Math.max((t - 151) / 7, 0), 1)) * (1 - smooth(Math.min(Math.max((t - 178) / 8, 0), 1)));
    ship.group.rotation.order = 'ZYX';
    ship.group.rotation.y = roll * Math.PI / 2;
    if (boiloff) {
      boiloff.setBoiloff(t < -8 ? 0 : t < -3 ? (t + 8) / 5 : t < 8 ? 1 - Math.max(0, (t - 4) / 6) : 0);
    }
    // plasma ramps in over entry interface and dies as the burn starts
    const pf = t < 158 ? 0 : t < 172 ? Math.min(1, (t - 158) / 6) : t < 180 ? 1 - (t - 172) / 10 : 0;
    plasma.setPlasma(Math.max(0, pf) * (s.thr > 0 ? 0.3 : 1), t);

    // flame, ground cloud, debris and engine steering all live in viewer/fx
    if (fx) {
      fx.update({
        t,
        booster: { alt: b.alt, thr: b.thr, pitchAt: (x) => vehicleAt(BOOSTER, x).pitch * D2R },
        ship: { alt: s.alt, thr: s.thr, pitchAt: (x) => vehicleAt(SHIP, x).pitch * D2R },
        altAt: (x) => vehicleAt(BOOSTER, x).alt,
      });
    }

    const pi = phaseIndex(t);

    if (S.free) {
      // free cam: the look target stays locked to the focused vehicle while
      // az/el/dist/fov stay under the user's orbit controls
      const pos = PHASES[pi][2] === 'ship' ? s : b;
      view.tx = pos.east;
      view.tz = 0;
      view.look = Math.max(pos.alt, 12);
      applyCam();
    } else {
      const c = camAt(t);
      Object.assign(view, c);
      applyCam();
    }

    // after the camera is placed, or it is overwritten; the fly camera stays steady
    if (shakeFn && !S.fly) shakeFn(t);

    updateSky();
    if (hud.root) updateHud(t);
    dirtyFn();
  }

  function updateSky() {
    const t = S.t;
    // planet handoff: above ~15 km the flat world cross-fades to the Earth
    // sphere (1/10 scale — curvature reads dramatically at 100 km)
    if (earth) {
      // a flying camera sees the sky of its own height, not the vehicle's
      const own = flyHeight ? flyHeight() : null;
      const focusAlt = own ?? Math.max(vehicleAt(BOOSTER, t).alt, vehicleAt(SHIP, t).alt);
      const f = Math.min(Math.max((focusAlt - 15000) / 20000, 0), 1);
      const fade = f * f * (3 - 2 * f);
      earth.setFade(fade, t);
      if (dome) {
        dome.material.uniforms.uOpacity.value = 1 - fade;
        dome.visible = fade < 0.999;
      }
      if (water) {
        water.visible = fade < 0.99;
        water.traverse((o) => {
          if (o.isMesh && o.material) {
            if (o.material.transparent !== fade > 0) {
              o.material.transparent = fade > 0;
              o.material.needsUpdate = true; // opaque shaders ignore opacity
            }
            o.material.opacity = 1 - fade;
          }
        });
      }
    }
  }

  buildHud();
  hud.root.style.display = 'none';
  setFree(S.free);
  // NOTE: no apply() here — the constructor runs before main.js creates the
  // camera; the first seek/tick applies state.

  const api = {
    play() {
      showHud();
      S.playing = true;
      syncPlay();
      if (S.t >= S.dur) this.seek(-12);
      dirtyFn();
    },
    pause() {
      S.playing = false;
      syncPlay();
      dirtyFn();
    },
    seek(t) {
      S.t = Math.min(Math.max(t, -12), S.dur);
      apply(S.t);
    },
    stop() {
      S.playing = false;
      hud.root.style.display = 'none';
      this.seek(-12);
    },
    setFree,
    setCamera,
    updateSky,
    toggle: () => (S.playing ? doPause() : doPlay()),
    cycleRate,
    /** main.js calls this whenever the fly camera starts or stops */
    flying(on) {
      S.fly = on;
      showCamera();
    },
    showGraphics(on) {
      hud.root.style.display = on ? 'block' : 'none';
    },
    graphicsShown: () => hud.root.style.display !== 'none',
    state: S,
  };

  if (ctx.autoplay) setTimeout(() => api.play(), 300); // after init creates the camera

  return {
    state: S,
    api,
    tick(dt) {
      if (!S.playing) return;
      const t = S.t + dt * S.rate;
      if (t >= S.dur) {
        apply(S.dur);
        S.playing = false;
        syncPlay();
        return;
      }
      apply(t);
    },
  };
}

