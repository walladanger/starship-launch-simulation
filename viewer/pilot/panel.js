/* Flight instruments: where the nose points against where it should, power, how
 * far there is to go, which keys to press (lanes.js) and what to do next. Also the briefing before a flight
 * and the card after it. DOM only; every number comes from pilot.reading(). */
import { LIMITS } from './pilot.js';
import { createLanes, LANES_CSS } from './lanes.js';
import { createKeycaps } from './keycaps.js';
import { createPad3d } from './pad3d.js';
import { RIG_CSS } from './rig.js';
import { glyph } from '../input/gamepad.js';

const CSS = `
.pilot{position:absolute;inset:0;pointer-events:none;font:14px/1.45 WebcastDIN,"Segoe UI",system-ui,sans-serif;color:#fff}
.pilot[hidden]{display:none}
.pilot .dials{position:absolute;right:14px;top:62px;width:236px;padding:12px 14px;border-radius:6px;background:rgba(8,10,14,.66)}
.pilot h2{margin:0 0 8px;font-size:15px;font-weight:600}
.pilot svg{display:block;width:100%}
.pilot dl{display:grid;grid-template-columns:auto auto;gap:2px 8px;margin:10px 0 0;font-variant-numeric:tabular-nums}
.pilot dt{opacity:.85;color:#fff;font-size:13px;font-weight:400;letter-spacing:0;text-transform:none}.pilot dd{margin:0;text-align:right;font-weight:600}
.pilot dd.bad{color:#ffb39c}
.pilot .say{position:absolute;top:76px;left:50%;transform:translateX(-50%);max-width:min(560px,46vw);padding:8px 18px;border-radius:6px;background:rgba(8,10,14,.66);font-size:20px;font-weight:600;text-align:center;text-wrap:balance}
.pilot .say.now{background:#ff5a3c}
.pilot .say:empty{display:none}
.pilot svg text{fill:#fff;font-size:12.5px;font-weight:600}.pilot svg .do{fill:#7fe0a0}
.pilot .legend{display:grid;grid-template-columns:auto auto;gap:1px 10px;margin:4px 0 0;font-size:12px}
.pilot .legend span{white-space:nowrap}.pilot .legend svg{display:inline-block;width:14px;height:14px;margin-right:6px;vertical-align:-2px}
.pilot .card{position:absolute;z-index:1;left:50%;top:44%;transform:translate(-50%,-50%);box-sizing:border-box;width:min(460px,86vw);padding:22px 26px;border-radius:8px;background:rgba(8,10,14,.86);pointer-events:auto}
.pilot .card[hidden]{display:none}
.pilot .card h2{font-size:26px;line-height:1.2;margin-bottom:6px;text-wrap:balance}
.pilot .card p{margin:0 0 14px;font-size:15px}
.pilot .card ul{margin:0 0 16px;padding:0;list-style:none;font-size:14px}.pilot .card ul:empty{display:none}.pilot .card li{margin:0 0 6px}.pilot .card li b{font-weight:600}
.pilot .card div{display:flex;flex-wrap:wrap;gap:8px}
.pilot button{padding:9px 16px;border:0;border-radius:4px;background:rgba(255,255,255,.16);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.pilot button:hover{background:rgba(255,255,255,.28)}
.pilot button:first-child{background:#e2492c}.pilot button:first-child:hover{background:#f0593b}
.pilot button:focus-visible{outline:2px solid #fff;outline-offset:2px}${LANES_CSS}${RIG_CSS}
.pilot .top .swap{pointer-events:auto;padding:2px 9px;margin-left:auto;font-size:11px;background:rgba(255,255,255,.16)}
.pilot .top .swap:hover{background:rgba(255,255,255,.28)}`;

const HOW = [
  ['Circle:', 'the white cross is your nose, the green ring is where to point it. Steer until the ring sits around the cross.'],
  ['Power bar:', 'white is your power, the green arrow is where to set it.'],
  ['Keys:', 'a key or button turns orange a second or two before you need it, then green and presses itself: press it now. Red means you pressed it when it was not wanted. With a controller connected you see the controller. Press G for falling bars instead.'],
];
const ION_HOW = ['Ion engines:', 'hold Shift with the arrows, or push the right stick, to slide without leaning. Press X to fly it empty: with nobody aboard it turns and slides far harder.'];
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const far = (m) => (Math.abs(m) >= 9950 ? `${(m / 1000).toFixed(0)} km` : Math.abs(m) >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m.toFixed(Math.abs(m) < 20 ? 1 : 0)} m`);

/** alone: a ship without a booster has nothing to let go of. */
export function createPanel(parent, NAMES, alone = false, ions = false) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.className = 'pilot';
  root.hidden = true;
  root.innerHTML = `
