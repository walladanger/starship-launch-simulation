/* Every effect setting that can be changed while the launch runs.
 *
 * SECTIONS describes them (the F6 menu is drawn from it), TUNE holds the live
 * values that the effects read each frame: TUNE.flame.length and so on.
 * Defaults are the normal look: a scale of 1, or null for "as the fuel" or "as
 * the sky". No browser needed, so the tests can check it. */

const item = (id, name, about, o) => ({ id, name, about, ...o });
/** Names of the skies in sky/index.js. */
const SKIES = { morning: 'Morning', sunrise: 'Sunrise', golden: 'Golden hour', midday: 'Midday', hazy: 'Gulf haze', broken: 'Broken cloud', clear: 'Clear', sunset: 'Sunset' };
/** A multiplier: 1 is the normal look. */
const scale = (id, name, about, max = 2, min = 0, more = {}) => item(id, name, about, { kind: 'range', min, max, step: 0.05, def: 1, unit: '×', ...more });
const range = (id, name, about, min, max, step, def, unit = '', more = {}) => item(id, name, about, { kind: 'range', min, max, step, def, unit, ...more });
/** The same as a percentage of the normal look. */
const percent = (id, name, about, max = 2, min = 0, more = {}) => scale(id, name, about, max, min, { percent: true, ...more });
const toggle = (id, name, about, def = true) => item(id, name, about, { kind: 'toggle', def });
const color = (id, name, about) => item(id, name, about, { kind: 'color', def: null });
const pick = (id, name, about, options, def) => item(id, name, about, { kind: 'select', options, def });

/** The pages of the settings menu, and which sections stand on each. */
export const TABS = [
  { id: 'vfx', name: 'VFX', sections: ['rubble', 'blast', 'debris', 'waves'] },
  { id: 'gas', name: 'Smoke simulation', sections: ['gas', 'gasLook', 'gasCost'] },
  { id: 'fire', name: 'Fire and smoke', sections: ['flame', 'smoke', 'fog', 'water', 'entry', 'sea'] },
  { id: 'place', name: 'Sky and site', sections: ['sky', 'life'] },
  { id: 'rest', name: 'Sound and speed', sections: ['sound', 'perf'] },
];

