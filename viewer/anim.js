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
import { ACTIVE, eventsFor } from './timeline.js';
import { createWebcast } from './webcast.js';
import { chaseCam, otherVehicle, pairedAt, pictureRects } from './director.js';
import { createIconBar } from './icons.js';
import { FLIGHT, T_START, T_END, boosterAt, shipAt, flightAt, clockAt, showTimeOf, smooth } from './flight.js';
import { VIEWS } from './cameras.js';
import { setTowerArms, setTowerQD } from './tower.js';
import { setOLMRelease } from './olm.js';

const D2R = Math.PI / 180;
const PAD_ALT = 18; // the booster stands this high on the launch mount

/* [show time, camera params; follow: 'booster' | 'ship' anchors tx/tz/look to
 * the vehicle; cut: true jumps there instead of moving] */
const CAMS = [
  [-12, { az: 150, el: 5, dist: 280, look: 55, fov: 34, tx: -12, tz: -6 }],
  [-4, { az: 142, el: 5, dist: 250, look: 62, fov: 34, tx: -12, tz: -6 }],
  // back off faster than the smoke, which swallows anything within 400 m
  [2, { az: 128, el: 4, dist: 760, look: 105, fov: 30, tx: 0, tz: 0 }],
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
  // wide on the tower as it drops in; stay until the arms have closed
  [381.5, { az: 140, el: 3, dist: 950, look: 260, fov: 40, tx: -12, tz: -6, cut: true }],
  [389, { az: 142, el: 6, dist: 460, look: 100, fov: 34, tx: -12, tz: -6 }],
  [399.9, { az: 138, el: 9, dist: 300, look: 75, fov: 34, tx: -12, tz: -6 }],
  // the ship again: last of the climb, the coast, the way down
  [400, { az: 160, el: 31, dist: 300, fov: 34, follow: 'ship', cut: true }],
  [508, { az: 205, el: 33, dist: 240, fov: 34, follow: 'ship' }],
  [524, { az: 150, el: 38, dist: 300, fov: 38, follow: 'ship' }],
  [541, { az: 120, el: 36, dist: 260, fov: 36, follow: 'ship' }],
  [549, { az: 90, el: 26, dist: 250, fov: 34, follow: 'ship' }],
  [575, { az: 50, el: 20, dist: 220, fov: 34, follow: 'ship' }],
  [605, { az: 25, el: 21, dist: 230, fov: 34, follow: 'ship' }],
  [640, { az: 20, el: 10, dist: 330, fov: 34, follow: 'ship' }],
  [676, { az: 40, el: 8, dist: 360, fov: 34, follow: 'ship' }],
  // in from high up, with the barge coming into frame below
  [688, { az: 318, el: 13, dist: 520, fov: 36, follow: 'ship' }],
  [697, { az: 326, el: 9, dist: 330, look: 40, fov: 36, tx: 17000, tz: 0 }],
  // low over the water: the ship drops onto the deck
  [697.1, { az: 334, el: 2.2, dist: 190, look: 27, fov: 42, tx: 17000, tz: 0, cut: true }],
  [707.9, { az: 340, el: 2.6, dist: 172, look: 24, fov: 40, tx: 17000, tz: 0 }],
  // along the side, where the waves break on the plating
  [708, { az: 312, el: 4.5, dist: 78, look: 1.5, fov: 44, tx: 16994, tz: 24, cut: true }],
  [718, { az: 322, el: 3.2, dist: 60, look: 1.5, fov: 44, tx: 16998, tz: 25 }],
  // and out, slowly, to the whole barge riding the swell
  [718.1, { az: 330, el: 5, dist: 165, look: 20, fov: 40, tx: 17000, tz: 0, cut: true }],
  [730, { az: 300, el: 9, dist: 250, look: 22, fov: 38, tx: 17000, tz: 0 }],
];

/** Show times where the film really cuts to another shot. */
export const CUTS = CAMS.filter(([, c]) => c.cut).map(([t]) => t);

const lerp = (a, b, u) => a + (b - a) * u;

/** Everything the broadcast graphics show at show-time t (see webcast.js). */
export function broadcastFrame(t) {
  const f = flightAt(t);
  const readout = (v, done) => ({
    kmh: v.kmh,
    altKm: Math.max(v.alt - (f.clock < FLIGHT.catch ? PAD_ALT : 0), 0) / 1000,
    pitch: ((v.pitch + 180) % 360 + 360) % 360 - 180,
    engines: v.engines,
    throttle: v.thr,
    lox: v.tank,
    ch4: v.tank,
    done,
  });
  const booster = readout(f.booster, f.clock >= FLIGHT.catch);
  const ship = readout(f.ship, f.clock >= FLIGHT.touchdown);
  if (!f.separated) Object.assign(ship, { kmh: booster.kmh, altKm: booster.altKm, pitch: booster.pitch });
  // how much faster than real time the clock is running
  const pace = (clockAt(t + 0.5) - clockAt(t - 0.5)) / Math.max(Math.min(t + 0.5, T_END) - Math.max(t - 0.5, T_START), 1e-6);
  return { clock: f.clock, focus: f.focus, separated: f.separated, pace: pace < 1.5 ? 1 : pace, booster, ship };
}