<div class="dials"><h2></h2>
<svg viewBox="-8 -18 204 186" role="img" aria-label="Nose direction and engine power">
<text x="75" y="-4" text-anchor="middle">Nose direction</text><text x="172" y="-4" text-anchor="middle">Power</text>
<text class="do aim" x="75" y="162" text-anchor="middle"></text><text class="do pow" x="172" y="162" text-anchor="middle"></text>
<g fill="none" stroke="#fff"><circle cx="75" cy="75" r="68" stroke-opacity=".35"/><circle cx="75" cy="75" r="34" stroke-opacity=".2"/>
<path d="M7 75h50M93 75h50M75 7v50M75 93v50" stroke-opacity=".25"/>
<path d="M75 63v24M63 75h24" stroke-width="2.5"/>
<circle class="ring" cx="75" cy="75" r="13" stroke="#7fe0a0" stroke-width="3.5"/>
<rect x="164" y="7" width="16" height="136" rx="3" stroke-opacity=".35"/></g>
<rect class="lever" x="165" width="14" fill="#fff"/><path class="want" d="M150 0l12 -6v12z" fill="#7fe0a0"/></svg>
<div class="legend"><span><svg viewBox="0 0 14 14"><path d="M7 1v12M1 7h12" stroke="#fff" stroke-width="2"/></svg>your nose</span>
<span><svg viewBox="0 0 14 14"><circle cx="7" cy="7" r="5" fill="none" stroke="#7fe0a0" stroke-width="2.5"/></svg>point it here</span>
<span><svg viewBox="0 0 14 14"><path d="M4 1h6v12h-6z" fill="#fff"/></svg>your power</span>
<span><svg viewBox="0 0 14 14"><path d="M1 7l11-5v10z" fill="#7fe0a0"/></svg>set it here</span></div>
<dl></dl></div>
<div class="say" role="status"></div>
<div class="card" hidden><h2></h2><p></p><ul></ul><div></div></div>`;
  parent.appendChild(root);
  const $ = (q) => root.querySelector(q);
  const ui = { name: $('.dials h2'), ring: $('.ring'), lever: $('.lever'), want: $('.want'), list: $('dl'), say: $('.say'), aim: $('.aim'), pow: $('.pow'), card: $('.card') };
  // the key guide: in 3D, the keyboard or the controller in use; falling bars
  // as the other view (G, or the button on the panel)
  const lanes = createLanes(root);
  const rigs = { keyboard: createKeycaps(root) };
  const VIEW = 'starship.pilot.guide';
  let view = 'keys';
  try { if (localStorage.getItem(VIEW) === 'bars') view = 'bars'; } catch { /* no storage, keep the default */ }
  let guideOn = false;
  let device = 'keyboard';
  const swap = (box, label, to) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swap';
    b.textContent = label;
    b.onclick = () => { b.blur(); setView(to); };
    box.querySelector('.top').append(b);
  };
  /** The 3D guide for a device, made the first time it is needed. */
  const rigFor = (d) => {
    if (!rigs[d]) {
      rigs[d] = createPad3d(root, d);
      swap(rigs[d].box, 'Bars', 'bars');
    }
    return rigs[d];
  };
  const syncGuide = () => {
    lanes.box.hidden = !guideOn || view !== 'bars';
    for (const [d, r] of Object.entries(rigs)) r.shown(guideOn && view === 'keys' && d === device);
  };
  const setView = (to) => {
    view = to;
    try { localStorage.setItem(VIEW, to); } catch { /* no storage */ }
    syncGuide();
  };
  swap(lanes.box, '3D', 'keys');
  swap(rigs.keyboard.box, 'Bars', 'bars');
  const rows = new Map();
  let shown = '';
  function table(list) {
    const names = list.map((r) => r[0]).join();
    if (names !== shown) {
      shown = names;
      ui.list.replaceChildren();
      rows.clear();
      for (const [name] of list) {
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = name;
        ui.list.append(dt, dd);
        rows.set(name, dd);
      }
    }
    for (const [name, value, bad] of list) {
      const dd = rows.get(name);
      if (dd.textContent !== value) dd.textContent = value;
      dd.className = bad ? 'bad' : '';
    }
  }

  /** mirror: -1 when the camera looks from the other side; see anim.js. */
  function update(r, { auto, help, empty = false, mirror = 1, keys }) {
    const { s, g } = r;
    ui.name.textContent = auto ? `Autopilot: ${NAMES[s.body]}` : NAMES[s.body];
    guideOn = !!keys;
    const pad = keys?.device && keys.device !== 'keyboard' ? keys.device : null;
    if (keys && view === 'keys') rigFor(pad || 'keyboard');
    device = pad || 'keyboard';
    syncGuide();
    if (keys) {
      const act = s.body === 'stack' ? { short: 'let go', long: 'let the ship go' } : { short: 'engines', long: s.lit ? 'engines off' : 'engines on' };
      act.key = pad ? glyph(pad, 'south') : 'Space';
      (view === 'keys' ? rigs[device] : lanes).update({ ...keys, now: s.t, m: mirror, auto, act });
    }
    // the ring shows which way to push, not a scale of degrees all the way out
    let dx = ((((g.aim[0] - s.pitch + 180) % 360) + 360) % 360 - 180) * mirror;
    let dy = (g.aim[1] - s.side) * mirror;
    const len = Math.hypot(dx, dy) || 1;
    const out = 62 * (1 - Math.exp(-len / 14)) / len;
    ui.ring.setAttribute('cx', 75 + dx * out);
    ui.ring.setAttribute('cy', 75 + dy * out);
    const sliding = r.slides && help;
    const word = (x, y, small) => [x < -small ? 'left' : x > small ? 'right' : '', y < -small ? 'away' : y > small ? 'closer' : ''].filter(Boolean).join(' and ');
    // up on the dial is away from the viewer
    const to = g.off || [r.dx, r.dz];
    const way = sliding ? word(-to[0] * mirror, -to[1] * mirror, 1.5) : word(dx, dy, 2.5);
    // sliding there faster than it can stop
    const fast = sliding && [[to[0], s.vx], [to[1], s.vz]].some(([d, v]) => Math.abs(v) > Math.max(Math.abs(d) * 0.4, 2.5));
    write(ui.aim, s.end ? '' : r.steadied && !sliding ? 'Help is steering' : fast ? 'Slow the slide' : sliding ? (way ? `Slide ${way}` : 'Lined up') : way ? `Steer ${way}` : 'On target');
    const lever = s.lit || s.held ? s.lever : 0;
    ui.lever.setAttribute('height', 134 * lever);
    ui.lever.setAttribute('y', 142 - 134 * lever);
    ui.want.setAttribute('transform', `translate(0 ${142 - 134 * (g.lit === false ? 0 : g.lever)})`);
    const gap = (g.lit === false ? 0 : g.lever) - lever;
    write(ui.pow, s.end || s.held ? '' : g.lit === false ? (s.lit ? 'Off' : '') : gap > 0.05 ? 'More' : gap < -0.05 ? 'Less' : 'Good');
    const list = [['Engines', s.lit || s.held ? String(r.engines.n) : 'off'], ['Up / down', `${Math.round(s.vy)} m/s`]];
    if (r.goal === 'land') {
      const L = r.s.body === 'ship' && Math.abs(r.dz) < 1e9 && r.deck ? LIMITS.deck : LIMITS.catch;
      list.push(['To go down', far(Math.max(r.dy, 0))]);
      if (r.fx !== undefined && r.dy > 3000) list.push(['Lands off by', far(Math.hypot(r.fx, r.fz)), Math.hypot(r.fx, r.fz) > 2500]);
      list.push([r.dx * mirror >= 0 ? 'Move left' : 'Move right', far(Math.abs(r.dx)), r.dy < 60 && Math.abs(r.dx) > 4]);
      // towards the viewer is south when looking north
      list.push([r.dz * mirror >= 0 ? 'Move away' : 'Move closer', far(Math.abs(r.dz)), r.dy < 60 && Math.abs(r.dz) > 4]);
      list.push(['Sideways', `${Math.hypot(s.vx, s.vz).toFixed(1)} m/s`, r.dy < 40 && Math.hypot(s.vx, s.vz) > L.drift]);
    } else if (s.body === 'ship') list.push(['Low point', r.low < -999e3 ? 'far below' : far(r.low)], ['Goal', '100 km']);
    else list.push(['Side load', `${Math.round((r.load / 21000) * 100)}%`, r.load > 13000]);
    if (r.goal === 'land') list.push(['Landing help', help ? 'on' : 'off']);
    if (ions) list.push(['Aboard', empty ? 'nobody' : 'people'], ['In the cabin', `${(s.cabin || s.gforce).toFixed(1)} g`, s.cabin > 6]);
    table(list);
  }
  function write(el, text) { if (el.textContent !== text) el.textContent = text; }
  function say(text, now = false) {
    if (ui.say.textContent !== text) ui.say.textContent = text;
    ui.say.classList.toggle('now', now);
  }
  /** buttons: [[label, onClick], ...]; the first is the one Enter means. */
  function card(title, text, buttons, how = false) {
    if (!title) { ui.card.hidden = true; return; }
    ui.card.querySelector('h2').textContent = title;
    ui.card.querySelector('p').textContent = text;
    ui.card.querySelector('ul').replaceChildren(...(how ? [...HOW, ...(ions ? [ION_HOW] : [])] : []).map(([k, what]) => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = k;
      li.append(b, ` ${what}`);
      return li;
    }));
    ui.card.querySelector('div').replaceChildren(...buttons.map(([label, onClick]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.onclick = () => { b.blur(); onClick(); };
      return b;
    }));
    ui.card.hidden = false;
  }
  return { root, lanes: (on) => { guideOn = on; syncGuide(); }, switchGuide: () => setView(view === 'keys' ? 'bars' : 'keys'), get guideView() { return view; }, update, say, card, show: (on) => { root.hidden = !on; }, get carded() { return !ui.card.hidden; } };
}