export const SECTIONS = [
  { id: 'rubble', name: 'Rocks and rubble', about: 'Broken concrete and rock thrown out of the pad by the exhaust at liftoff. Each piece is moved by the gas, the air and its own weight.', items: [
    toggle('on', 'Show rocks and rubble', 'Throw rocks and concrete out of the pad.'),
    percent('range', 'Range', 'How far pieces are thrown: the speed of the gas that drives them. Heavy pieces need more.', 2, 0.2),
    percent('size', 'Rubble size', 'Drawn size of every piece. Its flight stays the same.', 4, 0.2),
    percent('amount', 'Rubble amount', 'Number of slabs and rocks.', 4),
    percent('small', 'Small rubble amount', 'Number of smaller pieces: gravel and chips.', 4),
    percent('dust', 'Dust', 'Dust the pieces trail and kick up where they land.', 1),
  ] },
  { id: 'flame', name: 'Flames', about: 'Engine exhaust of booster and ship, and the light it throws.', items: [
    toggle('on', 'Show flames', 'Draw the exhaust and its light.'),
    pick('fuel', 'Fuel', 'Changes colour, soot and shock pattern together. Starship burns methane.', [['methalox', 'Methane'], ['kerolox', 'Kerosene'], ['hydrolox', 'Hydrogen']], null),
    scale('length', 'Length', 'How far the flame reaches below the engines.', 2.5, 0.2),
    scale('width', 'Width', 'How far the exhaust spreads sideways.', 2.5, 0.4),
    scale('bright', 'Brightness', 'Glow of the whole flame.', 3),
    scale('fire', 'Orange fire', 'Burning of leftover fuel in the air: the orange outer flame.', 3),
    scale('diamonds', 'Shock diamonds', 'Strength of the bright beads in the jet.', 3),
    scale('spacing', 'Diamond spacing', 'Distance from one bead to the next.', 2.5, 0.4),
    scale('soot', 'Soot', 'Dark smoke inside the flame.', 12),
    scale('speed', 'Flow speed', 'How fast streaks run down the flame.', 3),
    scale('ragged', 'Raggedness', 'How torn the edges and the tail are.', 2.5),
    scale('flash', 'Ignition flash', 'Heliotrope only: the blue-green flash when its engine first lights. 0 turns it off.', 1.5),
    scale('pad', 'Fire on the pad', 'Fire driven out of both sides of the launch mount at liftoff.', 3),
    scale('glowSmoke', 'Light on smoke', 'How strongly the flame lights smoke and fog.', 3),
    scale('glowGround', 'Light on surroundings', 'How strongly the flame lights tower and ground.', 4),
    scale('flicker', 'Flicker', 'Unsteadiness of that light.', 6),
    color('core', 'Colour: core', 'Hottest middle of the flame.'),
    color('after', 'Colour: fire', 'Main body of the flame.'),
    color('edge', 'Colour: edge', 'Cool outer edge.'),
    color('nozzle', 'Colour: at the engines', 'First metres out of the bells.'),
    color('high', 'Colour: thin air', 'Wide plume high up.'),
  ] },
  { id: 'waves', name: 'Shockwaves', about: 'Faint pressure waves at liftoff, running sideways through the smoke and dust.', items: [
    toggle('on', 'Show shockwaves', 'Draw the pressure waves.'),
    scale('strength', 'Strength', 'How clearly they show. Normal is only just visible.', 3),
    scale('smoke', 'Light in the smoke', 'How much the smoke brightens where a wave squeezes it.', 4),
    scale('mist', 'Mist behind them', 'White fog that flashes up in the low pressure behind each wave.', 4),
    scale('start', 'Ignition thumps', 'The first strong waves as the engines light.', 4),
    scale('spacing', 'Distance between them', 'Normal is about 20 m from crest to crest.', 4, 0.4),
    scale('speed', 'Speed', 'How fast they leave the engines. Normal is 525 m a second, the speed of sound in hot steam; in cool air it would be 350. Slow them down to watch them.', 2, 0.05),
  ] },
  { id: 'smoke', name: 'Launch smoke', about: 'Steam and dust thrown out by the engines at liftoff and at the catch. Apart from the first switch, these shape the earlier smoke: they count when the smoke simulation is off.', items: [
    toggle('on', 'Show smoke', 'Draw the ground cloud.'),
    scale('radius', 'Spread', 'How far out the cloud reaches. Normal is about 320 m, as the FAA reported.', 2, 0.2),
    scale('height', 'Height', 'How high the walls of smoke stand.', 2.5, 0.2),
    scale('density', 'Thickness', 'How solid the cloud looks.', 2.5),
    scale('dirt', 'Dirt', 'Brown dust mixed into the white steam.', 2.5),
    scale('billow', 'Billow depth', 'How deeply the surface is folded.', 2.5),
    scale('billowSize', 'Billow size', 'Size of the puffs.', 3, 0.35),
    scale('churn', 'Churning', 'How much the billows roll and curl.', 3),
    scale('drift', 'Wind drift', 'How far the wind carries it.', 5),
    scale('shade', 'Shading', 'Darkness of the side away from the sun.', 3),
    scale('shadow', 'Shadow on the ground', 'Shadow the cloud lays on things behind it.', 1.6),
  ] },
  { id: 'gas', name: 'How the gas behaves', about: 'Launch smoke worked out as real gas: thrust, heat and water go in, and it flows round the ground and the buildings. Turn it off for the earlier smoke, which is drawn from a formula and is set under Fire and smoke. 100% is the physical figure, or the best estimate where none is published. Each change works the cloud out again from the start.', items: [
    toggle('on', 'Use the smoke simulation', 'On: simulated gas. Off: the earlier smoke.'),
    percent('spread', 'Spread', 'Room the new gas takes up. More pushes the cloud wider and fills it out.', 2, 0.3, { slow: true }),
    percent('energy', 'Energy', 'Push of the exhaust: how hard it drives the smoke outward.', 2, 0.2, { slow: true }),
    percent('react', 'Reactivity', 'How fiercely left-over fuel burns in the air. More is hotter, and swells and rises faster.', 3, 0, { slow: true }),
    percent('rise', 'Lift', 'How strongly hot gas rises through the cooler air.', 2, 0, { slow: true }),
    percent('cooling', 'Cooling', 'How fast the heat goes into the air. Slower leaves it clear and rising for longer.', 3, 0.2, { slow: true }),
    percent('swirl', 'Swirl', 'Rolling and curling of the eddies.', 2.5, 0, { slow: true }),
    percent('steam', 'Steam', 'Water boiled off by the exhaust.', 2.5, 0.1, { slow: true }),
    percent('dust', 'Dust', 'Sand and dirt the blast lifts off the ground.', 3, 0, { slow: true }),
    percent('weight', 'Weight of drops and dust', 'How much they drag the cloud down as it cools.', 4, 0, { slow: true }),
    percent('life', 'Lasting time', 'How long the droplets take to dry.', 3, 0.2, { slow: true }),
    range('wind', 'Wind speed', 'At 10 m above the ground; stronger higher up.', 0, 15, 0.5, 2, 'm/s', { slow: true }),
    range('windDir', 'Wind direction', 'Which way it blows, all the way round.', 0, 355, 5, 330, '°', { slow: true }),
  ] },
  { id: 'gasLook', name: 'How it looks', about: 'How the simulated smoke is drawn. These change at once and do not work the cloud out again.', items: [
    percent('density', 'Density', 'How solid the smoke is.', 3, 0.05),
    percent('clear', 'Transparency', 'How much thin smoke fades to clear air. Less shows every wisp; more leaves only the thick parts.', 3, 0.25),
    percent('puff', 'Particle size', 'Size of the puffs and folds.', 3, 0.35),
    percent('fold', 'Fold depth', 'How deeply the surface is folded.', 2.5, 0),
    percent('fine', 'Fine detail', 'The smallest wisps and crumbs.', 3, 0),
    percent('soft', 'Soft edges', 'Crisp edges at low values, misty ones at high values.', 5, 0.3),
    percent('dirt', 'Dust colour', 'How brown the dust makes it.', 2.5),
    percent('shade', 'Shading', 'Darkness of the side away from the sun.', 3),
    percent('hollow', 'Depth in the hollows', 'How dark it gets between the billows.', 1.5),
    percent('shadow', 'Shadow on the ground', 'Shadow the cloud lays on things behind it.', 1.6),
    percent('glow', 'Burning gas', 'Brightness of the fire inside the smoke.', 3),
  ] },
  { id: 'gasCost', name: 'Resources', about: 'What the simulation takes from the graphics card. If the picture slows down, lower the grid first.', items: [
    pick('grid', 'Grid', 'Number of cells the air is cut into. Finer shows smaller eddies and costs more.', [['auto', 'As the picture quality'], ['low', 'Coarse: 130,000 cells'], ['medium', 'Medium: 370,000 cells'], ['high', 'Fine: 790,000 cells'], ['ultra', 'Finest: 2,360,000 cells']], 'auto'),
    range('rate', 'Steps a second', 'How often the gas is worked out while it is fast. It is half as often after 22 s, and a quarter after 70 s.', 8, 40, 1, 20, '', { slow: true }),
    range('rounds', 'Flow accuracy', 'Rounds spent on the pressure in each step. Fewer is faster, and the gas squeezes a little.', 2, 40, 1, 8, '', { slow: true }),
    range('keep', 'Rewind points', 'Moments kept so that going back is quick. Each takes 25 MB at the fine grid.', 0, 12, 1, 5, '', { slow: true }),
  ] },
  { id: 'fog', name: 'Cold fog', about: 'White vapour from the cold tanks before launch.', items: [
    toggle('on', 'Show fog', 'Draw the cold vapour.'),
    scale('pad', 'Round the rocket', 'Fog rolling over the launch pad.', 2),
    scale('farm', 'Tank farm', 'Fog between the storage tanks.', 2),
    scale('hull', 'On the hull', 'Vapour sliding down the cold sides.', 3),
    scale('vents', 'Vents', 'Plumes from the vents and the fuelling arm.', 3),
    scale('reach', 'Reach', 'How far out the fog spreads over the ground.', 2.5, 0.2),
    scale('height', 'Height', 'How deep the blanket is.', 3, 0.2),
    scale('roll', 'Rolling speed', 'How fast it pours outward.', 4),
    scale('fall', 'Falling speed', 'How fast vapour sinks along the hull.', 4),
    scale('pull', 'Engine suction', 'How hard the starting engines drag the vapour down the rocket. 0 leaves it hanging.', 1),
    scale('billow', 'Billow depth', 'How deeply its surface is folded.', 2.5),
    scale('billowSize', 'Billow size', 'Size of the puffs.', 3, 0.35),
    range('start', 'Starts', 'Time before liftoff at which it begins to form.', -50, -12, 1, -22, 's'),
  ] },
  { id: 'water', name: 'Water', about: 'Sound-suppression water thrown off the launch mount.', items: [
    toggle('on', 'Show water', 'Draw the water jets.'),
    scale('spray', 'Spray', 'Thickness of the white fans of fine spray.', 3),
    scale('amount', 'Drops', 'Number of single drops. More is slower.', 2),
    scale('height', 'Jet height', 'How high the jets climb.', 3, 0.2),
    scale('size', 'Drop size', 'Size of drops and ropes of water.', 3, 0.3),
    scale('reach', 'Thrown outward', 'How far the fans reach and the exhaust flings it.', 2.5, 0.2),
    range('start', 'Starts', 'Time from liftoff. The FAA papers put it 5 s before ignition.', -20, -4, 0.5, -8, 's'),
    range('stop', 'Stops', 'Time after liftoff.', 2, 40, 1, 22, 's'),
    toggle('atCatch', 'Water at the catch', 'Run it again when the booster comes back.'),
  ] },
  { id: 'blast', name: 'Blast on the site', about: 'What the exhaust does to light masts, fences and loose gear round the pad, worked out from their weight and stiffness. The camera never shakes.', items: [
    toggle('on', 'Move things on the site', 'Let the exhaust sway, bend and tip things over.'),
    percent('force', 'Blast force', 'Speed of the gas that reaches them. The push grows with its square.', 1.5, 0.2),
  ] },
  { id: 'debris', name: 'Falling ice', about: 'Ice shaken off the cold tanks at liftoff.', items: [
    toggle('on', 'Show falling ice', 'Draw flakes coming off the tanks.'),
    percent('ice', 'Ice amount', 'Number of falling flakes.', 4),
    percent('iceSize', 'Ice size', 'Size of each flake.', 4, 0.2),
  ] },
  { id: 'entry', name: 'Re-entry glow', about: 'Hot gas round the ship as it comes back.', items: [
    toggle('on', 'Show the glow', 'Draw the plasma.'),
    scale('bright', 'Brightness', 'Glow of the hot gas.', 3),
    scale('heat', 'Heat', 'Turns up colour and thickness together.', 2),
    scale('wake', 'Trail length', 'How far the glowing trail stretches.', 3, 0.2),
    scale('speed', 'Flow speed', 'How fast it streams past.', 3),
    scale('hull', 'Light on the hull', 'Glow thrown back on the ship.', 4),
  ] },
  { id: 'sea', name: 'Sea landing', about: 'Spray and fire as the ship lands on the barge.', items: [
    toggle('on', 'Show spray and steam', 'Draw drops, mist and steam.'),
    range('amount', 'Amount', 'Share of drops and puffs that are drawn.', 0, 1, 0.05, 1, '×'),
    scale('drops', 'Drop size', 'Size of single drops.', 4, 0.3),
    scale('clouds', 'Mist and steam size', 'Size of the soft puffs.', 3, 0.3),
    scale('solid', 'Mist and steam thickness', 'How solid the puffs look.', 2),
    scale('fire', 'Fire on the deck', 'Flame spreading over the deck.', 2),
    scale('light', 'Light on the barge', 'Glow the landing flame throws.', 4),
  ] },
  { id: 'sky', name: 'Light, sky and haze', about: 'Sun, clouds, air and how the camera sees them.', items: [
    pick('preset', 'Sky', 'Time of day and weather. K steps through them too.', Object.entries(SKIES).map(([k, v]) => [k, v]), null),
    range('az', 'Sun direction', 'Where the sun stands, all the way round.', 0, 360, 1, null, '°'),
    range('el', 'Sun height', 'Height of the sun above the horizon.', 1, 85, 0.5, null, '°'),
    range('haze', 'Haze', 'More haze hides the distance sooner.', 0.005, 0.3, 0.005, null),
    range('cloud', 'Clouds', 'Share of the sky they cover.', 0, 0.9, 0.02, null),
    range('cirrus', 'High thin cloud', 'Streaks far up.', 0, 1, 0.05, null),
    range('exposure', 'Exposure', 'Brightness of the whole picture.', 0.3, 3, 0.05, 1, '×'),
    range('bloom', 'Glow round bright things', 'Soft light spilling from flames and sun.', 0, 1.2, 0.02, 0.2),
    scale('glare', 'Sun glare', 'Lens flare and veil when the sun is in view.', 3),
    range('shake', 'Camera shake', 'Shakes the picture at liftoff, re-entry and catch. Normally off.', 0, 4, 0.05, 0, '×'),
  ] },
  { id: 'life', name: 'Site and ground', about: 'People, vehicles, birds and the land round the pads.', items: [
    toggle('clear', 'Clear the site', 'Launch-day look: no workers, vehicles or loose equipment.', false),
    toggle('parked', 'Parked vehicles', 'Cars and trucks standing in the yards.'),
    range('traffic', 'Traffic', 'Share of moving vehicles.', 0, 1, 0.05, 1, '×'),
    range('people', 'People', 'Share of the workers.', 0, 1, 0.05, 1, '×'),
    scale('dust', 'Dust', 'Dust raised by the trucks.', 3),
    toggle('beacons', 'Beacons', 'Blinking lights on machines.'),
    scale('speed', 'Working speed', 'How fast people and vehicles move.', 3),
    toggle('birds', 'Birds and drones', 'Everything flying round the site.'),
    toggle('brush', 'Bushes on the ridges', 'Bushes the laser scan found west of the pads.'),
    range('ridges', 'Ridge height', 'Height of the beach ridges west of the pads and the low islands south of them. 1 is as surveyed, about 0.5 to 1.5 m.', 1, 6, 0.1, 2.2, '×', { slow: true }),
  ] },
  { id: 'sound', name: 'Sound', about: 'Made here from filtered noise, following distance and engines. M turns it on and off.', items: [
    toggle('on', 'Play sound', 'Turn all sound on or off.'),
    scale('volume', 'Volume', 'Loudness of everything.', 1.5),
    scale('engines', 'Engines', 'Rumble and roar of booster and ship.', 2),
    scale('bass', 'Deep rumble', 'The part felt in the chest. Small speakers cannot play it.', 2),
    scale('crackle', 'Crackle', 'Sharp tearing sound from pressure spikes in the exhaust.', 3),
    scale('booms', 'Bangs', 'Ignition thumps, stage separation, sonic booms and the catch.', 2),
    scale('water', 'Water', 'Rush of the water deluge.', 3),
    scale('wind', 'Wind and vents', 'Quiet sounds round the launch site before liftoff.', 4),
    toggle('delay', 'Sound takes time', 'It travels 350 m a second, so a far camera sees first and hears later.'),
    toggle('calls', 'Spoken calls', 'A computer voice announces the countdown and main events.'),
    scale('callVolume', 'Voice volume', 'Loudness of the spoken calls.', 1),
  ] },
  { id: 'perf', name: 'Performance', about: 'Sharpness against speed.', items: [
    range('sharp', 'Smoke and flame sharpness', 'Share of the full picture size they are drawn at.', 0.2, 1, 0.05, null, '×', { slow: true }),
    range('steps', 'Flame steps', 'Samples along each line of sight. Fewer is faster and grainier.', 24, 160, 4, null),
    toggle('ease', 'Ease smoke when slow', 'Lowers smoke sharpness by itself to hold the frame rate. Never used at Ultra.'),
    toggle('shadows', 'Shadows', 'Shadows cast by the sun.'),
  ] },
];