export function createLaunchAnim(ctx) {
  const { booster, ship, plasma, boiloff, earth, tower, olm, dome, water, applyCam, view, dirtyFn, shakeFn, fx, setFly, flyHeight, flyVehicle, placeCam, sea } = ctx;

  const S = { playing: false, t: T_START, dur: T_END, free: !!ctx.free, ended: false, rate: 1, fly: false, layout: 'pip', pin: null, view: 'film' };

  /** The vehicle in the main picture: the nearest one while flying, the one the
   * viewer pinned, or the one with the action (FLIGHT.focus). */
  const named = () => VIEWS.find((v) => v.id === S.view);
  const directed = () => (S.fly && flyVehicle ? flyVehicle() : named().vehicle || flightAt(S.t).focus);
  const mainVehicle = () => (S.fly ? directed() : S.pin || directed());
  const at = (who, t = S.t) => (who === 'ship' ? shipAt(t) : boosterAt(t));
  const pairedNow = () => (clockAt(S.t) < FLIGHT.separation ? 0 : pairedAt(at('booster'), at('ship')));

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
    hud.webcast = createWebcast(root, eventsFor(ACTIVE));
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
    hud.view = chip('position:absolute;top:18px;left:50%;transform:translateX(-50%);font-size:12px;font-weight:600;display:none');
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
      // camera: auto follows the film, orbit circles the vehicle, fly goes anywhere
      auto: b('camera', 'auto', 'auto', 'Film camera', '', () => setCamera('auto')),
      orbit: b('camera', 'orbit', 'orbit', 'Orbit the vehicle', '', () => setCamera('orbit')),
      fly: b('camera', 'fly', 'fly', 'Fly anywhere', 'V', () => setCamera('fly')),
      pip: b('pictures', 'pip', 'pip', 'Small second picture', 'L', () => setLayout('pip')),
      split: b('pictures', 'split', 'split', 'Side by side', 'L', () => setLayout('split')),
      swap: b('pictures', 'swap', 'swap', 'Swap ship and booster', 'X', () => swapPictures()),
      hide: b('screen', 'hide', 'hide', 'Hide graphics', 'H', () => api.showGraphics(false)),
    };
    bar.addMenu({ id: 'views', group: 'camera', icon: 'views', label: 'Camera views (1 to 0)', items: () => api.views, current: () => S.view, onPick: setView });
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
    if (hud.btn) for (const m of ['auto', 'orbit', 'fly']) hud.btn[m].setActive(m === mode && (m !== 'auto' || S.view === 'film'));
  }

  /* ------------------------------------------------------------- pictures */
  function showLayout() {
    if (!hud.btn) return;
    for (const l of ['pip', 'split']) hud.btn[l].setActive(l === S.layout);
    hud.btn.swap.setActive(!!S.pin);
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
    if (pairedNow() < 0.5) return;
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
    const second = paired > 0.01 ? otherVehicle(main) : null;
    const bare = !hud.root || hud.root.style.display === 'none';
    const rects = pictureRects(S.layout, second, W, H, hud.webcast.unit(), bare);
    if (S.layout === 'pip' && second && paired < 1) {
      // slides in from its side of the screen as the vehicles part
      const away = second === 'booster' ? -(rects.second.x + rects.second.w) : W - rects.second.x;
      rects.second.x += Math.round(away * (1 - paired));
    }
    const p = { ...rects, layout: S.layout, vehicle: second, view: null };
    if (second) {
      // the film camera is free when the viewer pinned the other vehicle
      const film = S.layout === 'pip' && !S.fly && !S.free && S.view === 'film' && directed() === second;
      p.view = film ? camAt(S.t) : chaseCam(second, at(second), S.t);
    }
    drawFrames(p, main);
    return p;
  }

  function drawFrames(p, main) {
    const put = ({ f, name }, r, who, on) => {
      f.style.display = on ? 'block' : 'none';
      if (!on) return;
      Object.assign(f.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
      const text = who === 'ship' ? 'STARSHIP' : 'SUPER HEAVY';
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
    hud.btn.swap.setEnabled(!!p.second);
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
  }

  function syncPlay() {
    if (hud.btn) hud.btn.play.set(S.playing ? 'pause' : 'play', S.playing ? 'Pause' : 'Play');
  }

  function doPlay() {
    showHud();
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
    S.pin = null;
    showLayout();
    seekTo(T_START);
    S.ended = false;
    S.playing = true;
    syncPlay();
    dirtyFn();
  }

  function scrubTo(clientX) {
    const f = Math.min(Math.max(clientX / window.innerWidth, 0), 1);
    doPause();
    seekTo(T_START + f * (S.dur - T_START));
  }

  /** Jump to the event after (or before) this moment. */
  function skip(dir) {
    const times = eventsFor(ACTIVE).map((e) => e.time).filter((x) => x > clockAt(T_START));
    // land a little early, so the event is seen happening
    const next = dir > 0 ? times.find((x) => showTimeOf(x) - 3 > S.t + 0.5) : times.filter((x) => showTimeOf(x) - 3 < S.t - 2).pop();
    seekTo(next === undefined ? (dir > 0 ? S.dur : T_START) : showTimeOf(next) - 3);
  }

  function updateHud(t) {
    const f = broadcastFrame(t);
    hud.webcast.update({ ...f, focus: mainVehicle(), paired: f.separated });
    hud.bar.style.width = `${((t - T_START) / (S.dur - T_START)) * 100}%`;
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
        const v = pa.follow === 'ship' ? shipAt(t) : boosterAt(t);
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
    if (follow) {
      const v = follow === 'ship' ? shipAt(t) : boosterAt(t);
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
  function placeShip(s, t) {
    ship.group.position.set(s.east, s.alt, 0);
    // the heat shield turns to face the way it is going once it is in orbit
    ship.group.rotation.order = 'ZYX';
    ship.group.rotation.set(0, smooth(Math.min(Math.max((t - FLIGHT.launchEnd - 4) / 14, 0), 1)) * (Math.PI / 2), -s.pitch * D2R);
    if (sea) sea.land(ship.group, s, t);
  }

  function apply(t) {
    S.t = t;
    const now = flightAt(t);
    const { clock, booster: b, ship: s } = now;
    const main = mainVehicle();

    // chopsticks: open from the count, closing on the descending booster
    setTowerArms(tower, 0.3 * (1 - smooth(Math.min(Math.max((clock - (FLIGHT.catch - 4)) / 4, 0), 1))));
    // quick-disconnect arm lets go in the last seconds and is clear by liftoff
    setTowerQD(tower, smooth(Math.min(Math.max((t + 5) / 5, 0), 1)));
    setOLMRelease(olm, smooth(Math.min(Math.max((t + 0.8) / 0.8, 0), 1)));

    booster.position.set(b.east, b.alt, 0);
    booster.rotation.z = -b.pitch * D2R;
    placeShip(s, t);
    if (boiloff) {
      boiloff.setBoiloff(t < -8 ? 0 : t < -3 ? (t + 8) / 5 : t < 8 ? 1 - Math.max(0, (t - 4) / 6) : 0);
    }
    plasma.setPlasma(s.heat, t);

    // flame, ground cloud, debris and engine steering all live in viewer/fx
    if (fx) {
      fx.update({
        t,
        booster: { alt: b.alt, thr: b.thr, lit: b.lit, pitchAt: (x) => boosterAt(x).pitch * D2R },
        ship: { alt: s.alt, thr: s.thr, lit: s.lit, pitchAt: (x) => shipAt(x).pitch * D2R },
        altAt: (x) => boosterAt(x).alt,
      });
    }

    if (S.free) {
      // free cam: the look target stays locked to the focused vehicle while
      // az/el/dist/fov stay under the user's orbit controls
      const pos = main === 'ship' ? s : b;
      view.tx = pos.east;
      view.tz = 0;
      view.look = Math.max(pos.alt, 12);
      applyCam();
    } else if (S.view !== 'film' && !S.fly) {
      placeCam(named().place({ ...now, focus: main }, frame));
    } else {
      // side by side, both get a close camera; full screen, so does a pinned
      // vehicle that the film is not following
      const split = S.layout === 'split' && pairedNow() > 0.01;
      const film = main === directed() ? camAt(t) : null;
      const c = film && !split ? film : chaseCam(main, main === 'ship' ? s : b, t, !split);
      if (film && split) Object.assign(c, { az: film.az, el: film.el }); // same angle, closer
      Object.assign(view, c);
      applyCam();
    }

    // after the camera is placed, or it is overwritten; the fly camera stays steady
    // the main vehicle's own shaking: the catch does not rattle the ship's picture
    if (shakeFn && !S.fly && (main === 'booster' || clock > FLIGHT.catch + 2)) shakeFn(clock, main === 'ship' ? s.heat : 0);

    updateSky();
    if (hud.root) updateHud(t);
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
      if (dome) {
        dome.material.uniforms.uOpacity.value = 1 - fade;
        dome.visible = fade < 0.999;
      }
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
      if (S.t >= S.dur) this.seek(T_START);
      dirtyFn();
    },
    pause() {
      S.playing = false;
      syncPlay();
      dirtyFn();
    },
    seek(t) {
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
    views: VIEWS.map(({ id, name }) => ({ id, name })),
    setView,
    cuts: CUTS,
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

