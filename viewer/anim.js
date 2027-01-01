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
import * as THREE from 'three';
import { ACTIVE, eventsFor } from './timeline.js';
import { createWebcast } from './webcast.js';
import { chaseCam, otherVehicle, pairedAt, pictureRects } from './director.js';
import { createIconBar } from './icons.js';
import { FLIGHT, BODY, SCALE, SOLO, landings, landing, setLanding, T_START, T_END, boosterAt, shipAt, steeringAt, flightAt, clockAt, showTimeOf, smooth, missions, flown, startFlying, stopFlying, canTakeOver } from './flight.js';
import { kick } from './flights/tomorrow.js';
import { VIEWS } from './cameras.js';
import { SHIP } from './ships/active.js';
import { SITE } from './flights/hop.js';
import { setTowerArms, setTowerCarriage, setTowerQD } from './tower.js';
import { armsAt, stackingAt, ARM_TRAVEL } from './arms.js';
import { setHop, setCatchBurn } from './fx/launchState.js';
import { setOLMRelease } from './olm.js';
import { createControls } from './pilot/controls.js';
import { sharedMotion } from './input/motion.js';
import { flashAt } from './ships/heliotrope.js';
import { createPanel } from './pilot/panel.js';
import { downKeys } from './pilot/lanes.js';
import { pilotCam, sideCam, mirrorOf } from './pilot/camera.js';

const D2R = Math.PI / 180;
const PAD_ALT = 18; // the booster stands this high on the launch mount

/* [show time, camera params; follow: 'booster' | 'ship' anchors tx/tz/look to
 * the vehicle; cut: true jumps there instead of moving] */
const CAMS = [
  // the arms carry the ship up past the booster
  [-52, { az: 118, el: 5, dist: 190, look: 30, fov: 40, tx: -10, tz: -8 }],
  [-34.1, { az: 128, el: 3, dist: 200, look: 98, fov: 40, tx: -10, tz: -8 }],
  // swing it over and set it down
  [-34, { az: 96, el: 7, dist: 140, look: 108, fov: 42, tx: -8, tz: -8, cut: true }],
  [-22.6, { az: 84, el: 4, dist: 125, look: 98, fov: 40, tx: -8, tz: -4 }],
  // let go and come down again, while the view settles for the launch
  [-22.5, { az: 160, el: 6, dist: 350, look: 46, fov: 34, tx: -12, tz: -6, cut: true }],
  [-12, { az: 150, el: 5, dist: 345, look: 44, fov: 34, tx: -12, tz: -6 }],
  // the deluge comes on: low and near, so the water stands against the sky
  [-8.7, { az: 146, el: 1.5, dist: 250, look: 30, fov: 34, tx: -4, tz: 0, cut: true }],
  // the engines light: closer still, on the fire leaving the mount
  [-3.5, { az: 142, el: 1.5, dist: 225, look: 34, fov: 32, tx: 0, tz: 0, cut: true }],
  [1.9, { az: 139, el: 2, dist: 260, look: 44, fov: 36, tx: 0, tz: 0 }],
  // then wide, further off than the smoke, which swallows anything within 400 m
  [2, { az: 128, el: 4, dist: 760, look: 105, fov: 30, tx: 0, tz: 0, cut: true }],
  [13, { az: 120, el: 4, dist: 900, look: 150, fov: 31, tx: 0, tz: 0 }],
  [22, { az: 114, el: 1, dist: 980, fov: 33, follow: 'booster' }],
  // then from below, the way a tracking camera sees it, so the sky is behind it
  [40, { az: 100, el: -4, dist: 700, fov: 34, follow: 'booster' }],
  [65, { az: 80, el: -7, dist: 540, fov: 34, follow: 'booster' }],
  [95, { az: 64, el: 3, dist: 600, fov: 35, follow: 'booster' }],
  [130, { az: 48, el: 6, dist: 500, fov: 34, follow: 'booster' }],
  [142, { az: 30, el: 5, dist: 430, fov: 33, follow: 'booster' }],
  [150, { az: 0, el: 8, dist: 470, fov: 36, follow: 'booster' }],
  [186.9, { az: -40, el: 14, dist: 400, fov: 36, follow: 'booster' }],
  // the ship on its way to orbit
  [187, { az: 150, el: 27, dist: 300, fov: 34, follow: 'ship', cut: true }],
  [260, { az: 100, el: 30, dist: 240, fov: 34, follow: 'ship' }],
  [339.9, { az: 40, el: 32, dist: 280, fov: 34, follow: 'ship' }],
  // the booster coming home
  [340, { az: 30, el: 16, dist: 330, fov: 35, follow: 'booster', cut: true }],
  [366, { az: 82, el: 12, dist: 340, fov: 34, follow: 'booster' }],
  [380, { az: 118, el: 6, dist: 330, fov: 34, follow: 'booster' }],
  // wide on the tower as it drops in; stay until the arms have closed. Aimed low,
  // so the flame and the smoke on the pad stay above the broadcast graphics
  [381.5, { az: 140, el: 5, dist: 950, look: 165, fov: 40, tx: -12, tz: -6, cut: true }],
  [389, { az: 142, el: 9, dist: 480, look: 48, fov: 34, tx: -12, tz: -6 }],
  [399.9, { az: 138, el: 11, dist: 360, look: 42, fov: 34, tx: -12, tz: -6 }],
  // the ship again: last of the climb, the coast, the way down
  [400, { az: 160, el: 31, dist: 300, fov: 34, follow: 'ship', cut: true }],
  [508, { az: 205, el: 33, dist: 240, fov: 34, follow: 'ship' }],
  [524, { az: 150, el: 38, dist: 300, fov: 38, follow: 'ship' }],
  [541, { az: 120, el: 36, dist: 260, fov: 36, follow: 'ship' }],
  [549, { az: 90, el: 26, dist: 250, fov: 34, follow: 'ship' }],
  [575, { az: 50, el: 20, dist: 220, fov: 34, follow: 'ship' }],
  [605, { az: 25, el: 21, dist: 230, fov: 34, follow: 'ship' }],
  [640, { az: 20, el: 10, dist: 330, fov: 34, follow: 'ship' }],
];

/* The barge ending. A long lens east of the barge looks straight past it at the
 * launch site, 17 km behind: the towers and factory make the skyline. It stands
 * a little to the north, so the ship does not hide the towers. */
const CAMS_BARGE = [
  ...CAMS,
  [676, { az: 40, el: 8, dist: 360, fov: 34, follow: 'ship' }],
  // one shot from the engines lighting to the deck, coming down with the ship
  [684, { az: 90.9, el: 1.1, dist: 1700, fov: 8, follow: 'ship', cut: true }],
  [694, { az: 90.9, el: 1.1, dist: 1700, fov: 7, follow: 'ship' }],
  [701.5, { az: 90.9, el: 0.6, dist: 1700, look: 27, fov: 4.7, tx: 17000, tz: 0 }],
  [711.9, { az: 90.8, el: 0.5, dist: 1700, look: 26, fov: 4.5, tx: 17000, tz: 0 }],
  // along the side, where the waves break on the plating
  [712, { az: 312, el: 4.5, dist: 78, look: 1.5, fov: 44, tx: 16994, tz: 24, cut: true }],
  [719, { az: 322, el: 3.2, dist: 60, look: 1.5, fov: 44, tx: 16998, tz: 25 }],
  // and back to the ship and barge under the skyline
  [719.1, { az: 90.75, el: 0.5, dist: 1700, look: 26, fov: 4.2, tx: 17000, tz: 0, cut: true }],
  [730, { az: 90.95, el: 0.6, dist: 1700, look: 28, fov: 5.2, tx: 17000, tz: 0 }],
];