const SPEC = new Map();
export const TUNE = {};
for (const s of SECTIONS) {
  TUNE[s.id] = {};
  for (const i of s.items) {
    SPEC.set(`${s.id}.${i.id}`, i);
    TUNE[s.id][i.id] = i.def;
  }
}
export const specOf = (path) => SPEC.get(path);
export const PATHS = [...SPEC.keys()];
const split = (path) => path.split('.');
export const tuneOf = (path) => { const [s, i] = split(path); return TUNE[s][i]; };
export const isChanged = (path) => tuneOf(path) !== SPEC.get(path).def;

/** The value made safe for this setting, or undefined if it makes no sense. */
export function fitting(path, v) {
  const p = SPEC.get(path);
  if (!p) return undefined;
  if (v === null) return p.def === null ? null : undefined;
  if (p.kind === 'toggle') return typeof v === 'boolean' ? v : undefined;
  if (p.kind === 'color') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined;
  if (p.kind === 'select') return typeof v === 'string' && p.options.some(([id]) => id === v) ? v : undefined;
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return Math.min(Math.max(v, p.min), p.max);
}

const listeners = [];
/** f(path) after each change. */
export const onTune = (f) => listeners.push(f);
const tell = (paths) => paths.forEach((p) => listeners.forEach((f) => f(p)));

