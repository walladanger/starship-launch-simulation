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
  // low over the water for the landing
  [690, { az: 52, el: 3, dist: 420, fov: 34, follow: 'ship' }],
  [704, { az: 66, el: 6, dist: 260, look: 24, fov: 34, follow: 'ship' }],
  [730, { az: 96, el: 8, dist: 210, look: 24, fov: 34, follow: 'ship' }],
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
  const { booster, ship, plasma, boiloff, earth, tower, olm, dome, water, applyCam, view, dirtyFn, shakeFn, fx, setFly, flyHeight, placeCam } = ctx;

  const S = { playing: false, t: T_START, dur: T_END, free: !!ctx.free, ended: false, rate: 1, fly: false, view: 'film' };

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
    // camera: AUTO follows the film, ORBIT circles the vehicle, FLY goes anywhere
    const camCss = 'position:absolute;top:18px;font-size:12px;font-weight:600;pointer-events:auto;cursor:pointer;user-select:none;';
    hud.cams = [['fly', 'FLY', 18], ['orbit', 'ORBIT', 86], ['auto', 'AUTO', 172]].map(([mode, label, right]) => {
      const c = chip(`${camCss}right:${right}px`);
      c.textContent = label;
      c.dataset.cam = mode;
      c.onclick = () => setCamera(mode);
      return c;
    });
    // which of the named cameras is on (number keys)
    hud.view = chip('position:absolute;top:56px;left:50%;transform:translateX(-50%);font-size:12px;font-weight:600;display:none');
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

  const RATES = [1, 2, 5, 10, 0.5, 0.25, 0.1];
  function cycleRate() {
    S.rate = RATES[(RATES.indexOf(S.rate) + 1) % RATES.length];
    showRate();
  }
  function showRate() {
    if (hud.rate) hud.rate.textContent = `${S.rate}× SPEED`;
  }
  function showCamera() {
    const mode = S.fly ? 'fly' : S.free ? 'orbit' : 'auto';
    if (hud.view) {
      const named = mode === 'auto' && S.view !== 'film';
      hud.view.style.display = named ? 'block' : 'none';
      hud.view.textContent = VIEWS.find((v) => v.id === S.view).name.toUpperCase();
    }
    for (const c of hud.cams || []) c.style.background = c.dataset.cam === mode ? 'rgba(255,90,60,.85)' : 'rgba(8,10,14,.55)';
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
    if (hud.play) hud.play.textContent = S.playing ? '❚❚ PAUSE' : '▶ PLAY';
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
    hud.webcast.update(broadcastFrame(t));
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
  function apply(t) {
    S.t = t;
    const now = flightAt(t);
    const { clock, focus, booster: b, ship: s } = now;

    // chopsticks: open from the count, closing on the descending booster
    setTowerArms(tower, 0.3 * (1 - smooth(Math.min(Math.max((clock - (FLIGHT.catch - 4)) / 4, 0), 1))));
    // quick-disconnect arm lets go in the last seconds and is clear by liftoff
    setTowerQD(tower, smooth(Math.min(Math.max((t + 5) / 5, 0), 1)));
    setOLMRelease(olm, smooth(Math.min(Math.max((t + 0.8) / 0.8, 0), 1)));

    booster.position.set(b.east, b.alt, 0);
    booster.rotation.z = -b.pitch * D2R;
    ship.group.position.set(s.east, s.alt, 0);
    // the heat shield turns to face the way it is going once it is in orbit
    ship.group.rotation.order = 'ZYX';
    ship.group.rotation.set(0, smooth(Math.min(Math.max((t - FLIGHT.launchEnd - 4) / 14, 0), 1)) * (Math.PI / 2), -s.pitch * D2R);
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
      const pos = focus === 'ship' ? s : b;
      view.tx = pos.east;
      view.tz = 0;
      view.look = Math.max(pos.alt, 12);
      applyCam();
    } else if (S.view !== 'film' && !S.fly) {
      placeCam(VIEWS.find((v) => v.id === S.view).place(now, frame));
    } else {
      const c = camAt(t);
      Object.assign(view, c);
      applyCam();
    }

    // after the camera is placed, or it is overwritten; the fly camera stays steady
    if (shakeFn && !S.fly) shakeFn(clock, s.heat);

    updateSky();
    if (hud.root) updateHud(t);
    dirtyFn();
  }

  function updateSky() {
    const t = S.t;
    const now = flightAt(t);
    const focus = now[now.focus];
    // planet handoff: above ~15 km the flat world cross-fades to the Earth
    // sphere (1/10 scale — curvature reads dramatically at 100 km)
    if (earth) {
      // a flying camera sees the sky of its own height, not the vehicle's
      const own = flyHeight ? flyHeight() : null;
      const focusAlt = own ?? focus.alt;
      const f = Math.min(Math.max((focusAlt - 15000) / 20000, 0), 1);
      const fade = f * f * (3 - 2 * f);
      earth.setFade(fade, t);
      earth.setUnder(own == null ? focus.east : 0, own == null ? focus.down : 0);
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
    setFree,
    setCamera,
    updateSky,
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

