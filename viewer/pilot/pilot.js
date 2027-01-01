/* A flight in progress: takes over from the show at any moment, runs the
 * physics, and keeps a log, so the rest of the viewer can go on asking "where
 * is everything at time t" and a flight can be rewound or watched again.
 * No three.js and no DOM. viewer/flight.js hands its questions to `track`.
 *
 *   const p = takeOver(mission)     // { id, keep }
 *   p.advance(t, controls)          // fly on to show time t
 *   p.rewind(seconds)
 */
import { BODY, FLAPS, step, separate, enginesOf, baseOf, fromBase, massOf, lowPoint, fallsAt, STACK_GAP } from './physics.js';
import { swayOf } from './steering.js';
import { guide, ORBIT } from './guide.js';
import { press, follow, THROTTLE } from './keys.js';

const STAGES = { climb: 'ASCENT', orbit: 'SHIP ASCENT', back: 'BOOSTBACK BURN', fall: 'DESCENT', burn: 'LANDING BURN' };
const SLIDE = 9; // m/s sideways that a held key asks for, with landing help
export const DT = 1 / 30;
const D2R = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const smooth = (u) => u * u * (3 - 2 * u);
const sideOf = (v) => v.lean || v.side || 0; // the film calls it lean
const turnBack = (a) => a - 360 * Math.round(a / 360);

/** What can be flown, and where each one starts. t: show time. */
export const MISSIONS = [
  { id: 'launch', name: 'Fly the launch to orbit', t: -12, landing: 'barge', goal: 'Lift off, drop the booster and get the ship into orbit.' },
  { id: 'catch', name: 'Fly the booster into the arms', t: 356, landing: 'barge', goal: 'Bring the booster down between the tower arms.' },
  { id: 'barge', name: 'Land the ship on the barge', t: 678, landing: 'barge', goal: 'Flip the ship upright and set it down on the deck.' },
  { id: 'arms', name: 'Fly the ship into the arms', t: 678, landing: 'tower', goal: 'Flip the ship upright and stop it between the arms.' },
];

/** The same for a vehicle that uses a stand instead of the tower. */
export const STAND_MISSIONS = MISSIONS.filter((m) => m.id !== 'arms').map((m) => (m.id !== 'catch' ? m : { ...m, name: 'Fly the booster back to its stand', goal: 'Bring the booster down on the stand it left from.' }));

/** Limits for a good landing: metres off to the side, m/s, degrees. */
export const LIMITS = { catch: { off: 4.5, fall: 4.5, drift: 3, lean: 6 }, deck: { fall: 7, drift: 4, lean: 9 } };

/** show: the flight as the film has it, { boosterAt, shipAt, clockAt, FLIGHT,
 *  STACK, deck }. from: { t, keep: vehicle to stay with after separation }. */