export function setTune(path, v) {
  const ok = fitting(path, v);
  if (ok === undefined || ok === tuneOf(path)) return false;
  const [s, i] = split(path);
  TUNE[s][i] = ok;
  tell([path]);
  return true;
}

/** Back to normal: one setting, one section ("flame"), or everything. */
export function resetTune(what = '') {
  const hit = PATHS.filter((p) => (!what || p === what || p.startsWith(`${what}.`)) && isChanged(p));
  for (const p of hit) { const [s, i] = split(p); TUNE[s][i] = SPEC.get(p).def; }
  tell(hit);
  return hit.length;
}

/** Only what differs from the normal look: { "flame.length": 1.4 }. */
export const changedTune = () => Object.fromEntries(PATHS.filter(isChanged).map((p) => [p, tuneOf(p)]));

/** Replace every setting: those named take their value, the rest go to normal.
 *  Returns the names that were not understood. */
export function loadTune(set) {
  if (!set || typeof set !== 'object' || Array.isArray(set)) throw new Error('These are not effect settings.');
  const bad = Object.keys(set).filter((p) => fitting(p, set[p]) === undefined);
  const moved = [];
  for (const p of PATHS) {
    const want = Object.hasOwn(set, p) ? fitting(p, set[p]) : undefined;
    const v = want === undefined ? SPEC.get(p).def : want;
    if (v === tuneOf(p)) continue;
    const [s, i] = split(p);
    TUNE[s][i] = v;
    moved.push(p);
  }
  tell(moved);
  return bad;
}

/* ---------------------------------------------------- keeping them */
const NOW = 'starship.effects';
const NAMED = 'starship.effects.presets';
function read(store, key) {
  try {
    const v = JSON.parse(store.getItem(key));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}
const write = (store, key, v) => { try { store.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

/** The sky is chosen in the start menu each time, so it is not carried over. */
export function saveNow(store) {
  const { 'sky.preset': _, ...rest } = changedTune();
  return write(store, NOW, rest);
}
export const loadSaved = (store) => loadTune(read(store, NOW));
export const presets = (store) => read(store, NAMED);
export function savePreset(store, name) {
  const n = String(name).trim().slice(0, 40);
  if (!n || n === '__proto__') return null;
  return write(store, NAMED, { ...presets(store), [n]: changedTune() }) ? n : null;
}
export function removePreset(store, name) {
  const all = presets(store);
  delete all[name];
  return write(store, NAMED, all);
}