/* The tower ending: Tower 1 stands at x -30, Tower 2 at x -376. */
const T2 = { tx: -363, tz: 11 };
const CAMS_TOWER = [
  // no booster catch on the way up in this ending: one long shot of the ship,
  // staying on its sunlit side
  ...CAMS.filter(([t]) => t < 339 || t >= 400).map(([t, c]) => (t === 400 ? [t, { ...c, cut: false }] : [t, c])),
  [646.9, { az: 24, el: 10, dist: 330, fov: 34, follow: 'ship' }],
  // the arms start up from the foot of the tower
  [647, { az: 62, el: -6, dist: 105, look: 22, fov: 46, tx: -366, tz: 4, cut: true }],
  [664.9, { az: 44, el: -10, dist: 120, look: 50, fov: 46, tx: -366, tz: 4 }],
  [665, { az: 128, el: 22, dist: 330, fov: 32, follow: 'ship', cut: true }],
  [672.9, { az: 112, el: 18, dist: 330, fov: 32, follow: 'ship' }],
  // level with them for the last tests, the other tower doing the same behind
  [673, { az: 246, el: 5, dist: 150, look: 78, fov: 40, tx: -366, tz: 4, cut: true }],
  [683.9, { az: 241, el: 7, dist: 135, look: 88, fov: 38, tx: -366, tz: 4 }],
  // the flip, from above, with the towers waiting below
  [684, { az: 110, el: 58, dist: 330, fov: 40, follow: 'ship', cut: true }],
  [692.4, { az: 78, el: 30, dist: 300, fov: 40, follow: 'ship' }],
  // both coming down to their towers
  [692.5, { az: 50, el: -2, dist: 900, look: 210, fov: 32, tx: -245, tz: 0, cut: true }],
  [699.4, { az: 52, el: 1, dist: 760, look: 115, fov: 31, tx: -245, tz: 0 }],
  // in between the arms
  [699.5, { az: 78, el: 4, dist: 200, look: 88, fov: 34, ...T2, cut: true }],
  [704.4, { az: 66, el: 1, dist: 170, look: 84, fov: 32, ...T2 }],
  // the engines, each steering for itself
  [704.5, { az: 66, el: -24, dist: 42, look: 64, fov: 44, ...T2, cut: true }],
  [708.4, { az: 50, el: -22, dist: 44, look: 60, fov: 46, ...T2 }],
  // both sets of arms close
  [708.5, { az: 54, el: 0.5, dist: 600, look: 74, fov: 28, tx: -235, tz: 5, cut: true }],
  [717.4, { az: 50, el: 1, dist: 570, look: 74, fov: 28, tx: -235, tz: 5 }],
  [717.5, { az: 96, el: 8, dist: 120, look: 92, fov: 40, ...T2, cut: true }],
  [727.4, { az: 72, el: 5, dist: 135, look: 90, fov: 40, ...T2 }],
  [727.5, { az: 52, el: 4, dist: 620, look: 76, fov: 30, tx: -235, tz: 5, cut: true }],
  [745, { az: 36, el: 7, dist: 840, look: 78, fov: 32, tx: -225, tz: 5 }],
];
const FILMS = { barge: CAMS_BARGE, tower: CAMS_TOWER };
const film = () => (SOLO ? SOLO.film : FILMS[landing]);
/** What a following camera looks at: the base, or the middle of a ship that tumbles. */
function spotOf(who, t, at = 0.44) {
  const v = who === 'ship' ? shipAt(t) : boosterAt(t);
  if (!SOLO) return v;
  const h = at * BODY.ship.height;
  return { east: v.east + h * Math.sin(v.pitch * D2R), alt: v.alt + h * Math.cos(v.pitch * D2R), z: v.z };
}

/** The camera list of an ending, for the tests. */
export const filmOf = (id) => FILMS[id];

/** Show times where the film really cuts to another shot, in the ending on show. */
export const cutsNow = () => film().filter(([, c]) => c.cut).map(([t]) => t);

const lerp = (a, b, u) => a + (b - a) * u;

/** The events on the arc. A booster that returns to a stand is not caught. */
const eventsNow = () => (SOLO ? SOLO.events : eventsFor(ACTIVE, landing).map((e) => (!BODY?.stand || e.label !== 'BOOSTER CATCH' ? e : { ...e, label: 'BOOSTER LANDING', stage: 'BOOSTER ON ITS STAND' })));

/** What a stage is called on screen. */
const nameOf = (who) => (SHIP.group === 'stack' ? { ship: 'Starship', booster: 'Super Heavy' }[who] : who === 'ship' ? SHIP.name : 'Booster');

/** How much taller a stage is than the ones the cameras were set up for. */
const tallness = (who) => (BODY ? Math.max(BODY[who].height / (who === 'ship' ? 52.1 : 72.3), 1) : 1);

/** Where the camera is while someone flies. */
function flownCam(t) {
  const s = flown.stateAt(t);
  const v = s.body === 'ship' ? shipAt(t) : boosterAt(t);
  const to = landingSpot(s);
  let c;
  if (SOLO && !to) { // on its own to orbit: closer by than the full stack
    const far = smooth(Math.min(Math.max(s.y / 4000, 0), 1));
    c = { az: 340, el: lerp(3, 14, smooth(Math.min(s.y / 80000, 1))), dist: lerp(240, 330, far), fov: 34, tx: v.east, tz: v.z, look: Math.max(s.y - 12, 26) };
  } else {
    c = pilotCam(s, landingSpot(s), v.east + (s.x - v.down));
  }
  // Full motion: turning the phone flat swings the camera round the ship
  const sw = swungBy();
  return sw ? { ...c, az: c.az + sw } : c;
}
/** The phone's tilt, where there is a window to read it in. */
const motion = typeof window !== 'undefined' ? sharedMotion() : null;
/** Degrees the phone has swung the flying camera; which side the camera is
 *  on, for the keys, is judged without it (the tilt allows for it itself). */
const swungBy = () => (flown && motion?.mode.swing ? motion.swing : 0);
const landingSpot = (s) => {
  const p = flown.plan(s);
  return p.goal === 'land' ? p.target : null;
};

/** Where the film's camera is at show-time t. A taller vehicle than the ones
 *  the film was made for is seen from as much further away. */
export function camAt(t) {
  if (flown && t >= flown.t0) return flownCam(t);
  const c = filmCam(t);
  if (SCALE > 1 && c.dist < 2500) {
    c.dist *= SCALE;
    if (t < 20) c.look *= SCALE;
  }
  return c;
}
function filmCam(t) {
  const CAMS = film();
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
      const v = spotOf(pa.follow, t, pa.at);
      out.tx = v.east;
      out.tz = pa.z ?? (v.z || 0);
      out.look = Math.max(v.alt, 12); // the hold must keep tracking its vehicle
    }
    return out;
  }
  const u = smooth(Math.min(Math.max((t - a[0]) / Math.max(b[0] - a[0], 1e-6), 0), 1));
  const out = {};
  for (const k of ['az', 'el', 'dist', 'look', 'fov']) out[k] = lerp(pa[k], pb[k], u);
  const follow = pb.follow || pa.follow;
  if (follow) {
    const v = spotOf(follow, t, lerp(pa.at ?? 0.44, pb.at ?? 0.44, u));
    // how firmly the view holds the vehicle: easing onto it from a fixed shot,
    // or letting go of it towards one, so the view never jumps
    const k = !pa.follow ? u : pb.follow ? 1 : 1 - u;
    const still = pa.follow ? pb : pa;
    out.tx = lerp(still.tx || 0, v.east, k);
    out.tz = lerp(still.tz || 0, pa.z ?? (v.z || 0), k); // z: looks past a ship that slides aside
    out.look = lerp(still.look || 0, Math.max(v.alt, 12), k); // aim at the vehicle itself
  } else {
    out.tx = lerp(pa.tx, pb.tx, u);
    out.tz = lerp(pa.tz, pb.tz, u);
  }
  return out;
}

