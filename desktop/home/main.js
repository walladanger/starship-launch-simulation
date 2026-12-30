/* The start screen: choose a ship, read about it, choose a mission, settings.
 * Views follow the address: #home #ships #ship/<id> #missions #settings. */
import { SHIPS, GROUPS, shipById, engineCount } from '../../viewer/ships/catalogue.js';
import { createStudio } from '../../viewer/ships/studio.js';
import { LEVELS, DEFAULT_LEVEL, STORAGE_KEY } from '../../viewer/quality.js';
import { PLAY } from './play.js';
import * as pictures from './pictures.js';

const $ = (id) => document.getElementById(id);
const app = $('app');

/** h('button.big', { onclick }, 'text', child...) */
function h(tag, props = {}, ...kids) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k in el && !k.startsWith('aria')) el[k] = v;
    else if (v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

/* ------------------------------------------------------------- settings */
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* lasts until the app closes */ } },
};
const chosen = () => shipById(store.get('starship.ship', 'v3'));
const choose = (id) => store.set('starship.ship', shipById(id).id);
// names only; the skies themselves live in viewer/sky/index.js
const SKIES = { '': 'Default', morning: 'Morning', sunrise: 'Sunrise', golden: 'Golden hour', midday: 'Midday', hazy: 'Gulf haze', broken: 'Broken cloud', clear: 'Clear', sunset: 'Sunset' };

const start = (scene, ship = chosen()) => window.shell.open({ scene, ship: ship.id, sky: store.get('starship.sky', '') });
const able = (ship, needs) => !needs || ship.can.includes(needs);

/* ------------------------------------------------------------ the 3D view */
const gl = document.createElement('canvas').getContext('webgl2');
const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
const card = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
const software = !gl || /swiftshader|basic render|llvmpipe/i.test(card); // no graphics card: show the picture only
if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();

const stage = $('stage');
const canvas = $('model');
let studio = null;
let onStage = null;
let angle = 0;
let spin = true;

function present(ship) {
  if (onStage === ship.id) return;
  onStage = ship.id;
  stage.classList.remove('live');
  $('still').src = pictures[ship.id];
  if (software) return;
  // let the page appear first; building a ship takes a moment
  setTimeout(() => {
    if (onStage !== ship.id) return;
    try {
      studio ??= createStudio(canvas);
      studio.show(ship.id);
      studio.reset();
    } catch (e) {
      console.warn('3D view unavailable', e); // the picture stays
      return;
    }
    angle = ship.id === 'heliotrope' ? 0.5 : -0.95;
    spin = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    paint();
    stage.classList.add('live');
  }, 60);
}
function paint() {
  studio.draw(angle, canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2));
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!stage.classList.contains('live') || stage.hidden || document.hidden) return;
  if (spin && !held) angle += dt * 0.22;
  paint();
}
let held = null;
stage.addEventListener('pointerdown', (e) => { held = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => {
  if (!held || !studio) return;
  angle += (e.clientX - held[0]) * 0.008;
  studio.tilt((e.clientY - held[1]) * 0.005);
  held = [e.clientX, e.clientY];
  spin = false;
});
for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, () => { held = null; });
stage.addEventListener('wheel', (e) => { if (studio) studio.zoom(Math.exp(-e.deltaY * 0.001)); }, { passive: true });
stage.addEventListener('dblclick', () => { if (studio) { studio.reset(); spin = true; } });

/* ----------------------------------------------------------------- views */
const num = (r) => h('div.row', {}, h('dt', {}, r.label), h('dd', {}, r.value, r.est && h('abbr.est', { title: 'Not published. Worked out for this app.' }, 'estimate')));

function home() {
  const ship = chosen();
  present(ship);
  const canWatch = able(ship, 'watch');
  return h('section.home', {},
    h('h1', {}, 'STARSHIP'),
    h('p.now', {}, h('b', {}, ship.name), ship.status),
    h('nav', { 'aria-label': 'Start' },
      canWatch
        ? h('button.primary', { 'data-scene': 'launch', onclick: () => start('launch') }, 'Launch', h('span', {}, `Watch ${ship.name} fly to orbit and back`))
        : h('button.primary', { onclick: () => go(`ship/${ship.id}`) }, `Open ${ship.name}`, h('span', {}, 'Facts, missions and history')),
      h('button', { id: 'toShips', onclick: () => go('ships') }, 'Load ship', h('span', {}, `${SHIPS.length} ships, from the first hopper to one that never was`)),
      h('button', { id: 'toMissions', onclick: () => go('missions') }, 'Load mission', h('span', {}, 'Watch, fly it yourself, or explore')),
      h('button', { id: 'toSettings', onclick: () => go('settings') }, 'Settings', h('span', {}, 'Picture quality, sky, full screen')),
      h('button', { id: 'quit', onclick: () => window.shell.quit() }, 'Quit')));
}

