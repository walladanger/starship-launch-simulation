/* Launch-day broadcast graphics: the timeline arc across the bottom of the
 * screen, the mission clock under its crest, and a telemetry panel per vehicle.
 *
 * createWebcast(parent, events) returns { update(frame) }. The picture is a
 * pure function of `frame`, so recorded video stays frame-exact:
 *
 *   { clock,                      mission time, s
 *     focus: 'booster' | 'ship',  the vehicle in the main picture
 *     paired,                     true when the other one is on screen too
 *     separated,                  false while the two are one stack
 *     pace,                       how much faster than real time the clock runs
 *     booster, ship: { kmh, altKm, pitch, engines, throttle, lox, ch4, done } }
 *
 * Drawn in units of a 1080-high screen and scaled, so it looks the same at
 * every resolution.
 */
import regular from '@fontsource/barlow/files/barlow-latin-500-normal.woff2';
import bold from '@fontsource/barlow/files/barlow-latin-600-normal.woff2';
import { arcPosition, formatClock, stageAt } from './timeline.js';

const NS = 'http://www.w3.org/2000/svg';
const H = 330; // height of the strip
const MIN_W = 1660; // narrower windows shrink the strip instead of overlapping it
const CREST = 88; // arc height at the centre, measured from the strip's top
const DROP = 92; // how far the arc falls by the screen edge
const SLOT = 212; // distance between neighbouring events along the arc
const TICKS = 4; // small marks per slot

// engine rings from the centre out: [count, radius, dot size, start angle]
const RINGS = {
  booster: [[3, 9, 5.6, 90], [10, 27, 5.6, 90], [20, 46, 5.6, 81]],
  ship: [[3, 14, 9, 90], [3, 38, 14, 30]],
};
/** The same for any other layout: true to scale, in a circle of radius 60. */
function dotsOf(stage) {
  const size = (r) => ({ vac: 1.15, light: 1.27 }[r[3]] || 0.62);
  const k = 54 / Math.max(...stage.engines.map((r) => r[1] + size(r)));
  return stage.engines.map((r) => [r[0], r[1] * k, Math.max(size(r) * k, 2.4), 90 - (r[2] * 180) / Math.PI]);
}

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);