/** Show time at which the booster is caught. */
const boosterCatch = () => (landing === 'tower' ? showTimeOf(FLIGHT.touchdown) : FLIGHT.catch);

/** Everything the broadcast graphics show at show-time t (see webcast.js). */
export function broadcastFrame(t) {
  const f = flightAt(t);
  if (SOLO) return soloFrame(t, f);
  const readout = (v, done) => ({
    kmh: v.kmh,
    altKm: Math.max(v.alt - (f.booster.mt < FLIGHT.catch ? PAD_ALT : 0), 0) / 1000,
    pitch: ((v.pitch + 180) % 360 + 360) % 360 - 180,
    engines: v.engines,
    throttle: v.thr,
    lox: v.tank,
    ch4: v.tank,
    done,
  });
  const booster = readout(f.booster, f.booster.done ?? f.booster.mt >= FLIGHT.catch);
  const ship = readout(f.ship, f.ship.done ?? f.clock >= FLIGHT.touchdown);
  if (!f.separated) Object.assign(ship, { kmh: booster.kmh, altKm: booster.altKm, pitch: booster.pitch });
  // how much faster than real time the clock is running
  const pace = (clockAt(t + 0.5) - clockAt(t - 0.5)) / Math.max(Math.min(t + 0.5, T_END) - Math.max(t - 0.5, T_START), 1e-6);
  return { clock: f.clock, focus: f.focus, separated: f.separated, pace: pace < 1.5 ? 1 : pace, booster, ship, note: flown ? 'YOU ARE FLYING · THE TIMELINE SHOWS THE FILM' : SHIP.group === 'paper' && pace < 1.5 ? 'NEVER BUILT · IMAGINED FLIGHT' : null, stage: flown?.stageAt(t) };
}

/** The same for a ship that flies alone. */
function soloFrame(t, { clock, ship: s }) {
  const pace = (clockAt(t + 0.5) - clockAt(t - 0.5)) / Math.max(Math.min(t + 0.5, T_END) - Math.max(t - 0.5, T_START), 1e-6);
  const ship = {
    kmh: s.kmh, altKm: Math.max(s.alt - (s.done ? SOLO.rest : SOLO.base), 0) / 1000, pitch: ((s.pitch + 180) % 360 + 360) % 360 - 180,
    engines: s.engines, throttle: s.thr, lox: s.tank, ch4: s.tank, done: s.done,
  };
  return { clock, focus: 'ship', separated: true, pace: pace < 1.5 ? 1 : pace, booster: ship, ship, note: flown ? 'YOU ARE FLYING · THE TIMELINE SHOWS THE FILM' : null, stage: flown?.stageAt(t) };
}

