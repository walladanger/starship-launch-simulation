/* Flight instruments: where the nose points against where it should, throttle,
 * how far there is to go, and what to do next. Also the briefing before a flight
 * and the card after it. DOM only; every number comes from pilot.reading(). */
import { LIMITS } from './pilot.js';

const CSS = `
.pilot{position:absolute;inset:0;pointer-events:none;font:14px/1.45 WebcastDIN,"Segoe UI",system-ui,sans-serif;color:#fff}
.pilot[hidden]{display:none}
.pilot .dials{position:absolute;right:14px;top:62px;width:216px;padding:12px 14px;border-radius:6px;background:rgba(8,10,14,.66)}
.pilot h2{margin:0 0 8px;font-size:15px;font-weight:600}
.pilot svg{display:block;width:100%}
.pilot dl{display:grid;grid-template-columns:auto auto;gap:2px 8px;margin:10px 0 0;font-variant-numeric:tabular-nums}
.pilot dt{opacity:.85;color:#fff;font-size:13px;font-weight:400;letter-spacing:0;text-transform:none}.pilot dd{margin:0;text-align:right;font-weight:600}
.pilot dd.bad{color:#ffb39c}
.pilot .say{position:absolute;top:76px;left:50%;transform:translateX(-50%);max-width:min(560px,46vw);padding:8px 18px;border-radius:6px;background:rgba(8,10,14,.66);font-size:20px;font-weight:600;text-align:center;text-wrap:balance}
.pilot .say.now{background:#ff5a3c}
.pilot .say:empty{display:none}
.pilot .keys{position:absolute;left:18px;top:100px;margin:0;padding:9px 14px;border-radius:6px;background:rgba(8,10,14,.6);font-size:13px;line-height:1.5}
.pilot .keys b{display:inline-block;min-width:112px;font-weight:600}
.pilot .card{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);box-sizing:border-box;width:min(460px,86vw);padding:22px 26px;border-radius:8px;background:rgba(8,10,14,.86);pointer-events:auto}
.pilot .card[hidden]{display:none}
.pilot .card h2{font-size:26px;line-height:1.2;margin-bottom:6px;text-wrap:balance}
.pilot .card p{margin:0 0 14px;font-size:15px}
.pilot .card div{display:flex;flex-wrap:wrap;gap:8px}
.pilot button{padding:9px 16px;border:0;border-radius:4px;background:rgba(255,255,255,.16);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.pilot button:hover{background:rgba(255,255,255,.28)}
.pilot button:first-child{background:#e2492c}.pilot button:first-child:hover{background:#f0593b}
.pilot button:focus-visible{outline:2px solid #fff;outline-offset:2px}`;

const KEYS = [
  ['Arrows, W A S D', 'steer the nose'], ['E / Q', 'more / less throttle'], ['Space', 'let the ship go'], ['C', 'engines on / off'],
  ['F', 'landing help on / off'], ['O', 'autopilot'], ['Backspace', 'go back 10 seconds'], ['Enter', 'start again'], ['P', 'pause'], ['Y', 'stop flying'],
];
const ION_KEYS = [['Shift + arrows', 'slide on the ion engines'], ['X', 'people aboard / empty ship']];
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
<svg viewBox="0 0 188 150" role="img" aria-label="Attitude and throttle">
<g fill="none" stroke="#fff"><circle cx="75" cy="75" r="68" stroke-opacity=".35"/><circle cx="75" cy="75" r="34" stroke-opacity=".2"/>
<path d="M7 75h50M93 75h50M75 7v50M75 93v50" stroke-opacity=".25"/>
<path d="M75 63v24M63 75h24" stroke-width="2.5"/>
<circle class="ring" cx="75" cy="75" r="13" stroke="#7fe0a0" stroke-width="3.5"/>
<rect x="164" y="7" width="16" height="136" rx="3" stroke-opacity=".35"/></g>
<rect class="lever" x="165" width="14" fill="#fff"/><path class="want" d="M150 0l12 -6v12z" fill="#7fe0a0"/></svg>
<dl></dl></div>
<div class="say" role="status"></div><p class="keys"></p>
<div class="card" hidden><h2></h2><p></p><div></div></div>`;
  parent.appendChild(root);
  const $ = (q) => root.querySelector(q);
  const ui = { name: $('.dials h2'), ring: $('.ring'), lever: $('.lever'), want: $('.want'), list: $('dl'), say: $('.say'), keys: $('.keys'), card: $('.card') };
  ui.keys.append(...[...KEYS, ...(ions ? ION_KEYS : [])].filter(([k]) => !(alone && k === 'Space')).map(([k, what]) => {
    const row = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = k;
    row.append(b, what);
    return row;
  }));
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
  function update(r, { auto, help, empty = false, mirror = 1, keys = true }) {
    const { s, g } = r;
    ui.name.textContent = auto ? `Autopilot: ${NAMES[s.body]}` : NAMES[s.body];
    ui.keys.hidden = !keys;
    ui.keys.style.display = keys ? '' : 'none';
    // the ring shows which way to push, not a scale of degrees all the way out
    let dx = ((((g.aim[0] - s.pitch + 180) % 360) + 360) % 360 - 180) * mirror;
    let dy = (g.aim[1] - s.side) * mirror;
    const len = Math.hypot(dx, dy) || 1;
    const out = 62 * (1 - Math.exp(-len / 14)) / len;
    ui.ring.setAttribute('cx', 75 + dx * out);
    ui.ring.setAttribute('cy', 75 + dy * out);
    const lever = s.lit || s.held ? s.lever : 0;
    ui.lever.setAttribute('height', 134 * lever);
    ui.lever.setAttribute('y', 142 - 134 * lever);
    ui.want.setAttribute('transform', `translate(0 ${142 - 134 * (g.lit === false ? 0 : g.lever)})`);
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
  function say(text, now = false) {
    if (ui.say.textContent !== text) ui.say.textContent = text;
    ui.say.classList.toggle('now', now);
  }
  /** buttons: [[label, onClick], ...]; the first is the one Enter means. */
  function card(title, text, buttons) {
    if (!title) { ui.card.hidden = true; return; }
    ui.card.querySelector('h2').textContent = title;
    ui.card.querySelector('p').textContent = text;
    ui.card.querySelector('div').replaceChildren(...buttons.map(([label, onClick]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.onclick = () => { b.blur(); onClick(); };
      return b;
    }));
    ui.card.hidden = false;
  }
  return { root, update, say, card, show: (on) => { root.hidden = !on; }, get carded() { return !ui.card.hidden; } };
}
