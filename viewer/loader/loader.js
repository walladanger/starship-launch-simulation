/* Intro and loading animation, shown whenever a page of the app is starting.
 *
 * The screen behind it stays the plain dark colour of the app; everything that
 * moves or has colour sits in one round window in the middle, sized by the
 * shorter side of the screen. So a phone turning round, a wide monitor or a
 * tall tablet all show the same picture, only re-centred.
 *
 * The viewer builds its whole world in one go before the first frame, and the
 * page cannot draw anything while it does. So the particle picture is drawn by
 * a worker on its own canvas (OffscreenCanvas), which keeps running while the
 * page is busy, and the ring around it is a CSS animation, which the browser
 * also moves on its own. Without workers the picture runs on the page and
 * pauses while the page is busy; the ring still turns.
 *
 * This file has no imports: viewer/build.mjs puts it at the very top of the
 * viewer page, before the 30 MB bundle, and writes it out as
 * starship-loader.js for the start menus of the desktop and Android apps.
 *
 *   StarshipLoader.viewer()   on the viewer page: cover it until frames flow
 *   StarshipLoader.menu()     on a start menu: intro on the app's first start,
 *                             otherwise a short fade from the page before
 *   StarshipLoader.leave(o)   before going to another page: show the loop,
 *                             resolves once it is on screen; o.scene names
 *                             the scene being opened
 *   StarshipLoader.show(o) / hide()
 *
 * Random numbers come from a fixed-seed generator, as everywhere in the viewer.
 */