function shipCard(s) {
  const tall = s.spec.find((r) => r.label === 'Height');
  return h('button.card', { 'data-ship': s.id, 'aria-label': `${s.name}, ${s.tag}`, onclick: () => go(`ship/${s.id}`) },
    h('img', { src: pictures[s.id], alt: '', loading: 'lazy' }),
    h('span.name', {}, s.name), h('span.tag', {}, s.tag), h('span.tall', {}, tall.value),
    s.id === chosen().id && h('span.on', {}, 'Loaded'));
}
const ships = () => h('section.wide', {}, h('h2', {}, 'Load ship'),
  GROUPS.map((g) => h('div.group', {}, h('h3', {}, g.name), h('div.cards', {}, SHIPS.filter((s) => s.group === g.id).map(shipCard)))));

/* Height next to things people know. */
function heights(ship) {
  const metres = (s) => s.body.ship.height + (s.body.booster ? s.body.booster.height : 0);
  const list = [{ name: ship.name, m: metres(ship), me: true }, { name: 'Saturn V', m: 110.6 }, { name: 'Statue of Liberty', m: 93 }, { name: 'Space Shuttle', m: 56.1 }];
  if (ship.id !== 'v3') list.splice(1, 0, { name: 'Starship V3', m: metres(shipById('v3')) });
  list.sort((a, b) => b.m - a.m);
  return h('div.bars', {}, list.map((x) => h(x.me ? 'div.bar.me' : 'div.bar', {}, h('span', {}, x.name), h('i', { style: `width:${((x.m / list[0].m) * 100).toFixed(1)}%` }), h('b', {}, `${Math.round(x.m)} m`))));
}

const RESULT = { success: 'Success', partial: 'Partly worked', failure: 'Lost' };
const flightRow = (m, extra) => h('li', { className: m.result }, h('div', {}, h('b', {}, m.name), h('time', {}, m.date), h('em', {}, RESULT[m.result])), extra, h('p', {}, m.text));

function shipPage(id) {
  const ship = shipById(id);
  present(ship);
  const i = SHIPS.indexOf(ship);
  const step = (d) => SHIPS[(i + d + SHIPS.length) % SHIPS.length];
  const loaded = chosen().id === ship.id;
  const { booster, ship: upper } = ship.body;
  const engines = engineCount(upper.engines) + (booster ? engineCount(booster.engines) : 0);
  const height = ship.spec.find((r) => r.label === 'Height');
  const big = [[height.value.replace(' m', ''), 'metres tall'], engines ? [engines, engines > 1 ? 'engines' : 'engine'] : ['98', 'GW of flame'], ship.missions.length ? [ship.missions.length, ship.missions.length > 1 ? 'flights' : 'flight'] : [`${ship.body.dia}`, 'metres wide']];
  return h('section.page', { 'data-page': ship.id },
    h('div.paper', { tabIndex: -1 },
      h('p.tag', {}, `${GROUPS.find((g) => g.id === ship.group).name} · ${ship.status}`),
      h('h2', {}, ship.name),
      h('p.lead', {}, ship.summary),
      h('div.big', {}, big.map(([n, t]) => h('div', {}, h('b', {}, String(n)), t))),
      h('div.acts', {},
        able(ship, 'watch') && h('button.primary', { onclick: () => { choose(ship.id); start('launch', ship); } }, 'Launch it'),
        h('button', { id: 'load', disabled: loaded, onclick: () => { choose(ship.id); render(); } }, loaded ? 'Loaded' : 'Load this ship'),
        (able(ship, 'watch') || able(ship, 'fly')) && h('button', { onclick: () => { choose(ship.id); go('missions'); } }, 'Choose a mission')),
      h('h3', {}, 'Specifications'), h('dl', {}, ship.spec.map(num)),
      h('h3', {}, 'How tall is that?'), heights(ship),
      h('h3', {}, 'The science'), h('ul.science', {}, ship.science.map((t) => h('li', {}, t))),
      h('h3', {}, ship.missions.length ? 'Missions' : 'Missions: none'),
      ship.missions.length ? h('ol.flights', {}, ship.missions.map((m) => flightRow(m))) : h('p', {}, ship.group === 'fantasy' ? 'It has never flown, and nobody could build it yet.' : 'It stayed on paper.'),
      h('h3', {}, 'History'), ship.history.map((t) => h('p', {}, t)),
      h('h3', {}, 'Where this comes from'),
      h('ul.sources', {}, ship.sources.map((s) => h('li', {}, h('button.link', { title: s.url, onclick: () => window.shell.source(s.url) }, s.name))))),
    h('div.turn', {},
      h('button', { id: 'prev', onclick: () => go(`ship/${step(-1).id}`, true) }, `‹ ${step(-1).name}`),
      h('button', { id: 'next', onclick: () => go(`ship/${step(1).id}`, true) }, `${step(1).name} ›`)));
}

