/* What only the invented ships have: abilities, materials, a mission record,
 * papers and a printed data sheet. Everything here says that it is invented. */
import { FACT } from '../../viewer/ships/tomorrow.js';
import { papersOf } from '../../viewer/ships/papers.js';

const G = 9.80665;
const INVENTED = 'Written for this app. These flights, people and institutes do not exist.';

/** The blocks of a ship's page. h: element maker, row: one flight. */
export function extras(ship, { h, go, row, picture }) {
  const mark = (f) => h('span', { className: `fact ${f}` }, FACT[f]);
  const facts = (list) => h('ul.facts', {}, list.map((a) => h('li', {}, h('div', {}, h('b', {}, a.name), a.formula && h('span.formula', {}, a.formula), mark(a.fact)), h('p', {}, a.text))));
  return {
    before: [
      h('figure', {}, h('img', { src: picture, alt: `${ship.name} in flight` })),
      h('h3', {}, 'What it can do'), facts(ship.abilities),
      h('h3', {}, 'What it is made of'), facts(ship.materials),
    ],
    record: [
      h('h3', {}, 'Mission record'), h('p.small', {}, INVENTED),
      h('ol.flights', {}, ship.log.map((m) => row(m))),
      h('h3', {}, 'Planned'), h('ol.flights', {}, ship.next.map((m) => row(m))),
      h('h3', {}, 'Papers and data sheet'), h('p.small', {}, `${INVENTED} The formulas and the curves are real.`),
      h('div.papers', {},
        papersOf(ship.id).map((p, i) => h('button', { 'data-paper': p.id, onclick: () => go(`paper/${ship.id}/${i + 1}`) }, p.title, h('span', {}, `${p.by} · ${p.date}`))),
        h('button', { id: 'sheet', onclick: () => go(`sheet/${ship.id}`) }, 'Data sheet', h('span', {}, 'One page of numbers, drawn to scale'))),
    ],
  };
}

const nice = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : String(+v.toPrecision(3)));
function ticks(a, b, n = 5) {
  const raw = (b - a) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw) * p;
  const out = [];
  for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + step * 1e-6; v += step) out.push(+v.toFixed(9));
  return out;
}