export function createLaunchAnim(ctx) {
  const { booster, ship, boiloff, earth, tower, tower2, olm, water, applyCam, view, dirtyFn, shakeFn, fx, setFly, flyHeight, flyVehicle, placeCam, sea, quality, fireball, ions, exotics } = ctx;

  const S = { playing: false, t: T_START, dur: T_END, free: !!ctx.free, ended: false, rate: 1, fly: false, layout: 'pip', pin: null, view: 'film', flying: false, help: true };

  /** The vehicle in the main picture: the nearest one while flying, the one the
   * viewer pinned, or the one with the action (FLIGHT.focus). */
  const named = () => VIEWS.find((v) => v.id === S.view);
  const directed = () => (S.fly && flyVehicle ? flyVehicle() : named().vehicle || flightAt(S.t).focus);
  const mainVehicle = () => (S.fly ? directed() : S.pin || directed());
  const at = (who, t = S.t) => (who === 'ship' ? shipAt(t) : boosterAt(t));
  const pairedNow = () => (SOLO || !flightAt(S.t).separated ? 0 : pairedAt(at('booster'), at('ship')));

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
    hud.webcast = createWebcast(root, eventsNow(), { solo: SOLO?.note, fuel: SOLO?.fuel, stages: SHIP.group === 'stack' ? null : BODY, names: { booster: nameOf('booster').toUpperCase(), ship: nameOf('ship').toUpperCase() } });
    hud.bar = document.createElement('div');
    hud.bar.style.cssText = 'position:absolute;bottom:0;left:0;height:3px;width:0;background:#ff5a3c';
    root.appendChild(hud.bar);
    hud.frames = ['main', 'second'].map((which) => {
      const f = document.createElement('div');
      f.dataset.picture = which;
      f.style.cssText = 'position:absolute;display:none;box-sizing:border-box';
      const name = document.createElement('div');
      name.style.cssText = 'position:absolute;left:0;top:0;padding:4px 10px;background:rgba(8,10,14,.6);font:600 12px WebcastDIN,"Segoe UI",sans-serif;letter-spacing:.14em';
      f.appendChild(name);
      root.appendChild(f);
      return { f, name };
    });
    // which of the named cameras is on (number keys)
    hud.view = chip('position:absolute;top:18px;left:18px;font-size:12px;font-weight:600;display:none');
    const inset = hud.frames[1].f;
    inset.title = 'Make this the main picture (X)';
    inset.onclick = swapPictures;

    const bar = createIconBar(root);
    hud.icons = bar;
    const b = (group, id, icon, label, key, onClick) => bar.add({ group, id, icon, label, key, onClick });
    hud.btn = {
      restart: b('play', 'restart', 'restart', 'Restart', '', () => doRestart()),
      back: b('play', 'back', 'back', 'Previous event', '[', () => skip(-1)),
      play: b('play', 'play', 'play', 'Play', 'P', () => (S.playing ? doPause() : doPlay())),
      next: b('play', 'next', 'next', 'Next event', ']', () => skip(1)),
      // faster through the climb, or slow motion, for looking closely at smoke, staging and the catch
      rate: b('play', 'rate', 'speed', 'Playback speed', 'T', () => cycleRate()),
    };
    // camera: how it moves, the named views, and the two pictures, in one see-through panel
    hud.camera = bar.addPanel({ id: 'camera', group: 'camera', icon: 'views', label: 'Camera', key: 'C', stay: true, sections: cameraSections });
    // what to watch, or fly yourself
    hud.mission = bar.addPanel({ id: 'mission', group: 'camera', icon: 'stick', label: 'Landing, or fly it yourself', sections: missionSections });
    // quality, effects (effects/panel.js puts itself here) and hiding the graphics
    hud.display = bar.addPanel({ id: 'display', group: 'screen', icon: 'quality', label: 'Display', sections: displaySections });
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
    hud.panel = createPanel(root, { stack: `${nameOf('ship')} and ${nameOf('booster')}`, booster: nameOf('booster'), ship: nameOf('ship') }, !!SOLO, !!BODY?.ship.ions);
    document.body.appendChild(root);
    hud.root = root;
    showCamera();
    showRate();
    showLayout();
    syncPlay();
  }

  const RATES = [1, 2, 5, 10, 0.5, 0.25, 0.1];
  function cycleRate() {
    S.rate = RATES[(RATES.indexOf(S.rate) + 1) % RATES.length];
    showRate();
  }
  function showRate() {
    if (!hud.btn) return;
    hud.btn.rate.set('speed', 'Playback speed', `${S.rate}×`);
    hud.btn.rate.setActive(S.rate !== 1);
  }
  function showCamera() {
    const mode = S.fly ? 'fly' : S.free ? 'orbit' : 'auto';
    if (hud.view) {
      hud.view.style.display = mode === 'auto' && S.view !== 'film' ? 'block' : 'none';
      hud.view.textContent = named().name.toUpperCase();
    }
    // lit while anything but the film is chosen, so it is clear the film is not driving
    if (hud.camera) {
      hud.camera.setActive(mode !== 'auto' || S.view !== 'film' || S.layout !== 'pip' || !!S.pin);
      hud.camera.refresh();
    }
  }

  /* -------------------------------------------------------------- panels */
  const VIEW_KEYS = VIEWS.map((_, i) => String((i + 1) % 10));
  function cameraSections() {
    const mode = S.fly ? 'fly' : S.free ? 'orbit' : 'auto';
    const film = mode === 'auto' && S.view === 'film';
    const canSwap = pairedNow() >= 0.5 && !(flown && S.flying);
    return [
      {
        title: 'How the camera moves',
        items: [
          { id: 'film', name: 'Film', key: '1', about: VIEWS[0].about, on: film, pick: () => setCamera('auto') },
          { id: 'orbit', name: 'Orbit the vehicle', about: 'Drag to circle it, scroll to come closer.', on: mode === 'orbit', pick: () => setCamera('orbit') },
          { id: 'fly', name: 'Fly anywhere', key: 'V', about: 'W A S D to move, the mouse to look.', on: mode === 'fly', pick: () => setCamera('fly') },
        ],
      },
      {
        title: 'Camera presets',
        items: VIEWS.slice(1).map((v, i) => ({
          id: v.id, name: v.name, key: VIEW_KEYS[i + 1], about: v.about, on: mode === 'auto' && S.view === v.id, pick: () => setView(v.id), booster: v.vehicle === 'booster',
        })).filter((v) => !(SOLO && v.booster)),
      },
      {
        title: 'Pictures',
        items: [
          { id: 'pip', name: 'Small second picture', key: 'L', about: 'The other vehicle in a corner once they part.', on: S.layout === 'pip', pick: () => setLayout('pip') },
          { id: 'split', name: 'Side by side', key: 'L', about: 'Booster and ship share the screen.', on: S.layout === 'split', pick: () => setLayout('split') },
          { id: 'swap', name: 'Swap ship and booster', key: 'X', about: canSwap ? 'Put the other vehicle in the main picture.' : 'Once the two have separated.', on: !!S.pin, disabled: !canSwap, pick: () => swapPictures() },
        ],
      },
    ];
  }

  function missionSections() {
    const goals = Object.fromEntries(missions().map((m) => [m.id, m.goal]));
    const ABOUT = {
      barge: BODY?.stand ? 'The booster lands on its stand, then the ship lands at sea.' : 'The booster is caught, then the ship lands at sea.',
      tower: 'Two towers catch both at the same moment.', real: 'The whole flight, from start to finish.', safe: 'The ending they hoped for.',
    };
    const EXTRA = { stop: 'Hand the rocket back to the film.', now: 'Fly on from this moment of the film.' };
    return [
      {
        title: 'Watch the landing',
        items: landings().map((l) => ({ id: l.id, name: l.name, about: l.about || ABOUT[l.id], on: !flown && l.id === landing, pick: () => chooseLanding(l.id) })),
      },
      {
        title: 'Fly it yourself',
        items: pilotItems().map((m) => ({ id: m.id, name: m.name, key: m.id === 'now' ? 'Y' : '', about: EXTRA[m.id] || goals[m.id], on: false, pick: () => pickMission(m.id) })),
      },
    ];
  }

  function displaySections() {
    const out = [];
    if (quality) {
      out.push({
        title: 'Picture quality',
        items: quality.levels.map((l) => {
          const [name, ...about] = l.name.split(': ');
          return { id: l.id, name, key: l.id === quality.current() ? 'F4 next' : '', about: about.join(': ').replace(/^./, (c) => c.toUpperCase()), on: l.id === quality.current(), pick: () => quality.pick(l.id) };
        }),
      });
    }
    out.push({
      title: 'Screen',
      items: [{ id: 'hide', name: 'Hide graphics', key: 'H', about: 'Only the picture. H brings everything back.', pick: () => api.showGraphics(false) }],
    });
    return out;
  }

  /* ------------------------------------------------------------- pictures */
  function showLayout() {
    showCamera(); // the camera panel holds the pictures too
  }
  /** 'pip' | 'split'; with no argument, the other one. */
  function setLayout(layout = S.layout === 'pip' ? 'split' : 'pip') {
    S.layout = layout;
    showLayout();
    apply(S.t);
  }
  /** Put the other vehicle in the main picture and keep it there. Swapping back
   * to the one the film would show hands the choice back to the film. */
  function swapPictures() {
    if (pairedNow() < 0.5 || (flown && S.flying)) return;
    if (S.fly) {
      setCamera('auto'); // a free camera belongs to no vehicle, so leave it first
    }
    const next = otherVehicle(mainVehicle());
    if (named().vehicle) setView('film'); // a camera on one vehicle cannot show the other
    S.pin = next === directed() ? null : next;
    showLayout();
    apply(S.t);
  }

  /** What to draw right now; see views.js. */
  function pictures(W, H) {
    const paired = pairedNow();
    const main = mainVehicle();
    const from = sideView(); // someone is landing: show the same vehicle from the side
    const second = from ? main : paired > 0.01 ? otherVehicle(main) : null;
    const bare = !hud.root || hud.root.style.display === 'none';
    const rects = pictureRects(S.layout, second, W, H, hud.webcast.unit(), bare, !!flown);
    if (S.layout === 'pip' && second && paired < 1 && !from) {
      // slides in from its side of the screen as the vehicles part
      const away = rects.second.x < W / 2 ? -(rects.second.x + rects.second.w) : W - rects.second.x;
      rects.second.x += Math.round(away * (1 - paired));
    }
    const p = { ...rects, layout: S.layout, vehicle: second, view: null };
    if (from) p.view = from;
    else if (second) {
      // the film camera is free when the viewer pinned the other vehicle
      const film = S.layout === 'pip' && !S.fly && !S.free && S.view === 'film' && directed() === second;
      p.view = film ? camAt(S.t) : chaseCam(second, at(second), S.t, false, tallness(second));
    }
    drawFrames(p, main, !!from);
    return p;
  }

  /** The second camera of a landing, or null. */
  function sideView() {
    if (!flown || S.t < flown.t0 || S.fly) return null;
    const s = flown.stateAt(S.t);
    const spot = landingSpot(s);
    if (!spot || s.y - spot[1] > 900 || s.end?.kind === 'lost') return null;
    return sideCam(s, spot, (s.body === 'ship' ? shipAt(S.t) : boosterAt(S.t)).east + s.x - (s.body === 'ship' ? shipAt(S.t) : boosterAt(S.t)).down);
  }

  function drawFrames(p, main, side = false) {
    const put = ({ f, name }, r, who, on) => {
      f.style.display = on ? 'block' : 'none';
      if (!on) return;
      Object.assign(f.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
      const text = side && r === p.second ? 'FROM THE SIDE' : nameOf(who).toUpperCase();
      if (name.textContent !== text) name.textContent = text;
    };
    const split = p.layout === 'split';
    put(hud.frames[0], p.main, main, !!p.second && split);
    put(hud.frames[1], p.second, p.vehicle, !!p.second);
    const inset = hud.frames[1].f.style;
    inset.border = split ? '0' : '2px solid rgba(255,255,255,.75)';
    inset.boxShadow = split ? 'none' : '0 4px 24px rgba(0,0,0,.45)';
    inset.pointerEvents = 'auto';
    inset.cursor = 'pointer';
    // the panel says when swapping becomes possible
    const swappable = !!p.second;
    if (swappable !== hud.swappable) {
      hud.swappable = swappable;
      hud.camera.refresh();
    }
  }
  /** One of the named launch cameras; 'film' is the edited sequence. */
  function setView(id) {
    if (!VIEWS.some((v) => v.id === id)) return;
    S.view = id;
    S.free = false;
    if (S.fly && setFly) setFly(false);
    showCamera();
    apply(S.t);
  }

  /** Show the other ending. Once the approach has begun, go back to its start. */
  function chooseLanding(id) {
    if (flown) leaveFlight();
    if (id !== landing && !setLanding(id)) return;
    S.dur = T_END;
    landingSmoke();
    hud.webcast.setEvents(eventsNow());
    const back = SOLO ? (SOLO.turn ?? SOLO.top) - 8 : 640;
    seekTo(S.t > back ? back : S.t);
  }

  /** Point on a vehicle, in the scene. */
  function frame(who, p) {
    const o = who === 'ship' ? ship.group : booster;
    o.updateMatrix();
    const e = o.matrix.elements;
    return [0, 1, 2].map((i) => e[i] * p[0] + e[4 + i] * p[1] + e[8 + i] * p[2] + e[12 + i]);
  }

  function setCamera(mode) {
    if (mode === 'auto') S.view = 'film';
    S.free = mode === 'orbit' || (mode === 'fly' && S.free);
    if (mode !== 'orbit') S.pin = null; // the film decides again, or the nearest vehicle
    showLayout();
    if (setFly) setFly(mode === 'fly'); // reports back through api.flying()
    showCamera();
    if (hud.root && mode !== 'fly') apply(S.t);
  }

  function setFree(v) {
    S.free = v;
    if (v) S.view = 'film';
    showCamera();
  }

  function seekTo(t) {
    if (flown) t = Math.min(Math.max(t, flown.t0), flown.end);
    S.t = Math.min(Math.max(t, T_START), S.dur);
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
    updateHud(S.t); // opened before the film has run, the labels would lie on top of each other
  }

  function syncPlay() {
    if (hud.btn) hud.btn.play.set(S.playing ? 'pause' : 'play', S.playing ? 'Pause' : 'Play');
  }

  function doPlay() {
    showHud();
    if (flown) return resumeFlight();
    if (S.t >= S.dur) seekTo(T_START);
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
    if (flown) return again();
    S.pin = null;
    showLayout();
    seekTo(T_START);
    S.ended = false;
    S.playing = true;
    syncPlay();
    dirtyFn();
  }

  function scrubTo(clientX) {
    if (flown && S.flying) return;
    const f = Math.min(Math.max(clientX / window.innerWidth, 0), 1);
    doPause();
    seekTo(flown ? flown.t0 + f * (flown.end - flown.t0) : T_START + f * (S.dur - T_START));
  }

  /** Jump to the event after (or before) this moment. */
  function skip(dir) {
    if (flown) return dir < 0 ? (S.flying ? rewind() : seekTo(S.t - 10)) : S.flying ? null : seekTo(S.t + 10);
    const times = eventsNow().map((e) => e.time).filter((x) => x > clockAt(T_START));
    // land a little early, so the event is seen happening
    const next = dir > 0 ? times.find((x) => showTimeOf(x) - 3 > S.t + 0.5) : times.filter((x) => showTimeOf(x) - 3 < S.t - 2).pop();
    seekTo(next === undefined ? (dir > 0 ? S.dur : T_START) : showTimeOf(next) - 3);
  }

  function updateHud(t) {
    const f = broadcastFrame(t);
    hud.webcast.update({ ...f, focus: mainVehicle(), paired: f.separated });
    const [a, b] = flown ? [flown.t0, flown.end] : [T_START, S.dur];
    hud.bar.style.width = `${((t - a) / Math.max(b - a, 1e-6)) * 100}%`;
  }

  /* ------------------------------------------------------- state (pure fn) */
  const ramp = (a, b, t) => smooth(Math.min(Math.max((t - a) / (b - a), 0), 1));
  /** The ship's roll about its own axis. The heat shield turns to face the way
   * it is going once it is in orbit; for the towers, the flaps then line up with
   * the arms that will take hold under them. */
  const rollAt = (t) => (SOLO ? shipAt(t).roll || 0 : filmRoll(t));
  const filmRoll = (t) => ramp(FLIGHT.launchEnd + 4, FLIGHT.launchEnd + 18, t) * (Math.PI / 2)
    + (stackingAt(t)?.turn || 0)
    + (landing === 'tower' ? ramp(691, 702, t) * (FLIGHT.facing * D2R - Math.PI / 2) : 0);

  /** Arms of both towers. */
  function placeArms(t, b) {
    if (BODY?.stand || SOLO) { // swung well clear of a vehicle that has no use for them
      for (const tw of [tower, tower2]) { setTowerCarriage(tw, 0); setTowerArms(tw, 1.25); }
      return;
    }
    const k = stackingAt(t);
    if (k) {
      setTowerCarriage(tower, k.down);
      setTowerArms(tower, k.left, k.right);
      setTowerCarriage(tower2, 0);
      setTowerArms(tower2, 0.3);
      return;
    }
    if (flown && t >= flown.t0 && (b.flown || flown.home === 'arms')) {
      // open and waiting; they close once the vehicle is in between
      const s = flown.stateAt(t);
      const open = (who) => (s.body === who ? 0.4 * (1 - smooth(s.arm)) : 0.3);
      for (const tw of [tower, tower2]) setTowerCarriage(tw, 0);
      setTowerArms(tower, b.flown || !flightAt(t).separated ? open('booster') : 0.3 * (1 - ramp(FLIGHT.catch - 4, FLIGHT.catch, b.mt)));
      setTowerArms(tower2, open('ship'));
      return;
    }
    if (landing === 'tower') {
      const left = t - showTimeOf(FLIGHT.touchdown);
      // the second pair runs a moment behind, and swaps sides, so they are not twins
      const lag = 1.2 * (1 - ramp(-24, -18, left));
      for (const [tw, a, mirror] of [[tower2, armsAt(left), false], [tower, armsAt(left - lag), true]]) {
        setTowerCarriage(tw, ARM_TRAVEL * (1 - a.lift));
        setTowerArms(tw, mirror ? a.right : a.left, mirror ? a.left : a.right);
      }
      return;
    }
    for (const tw of [tower, tower2]) setTowerCarriage(tw, 0);
    setTowerArms(tower2, 0.3);
    // open from the count, closing on the descending booster
    setTowerArms(tower, 0.3 * (1 - ramp(FLIGHT.catch - 4, FLIGHT.catch, b.mt)));
  }

  /** Nose out of the launch plane as well, which only a pilot can do. */
  function point(o, v, roll) {
    o.quaternion.setFromAxisAngle(SOUTH, -v.pitch * D2R).multiply(tilt.setFromAxisAngle(EAST, v.side * D2R));
    if (roll) o.quaternion.multiply(tilt.setFromAxisAngle(UP, roll));
  }

  /* The flaps of the prototypes: folded back for the climb, spread for the fall,
   * and always correcting a little. */
  const flaps = SOLO ? [['FlapAftA', 1, 1], ['FlapAftB', -1, 1], ['FlapFwdA', 1, 0], ['FlapFwdB', -1, 0]].map(([n, side, aft]) => [ship.group.getObjectByName(n), side, aft]).filter(([o]) => o) : null;
  function flapAngle(s, t, aft) {
    const flat = s.flat ?? smooth(Math.min(Math.max((Math.abs(s.pitch) - 40) / 40, 0), 1));
    return (0.95 - 0.55 * flat) + flat * (0.16 * Math.sin(t * 1.7 + aft * 2.4) + 0.07 * Math.sin(t * 4.3 + aft));
  }
  /** When the smoke of the landing begins, and for a small ship, where. */
  function landingSmoke() {
    if (SOLO) setHop(SOLO.dust);
    else setCatchBurn(boosterCatch() - 11);
  }

  function placeShip(s, t) {
    ship.group.position.set(s.east, s.alt, s.z || 0);
    ship.group.rotation.order = 'ZYX';
    ship.group.rotation.set(0, rollAt(t), -s.pitch * D2R);
    if (s.side) point(ship.group, s, rollAt(t));
    if (s.lean) ship.group.quaternion.premultiply(tilt.setFromAxisAngle(EAST, s.lean * D2R));
    if (sea && !SOLO) sea.land(ship.group, s, t);
    ship.pose?.(s.fx ? { ...s, t } : { open: s.open, heat: s.heatOut, rings: s.rings, legsDown: s.legsDown });
    if (flaps && !s.flaps) for (const [pivot, side, aft] of flaps) pivot.rotation.y = side * flapAngle(s, t, aft);
    if (s.beam !== undefined) s.firstLight = flashAt(t, shipAt);
    ions?.update(t, s, shipAt);
    exotics?.update(t, s);
  }

  function apply(t) {
    S.t = t;
    const now = flightAt(t);
    const { booster: b, ship: s } = now;
    const main = mainVehicle();

    placeArms(t, b);
    // quick-disconnect arm lets go in the last seconds and is clear by liftoff
    setTowerQD(tower, BODY?.stand || SOLO ? 1 : stackingAt(t)?.qd ?? smooth(Math.min(Math.max((t + 5) / 5, 0), 1)));
    setOLMRelease(olm, smooth(Math.min(Math.max((t + 0.8) / 0.8, 0), 1)));

    booster.position.set(b.east, b.alt, b.z || 0);
    booster.rotation.set(0, 0, -b.pitch * D2R);
    if (b.side) point(booster, b, 0);
    booster.visible = !b.lost;
    ship.group.visible = !s.lost;
    ship.setFlaps(s.flaps);
    placeShip(s, t);
    if (boiloff && !fx) { // on screen the vapour is ray-marched (viewer/fx/mist.js)
      boiloff.setBoiloff(t < -8 ? 0 : t < -3 ? (t + 8) / 5 : t < 8 ? 1 - Math.max(0, (t - 4) / 6) : 0);
    }

    // flame, ground cloud, re-entry plasma, debris and engine steering all live in viewer/fx
    if (fx) {
      fx.update({
        t,
        booster: { alt: b.alt, thr: b.thr, lit: b.lit, hover: b.hover, gim: steeringAt('booster', t) },
        ship: { alt: s.alt, thr: s.thr, flame: s.flame, flash: s.fx?.pulse === undefined ? undefined : kick(t, s.fx.pulse).flash, lit: s.lit, heat: s.heat, shock: s.shock, beam: s.beam, firstLight: s.firstLight, wind: s.wind, hover: s.hover, gim: steeringAt('ship', t), trim: s.trim, yaw: rollAt(t), tint: s.tint || (s.green ? { rgb: [0.28, 1, 0.34], share: s.green } : null), lamp: !SOLO && (landing === 'tower' || !!s.flown) },
        altAt: (x) => boosterAt(x).alt,
        lowestAt: (x) => { const v = (SOLO ? shipAt : boosterAt)(x); return { alt: v.alt, thr: v.thr, lit: v.lit, x: v.east, z: v.z || 0 }; },
        flown,
      });
    }

    const hit = flown ? flown.burst : SOLO?.burst;
    const wreck = hit && t >= hit.t ? (s.lost ? s : b) : null;
    fireball?.update(wreck && { age: t - hit.t, size: hit.size, x: wreck.east, y: wreck.alt, z: wreck.z || 0 });

    if (S.free) {
      // free cam: the look target stays locked to the focused vehicle while
      // az/el/dist/fov stay under the user's orbit controls
      const pos = main === 'ship' ? s : b;
      view.tx = pos.east;
      view.tz = pos.z || 0;
      view.look = Math.max(pos.alt, 12);
      applyCam();
    } else if (S.view !== 'film' && !S.fly) {
      placeCam(named().place({ ...now, focus: main }, frame));
    } else {
      // side by side, both get a close camera; full screen, so does a pinned
      // vehicle that the film is not following
      const split = S.layout === 'split' && pairedNow() > 0.01;
      const film = main === directed() ? camAt(t) : null;
      const c = film && !split ? film : chaseCam(main, main === 'ship' ? s : b, t, !split, tallness(main));
      if (film && split) Object.assign(c, { az: film.az, el: film.el }); // same angle, closer
      Object.assign(view, c);
      applyCam();
    }

    // after the camera is placed, or it is overwritten; the fly camera stays steady
    // the main vehicle's own shaking: the catch does not rattle the ship's picture
    // (its own clock, as the ending may hold the booster back)
    if (SOLO) {
      const near = s.lost || S.fly ? 0 : s.thr * Math.max(1 - Math.abs(s.alt - SITE.top) / 60, 0);
      const bang = hit && t >= hit.t ? 1.6 * Math.exp(-(t - hit.t) * 1.4) : 0;
      if (shakeFn && !S.fly) shakeFn(100, 0.35 * near + bang);
    } else if (shakeFn && !S.fly && (flown ? t < 20 : main === 'booster' || b.mt > FLIGHT.catch + 2)) shakeFn(b.mt, main === 'ship' ? s.heat : 0);

    updateSky();
    if (hud.root) updateHud(t);
    updatePanel();
    dirtyFn();
  }

  /** Sky and ground for the main picture, or for `who` seen from close by.
   * Called once per picture, since the two can differ: blue sky round the
   * booster while the ship is in space. */
  function updateSky(who = null) {
    const t = S.t;
    const focus = at(who || mainVehicle());
    // planet handoff: above ~15 km the flat world cross-fades to the Earth
    // sphere (1/10 scale — curvature reads dramatically at 100 km)
    if (earth) {
      // a flying camera sees the sky of its own height, not the vehicle's
      const own = who || !flyHeight ? null : flyHeight();
      const focusAlt = own ?? focus.alt;
      const f = Math.min(Math.max((focusAlt - 15000) / 20000, 0), 1);
      const fade = f * f * (3 - 2 * f);
      earth.setFade(fade, t);
      // a camera that stands still, or flies by hand, stays over Starbase
      const over = own == null || (!S.fly && named().rides) ? focus : { east: 0, down: 0 };
      earth.setUnder(over.east, over.down);
      if (water) {
        water.visible = fade < 0.99;
        // with two pictures one may need it faded, so it stays blended for both
        // instead of switching shaders twice a frame
        const blended = fade > 0 || pairedNow() > 0;
        water.traverse((o) => {
          if (o.isMesh && o.material) {
            if (o.material.transparent !== blended) {
              o.material.transparent = blended;
              o.material.needsUpdate = true; // opaque shaders ignore opacity
            }
            o.material.opacity = 1 - fade;
          }
        });
      }
    }
  }

  /* ------------------------------------------------------ flying it yourself
   * The log of the flight (pilot/pilot.js) answers every question the film does,
   * so all this has to do is feed it the controls and show the instruments. */
  let mission = null; // the entry of MISSIONS, or { t } for a take-over
  let wish = {};
  let soon = -Infinity; // until when to say it is too early to separate // things to do once, at the next step
  let pressed = { pitch: 0, side: 0, throttle: 0 }; // by the person flying, as the vehicle feels it
  let went = -Infinity; // when they last pressed Space
  let burned = null; // when the landing flame first reached the pad
  const controls = createControls({
    active: () => !!flown && hud.root?.style.display !== 'none',
    onOnce: once,
    motion,
    onPad: ({ name, connected }) => ctx.toast?.(`${name} ${connected ? 'connected' : 'disconnected'}`,
      connected ? 'It flies once you take the controls: left stick steers, R2 / RT more power, L2 / LT less.' : 'The keyboard still flies.'),
  });

  function pilotItems() {
    const items = missions().map(({ id, name }) => ({ id, name }));
    if (flown) return [{ id: 'stop', name: 'Stop flying' }, ...items];
    return canTakeOver(S.t) ? [{ id: 'now', name: 'Take the controls now' }, ...items] : items;
  }
  function pickMission(id) {
    if (id === 'stop') leaveFlight();
    else if (id === 'now') takeControls();
    else startMission(id);
  }

  function startMission(id) {
    const m = missions().find((x) => x.id === id);
    if (!m) return;
    if (flown) leaveFlight();
    if (m.landing && landing !== m.landing) chooseLanding(m.landing);
    begin(m, m.t, m.id === 'catch' ? 'booster' : 'ship');
    // time to read the keys first
    S.playing = false;
    syncPlay();
    hud.panel.card(m.name, m.goal, [['Start', resumeFlight], ['Let the autopilot show me', () => { S.auto = true; resumeFlight(); }], ['Back to the film', leaveFlight]], true);
  }
  /** Fly on from this moment of the film. */
  function takeControls() {
    if (flown || !canTakeOver(S.t)) return;
    begin({ t: S.t, name: 'Your flight' }, S.t, directed());
    resumeFlight();
  }
  function begin(m, t, who) {
    showHud();
    if (S.fly) setCamera('auto');
    S.pin = null;
    S.free = false;
    S.view = 'film';
    mission = m;
    // the vehicle on screen is the one you get; before separation, the ship
    startFlying({ t, who, keep: 'ship', goal: m.aim });
    burned = null;
    S.flying = true;
    S.auto = false;
    S.ended = false;
    wish = {};
    controls.clear();
    motion?.recenter(); // level is however the phone is held now
    // the landing smoke starts when a landing does; the ship's comes from the film
    if (SOLO || who === 'booster' || t < 0) setCatchBurn(3000);
    else landingSmoke();
    hud.panel.show(true);
    showCamera();
    showLayout();
    apply(t);
  }
  function leaveFlight() {
    if (!flown) return;
    const t = Math.min(S.t, T_END);
    stopFlying();
    S.flying = false;
    S.auto = false;
    S.playing = false;
    hud.panel.show(false);
    hud.panel.card(null);
    landingSmoke();
    syncPlay();
    seekTo(t);
  }
  function resumeFlight() {
    hud.panel.card(null);
    if (!S.flying && S.t >= flown.end - 0.01) seekTo(flown.t0); // watching it once more
    S.playing = true;
    syncPlay();
    dirtyFn();
  }
  function again() {
    flown.restart();
    burned = null;
    if (SOLO || flown.now.body === 'booster' || flown.t0 < 0) setCatchBurn(3000);
    else landingSmoke();
    S.flying = true;
    S.t = flown.t0;
    apply(S.t);
    resumeFlight();
  }
  function rewind() {
    if (!S.flying && !flown.now.end) return;
    S.flying = true;
    S.t = flown.rewind(10);
    if (burned > S.t) { burned = null; setCatchBurn(3000); }
    S.playing = true;
    hud.panel.card(null);
    syncPlay();
    apply(S.t);
  }
  /** The buttons of the card on screen, and the one the controller is on. */
  function cardButtons() {
    const all = [...hud.panel.root.querySelectorAll('.card button')];
    return { all, at: all.indexOf(document.activeElement) };
  }
  function once(what) {
    // watching the film: Options / Menu takes the controls, the rest waits for a flight
    if (!flown) {
      if (what === 'pause') {
        takeControls();
        if (!flown) ctx.toast?.('Not at this moment', 'You can take over during the launch, and in the last minute before a landing.');
      }
      return;
    }
    if (what === 'prev' || what === 'next') {
      if (!hud.panel.carded) return; // flying: the D-pad steers
      const { all, at } = cardButtons();
      if (!all.length) return;
      const to = at < 0 ? 0 : (at + (what === 'next' ? 1 : -1) + all.length) % all.length;
      // a ring the browser may not draw by itself after a mouse click
      for (const b of all) b.style.outline = '';
      all[to].style.outline = '2px solid #fff';
      all[to].style.outlineOffset = '2px';
      all[to].focus();
      controls.rumble('tap');
      return;
    }
    if (what === 'action') {
      if (hud.panel.carded) {
        const { all, at } = cardButtons();
        return all[Math.max(at, 0)]?.click();
      }
      if (flown.now.body === 'stack' && flown.now.y < 25000) soon = S.t + 3;
      else if (flown.now.body === 'stack') wish.stage = true;
      else wish.engines = true;
    } else if (what === 'engines') wish.engines = true;
    else if (what === 'auto') S.auto = !S.auto;
    else if (what === 'help') S.help = !S.help;
    else if (what === 'crew') S.empty = flown.now.ions ? !S.empty : false;
    else if (what === 'guide') hud.panel.switchGuide();
    else if (what === 'rewind') rewind();
    else if (what === 'again') hud.panel.carded ? hud.panel.root.querySelector('.card button')?.click() : again();
    else if (what === 'pause') S.playing ? doPause() : doPlay();
    else if (what === 'leave') leaveFlight();
    updatePanel();
    dirtyFn();
  }

  /** Shake the controller at the moments a pilot would feel. */
  function feel(a, b) {
    if (a === b) return;
    if (!a.end && b.end) return controls.rumble(b.end.kind === 'lost' ? 'crash' : b.end.kind === 'orbit' ? 'stage' : 'touchdown');
    if (a.held && !b.held) return controls.rumble('liftoff');
    if (a.held && !a.lit && b.lit) return controls.rumble('ignite');
    if (a.body === 'stack' && b.body !== 'stack') return controls.rumble('stage');
    if (!a.held && !a.lit && b.lit) return controls.rumble('engines');
  }

  function tickFlight(dt) {
    const c = controls.read(); // a gamepad button may have ended the flight
    if (!flown || !S.playing) return;
    const t = S.t + dt;
    if (!S.flying) { // watching the log
      apply(Math.min(t, flown.end));
      if (t >= flown.end) { doPause(); showEnd(); }
      return;
    }
    if (S.auto && (c.pitch || c.side || c.slide || c.throttle || wish.stage || wish.engines)) S.auto = false; // hands on: yours again
    const m = mirrorOf(view.az - swungBy());
    pressed = { ...c, pitch: c.pitch * m, side: -c.side * m };
    if (wish.stage || wish.engines) went = S.t;
    // the autopilot always flies with landing help
    const before = flown.now;
    flown.advance(t, { ...pressed, slide: c.slide && [c.slide[0] * m, -c.slide[1] * m], ...wish, auto: S.auto, help: S.auto || S.help, empty: S.empty });
    wish = {};
    const s = flown.now;
    feel(before, s);
    const [px, pz, reach] = SOLO ? [SITE.pad, SITE.z, 95] : [0, 0, 330];
    if (burned === null && (SOLO ? s.vy < 0 : s.body === 'booster') && s.lit && s.y < reach && Math.hypot(s.x - px, s.z - pz) < 250) setCatchBurn((burned = s.t));
    apply(Math.min(t, flown.end));
    if (s.end && s.t - s.end.t > (s.end.kind === 'lost' ? 4 : 6)) {
      S.flying = false;
      doPause();
      showEnd();
    }
  }
  function showEnd() {
    const e = flown.now.end;
    if (!e) return;
    const good = { landed: 'Touchdown', caught: 'Caught', orbit: 'You are in orbit' }[e.kind];
    const secs = Math.round(e.t - Math.max(flown.t0, 0));
    const took = `${Math.floor(secs / 60)} min ${secs % 60} s`;
    const text = e.kind === 'orbit' ? `It took ${took}, with ${Math.round(flown.now.shipTank * 100)}% of the ship's propellant left. The real flight reached orbit speed after 8 min 9 s.`
      : good ? `${e.off.toFixed(1)} m from the middle, coming down at ${e.fall.toFixed(1)} m/s.` : `At ${e.kmh} km/h. ${controls.label('rewind')} takes you back 10 seconds to try that part again.`;
    const retry = good ? [] : [['Go back 10 seconds', rewind]];
    hud.panel.card(good || e.text, text, [...retry, ['Start again', again], ['Watch it', () => { seekTo(flown.t0); resumeFlight(); }], ['Back to the film', leaveFlight]]);
  }

  let pilotShown = 0;
  function updatePanel() {
    if (!flown) return;
    const panel = hud.panel;
    if (!S.flying) { panel.say('Watching your flight'); panel.lanes(false); return; }
    if (S.playing && Math.abs(S.t - pilotShown) < 0.05) return; // 20 times a second is plenty
    pilotShown = S.t;
    const r = flown.reading();
    r.deck = flown.home === 'barge';
    const { s, g } = r;
    const m = mirrorOf(view.az - swungBy());
    const mine = S.auto ? { ...s.press, go: s.press?.went < 0.3 } : { ...pressed, go: S.t >= went && S.t - went < 0.3 };
    // with landing help: it follows the ring high up, and low down the keys slide the rocket
    r.steadied = (S.auto || S.help) && flown.steadies(s);
    r.slides = r.steadied && flown.highUp(s) < 0.9;
    panel.update(r, { auto: S.auto, help: S.auto || S.help, empty: S.empty, mirror: m, keys: { list: flown.coming(5, S.auto, S.auto || S.help), down: downKeys(mine, m), device: controls.device } });
    if (s.end) return panel.say(s.end.text, s.end.kind === 'lost');
    const tank = s.body === 'ship' ? s.shipTank : s.boosterTank;
    if (tank <= 0 && s.body !== 'stack') return panel.say('Out of propellant', true);
    if (S.t < soon && S.t >= soon - 3) return panel.say('Too low to let the ship go: wait until 25 km', true);
    if (r.load > 13000 && s.body === 'stack') return panel.say('Too much side load: ease off', true);
    if (g.act && !S.auto) return panel.say(`Press ${controls.label('action')} to let the ship go`, true);
    // named after what is in their hands: Space, ✕ or A
    const go = controls.label(s.body === 'stack' ? 'engines' : 'action');
    if (g.lit && !s.lit && !s.held && !S.auto) return panel.say(g.phase === 'back' ? `Press ${go}: engines on, burn back` : `Press ${go}: engines on`, true);
    if (g.lit === false && s.lit && !S.auto) return panel.say(`Press ${go}: engines off`, true);
    panel.say(g.say);
  }

  const tilt = new THREE.Quaternion();
  const EAST = new THREE.Vector3(1, 0, 0);
  const UP = new THREE.Vector3(0, 1, 0);
  const SOUTH = new THREE.Vector3(0, 0, 1);
  buildHud();
  landingSmoke();
  hud.root.style.display = 'none';
  setFree(S.free);
  // NOTE: no apply() here — the constructor runs before main.js creates the
  // camera; the first seek/tick applies state.

  const api = {
    play() {
      showHud();
      if (flown) return resumeFlight();
      S.playing = true;
      syncPlay();
      if (S.t >= S.dur) this.seek(T_START);
      dirtyFn();
    },
    pause() {
      S.playing = false;
      syncPlay();
      dirtyFn();
    },
    seek(t) {
      if (flown) return seekTo(t);
      S.t = Math.min(Math.max(t, T_START), S.dur);
      apply(S.t);
    },
    stop() {
      S.playing = false;
      hud.root.style.display = 'none';
      this.seek(T_START);
    },
    /** the film is over but the sea is not: keep the ship riding the deck */
    resettle: () => placeShip(shipAt(S.t), S.t),
    /** Flying it yourself: see viewer/pilot. */
    missions: missions().map(({ id, name }) => ({ id, name })),
    fly: startMission,
    takeControls,
    leaveFlight,
    autopilot: (on) => { S.auto = on; },
    get piloting() { return !!flown && S.flying; },
    get pilot() { return flown; },
    setFree,
    setCamera,
    updateSky,
    setLayout,
    swapPictures,
    pictures,
    get bar() {
      return hud.icons; // other tools add their button here (icons.js)
    },
    toggle: () => (S.playing ? doPause() : doPlay()),
    cycleRate,
    skip,
    views: VIEWS.filter((v) => !SOLO || v.vehicle !== 'booster').map(({ id, name, about }) => ({ id, name, about })),
    /** C: the camera panel, open or shut */
    cameraPanel() {
      if (!hud.camera) return;
      showHud();
      if (hud.camera.isOpen()) hud.camera.close();
      else hud.camera.open();
    },
    setView,
    get cuts() {
      return cutsNow();
    },
    get landings() { return landings(); },
    get landing() {
      return landing;
    },
    chooseLanding,
    /** main.js calls this whenever the fly camera starts or stops */
    flying(on) {
      S.fly = on;
      showCamera();
    },
    showGraphics(on) {
      if (on) showHud();
      else hud.root.style.display = 'none';
      dirtyFn();
    },
    graphicsShown: () => hud.root.style.display !== 'none',
    /** Keyboard and controller: input.device, input.label('action'),
     *  input.rumble('liftoff'), input.pads.rumbleOn. See pilot/controls.js. */
    input: controls,
    state: S,
  };

  if (ctx.autoplay) setTimeout(() => api.play(), 300); // after init creates the camera

  return {
    state: S,
    api,
    tick(dt) {
      if (!flown) controls.read(); // the controller's Options / Menu button takes over from the film
      if (!S.playing) {
        if (flown) controls.read(); // the gamepad's start button
        return;
      }
      if (flown) return tickFlight(dt * S.rate);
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