function missions() {
  const ship = chosen();
  const log = SHIPS.flatMap((s) => s.missions.map((m) => ({ ...m, ship: s }))).sort((a, b) => new Date(b.date) - new Date(a.date));
  return h('section.wide', {}, h('h2', {}, 'Load mission'),
    h('p.now', {}, 'Ship: ', h('b', {}, ship.name), h('button.link', { onclick: () => go('ships') }, 'change')),
    h('div.play', {}, PLAY.map((g) => h('div', {}, h('h3', {}, g.group), g.items.map((m) => {
      const ok = able(ship, m.needs);
      return h('button', { 'data-scene': m.scene, disabled: !ok, onclick: () => start(m.scene) }, m.name, h('span', {}, ok ? m.text : `Not ready for ${ship.name} yet.`));
    })))),
    h('h3', {}, `Every real flight so far (${log.length})`),
    h('ol.flights.log', {}, log.map((m) => flightRow(m, h('button.link', { onclick: () => go(`ship/${m.ship.id}`) }, m.ship.name)))));
}

const QUALITY = { performance: 'Fastest. Softer smoke and clouds.', high: 'Sharp. Smoke softens a little if frames run slow.', ultra: 'Smoke as sharp as rendered video. Needs a strong card.' };
function settings() {
  const about = h('p.about', {});
  const level = store.get(STORAGE_KEY, DEFAULT_LEVEL);
  const radios = LEVELS.map((l) => h('input', { type: 'radio', name: 'quality', value: l.id, checked: l.id === level, onchange: () => { store.set(STORAGE_KEY, l.id); about.textContent = QUALITY[l.id]; } }));
  if (!radios.some((r) => r.checked)) radios.find((r) => r.value === DEFAULT_LEVEL).checked = true;
  about.textContent = QUALITY[radios.find((r) => r.checked).value];
  const check = (key, dflt, title, text, then) => h('label.switch', {}, h('input', { type: 'checkbox', name: key, checked: store.get(key, dflt) === '1', onchange: (e) => { store.set(key, e.target.checked ? '1' : '0'); then?.(e.target.checked); } }), h('span', {}, h('b', {}, title), text));
  const sky = h('select', { id: 'skyPick', onchange: (e) => store.set('starship.sky', e.target.value) }, Object.entries(SKIES).map(([v, t]) => h('option', { value: v, selected: v === store.get('starship.sky', '') }, t)));
  return h('section.narrow', {}, h('h2', {}, 'Settings'),
    h('fieldset', {}, h('legend', {}, 'Picture quality'), radios.map((r, i) => h('label', {}, r, LEVELS[i].name))), about,
    h('label.field', {}, 'Sky', sky),
    check('starship.fullscreen', '0', 'Start in full screen', 'F11 switches at any time.', (on) => window.shell.fullscreen(on)),
    check('starship.fps', '1', 'Show the frame rate', 'F3 switches it during a scene.'),
    h('h3', {}, 'Keys'),
    h('dl.keys', {}, [['F2', 'Back to this screen'], ['F3', 'Frame rate'], ['F4', 'Picture quality'], ['F11', 'Full screen'], ['N', 'Add a note during any scene'], ['Esc', 'Back']].map(([k, t]) => h('div', {}, h('dt', {}, k), h('dd', {}, t)))),
    h('p.small', {}, 'This is a fan project. It is not made or approved by SpaceX.'));
}

/* ------------------------------------------------------------ navigation */
const TITLES = { ships: 'Load ship', missions: 'Load mission', settings: 'Settings' };
const go = (to, replace) => { if (replace) location.replace(`#${to}`); else location.hash = to; };
function render() {
  const [view, id] = location.hash.slice(1).split('/');
  const page = view === 'ship' ? shipPage(id) : { ships, missions, settings }[view]?.() || home();
  const atHome = page.classList.contains('home');
  document.body.dataset.view = page.classList[0];
  stage.hidden = !atHome && view !== 'ship';
  $('back').hidden = atHome;
  $('where').textContent = view === 'ship' ? shipById(id).name : TITLES[view] || 'Starship';
  // smoke tests and curious people can read the graphics card on any view
  page.append(h('p.small', { id: 'gpu' }, gl ? `Graphics: ${card}` : 'This PC did not offer WebGL 2, so the 3D scenes will not run.'));
  app.replaceChildren(page);
  app.scrollTop = 0;
  (page.querySelector('.primary, .paper') || page.querySelector('button'))?.focus({ preventScroll: true });
}
const back = () => go(location.hash.startsWith('#ship/') ? 'ships' : 'home');
$('back').onclick = back;
addEventListener('hashchange', render);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.dataset.view !== 'home') back();
  else if (document.body.dataset.view === 'page' && e.target.tagName !== 'SELECT') {
    if (e.key === 'ArrowLeft') $('prev').click();
    if (e.key === 'ArrowRight') $('next').click();
  }
});
if (store.get('starship.fullscreen', '0') === '1' && !sessionStorage.getItem('started')) window.shell.fullscreen(true);
sessionStorage.setItem('started', '1');
render();
requestAnimationFrame(frame);