/** A curve with its axes, as SVG text. */
export function plot({ x, y, xs, f, mark, note }) {
  const [W, H, L, R, T, B] = [640, 300, 62, 18, 30, 46];
  const ys = xs.map(f);
  const [x0, x1] = [xs[0], xs.at(-1)];
  const top = Math.max(...ys) * 1.08;
  const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v) => H - B - (v / top) * (H - T - B);
  const at = [X(mark[0]), Y(f(mark[0]))];
  const end = at[0] > W * 0.62;
  const step = (x1 - x0) / 50;
  const falls = mark[0] + step <= x1 && f(mark[0] + step) < f(mark[0]); // write on the side the curve leaves free
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${y} against ${x}. ${mark[1]}: ${nice(f(mark[0]))} at ${nice(mark[0])}">
    ${ticks(0, top, 4).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${nice(v)}</text>`).join('')}
    ${ticks(x0, x1).map((v) => `<line x1="${X(v)}" x2="${X(v)}" y1="${H - B}" y2="${H - B + 5}" class="axis"/><text x="${X(v)}" y="${H - B + 19}" text-anchor="middle">${nice(v)}</text>`).join('')}
    <line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="axis"/>
    <polyline class="curve" points="${xs.map((v, i) => `${X(v).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join(' ')}"/>
    <circle cx="${at[0]}" cy="${at[1]}" r="5" class="dot"/>
    <text x="${at[0] + (end ? -11 : 11)}" y="${falls !== end ? at[1] - 9 : Math.min(at[1] + 20, H - B - 8)}" text-anchor="${end ? 'end' : 'start'}" class="mark">${mark[1]}</text>
    <text x="${L - 50}" y="16" class="name">${y}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="name">${x}</text>
  </svg><figcaption>${note}</figcaption>`;
}

export function paperPage(ship, n, { h, go }) {
  const list = papersOf(ship.id);
  const p = list[n - 1] || list[0];
  const other = list[(list.indexOf(p) + 1) % list.length];
  return h('section.doc', { 'data-doc': p.id },
    h('article', {},
      h('p.stamp', {}, `Invented for this app. ${p.at} and the authors do not exist; the formulas are real.`),
      h('h2', {}, p.title), h('p.by', {}, p.by, h('br'), `${p.at} · ${p.date}`),
      h('p.abstract', {}, h('b', {}, 'Abstract. '), p.abstract),
      p.parts.slice(0, 2).map(([t, text], i) => [h('h3', {}, `${i + 1}. ${t}`), h('p', {}, text)]),
      h('p.eq', {}, p.formula),
      h('figure', { innerHTML: plot(p.chart) }),
      h('h3', {}, `3. ${p.parts[2][0]}`), h('p', {}, p.parts[2][1])),
    h('div.turn', {}, h('button', { onclick: () => go(`ship/${ship.id}`) }, `‹ ${ship.name}`), h('button', { id: 'other', onclick: () => go(`paper/${ship.id}/${list.indexOf(other) + 1}`, true) }, 'Other paper ›')));
}

/** Numbers worked out from the same figures that fly the ship. */
export function derived({ body }) {
  const { dry, prop, jet, height } = body.ship;
  const full = dry + prop;
  return [
    ['Height', `${height} m`], ['Width', `${body.dia} m`],
    ['Mass, full', `${(full / 1e3).toLocaleString('en-US')} t`], ['Mass, empty with cargo', `${(dry / 1e3).toLocaleString('en-US')} t`], ['Propellant', `${prop / 1e3} t`],
    ['Thrust', `${(jet.thrust / 1e6).toFixed(1)} MN`], ['Thrust over weight, liftoff', (jet.thrust / full / G).toFixed(2)],
    ['Exhaust speed', `${(jet.ve / 1e3).toFixed(1)} km/s`], ['Specific impulse', `${(Math.round(jet.ve / G / 10) * 10).toLocaleString('en-US')} s`],
    ['Propellant used at full thrust', `${(jet.thrust / jet.ve / 1e3).toFixed(1)} t/s`], ['Power in the exhaust', `${power(body)} GW`],
    ['Speed it can gain in space', `${((jet.ve * Math.log(full / dry)) / 1e3).toFixed(1)} km/s`],
  ];
}
/** GW in the exhaust, to two figures. */
export const power = ({ ship: { jet } }) => Number(((jet.thrust * jet.ve) / 2e9).toPrecision(2));

export function sheetPage(ship, { h, go, picture }) {
  const tall = ship.body.ship.height;
  const bar = (m) => `${(m / tall) * 100}%`;
  return h('section.doc.data', { 'data-doc': 'sheet' },
    h('article', {},
      h('p.stamp', {}, 'Invented for this app. The numbers obey the rocket equation and are the ones it flies with.'),
      h('h2', {}, ship.name), h('p.by', {}, `Data sheet · ${ship.tag} · ${ship.status}`),
      h('div.cols', {},
        h('figure', {}, h('img', { src: picture, alt: ship.name })),
        h('dl', {}, derived(ship).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))),
      h('h3', {}, 'Materials'),
      h('table', {}, h('tbody', {}, ship.materials.map((m) => h('tr', {}, h('th', {}, m.name), h('td', {}, m.formula), h('td', {}, FACT[m.fact]))))),
      h('h3', {}, 'Scale'),
      h('div.scale', {}, [[ship.name, tall], ['Bus', 12], ['Person', 1.8]].map(([t, m]) => h('div', {}, h('span', {}, t), h('i', { style: `width:${bar(m)}` }), h('b', {}, `${m} m`))))),
    h('div.turn', {}, h('button', { onclick: () => go(`ship/${ship.id}`) }, `‹ ${ship.name}`)));
}