export function takeOver(show, { t: t0, keep = 'ship', who = null, home = 'barge', goal = null }) {
  const { FLIGHT, solo = null } = show; // solo: the plan of a ship that flies alone
  const clock0 = show.clockAt(t0);
  const apart = !!solo || clock0 >= FLIGHT.separation;
  const aim = solo && (goal || solo.pilot.goalAt(clock0));
  const body = apart ? who || 'ship' : 'stack';
  const at = body === 'ship' ? show.shipAt : show.boosterAt;

  /** State of the show's vehicle, as numbers the physics can go on from. */
  function begin() {
    const v = at(t0);
    const h = 0.25;
    const place = (t) => { const a = at(t); return fromBase(body, [t0 > 600 || (solo && aim === 'land') ? a.east : a.down, a.alt, a.z || 0], a.pitch, sideOf(a)); };
    const [a, b, c] = [place(t0 - h), place(t0), place(t0 + h)];
    const still = (solo || body === 'stack') && clock0 < 0;
    const seconds = show.clockAt(t0 + h) - show.clockAt(t0 - h); // the show may run a little fast here
    const speed = (k) => (still ? 0 : (c[k] - a[k]) / seconds);
    return {
      t: t0, body, ...b, vx: speed('x'), vy: speed('y'), vz: speed('z'), pitch: turnBack(v.pitch), side: sideOf(v),
      wp: still ? 0 : (at(t0 + h).pitch - at(t0 - h).pitch) / seconds, ws: still ? 0 : (sideOf(at(t0 + h)) - sideOf(at(t0 - h))) / seconds,
      lever: body === 'stack' || still ? 1 : 0.7, lit: v.thr > 0, spool: v.thr > 0 ? 1 : 0, pushP: 0, pushS: 0, gim: [0, 0], fin: [0, 0],
      // a little more to land with than the real one had: people need longer
      shipTank: apart ? Math.max(show.shipAt(t0).tank, 0.055) : 1, boosterTank: apart ? Math.max(show.boosterAt(t0).tank, 0.05) : show.boosterAt(t0).tank,
      // the prototypes climb with their flaps folded back, as in the film
      flaps: FLAPS.map(() => (solo ? 54 : 0)),
      q: 0, load: 0, gforce: 1, arm: 0, sep: solo ? t0 - clock0 : null, held: clock0 < 0 && (!apart || !!solo), end: null,
      topped: !!solo && clock0 >= solo.pilot.upAt,
    };
  }

  let log = [begin()];
  const last = () => log[log.length - 1];
  const T = { barge: [FLIGHT.downrange, 0, 0], arms: [FLIGHT.downrange, FLIGHT.hang || 0, FLIGHT.across || 0], catch: [0, FLIGHT.perch, 0] };
  const siteOf = (b) => (b === 'booster' ? 'catch' : home);
  const REF = show.boosterAt;
  const soloPlan = solo && (aim === 'orbit'
    ? { goal: 'orbit', home: [solo.site.stand, 0, solo.site.z], ref: solo.pilot.ref }
    : { goal: 'land', target: [solo.site.pad, solo.rest, solo.site.z], hop: solo.pilot.hop, upright: solo.pilot.upright });
  const plan = (s) => (solo ? soloPlan : s.body === 'stack'
    ? { goal: 'orbit', ref: { pitch: (t) => REF(t).pitch, alt: (t) => REF(t).alt } }
    : s.body === 'ship' && t0 < 600
      ? { goal: 'orbit', ref: { alt: (dt) => show.shipAt(Math.min(FLIGHT.separation + dt, 480)).alt } }
      : { goal: 'land', target: T[siteOf(s.body)], fromSpace: s.body === 'booster' });

  const known = new WeakMap();
  /** The flight director's advice now. */
  function advice(s = last()) {
    if (!known.has(s)) known.set(s, guide(s, plan(s)));
    return known.get(s);
  }

  /** The same for a ship that flies alone. */
  function touched(s) {
    if (s.t < t0 + (clock0 < 0 ? 3 - clock0 : 0.5) || s.vy > 0) return null;
    const [x, y, z] = baseOf(s);
    const { ground, pads } = solo.pilot;
    const { stand, z: sz, top, radius } = solo.site;
    const lost = (text) => ({ kind: 'lost', text, kmh: Math.round(3.6 * Math.hypot(s.vx, s.vy, s.vz)) });
    const lean = Math.hypot(turnBack(s.pitch), s.side);
    const tip = y + BODY.ship.length * Math.cos(s.pitch * D2R) * Math.cos(s.side * D2R);
    const pad = pads.find(([px, pz]) => Math.hypot(x - px, z - pz) < radius - 1.5);
    const floor = pad ? top : 0;
    if (Math.min(y - ground * Math.max(Math.cos(lean * D2R), 0), tip) <= floor) {
      const L = LIMITS.deck;
      if (-s.vy > L.fall) return lost('Came down too fast');
      if (Math.hypot(s.vx, s.vz) > L.drift) return lost('Still sliding sideways at touchdown');
      if (lean > L.lean) return lost('Leaning too far at touchdown');
      if (x > 700) return lost('Hit the water');
      const off = Math.hypot(x - solo.site.pad, z - sz);
      return { kind: 'landed', text: pad ? 'On the landing pad' : 'Down in one piece, next to the pad', off, fall: -s.vy, target: [x, floor + ground, z] };
    }
    if (pads.length === 1 && Math.hypot(x - stand, z - sz) < 8 && y < solo.base - 0.3) return lost('Hit the launch stand');
    if (y < 146) for (const [ax, az] of show.towers) if (Math.hypot(x - ax, z - az) < 9.5) return lost('Hit the tower');
    return null;
  }

  /** Touching something? Returns how the flight ended, or null. */
  function contact(s) {
    if (solo) return aim === 'orbit' && lowPoint(s) > ORBIT ? { kind: 'orbit', text: 'In orbit' } : touched(s);
    const [x, y, z] = baseOf(s);
    const lean = Math.hypot(turnBack(s.pitch), s.side);
    const drift = Math.hypot(s.vx, s.vz);
    const kmh = Math.round(3.6 * Math.hypot(s.vx, s.vy, s.vz));
    const lost = (text) => ({ kind: 'lost', text, kmh });
    if (s.body !== 'stack' && plan(s).goal === 'land') {
      const site = siteOf(s.body);
      const [tx, ty, tz] = plan(s).target;
      const off = Math.hypot(x - tx, z - tz);
      if (site === 'barge') {
        const [hl, hb] = show.deck;
        if (y <= ty && Math.abs(x - tx) < hl && Math.abs(z - tz) < hb) {
          const L = LIMITS.deck;
          if (-s.vy > L.fall) return lost('Came down too fast');
          if (drift > L.drift) return lost('Still sliding sideways at touchdown');
          if (lean > L.lean) return lost('Leaning too far at touchdown');
          return { kind: 'landed', text: 'On the deck', off, fall: -s.vy };
        }
        if (y <= ty - 4 && Math.abs(x - tx) < 3000) return lost('Missed the barge');
      } else if (s.vy <= 0 && y <= ty && y > ty - 6) {
        const L = LIMITS.catch;
        if (off <= L.off && -s.vy <= L.fall && drift <= L.drift && lean <= L.lean) return { kind: 'caught', text: show.stand ? 'Back on its stand' : 'Caught by the tower', off, fall: -s.vy };
      } else if (y <= ty - 6 && y > 8 && off < 16) return lost(show.stand ? (off > LIMITS.catch.off ? 'Missed the stand' : 'Too fast for the stand') : off > LIMITS.catch.off ? 'Missed the arms' : 'Too fast for the arms');
    }
    // the ground, and whichever end of the vehicle reaches it first
    const top = y + BODY[s.body].length * Math.cos(s.pitch * D2R) * Math.cos(s.side * D2R);
    const pad = Math.hypot(x, z) < 14 && s.t < 30 ? 17.5 : 0;
    if (Math.min(y, top) < pad) return lost(x > 700 || x < -40000 ? 'Hit the water' : 'Hit the ground');
    // the towers: solid up to 146 m
    if (y < 146) for (const [ax, az] of show.towers) if (Math.hypot(x - ax, z - az) < 9.5) return lost('Hit the tower');
    if (s.body === 'stack' && s.load > 21000) return lost('Broke up: turned too far while flying fast');
    if (s.body === 'ship' && plan(s).goal === 'orbit' && lowPoint(s) > ORBIT) return { kind: 'orbit', text: 'In orbit' };
    return null;
  }

  /** Landing help works from the moment the landing burn begins. */
  const steadies = (s) => s.body !== 'stack' && s.lit && s.y < 9000 && plan(s).goal === 'land';
  /** With landing help the ring is followed high up, and the keys lean the
   *  vehicle away from it. Low down the keys ask for a sideways speed and
   *  letting go stops the drift, the way a camera drone is flown: the last
   *  metres of lining up are the pilot's. */
  const highUp = (s) => clamp((s.y - plan(s).target[1] - 260) / 200);
  function steady(s, c, ring, [vx, vz] = swayOf(s)) {
    const high = highUp(s);
    const most = 9 + 15 * high;
    const slide = SLIDE + clamp((s.y - plan(s).target[1] - 90) / 170) * 20; // faster while there is height to stop it
    const push = Math.max(9.8 * s.gforce, 7); // m/s2 behind a lean
    const hold = (want, v, i, zero) => {
      const free = clamp(Math.atan2(0.55 * (want * slide - v), push) / D2R, -most, most);
      return zero + free * (1 - high) + (ring[i] - zero + want * most * 0.6) * high;
    };
    return [hold(c.pitch || 0, vx, 0, 360 * Math.round(s.pitch / 360)), hold(c.side || 0, vz, 1, 0)];
  }

  /** The other way round: how much of a held key gives the lean that is wanted. */
  function keyShare(s, ring) {
    if (highUp(s) > 0.9) return [0, 0]; // landing help follows the ring by itself
    const sway = swayOf(s);
    return [0, 1].map((i) => {
      const k = i ? 'side' : 'pitch';
      let [lo, hi] = [-1, 1];
      for (let n = 0; n < 12; n++) {
        const mid = (lo + hi) / 2;
        if (steady(s, { [k]: mid }, ring, sway)[i] < ring[i]) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    });
  }
  /** The keys to press at this moment; see keys.js. */
  const pressNow = (s, help) => press(s, advice(s), help && steadies(s) ? keyShare(s, advice(s).aim) : null, DT);

  function fly(s, given) {
    if (s.end) return after(s);
    const a = advice(s);
    // the autopilot flies with the same keys as a person
    const help = given.help ?? !!given.auto;
    const keys = pressNow(s, help);
    const c = given.auto ? { auto: true, help, ...keys, stage: keys.go && s.body === 'stack', engines: keys.go && s.body !== 'stack' } : given;
    const n = move(s, c, a);
    n.press = keys;
    return n;
  }
  function move(s, c, a) {
    const cmd = { pitch: c.pitch, side: c.side, lever: c.setLever ?? s.lever + (c.throttle || 0) * THROTTLE * DT, lit: c.engines ? !s.lit : s.lit };
    const stick = [follow(s.stick?.[0] || 0, c.pitch || 0, DT), follow(s.stick?.[1] || 0, c.side || 0, DT)];
    if (c.help && steadies(s)) cmd.aim = !c.auto && c.slide ? [360 * Math.round(s.pitch / 360), 0] : steady(s, { pitch: stick[0], side: stick[1] }, a.aim); // upright while the ion engines slide it
    if (!c.auto) Object.assign(cmd, { slide: c.slide, empty: c.empty });
    if (s.held) {
      // on the mount until the count reaches zero
      const n = { ...s, t: s.t + DT, lit: s.t + DT >= -3, spool: clamp((s.t + 3) / 3) };
      if (n.t >= 0) Object.assign(n, { held: false, spool: 1, lit: true, lever: 1 });
      return n;
    }
    if ((solo ? clock0 < 0 : s.body === 'stack') && s.t < 6 && !c.auto) cmd.lit = true;
    if (s.body === 'stack' && c.stage && s.y > 25000) {
      const n = separate(s, keep);
      const gone = show.boosterAt(FLIGHT.separation);
      const other = keep === 'ship' ? baseOf(s) : baseOf(s).map((v, i) => v + STACK_GAP * [Math.sin(s.pitch * D2R), Math.cos(s.pitch * D2R), 0][i]);
      const ref = keep === 'ship' ? gone : show.shipAt(FLIGHT.separation);
      n.other = { from: s.t, dx: other[0] - ref.down, dy: other[1] - ref.alt, dz: other[2], dp: turnBack(s.pitch - ref.pitch) };
      n.t += DT;
      return n;
    }
    const n = step(s, cmd, DT);
    n.stick = stick;
    if (a.phase === 'burn' && n.lit) n.burning = true;
    if (a.top) Object.assign(n, { topped: true, burning: !solo.pilot.hop.tall });
    // the arms close by themselves once the vehicle is between them
    if (n.body !== 'stack' && plan(n).goal === 'land' && siteOf(n.body) !== 'barge') {
      const [tx, ty, tz] = plan(n).target;
      const [x, y, z] = baseOf(n);
      const ready = Math.hypot(x - tx, z - tz) < LIMITS.catch.off && y - ty < 14 && y > ty - 8;
      n.arm = clamp(s.arm + (ready ? DT / 1.8 : -DT / 1.5));
    }
    const end = contact(n);
    if (end) {
      const [x, y, z] = baseOf(n);
      n.end = { ...end, t: n.t, at: [x, y, z], pitch: n.pitch, side: n.side, target: end.target || plan(n).target };
      if (end.kind === 'lost') n.burst = { t: n.t, x: n.x, y: Math.max(n.y - BODY[n.body].cg, 0), z: n.z, size: n.body === 'stack' ? 1 : 0.5 }; // a landing vehicle is nearly empty
    }
    return n;
  }

  /** The seconds after the flight is decided. */
  function after(s) {
    const n = { ...s, t: s.t + DT };
    const e = s.end;
    if (e.kind === 'orbit') return Object.assign(step(s, { aim: [90, 0], lever: 0, lit: false }, DT), { end: e });
    n.lit = false;
    n.spool = Math.max(s.spool - DT / 0.4, 0);
    if (n.ions) n.ions = [0, 0, 0, 0];
    Object.assign(n, { vx: 0, vy: 0, vz: 0, wp: 0, ws: 0, pushP: 0, pushS: 0, gim: s.gim.map((g) => g * 0.9), fin: [0, 0], load: 0, q: 0, gforce: 1 });
    if (e.kind === 'lost') return n;
    if (e.kind === 'caught') n.arm = clamp(s.arm + DT / 1.2);
    // it settles upright; the arms also bring it to the middle
    const u = smooth(clamp((n.t - e.t) / 2.5));
    const pull = e.kind === 'caught' ? u : 0;
    const p = turnBack(e.pitch) * (1 - u);
    const q = e.side * (1 - u);
    const to = e.at.map((v, i) => v + ((i === 1 ? e.target[1] : v + (e.target[i] - v) * pull) - v) * (i === 1 ? u : 1));
    return Object.assign(n, fromBase(s.body, to, p, q), { pitch: p, side: q });
  }

  /** Fly on to show time t. controls: { pitch, side, throttle } -1..1,
   *  { stage, engines } true once, setLever 0..1, auto, help. */
  function advance(t, controls = {}) {
    let once = controls;
    while (last().t < t && log.length < 200000) {
      log.push((controls.auto && ahead.shift()) || fly(last(), once));
      if (!controls.auto) ahead = [];
      once = { ...controls, stage: false, engines: false };
    }
  }

  const forget = () => { ahead = []; hint = { t: -Infinity, list: [] }; };
  let ahead = []; // steps the autopilot has already worked out
  let hint = { t: -Infinity, list: [] };
  /** The coming seconds with the keys to press, one state a step, for the key
   *  guide. On autopilot this is the flight itself, worked out early; while
   *  someone flies it is what the autopilot would do from here. */
  function coming(seconds, auto, help = true) {
    const now = last();
    const fresh = now.t >= hint.t && now.t - hint.t < 0.25;
    if (!auto && fresh && hint.help === help) return hint.list;
    const list = auto ? ahead : [];
    let s = list.length ? list[list.length - 1] : now;
    while (list.length < Math.round(seconds / DT) && !s.end) list.push((s = fly(s, { auto: true, help })));
    if (!auto) hint = { t: now.t, help, list };
    return list;
  }

  function stateAt(t) {
    const i = clamp((t - t0) / DT, 0, log.length - 1);
    const k = Math.min(Math.floor(i), Math.max(log.length - 2, 0));
    const [a, b] = [log[k], log[k + 1] || log[k]];
    if (a.body !== b.body) return a;
    const u = clamp(i - k);
    const n = { ...a, t };
    for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'pitch', 'side', 'lever', 'spool', 'pushP', 'pushS', 'arm', 'shipTank', 'boosterTank']) n[key] = a[key] + (b[key] - a[key]) * u;
    for (const key of ['gim', 'fin']) n[key] = a[key].map((v, j) => v + (b[key][j] - v) * u);
    n.flaps = a.flaps.map((v, j) => v + (b.flaps[j] - v) * u);
    return n;
  }

  /** As flight.js describes a vehicle. */
  function describe(s, who) {
    const riding = s.body === 'stack' && who === 'ship';
    const [bx, by, bz] = baseOf(s);
    const up = riding ? STACK_GAP : 0;
    const [sp, cp, sq, cq] = [Math.sin(s.pitch * D2R), Math.cos(s.pitch * D2R), Math.sin(s.side * D2R), Math.cos(s.side * D2R)];
    const e = enginesOf(s);
    const thr = riding ? 0 : e.thr * s.spool;
    const kmh = s.held || (s.end && s.end.kind !== 'orbit') ? 0 : 3.6 * Math.hypot(s.vx, s.vy, s.vz);
    const down = bx + up * sp * cq;
    return {
      down, east: show.squeeze(down), alt: by + up * cp * cq, z: bz + up * sq, pitch: s.pitch, side: s.side, lean: 0,
      kmh, thr, lit: riding ? [0, 0] : s.held ? (solo ? show.shipAt : show.boosterAt)(s.t).lit : thr > 0 ? e.lit : e.lit.map(() => 0),
      engines: thr > 0.02 ? e.n : 0, tank: who === 'ship' ? s.shipTank : s.boosterTank,
      heat: 0, hover: 0, gim: s.gim.map(Math.tan), flaps: riding ? null : s.flaps, mt: s.t, flown: true,
      done: !!s.end && s.end.kind !== 'orbit', lost: s.end?.kind === 'lost', arm: s.arm,
      landed: s.end?.kind === 'landed', since: s.end ? s.t - s.end.t : 0,
      ...(solo && solo.pilot.dress(s, thr)),
    };
  }

  /** The vehicle nobody is flying keeps to the real flight, from wherever the
   *  two came apart, and works its way back to the real track. */
  function goesHome(who, s) {
    const o = s.other;
    const dt = s.t - o.from;
    const t = FLIGHT.separation + dt;
    const v = (who === 'ship' ? show.shipAt : show.boosterAt)(Math.min(t, 505));
    const u = 1 - smooth(clamp(dt / 190));
    const down = v.down + o.dx * u;
    return { ...v, down, east: show.squeeze(down), alt: v.alt + o.dy * u, z: o.dz * u, pitch: v.pitch + o.dp * (1 - smooth(clamp(dt / 6))), side: 0 };
  }

  const track = {
    vehicleAt(who, t) {
      if (t < t0) return null;
      const s = stateAt(t);
      if (s.body === 'stack' || s.body === who) return describe(s, who);
      return s.other ? goesHome(who, s) : null; // null: ask the show
    },
    separatedAt: (t) => (t < t0 ? apart : stateAt(t).body !== 'stack'),
    clockAt: (t) => (t < t0 ? null : clock0 + (t - t0)),
    flownAt: (t) => (stateAt(t).body === 'ship' ? 'ship' : 'booster'),
  };

  return {
    stageAt: (t) => { const s = stateAt(t); return s.end ? s.end.text.split(':')[0].toUpperCase() : s.held ? 'GO FOR LAUNCH' : STAGES[advice(s).phase]; },
    track, t0, home, coming, highUp, steadies, plan, advice, stateAt, advance, siteOf,
    get end() { return last().t; },
    get now() { return last(); },
    get burst() { return last().burst || null; },
    /** Go back and fly on from there. */
    rewind(seconds) {
      const keepTo = Math.max(Math.round((last().t - t0 - seconds) / DT), 0);
      log.length = Math.min(log.length, keepTo + 1);
      forget();
      return last().t;
    },
    restart() {
      log = [begin()];
      forget();
      return t0;
    },
    /** Numbers for the flight instruments. */
    reading() {
      const s = last();
      const g = s.held ? { aim: [0, 0], lever: 1, say: 'Engines light at T-3' } : advice(s);
      const p = plan(s);
      const [x, y, z] = baseOf(s);
      const out = { s, g, body: s.body, goal: p.goal, rise: s.vy, load: s.load, low: s.body === 'ship' ? lowPoint(s) : null, engines: enginesOf(s), mass: massOf(s) };
      if (p.goal === 'land') Object.assign(out, { dx: x - p.target[0], dy: y - p.target[1], dz: z - p.target[2] });
      if (s.body === 'booster' && y > 1500 && !s.end) {
        const [fx, fz] = fallsAt(s, 30);
        Object.assign(out, { fx: fx - p.target[0], fz: fz - p.target[2] });
      }
      return out;
    },
  };
}