(() => {
  if (typeof window === 'undefined' || window.StarshipLoader) return;

  const INTRO_MS = 3600; // the intro plays at least this long, unless tapped away
  const SKIP_AFTER_MS = 700;
  const MIN_LOOP_MS = 350; // a very quick load still shows the loop, not a flicker
  const FADE_MS = 420;
  const INTRO_KEY = 'starship.loader.intro';
  const HANDOFF_KEY = 'starship.loader.handoff';
  const LOOK_KEY = 'starship.loader.look';

  // The menu names the scenes; the viewer only has its page address.
  const SCENES = {
    launch: 'Launch', // on the barge, or a ship's own real flight
    tower: 'Double catch',
    safe: 'If it had landed',
    fly: 'Look around the launch',
    pilotLaunch: 'Fly the launch',
    pilotCatch: 'Fly the booster home',
    pilotBarge: 'Land on the barge',
    pilotArms: 'Land in the arms',
    pilotHop: 'Fly it yourself',
    pilotOrbit: 'Fly to orbit',
    pilotFlip: 'Flip and land',
    walk: 'Walk around Starbase',
    look: 'Look it over',
    menu: 'Start menu',
  };
  const PILOTS = { launch: 'pilotLaunch', catch: 'pilotCatch', barge: 'pilotBarge', arms: 'pilotArms', hop: 'pilotHop', orbit: 'pilotOrbit', flip: 'pilotFlip' };

  /** The scene a viewer page address opens (desktop/scenes.cjs, the Android menu). */
  function sceneOf(search) {
    const P = new URLSearchParams(search);
    if (P.get('walk') === '1') return 'walk';
    if (P.get('anim') !== '1') return 'look';
    if (PILOTS[P.get('pilot')]) return PILOTS[P.get('pilot')];
    if (P.get('fly') === '1') return 'fly';
    return ['tower', 'safe'].includes(P.get('landing')) ? P.get('landing') : 'launch';
  }

  /* ------------------------------------------------------------ picture
   * Runs in the worker, or on the page when there is no worker. It must not
   * use anything from outside this function: it is sent to the worker as text. */
  function picture(port) {
    const now = () => performance.now();
    const raf = typeof requestAnimationFrame === 'function'
      ? (f) => requestAnimationFrame(f)
      : (f) => setTimeout(() => f(now()), 16);
    let seed = 0x5eed2027;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    let canvas = null;
    let g = null;
    let S = 0; // canvas side in pixels
    let look = 'orbit';
    let intro = false;
    let calm = false; // the system asks for less motion
    let t0 = 0;
    let last = 0;
    let stopped = false;

    // particles: position and speed in units of the window's radius, y down
    const N = 1100;
    const px = new Float32Array(N), py = new Float32Array(N);
    const vx = new Float32Array(N), vy = new Float32Array(N);
    const age = new Float32Array(N), life = new Float32Array(N).fill(-1);
    let head = 0;
    let owed = 0; // particles due but not yet emitted
    const M = 120;
    const sx = new Float32Array(M), sy = new Float32Array(M), sz = new Float32Array(M);
    for (let i = 0; i < M; i++) {
      sx[i] = rnd() * 2 - 1;
      sy[i] = rnd() * 2 - 1;
      sz[i] = 0.25 + rnd() * 0.75;
    }

    // liftoff: the times of the intro, in seconds
    const IGNITE = 0.55, LIFT = 1.45, HOLD = 3.3;
    const PAD = 0.86; // engine line on the pad
    const FLY = 0.4; // engine line while flying
    const GROUND = 0.88;
    const L = 1.0; // stack length
    const W = 0.088; // stack width
    const smooth = (a, b, x) => {
      const k = Math.min(Math.max((x - a) / (b - a), 0), 1);
      return k * k * (3 - 2 * k);
    };

    let climb = 0; // how far the camera has risen since liftoff
    let rocketX = 0, rocketY = PAD, throttle = 0, speed = 0;

    function emit(n, x, y, spread, down, kind) {
      for (let k = 0; k < n; k++) {
        const i = head;
        head = (head + 1) % N;
        px[i] = x + (rnd() - 0.5) * spread;
        py[i] = y;
        vx[i] = (rnd() - 0.5) * 0.5;
        vy[i] = down * (0.85 + rnd() * 0.3);
        age[i] = 0;
        life[i] = kind * (0.75 + rnd() * 0.7);
      }
    }

    function stepLiftoff(t, dt) {
      throttle = intro ? smooth(IGNITE, IGNITE + 0.45, t) : 1;
      const rise = intro ? smooth(LIFT, HOLD, t) : 1;
      // on-screen height of the engines, and the camera's climbing speed
      rocketY = PAD + (FLY - PAD) * rise;
      speed = intro ? 1.7 * smooth(LIFT + 0.4, HOLD + 0.3, t) : 1.7;
      climb += speed * dt;
      rocketX = 0.007 * Math.sin(t * 1.3) + (throttle > 0 && rise < 0.05 ? (rnd() - 0.5) * 0.004 : 0);
      const ground = GROUND + climb * 0.9;

      owed += dt * (calm ? 220 : 520) * throttle;
      const n = Math.floor(owed);
      owed -= n;
      emit(n, rocketX, rocketY, W * 0.8, 2.3 + speed * 0.6, 1);

      const drag = Math.exp(-1.5 * dt);
      for (let i = 0; i < N; i++) {
        if (life[i] < 0) continue;
        age[i] += dt;
        if (age[i] > life[i]) { life[i] = -1; continue; }
        vx[i] = vx[i] * drag + (rnd() - 0.5) * (1.6 + age[i] * 3) * dt; // older smoke wanders more
        vy[i] = vy[i] * drag - 0.08 * dt; // warm gas lifts a little
        px[i] += vx[i] * dt;
        py[i] += (vy[i] + speed) * dt; // the camera climbs away from it
        if (py[i] > ground && vy[i] > 0) {
          // the plume hits the pad and rolls out to both sides
          py[i] = ground;
          const side = px[i] === rocketX ? (rnd() - 0.5) : px[i] - rocketX;
          vx[i] += Math.sign(side) * vy[i] * (0.55 + rnd() * 0.4);
          vy[i] = -vy[i] * (0.12 + rnd() * 0.2); // and billows up as it goes
          life[i] += 0.6;
        }
      }
      for (let i = 0; i < M; i++) {
        sy[i] += speed * 0.22 * sz[i] * dt;
        if (sy[i] > 1.1) { sy[i] -= 2.2; sx[i] = rnd() * 2 - 1; }
      }
      return ground;
    }

    // orbit: a ship rounds the planet, leaving a trail of glowing particles
    let orbitA = -2.2;
    function stepOrbit(t, dt) {
      const ramp = intro ? smooth(0.2, 1.6, t) : 1;
      orbitA += dt * (0.35 + 0.25 * ramp);
      const x = Math.cos(orbitA) * 0.62, y = Math.sin(orbitA) * 0.2 - 0.1;
      owed += dt * (calm ? 90 : 220) * ramp;
      const n = Math.floor(owed);
      owed -= n;
      for (let k = 0; k < n; k++) {
        const i = head;
        head = (head + 1) % N;
        px[i] = x + (rnd() - 0.5) * 0.02;
        py[i] = y + (rnd() - 0.5) * 0.02;
        vx[i] = (rnd() - 0.5) * 0.06;
        vy[i] = (rnd() - 0.5) * 0.06;
        age[i] = 0;
        life[i] = 1.2 + rnd() * 1.2;
      }
      for (let i = 0; i < N; i++) {
        if (life[i] < 0) continue;
        age[i] += dt;
        if (age[i] > life[i]) { life[i] = -1; continue; }
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
      }
      for (let i = 0; i < M; i++) {
        sx[i] -= 0.02 * sz[i] * dt;
        if (sx[i] < -1.1) { sx[i] += 2.2; sy[i] = rnd() * 2 - 1; }
      }
      return { x, y, front: Math.sin(orbitA) > 0, ramp };
    }

    const X = (u) => (u + 1) * S * 0.5;
    const R = (u) => u * S * 0.5;

    function drawStars(alpha, streak) {
      g.fillStyle = '#e9edf2';
      for (let i = 0; i < M; i++) {
        g.globalAlpha = alpha * (0.25 + 0.6 * sz[i]);
        const w = Math.max(1, R(0.006 * sz[i]));
        g.fillRect(X(sx[i]), X(sy[i]), w, w + R(streak * sz[i]));
      }
      g.globalAlpha = 1;
    }

    function drawPlume() {
      // smoke first, then the hot core added on top
      for (let pass = 0; pass < 2; pass++) {
        g.globalCompositeOperation = pass ? 'lighter' : 'source-over';
        for (let i = 0; i < N; i++) {
          if (life[i] < 0) continue;
          const a = age[i] / life[i];
          if (pass === 0 && a < 0.28) continue;
          if (pass === 1 && a >= 0.4) continue;
          let r, col, al;
          if (pass === 1) {
            r = 0.018 + a * 0.09;
            col = a < 0.12 ? '255,236,200' : '255,146,64';
            al = (a < 0.12 ? 0.5 : 0.3) * (1 - a / 0.4);
          } else {
            r = 0.035 + a * 0.15;
            col = a < 0.45 ? '176,150,132' : '132,136,146'; // lit from below near the flame
            al = 0.16 * (1 - a) * Math.min((a - 0.28) * 8, 1);
          }
          g.globalAlpha = al;
          g.fillStyle = `rgb(${col})`;
          g.beginPath();
          g.arc(X(px[i]), X(py[i]), R(r), 0, 6.2832);
          g.fill();
        }
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }

    function drawFlame(x, y) {
      if (throttle <= 0) return;
      // the steady flame under the engines; the particles give it its motion
      const len = (0.2 + 0.12 * Math.min(speed, 1)) * throttle * (0.94 + 0.06 * rnd());
      const cone = g.createLinearGradient(0, X(y), 0, X(y + len));
      cone.addColorStop(0, 'rgba(255,248,230,.95)');
      cone.addColorStop(0.35, 'rgba(255,190,110,.7)');
      cone.addColorStop(1, 'rgba(255,120,50,0)');
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(X(x - W * 0.42), X(y));
      g.quadraticCurveTo(X(x - W * 0.75), X(y + len * 0.45), X(x), X(y + len));
      g.quadraticCurveTo(X(x + W * 0.75), X(y + len * 0.45), X(x + W * 0.42), X(y));
      g.fill();
      g.globalCompositeOperation = 'source-over';
    }

    function drawStack(x, y) {
      // a plain two-stage steel rocket; y is the engine line
      const top = y - L, nose = 0.14, stage = y - 0.6;
      const body = g.createLinearGradient(X(x - W / 2), 0, X(x + W / 2), 0);
      body.addColorStop(0, '#4d545c');
      body.addColorStop(0.32, '#d9dee4');
      body.addColorStop(0.6, '#9aa3ac');
      body.addColorStop(1, '#3f454c');
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(X(x - W / 2), X(y));
      g.lineTo(X(x - W / 2), X(top + nose));
      g.quadraticCurveTo(X(x - W / 2), X(top), X(x), X(top));
      g.quadraticCurveTo(X(x + W / 2), X(top), X(x + W / 2), X(top + nose));
      g.lineTo(X(x + W / 2), X(y));
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(20,24,30,.55)';
      g.fillRect(X(x - W / 2), X(stage - 0.012), R(W), R(0.024)); // the ring between the stages
      g.fillStyle = '#3c4249';
      g.fillRect(X(x - W * 0.78), X(stage + 0.04), R(W * 0.28), R(0.03)); // grid fins
      g.fillRect(X(x + W * 0.5), X(stage + 0.04), R(W * 0.28), R(0.03));
      for (const [fy, fh] of [[top + 0.17, 0.07], [stage - 0.11, 0.09]]) { // flaps
        g.beginPath();
        g.moveTo(X(x - W / 2), X(fy));
        g.lineTo(X(x - W * 0.82), X(fy + fh * 0.3));
        g.lineTo(X(x - W * 0.82), X(fy + fh));
        g.lineTo(X(x - W / 2), X(fy + fh));
        g.moveTo(X(x + W / 2), X(fy));
        g.lineTo(X(x + W * 0.82), X(fy + fh * 0.3));
        g.lineTo(X(x + W * 0.82), X(fy + fh));
        g.lineTo(X(x + W / 2), X(fy + fh));
        g.fill();
      }
      if (throttle > 0) {
        g.globalCompositeOperation = 'lighter';
        const glow = g.createRadialGradient(X(x), X(y + 0.02), 0, X(x), X(y + 0.02), R(0.16 * throttle));
        glow.addColorStop(0, 'rgba(255,240,215,.95)');
        glow.addColorStop(0.35, 'rgba(255,150,70,.45)');
        glow.addColorStop(1, 'rgba(255,120,60,0)');
        g.fillStyle = glow;
        g.fillRect(X(x - 0.2), X(y - 0.15), R(0.4), R(0.4));
        g.globalCompositeOperation = 'source-over';
      }
    }

    function drawPad(ground) {
      if (ground > 1.05) return;
      // the launch tower, with its arms open
      g.strokeStyle = '#2b323b';
      g.lineWidth = Math.max(1, R(0.007));
      const tx = -0.27, tw = 0.075, tt = ground - 1.02;
      g.beginPath();
      g.moveTo(X(tx - tw), X(ground)); g.lineTo(X(tx - tw), X(tt));
      g.moveTo(X(tx), X(ground)); g.lineTo(X(tx), X(tt));
      for (let y = ground; y > tt; y -= 0.07) {
        g.moveTo(X(tx - tw), X(y)); g.lineTo(X(tx), X(y - 0.07));
      }
      g.moveTo(X(tx), X(tt + 0.32)); g.lineTo(X(tx + 0.11), X(tt + 0.27));
      g.moveTo(X(tx), X(tt + 0.36)); g.lineTo(X(tx + 0.11), X(tt + 0.41));
      g.stroke();
      const glow = g.createLinearGradient(0, X(ground - 0.25), 0, X(ground));
      glow.addColorStop(0, 'rgba(255,130,70,0)');
      glow.addColorStop(1, `rgba(255,130,70,${0.35 * throttle})`);
      g.fillStyle = glow;
      g.fillRect(0, X(ground - 0.25), S, R(0.25));
      g.fillStyle = '#0c0e12';
      g.fillRect(0, X(ground), S, S);
      g.fillRect(X(-0.07), X(ground - 0.05), R(0.14), R(0.05)); // the launch mount
    }

    function frame() {
      if (stopped) return;
      raf(frame);
      if (!g || !S) return;
      const t = (now() - t0) / 1000;
      const dt = Math.min(Math.max((now() - last) / 1000, 0), 0.05);
      last = now();

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.clearRect(0, 0, S, S);
      g.save();
      g.beginPath();
      g.arc(S / 2, S / 2, S / 2, 0, 6.2832);
      g.clip();
      const sky = g.createLinearGradient(0, 0, 0, S);
      sky.addColorStop(0, '#04060b');
      sky.addColorStop(0.7, '#0b1322');
      sky.addColorStop(1, '#141b2a');
      g.fillStyle = sky;
      g.fillRect(0, 0, S, S);

      if (look === 'orbit') {
        const o = stepOrbit(t, dt);
        drawStars(0.9, 0);
        const planet = g.createRadialGradient(X(0), X(1.9), R(1.2), X(0), X(1.9), R(1.55));
        planet.addColorStop(0, '#16324f');
        planet.addColorStop(0.93, '#2a5a86');
        planet.addColorStop(0.97, 'rgba(120,180,255,.55)');
        planet.addColorStop(1, 'rgba(120,180,255,0)');
        const ship = () => {
          g.globalCompositeOperation = 'lighter';
          const dot = g.createRadialGradient(X(o.x), X(o.y), 0, X(o.x), X(o.y), R(0.05));
          dot.addColorStop(0, 'rgba(255,245,230,1)');
          dot.addColorStop(1, 'rgba(255,160,90,0)');
          g.fillStyle = dot;
          g.fillRect(X(o.x - 0.05), X(o.y - 0.05), R(0.1), R(0.1));
          g.globalCompositeOperation = 'source-over';
        };
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < N; i++) {
          if (life[i] < 0) continue;
          const a = age[i] / life[i];
          g.globalAlpha = 0.45 * (1 - a) * o.ramp;
          g.fillStyle = a < 0.2 ? '#ffe9c8' : '#ff9a55';
          g.beginPath();
          g.arc(X(px[i]), X(py[i]), R(0.006 + a * 0.012), 0, 6.2832);
          g.fill();
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        if (!o.front) ship();
        g.fillStyle = planet;
        g.fillRect(0, 0, S, S);
        if (o.front) ship();
      } else {
        const ground = stepLiftoff(t, dt);
        drawStars(Math.min(1, 0.35 + climb * 0.4), calm ? 0 : speed * 0.02);
        drawPad(ground);
        drawPlume();
        drawFlame(rocketX, rocketY);
        drawStack(rocketX, rocketY);
      }

      // the window's own shading, darker towards its rim
      const rim = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2);
      rim.addColorStop(0, 'rgba(0,0,0,0)');
      rim.addColorStop(1, 'rgba(0,0,0,.5)');
      g.fillStyle = rim;
      g.fillRect(0, 0, S, S);
      g.restore();
      // fade in over the first moment
      if (t < 0.35) {
        g.globalAlpha = 1 - t / 0.35;
        g.fillStyle = '#06080a';
        g.beginPath();
        g.arc(S / 2, S / 2, S / 2 + 1, 0, 6.2832);
        g.fill();
        g.globalAlpha = 1;
      }
    }

    port.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'start') {
        canvas = m.canvas;
        g = canvas.getContext('2d');
        look = m.look === 'liftoff' ? 'liftoff' : 'orbit';
        intro = !!m.intro;
        calm = !!m.calm;
        // a loop starts as if the intro had just finished
        t0 = now() - (intro ? 0 : 1000 * (HOLD + 0.5));
        last = now();
        if (!intro) {
          // a loop opens mid-flight, with its trail or plume already drawn out
          climb = 3;
          for (let k = 0; k < 150; k++) (look === 'orbit' ? stepOrbit : stepLiftoff)(HOLD + 0.5 + k / 60, 1 / 60);
        }
        S = canvas.width = canvas.height = m.size;
        raf(frame);
      } else if (m.type === 'size' && canvas && m.size !== S) {
        S = canvas.width = canvas.height = m.size;
      } else if (m.type === 'stop') {
        stopped = true;
      }
    };
    // for tests: a count of live particles and whether any value went wrong
    port.probe = () => {
      let n = 0, bad = false;
      for (let i = 0; i < N; i++) {
        if (life[i] < 0) continue;
        n++;
        if (!Number.isFinite(px[i] + py[i])) bad = true;
      }
      return { n, bad, climb, rocketY };
    };
  }

  /* ------------------------------------------------------------ page side */

  const CSS = `
#starship-loader{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;
  background:#06080a;opacity:0;transition:opacity ${FADE_MS}ms ease;pointer-events:none;
  padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  font-family:"Segoe UI",system-ui,sans-serif;color:#e9edf2;-webkit-user-select:none;user-select:none}
#starship-loader.sl-on{opacity:1}
#starship-loader.sl-intro{pointer-events:auto}
#starship-loader .sl-stage{--s:min(62vmin,440px);display:flex;flex-direction:column;align-items:center;gap:calc(var(--s)*.07)}
#starship-loader .sl-port{position:relative;width:var(--s);height:var(--s);transition:width .3s,height .3s}
#starship-loader canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:50%}
#starship-loader .sl-ring,#starship-loader .sl-arc{position:absolute;inset:calc(var(--s)*-.035);border-radius:50%}
#starship-loader .sl-ring{border:1px solid rgba(233,237,242,.13)}
#starship-loader .sl-arc{background:conic-gradient(from 0deg,rgba(255,138,92,0) 0 62%,rgba(255,138,92,.95) 100%);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 2px),#000 calc(100% - 1.5px));
  mask:radial-gradient(farthest-side,transparent calc(100% - 2px),#000 calc(100% - 1.5px));
  animation:sl-spin 1.5s linear infinite;will-change:transform}
#starship-loader .sl-word{font-size:calc(var(--s)*.085);font-weight:600;letter-spacing:.34em;margin-right:-.34em;line-height:1}
#starship-loader .sl-label{font-size:13px;line-height:1.3;color:#a9b4c0;letter-spacing:.06em;min-height:1.3em;text-align:center}
#starship-loader .sl-label i{font-style:normal;animation:sl-blink 1.2s infinite;opacity:.15}
#starship-loader .sl-label i:nth-child(2){animation-delay:.2s}
#starship-loader .sl-label i:nth-child(3){animation-delay:.4s}
#starship-loader.sl-intro .sl-word{opacity:0;animation:sl-rise .9s ease 2.1s forwards}
#starship-loader.sl-intro .sl-label{opacity:0}
@keyframes sl-spin{to{transform:rotate(1turn)}}
@keyframes sl-blink{50%{opacity:1}}
@keyframes sl-rise{from{opacity:0;transform:translateY(.4em)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#starship-loader .sl-arc{animation-duration:4s}}`;

  let el = null;
  let port = null;
  let worker = null;
  let shownAt = 0;
  let minUntil = 0;
  let hiding = null;
  let hideRun = null; // the hide under way; a new show() cancels it
  let removal = 0;
  let sizeWatch = null;

  const store = (kind) => {
    try { return window[kind]; } catch { return null; } // storage can be switched off
  };
  const get = (kind, k) => { try { return store(kind)?.getItem(k) ?? null; } catch { return null; } };
  const set = (kind, k, v) => { try { store(kind)?.setItem(k, v); } catch { /* still shows */ } };
  const drop = (kind, k) => { try { store(kind)?.removeItem(k); } catch { /* nothing kept */ } };

  function sizeNow() {
    const c = el?.querySelector('canvas');
    const w = c ? c.getBoundingClientRect().width : 0;
    return Math.max(64, Math.round(w * Math.min(window.devicePixelRatio || 1, 2)));
  }

  function start(canvas, intro) {
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Orbit is the app's look (the user's pick, Jan 1 2027); 'liftoff' in storage brings the launch back
    const look = get('localStorage', LOOK_KEY) === 'liftoff' ? 'liftoff' : 'orbit';
    const msg = { type: 'start', look, intro, calm, size: sizeNow() };
    try {
      if (!canvas.transferControlToOffscreen || typeof Worker !== 'function') throw new Error('no worker');
      const off = canvas.transferControlToOffscreen();
      const src = `(${picture})(self)`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      worker = new Worker(url);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      worker.onerror = () => {}; // a broken worker leaves the ring turning on an empty window
      worker.postMessage({ ...msg, canvas: off }, [off]);
      port = worker;
    } catch {
      worker = null;
      // the same picture on the page; it pauses while the page is busy
      const page = {};
      picture(page);
      page.onmessage({ data: { ...msg, canvas } });
      port = { postMessage: (data) => page.onmessage({ data }), terminate: () => page.onmessage({ data: { type: 'stop' } }) };
    }
    const resize = () => port?.postMessage({ type: 'size', size: sizeNow() });
    window.addEventListener('resize', resize);
    sizeWatch = () => window.removeEventListener('resize', resize);
  }

  function build(intro) {
    const style = document.createElement('style');
    style.textContent = CSS;
    el = document.createElement('div');
    el.id = 'starship-loader';
    el.className = 'sl-on'; // on screen from its first frame: no fade in over the page
    el.setAttribute('role', 'status');
    el.setAttribute('aria-label', 'Loading');
    el.dataset.code = 'viewer/loader/loader.js'; // a note about it names this file
    el.innerHTML = '<div class="sl-stage"><div class="sl-port"><div class="sl-ring"></div><div class="sl-arc"></div>' +
      '<canvas width="64" height="64"></canvas></div><div class="sl-word">STARSHIP</div><div class="sl-label"></div></div>';
    el.prepend(style);
    (document.body || document.documentElement).append(el);
    el.classList.toggle('sl-intro', intro);
    start(el.querySelector('canvas'), intro);
    if (intro) {
      // a tap or a key ends the intro early, once it has had a moment
      const skip = (e) => {
        if (performance.now() - shownAt < SKIP_AFTER_MS) return;
        e.preventDefault?.();
        minUntil = 0;
        if (hiding) hide();
      };
      el.addEventListener('pointerdown', skip);
      window.addEventListener('keydown', skip, { capture: true, once: false });
      el.unskip = () => window.removeEventListener('keydown', skip, { capture: true });
    }
  }

  function setLabel(text) {
    const l = el?.querySelector('.sl-label');
    if (!l) return;
    if (text === '') return void l.replaceChildren();
    l.replaceChildren(text ? `${text} ` : 'Loading ');
    for (let i = 0; i < 3; i++) l.append(Object.assign(document.createElement('i'), { textContent: '.' }));
  }

  /** Shows the animation. { intro: play the intro first, label: words under it } */
  function show({ intro = false, label } = {}) {
    clearTimeout(removal);
    hiding = null;
    hideRun = null;
    if (!el) {
      build(intro);
      shownAt = performance.now();
      minUntil = shownAt + (intro ? INTRO_MS : MIN_LOOP_MS);
      if (intro) {
        set('sessionStorage', INTRO_KEY, '1');
        // after the intro, a page still loading shows what it is loading
        const mine = el;
        setTimeout(() => mine.classList.remove('sl-intro'), INTRO_MS);
      }
    }
    setLabel(label === '' ? '' : label ? `Loading · ${label}` : undefined);
    el.classList.add('sl-on');
    if (el.classList.contains('sl-intro') && !intro) el.classList.remove('sl-intro');
  }

  /** Fades the animation out, once the intro or the shortest loop has played. */
  function hide() {
    if (!el) return Promise.resolve();
    if (!hiding) {
      const run = {};
      hideRun = run;
      hiding = new Promise((done) => {
        const go = () => {
          if (!el || hideRun !== run) return done();
          const wait = minUntil - performance.now();
          if (wait > 0) return void setTimeout(go, Math.min(wait, 250));
          const gone = el;
          gone.classList.remove('sl-on');
          gone.style.pointerEvents = 'none';
          removal = setTimeout(() => {
            port?.postMessage({ type: 'stop' });
            port?.terminate?.();
            sizeWatch?.();
            gone.unskip?.();
            gone.remove();
            if (el === gone && hideRun === run) { el = null; port = null; worker = null; hiding = null; hideRun = null; }
            done();
          }, FADE_MS + 40);
        };
        go();
      });
    }
    return hiding;
  }

  /** Before going to another page: shows the loop, resolves once it is drawn. */
  function leave({ scene } = {}) {
    set('sessionStorage', HANDOFF_KEY, scene || '1');
    show({ label: SCENES[scene] });
    const el0 = el;
    el0.style.transition = 'none'; // covering must not wait for a fade
    el0.classList.add('sl-on');
    return new Promise((done) => {
      let left = 2;
      const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
      requestAnimationFrame(tick);
      setTimeout(done, 160); // a hidden page gets no frames
    }).then(() => { el0.style.transition = ''; });
  }

  /** On the viewer page: covers it until the first frames are drawn. */
  function viewer() {
    const P = new URLSearchParams(location.search);
    // recorded pictures and exports never show it
    if (P.get('shot') === '1' || P.has('export') || P.get('loader') === '0') return;
    // test and recording tools drive a browser; their pictures must not catch it (loader=1 forces it)
    if (navigator.webdriver && P.get('loader') !== '1') return;
    const intro = !get('sessionStorage', INTRO_KEY) && !get('sessionStorage', HANDOFF_KEY);
    drop('sessionStorage', HANDOFF_KEY);
    show({ intro, label: SCENES[sceneOf(location.search)] });
    let from = null;
    const watch = () => {
      const B = window.BRAIN;
      if (B && B.error) return void hide(); // the page shows what went wrong
      if (B && B.ready) {
        if (from === null) from = B.frames;
        if (B.frames - from >= 3) return void hide(); // frames flow, the shaders are built
      }
      setTimeout(watch, 100);
    };
    watch();
  }

  /** On a start menu: the intro on the app's first start, else a short fade in. */
  function menu() {
    const first = !get('sessionStorage', INTRO_KEY);
    const handoff = get('sessionStorage', HANDOFF_KEY);
    drop('sessionStorage', HANDOFF_KEY);
    if (!first && !handoff) return Promise.resolve();
    show({ intro: first, label: '' });
    if (!first) minUntil = 0;
    return hide();
  }

  window.StarshipLoader = { show, hide, leave, viewer, menu, sceneOf, SCENES, picture, INTRO_MS };
})();