function el(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

function text(parent, x, y, size, opts = {}) {
  const n = el('text', {
    x, y,
    'font-size': size,
    'font-weight': opts.bold ? 600 : 500,
    'text-anchor': opts.anchor || 'start',
    'letter-spacing': opts.track || 0,
    fill: '#fff',
    'fill-opacity': opts.dim || 1,
  }, parent);
  n.textContent = opts.text || '';
  return n;
}

const altText = (km) => (km < 9.95 ? Math.max(km, 0).toFixed(1) : String(Math.round(km)));

/** stages: { booster, ship } of a vehicle with other engines than Starship's. */
export function createWebcast(parent, events, { stages = null, names = {}, solo = null, fuel = null } = {}) {
  if (!document.getElementById('webcastFont')) {
    const style = document.createElement('style');
    style.id = 'webcastFont';
    style.textContent =
      `@font-face{font-family:WebcastDIN;font-weight:500;src:url(${regular}) format('woff2')}` +
      `@font-face{font-family:WebcastDIN;font-weight:600;src:url(${bold}) format('woff2')}`;
    document.head.appendChild(style);
  }

  const svg = el('svg', { 'font-family': "WebcastDIN, 'Segoe UI', sans-serif" }, parent);
  svg.style.cssText = 'position:absolute;left:0;bottom:0;width:100%;display:block;pointer-events:none';

  let W = 0;
  let R = 0;
  let ui = null;
  let lastFrame = null;

  /* ------------------------------------------------------------- drawing */
  function buildPanel(kind, x) {
    const g = el('g', { transform: `translate(${x} 0)` }, svg);
    const p = { g, dots: [] };
    const mirrored = kind === 'ship';
    const cx = mirrored ? 440 : 62;
    const tx = mirrored ? 72 : 142;
    const vx = mirrored ? -22 : 524;

    el('circle', { cx, cy: 248, r: 60, fill: '#fff', 'fill-opacity': 0.05, stroke: '#fff', 'stroke-opacity': 0.4, 'stroke-width': 1.5 }, g);
    for (const [n, r, size, start] of stages?.[kind] ? dotsOf(stages[kind]) : RINGS[kind]) {
      for (let i = 0; i < n; i++) {
        const a = ((start + (i * 360) / n) * Math.PI) / 180;
        p.dots.push(el('circle', { cx: cx + r * Math.cos(a), cy: 248 - r * Math.sin(a), r: size - 1.3, stroke: '#fff', 'stroke-width': 1.2 }, g));
      }
    }

    text(g, tx, 204, 15, { bold: true, track: 2.4, text: names[kind] || (kind === 'ship' ? 'STARSHIP' : 'SUPER HEAVY') });
    p.engines = text(g, tx + 298, 204, 14, { anchor: 'end', track: 1, dim: 0.7 });
    text(g, tx, 243, 14, { track: 1.6, dim: 0.7, text: 'SPEED' });
    p.speed = text(g, tx + 143, 245, 30, { bold: true, anchor: 'end' });
    text(g, tx + 147, 245, 13, { dim: 0.7, text: 'KM/H' });
    text(g, tx + 194, 243, 14, { track: 1.6, dim: 0.7, text: 'ALT' });
    p.alt = text(g, tx + 276, 245, 30, { bold: true, anchor: 'end' });
    p.unit = text(g, tx + 280, 245, 13, { dim: 0.7, text: 'KM' });

    const bar = (label, y) => {
      text(g, tx, y + 7, 14, { track: 1.2, dim: 0.7, text: label });
      el('rect', { x: tx + 42, y, width: 256, height: 6, rx: 3, fill: '#fff', 'fill-opacity': 0.2 }, g);
      return el('rect', { x: tx + 42, y, height: 6, rx: 3, fill: '#fff' }, g);
    };
    if (!fuel) p.lox = bar('LOX', 268);
    p.ch4 = bar(fuel ? 'FUEL' : 'CH4', 290);

    // attitude: the vehicle's outline, tilted the way it is flying
    p.attitude = el('g', {}, g);
    p.vx = vx;
    p.stack = el('path', { d: 'M-5 35V-35H5V35Z', fill: '#fff' }, p.attitude);
    p.nose = el('path', { d: 'M-5 -37V-57Q-4 -69 0 -75Q4 -69 5 -57V-37Z', fill: '#fff' }, p.attitude);
    p.shipAlone = el('path', { d: 'M-6 28L-11 28V16L-6 10V-14Q-5 -28 0 -36Q5 -28 6 -14V10L11 16V28Z', fill: '#fff' }, p.attitude);
    return p;
  }

  function build() {
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    R = (W * W / 4 + DROP * DROP) / (2 * DROP);

    const defs = el('defs', {}, svg);
    const fade = el('linearGradient', { id: 'wcFade', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    for (const [offset, o] of [[0, 0], [0.3, 0.42], [1, 0.62]]) el('stop', { offset, 'stop-color': '#04070b', 'stop-opacity': o }, fade);
    const under = el('linearGradient', { id: 'wcUnder', gradientUnits: 'userSpaceOnUse', x1: 0, y1: CREST, x2: 0, y2: H }, defs);
    for (const [offset, o] of [[0, 0.3], [1, 0.62]]) el('stop', { offset, 'stop-color': '#04070b', 'stop-opacity': o }, under);

    const arc = `M0 ${CREST + DROP}A${R} ${R} 0 0 1 ${W} ${CREST + DROP}`;
    el('rect', { width: W, height: H, fill: 'url(#wcFade)' }, svg);
    el('path', { d: `${arc}V${H}H0Z`, fill: 'url(#wcUnder)' }, svg);
    el('path', { d: arc, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.35, 'stroke-width': 2 }, svg);

    ui = {};
    const maxTicks = (Math.ceil(W / SLOT) + 2) * TICKS;
    ui.ticks = Array.from({ length: maxTicks }, () => el('line', { y1: CREST, y2: CREST + 7, stroke: '#fff', 'stroke-width': 1.5 }, svg));
    // the flown part of the arc: left edge to the crest
    el('path', { d: `M0 ${CREST + DROP}A${R} ${R} 0 0 1 ${W / 2} ${CREST}`, fill: 'none', stroke: '#fff', 'stroke-width': 4 }, svg);

    ui.marks = events.map((e) => {
      const g = el('g', {}, svg);
      return {
        g,
        ring: el('circle', { cx: W / 2, cy: CREST, fill: 'none', stroke: '#fff', 'stroke-width': 2 }, g),
        dot: el('circle', { cx: W / 2, cy: CREST, r: 7, stroke: '#fff', 'stroke-width': 2.5 }, g),
        name: text(g, W / 2, CREST - 44, 18, { bold: true, anchor: 'middle', track: 1.4, text: e.label }),
        time: text(g, W / 2, CREST - 23, 15, { anchor: 'middle', track: 0.6, text: formatClock(e.time).replace(/([+-])00:/, '$1') }),
      };
    });
    // "now"
    el('path', { d: `M${W / 2 - 9} ${CREST + 24}L${W / 2} ${CREST + 10}L${W / 2 + 9} ${CREST + 24}Z`, fill: '#fff' }, svg);

    ui.clock = text(svg, 0, 184, 66, { bold: true, anchor: 'middle' });
    ui.stage = text(svg, W / 2, 224, 25, { bold: true, anchor: 'middle', track: 4 });
    ui.note = text(svg, W / 2, 255, 15, { anchor: 'middle', track: 3, dim: 0.75 });
    if (!solo) ui.booster = buildPanel('booster', 40);
    ui.ship = buildPanel('ship', W - 40 - 502);
  }

  /* -------------------------------------------------------------- update */
  function setPanel(p, v, kind, onCamera, stacked) {
    p.g.setAttribute('opacity', onCamera ? 1 : v.done ? 0.35 : 0.65);
    p.speed.textContent = Math.round(v.kmh);
    const low = solo && v.altKm < 0.9995; // a hop is counted in metres
    p.alt.textContent = low ? Math.round(v.altKm * 1000) : altText(v.altKm);
    p.unit.textContent = low ? 'M' : 'KM';
    p.engines.textContent = v.engines ? `${v.engines} ENGINE${v.engines === 1 ? '' : 'S'} · ${Math.round(v.throttle * 100)}%` : 'ENGINES OFF';
    p.dots.forEach((d, i) => {
      const lit = i < v.engines;
      d.setAttribute('fill', lit ? '#fff' : 'none');
      d.setAttribute('stroke-opacity', lit ? 1 : 0.4);
    });
    p.lox?.setAttribute('width', 256 * clamp01(v.lox));
    p.ch4.setAttribute('width', 256 * clamp01(v.ch4));
    p.attitude.setAttribute('transform', `translate(${p.vx} 248) rotate(${v.pitch.toFixed(2)}) translate(0 ${stacked ? 20 : 0})`);
    const show = (n, on) => n.setAttribute('display', on ? 'inline' : 'none');
    show(p.stack, stacked || kind === 'booster');
    show(p.nose, stacked);
    show(p.shipAlone, !stacked && kind === 'ship');
  }

  function draw(f) {
    const pos = arcPosition(events, f.clock);
    const reach = W / 2 / SLOT + 1;
    const turn = (slots) => `rotate(${((slots * SLOT) / R) * (180 / Math.PI)} ${W / 2} ${CREST + R})`;

    ui.marks.forEach((m, i) => {
      const off = i - pos;
      if (Math.abs(off) > reach) {
        m.g.setAttribute('display', 'none');
        return;
      }
      m.g.setAttribute('display', 'inline');
      m.g.setAttribute('transform', turn(off));
      const past = off <= 0;
      const near = 1 - clamp01(Math.abs(off));
      m.dot.setAttribute('fill', past ? '#fff' : '#0b1016');
      m.name.setAttribute('fill-opacity', (past ? 0.6 : 0.85) + near * 0.15);
      m.time.setAttribute('fill-opacity', past ? 0.5 : 0.7);
      // a ring opens from the dot as it crosses "now"
      const pulse = past ? clamp01(-off / 0.18) : 1;
      m.ring.setAttribute('r', 7 + pulse * 26);
      m.ring.setAttribute('stroke-opacity', 1 - pulse);
    });

    const first = Math.ceil((pos - reach) * TICKS);
    ui.ticks.forEach((line, i) => {
      const k = first + i;
      const slot = k / TICKS;
      const on = k % TICKS !== 0 && slot > 0 && slot < events.length - 1;
      line.setAttribute('display', on ? 'inline' : 'none');
      if (!on) return;
      line.setAttribute('x1', W / 2);
      line.setAttribute('x2', W / 2);
      line.setAttribute('stroke-opacity', slot <= pos ? 0.8 : 0.35);
      line.setAttribute('transform', turn(slot - pos));
    });

    // fixed character cells, so the clock does not wobble as digits change
    const clock = formatClock(f.clock);
    const cell = (c) => (c === ':' ? 20 : 37);
    const xs = [];
    let x = W / 2 - [...clock].reduce((s, c) => s + cell(c), 0) / 2;
    for (const c of clock) {
      xs.push(x + cell(c) / 2);
      x += cell(c);
    }
    ui.clock.setAttribute('x', xs.join(' '));
    ui.clock.textContent = clock;
    ui.stage.textContent = f.stage || stageAt(events, f.clock, f.focus);
    ui.note.textContent = f.note ? f.note : f.pace > 1 ? `TIME ×${f.pace < 10 ? Math.round(f.pace) : Math.round(f.pace / 10) * 10}` : solo || 'STARSHIP FLIGHT TEST';

    const stacked = !f.separated;
    if (!solo) setPanel(ui.booster, f.booster, 'booster', f.paired || stacked || f.focus === 'booster', stacked);
    setPanel(ui.ship, f.ship, 'ship', f.paired || stacked || f.focus === 'ship', stacked);
  }

  function layout() {
    const w = Math.max((window.innerWidth / window.innerHeight) * 1080, MIN_W);
    if (w === W) return;
    W = w;
    build();
    if (lastFrame) draw(lastFrame);
  }
  layout();
  window.addEventListener('resize', layout);

  return {
    /** other events on the arc, when the viewer picks another ending */
    setEvents(next) {
      events = next;
      build();
      if (lastFrame) draw(lastFrame);
    },
    /** screen pixels per unit of the drawing */
    unit: () => window.innerWidth / W,
    update(frame) {
      lastFrame = frame;
      draw(frame);
    },
  };
}
