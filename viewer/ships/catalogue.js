/* Every ship in the hangar: what it was, what it did, and the numbers its 3D
 * model is built from. Pure data, no DOM and no three.js, so the viewer, the
 * flight code and the desktop app's pages all read the same facts.
 *
 * est: true marks a number worked out here because nobody has published one.
 * body: metres and kilograms. engines: [count, ring radius, start angle, type,
 * steers], from the middle outwards, at most three rings per stage.
 * stand: it starts from, and its booster returns to, a stand instead of the tower.
 * foot: how far a ship's own legs reach below its hull.
 * jet: thrust (N) and exhaust speed (m/s) of a ship without rocket engines.
 * push: thrust of one sea-level engine at the ground, newtons, if not that of the Raptor in pilot/physics.js.
 * nose: height at which the ship's hull starts to taper, if not 1.4 diameters below the tip.
 * pins, grip: height of the points the tower arms hold the booster and the ship by.
 */
import { TOMORROW } from './tomorrow.js';

const A = Math.PI / 2;

const SPACEX = { name: 'SpaceX: Starship', url: 'https://www.spacex.com/vehicles/starship' };
const FAA = { name: 'FAA: Starship environmental assessment, 2022', url: 'https://www.faa.gov/space/stakeholder_engagement/spacex_starship' };
const wiki = (page, name) => ({ name: `Wikipedia: ${name}`, url: `https://en.wikipedia.org/wiki/${page}` });
const LAUNCHES = wiki('List_of_Starship_launches', 'List of Starship launches');
const VEHICLES = wiki('List_of_Starship_vehicles', 'List of Starship vehicles');
const TESTS = wiki('List_of_Starship_upper_stage_flight_tests', 'Starship upper stage flight tests');
const DESIGN = wiki('SpaceX_Starship_design_history', 'Starship design history');
const BOOSTER = wiki('SpaceX_Super_Heavy', 'SpaceX Super Heavy');
const CRAFT = wiki('SpaceX_Starship_(spacecraft)', 'Starship spacecraft');
const RAPTOR = wiki('SpaceX_Raptor', 'SpaceX Raptor');

const row = (label, value) => ({ label, value });
const guess = (label, value) => ({ label, value, est: true });
const flight = (name, date, result, text) => ({ name, date, result, text });

const R33 = [[3, 0.98, A, 'sea', true], [10, 2.36, 0.12, 'sea', true], [20, 3.44, 0.12, 'sea', false]];
const R6 = [[3, 1.45, A, 'sea', true], [3, 2.55, -A, 'vac', false]];
const R3 = [[3, 1.45, A, 'sea', true]];
const R1 = [[1, 0, 0, 'sea', true]];
const R31 = [[7, 1.5, 0, 'sea', true], [8, 2.6, 0.2, 'sea', true], [16, 3.7, 0, 'sea', false]];

export const GROUPS = [
  { id: 'stack', name: 'Full Starship' },
  { id: 'proto', name: 'Prototypes' },
  { id: 'paper', name: 'Never built' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'tomorrow', name: 'Tomorrow’s Rockets' },
];

/* What the four tall prototypes that crashed, and the one that did not, share. */
const TALL = { dia: 9, foot: 1.7, ship: { height: 50, dry: 120e3, prop: 330e3, engines: R3 }, booster: null };
const tallSpec = (peak, time) => [
  row('Height', '50 m'), row('Diameter', '9 m'), row('Engines', '3 Raptor, sea level'),
  row('Highest point', peak), row('Time in the air', time),
  guess('Empty mass', 'about 120 t'), guess('Propellant for the flight', 'about 330 t'),
  row('Hull', 'Stainless steel, 4 flaps'),
];
const BELLY = [
  'It falls flat on its belly, like a skydiver. Side on it has about ten times the area it has nose first, so the air does most of the braking for free.',
  'Four flaps steer the fall. They do not lift like wings; they fold in and out to change how much air each corner catches.',
  'Small separate tanks near the nose feed the landing burn. The main tanks are almost empty by then, and what is left sloshes away from the pipes during the flip.',
];

export const SHIPS = [
  {
    id: 'v3', name: 'Starship V3', group: 'stack', tag: 'Flying now', status: 'Flying since May 2026',
    summary: 'The Starship that flies today: taller, stronger, and the first version to bring both halves home from orbit.',
    spec: [
      row('Height', '124.4 m'), row('Diameter', '9 m'), row('Booster', '72.3 m, 33 Raptor 3 engines'), row('Ship', '52.1 m, 3 sea level and 3 vacuum engines'),
      row('Thrust at liftoff', '80.8 MN (8,240 t)'), row('Ship thrust', '15.8 MN (1,614 t)'),
      row('Propellant', '3,650 t booster, 1,600 t ship'), row('Fuel', 'Liquid methane and liquid oxygen'),
      row('Payload to low orbit', 'More than 100 t, reusable'),
    ],
    science: [
      'At liftoff its engines push with 80.8 MN, more than twice the Saturn V that went to the Moon.',
      'The gas leaves the engines at about 3.3 km/s. The power in that exhaust is about 130 GW, more than a hundred large power stations.',
      'Only three grid fins instead of four. The two that sit opposite each other also carry the points the tower catches it by.',
      'The open truss ring between the stages lets the ship light its engines while still attached. The flame escapes sideways through the gaps.',
      'Coming home from orbit, each kilogram of ship carries about 30 MJ of motion. Nearly all of it must turn into heat in the air instead of in the ship.',
    ],
    missions: [
      flight('Flight 12', '22 May 2026', 'partial', 'First V3 flight, booster 19 and ship 39, from the new second pad. The ship reached its planned path and released 22 satellites. The booster lost most engines after separation and hit the sea fast.'),
      flight('Flight 13', '24 July 2026', 'partial', 'Booster 20 lost engines in its landing burn. Ship 40 came down softly, tipped over as planned and survived; it was brought back to Starbase after 75 days at sea.'),
      flight('Flight 14', '28 September 2026', 'success', 'The first true orbit. Ship 41 released 26 working Starlink satellites at about 275 km and came down under control in the Pacific.'),
      flight('Flight 15', '13 November 2026', 'success', 'Booster 22 ran short of propellant and landed in the sea. Ship 42 flew 15 orbits in 22 and a half hours, and became the first ship ever caught by the tower. This is the flight the film is based on.'),
      flight('Flight 16', '21 December 2026', 'success', 'Booster 23 and ship 43 were both caught by the tower: the first time a whole orbital rocket came back.'),
    ],
    history: [
      'V3 is a new rocket more than an update. The engines lost most of their outer shielding because their pipes now run inside the metal. The ring between the stages stays on the booster instead of being thrown away.',
      'It also carries what earlier ships could not use: docking ports and pipes for refuelling in orbit, which flights to the Moon and Mars depend on.',
    ],
    sources: [SPACEX, LAUNCHES, BOOSTER, CRAFT],
    body: { dia: 9, look: 'v3', pins: 67, grip: 38.2, booster: { height: 72.3, dry: 280e3, prop: 3650e3, engines: R33 }, ship: { height: 52.1, dry: 165e3, prop: 1600e3, engines: R6 } },
  },
  {
    id: 'v2', name: 'Starship V2', group: 'stack', tag: 'Retired', status: 'Flew in 2025',
    summary: 'A longer ship on the first kind of booster. Three were lost in a row before the last two flew almost perfectly.',
    spec: [
      row('Height', '123.1 m'), row('Diameter', '9 m'), row('Booster', '71 m, 33 Raptor 2 engines'), row('Ship', '52.1 m, 3 sea level and 3 vacuum engines'),
      row('Thrust at liftoff', '73.5 MN'), row('Ship thrust', '15.7 MN (planned)'), row('Propellant', '3,400 t booster, 1,500 t ship'),
      row('Empty mass', '275 t booster, about 85 t ship'),
    ],
    science: [
      'The front flaps moved towards the back of the hull and became thinner. On V1 the hot gas had burned through their hinges.',
      'A quarter more propellant in a hull only 1.8 m longer: the domes between the tanks were moved, not just the walls stretched.',
      'Shaking helped to destroy ship 33. A long pipe full of propellant has its own note, like a guitar string. If the engines hit that note, the pipe shakes until something leaks.',
    ],
    missions: [
      flight('Flight 7', '16 January 2025', 'partial', 'Booster 14 was caught. Ship 33 leaked propellant, caught fire and was destroyed during its climb.'),
      flight('Flight 8', '6 March 2025', 'partial', 'Booster 15 was caught. Ship 34 lost several engines during its climb and went out of control.'),
      flight('Flight 9', '27 May 2025', 'failure', 'The first booster to fly twice broke up during its landing burn. Ship 35 reached space, then leaked, spun and broke up over the Indian Ocean.'),
      flight('Flight 10', '26 August 2025', 'success', 'Ship 37 released its first test satellites, lit an engine in space and came down within three metres of its target.'),
      flight('Flight 11', '13 October 2025', 'success', 'The last V2, and the last launch from pad 1 before it was rebuilt. Booster 15 flew again and ship 38 landed on target, mostly undamaged.'),
    ],
    history: [
      'Only the ship was new. It flew on the older booster, so V2 was always meant to be a step on the way to V3.',
      'One ship never flew: it was lost on the test stand in June 2025, which delayed Flight 10 by about two months.',
      'Sources disagree about its height. This page adds the published lengths of the two stages.',
    ],
    sources: [LAUNCHES, CRAFT, BOOSTER],
    body: { dia: 9, look: 'v2', pins: 67.4, grip: 38.2, booster: { height: 71, dry: 275e3, prop: 3400e3, engines: R33 }, ship: { height: 52.1, dry: 85e3, prop: 1500e3, engines: R6 } },
  },
  {
    id: 'v1', name: 'Starship V1', group: 'stack', tag: 'Retired', status: 'Flew from 2023 to 2024',
    summary: 'The first complete Starship. In six flights it went from an explosion over the Gulf to a booster caught in mid-air.',
    spec: [
      row('Height', '121.3 m'), row('Diameter', '9 m'), row('Booster', '71 m, 33 Raptor 2 engines'), row('Ship', '50.3 m, 3 sea level and 3 vacuum engines'),
      row('Thrust at liftoff', '73.5 MN'), row('Ship thrust', '12.25 MN'), row('Propellant', '3,400 t booster, 1,200 t ship'), row('Empty mass of the ship', 'about 100 t'),
    ],
    science: [
      'Stainless steel, not carbon fibre. It is heavier, but gets stronger when it is cold and still holds at temperatures that ruin carbon fibre.',
      'About 18,000 six-sided tiles cover the side that meets the air. They are held by pins with gaps between them, because steel shrinks when the tanks are filled and the tiles do not.',
      'Hot staging: the ship lights its engines before letting go. A rocket that never stops pushing wastes less of its fuel holding itself up.',
      'The tower catches the booster, so it needs no legs. Every tonne left off the booster leaves room for more payload.',
    ],
    missions: [
      flight('Flight 1', '20 April 2023', 'failure', 'Booster 7 and ship 24. Several engines failed, it began to spin and was blown up. The blast of the engines dug a crater under the pad.'),
      flight('Flight 2', '18 November 2023', 'partial', 'All 33 engines burned to the end and hot staging worked the first time. Both stages were lost afterwards.'),
      flight('Flight 3', '14 March 2024', 'partial', 'Ship 28 reached space and moved propellant between tanks, then was lost during re-entry.'),
      flight('Flight 4', '6 June 2024', 'success', 'Both stages came down softly on the water. The ship did it with one front flap nearly burned through.'),
      flight('Flight 5', '13 October 2024', 'success', 'The tower caught booster 12 at the first attempt, the first time any rocket was caught.'),
      flight('Flight 6', '19 November 2024', 'success', 'Damage to the tower sent the booster to the sea. Ship 31 relit an engine in space and landed in daylight, with a toy banana on board.'),
    ],
    history: [
      'The ring that lets the ship light its engines early was added after Flight 1. Without it the first stack stood about 120 m tall.',
      'After Flight 1 a steel plate that sprays water upwards was put under the pad. It has protected every launch since.',
    ],
    sources: [LAUNCHES, CRAFT, BOOSTER, FAA],
    body: { dia: 9, look: 'v1', nose: 35.7, pins: 67.4, grip: 34.6, booster: { height: 71, dry: 275e3, prop: 3400e3, engines: R33 }, ship: { height: 50.3, dry: 100e3, prop: 1200e3, engines: R6 } },
  },
  {
    id: 'starhopper', name: 'Starhopper', group: 'proto', tag: 'The first hopper', status: 'Flew in 2019, now a monument',
    summary: 'A steel water tower with one engine and three legs, built outdoors in Texas. It proved that the engine and the idea worked.',
    spec: [
      row('Height', '20 m'), row('Height with its first nose cone', '39 m'), row('Diameter', '9 m'), row('Engines', '1 Raptor'), row('Highest flight', '150 m'),
      row('Longest flight', '57 seconds'), row('Legs', '3, fixed'), guess('Empty mass', 'about 60 t'),
    ],
    science: [
      'Its Raptor was the first full-flow staged combustion engine ever to fly. All of the fuel and all of the oxygen go through the pumps\' turbines first, so nothing is wasted and the turbines run cooler.',
      'With one engine in the middle it could tilt its thrust to move sideways, but not stop itself from slowly turning. Small gas jets did that.',
      'To hover, thrust must equal weight exactly, and the weight drops every second as propellant burns. The engine has to throttle down all the way through.',
      'Its best flight went up 150 metres and across 100 in under a minute. Slow is the hard part: a rocket is steady when it is fast, and has to be balanced like a broom on a hand when it is not.',
    ],
    missions: [
      flight('Tied down', '3 April 2019', 'success', 'First firing of a Raptor on a vehicle, for about three seconds, chained to the ground.'),
      flight('Tied down again', '5 April 2019', 'success', 'Rose one metre, until the chains stopped it.'),
      flight('First free hop', '25 July 2019', 'success', 'Up to about 20 metres, roughly its own height, and down again. 22 seconds.'),
      flight('150 metre hop', '27 August 2019', 'success', 'Up to 150 metres, about 100 metres sideways, and down on another pad. 57 seconds.'),
    ],
    history: [
      'Building began in late 2018 beside a beach road. It was meant to look like a small Starship, but a storm in January 2019 blew the nose cone over, and SpaceX flew it without one.',
      'The FAA gave it its own permit, EP19-012, in June 2019.',
      'After two free flights it retired and became a water tank, weather station and camera mast. In 2024 it was moved next to the launch site as a monument.',
    ],
    sources: [VEHICLES, TESTS, RAPTOR, { name: 'Space.com: SpaceX\'s Starhopper aces its first hop', url: 'https://www.space.com/spacex-starhopper-prototype-first-hop.html' }],
    body: { dia: 9, look: 'hopper', booster: null, ship: { height: 20, dry: 60e3, prop: 60e3, engines: R1 } },
  },
  {
    id: 'sn5', name: 'Starship SN5', group: 'proto', tag: 'First full-size hop', status: 'Flew in 2020',
    summary: 'The first full-width Starship tank to fly: a bare steel cylinder with one engine off to the side and a block of steel on top.',
    spec: [
      guess('Height', '30 m'), row('Diameter', '9 m'), row('Engines', '1 Raptor (number 27)'), row('Highest point', '150 m'), row('Time in the air', '51 seconds'),
      guess('Empty mass', 'about 70 t'), row('Legs', '6, folding'),
    ],
    science: [
      'The engine sat where one of three would go, not in the middle. To keep its balance the whole ship flew leaning, so that the thrust passed through its centre of mass.',
      'The block on top stood in for the missing nose. It put the weight and balance where the real thing would have them.',
      'The hull is 4 mm steel. Empty, it can barely hold itself up; pressure in the tanks makes it stiff, like a drinks can before it is opened.',
    ],
    missions: [flight('150 metre hop', '4 August 2020', 'success', 'Up to 150 metres, sideways to the landing pad, and down on six short legs. 51 seconds.')],
    history: [
      'Four earlier tanks never flew. SN1 and SN3 collapsed in pressure tests and SN4 blew up after an engine firing. SN5 was the one that got through.',
      'It was scrapped in February 2021. No official height was published; this one is measured from its proportions.',
    ],
    sources: [VEHICLES, TESTS],
    body: { dia: 9, foot: 1.7, look: 'tank', booster: null, ship: { height: 30, dry: 70e3, prop: 70e3, engines: [[1, 1.45, A, 'sea', true]] } },
  },
  {
    id: 'sn6', name: 'Starship SN6', group: 'proto', tag: 'Second hop', status: 'Flew in 2020',
    summary: 'SN5\'s twin, flown a month later to show that the first hop was not luck.',
    spec: [
      guess('Height', '30 m'), row('Diameter', '9 m'), row('Engines', '1 Raptor (number 29)'), row('Highest point', '150 m'), row('Time in the air', '52 seconds'),
      guess('Empty mass', 'about 70 t'), row('Legs', '6, folding'),
    ],
    science: [
      'Two flights of the same shape 30 days apart lasted 51 and 52 seconds. That closeness was the real result: the control software could be trusted.',
      'Hovering costs 9.8 m/s of speed every second, whether or not the ship goes anywhere. Later landings wait as long as they dare before lighting the engines.',
      'One Raptor can turn its bell in any direction by a few degrees. On a ship this tall that is enough to steer.',
    ],
    missions: [flight('150 metre hop', '3 September 2020', 'success', 'The same flight as SN5: 150 metres up, across to the pad and down. 52 seconds.')],
    history: ['It was meant to fly again, but SN8 was nearly ready and could go much higher. SN6 was scrapped in January 2021.'],
    sources: [VEHICLES, TESTS],
    body: { dia: 9, foot: 1.7, look: 'tank', booster: null, ship: { height: 30, dry: 70e3, prop: 70e3, engines: [[1, 1.45, A, 'sea', true]] } },
  },
  {
    id: 'sn8', name: 'Starship SN8', group: 'proto', tag: 'First belly flop', status: 'Destroyed on landing, 2020',
    summary: 'The first with a nose, flaps and three engines. It fell 12 kilometres flat on its belly, stood up, and missed the landing by a few metres per second.',
    spec: tallSpec('12.5 km', '6 minutes 42 seconds'),
    science: [...BELLY,
      'The engine exhaust turned bright green just before the end. Starved of methane, the engine ran too hot and burned its own copper, and copper burns green.'],
    missions: [flight('High flight', '9 December 2020', 'partial', 'Climbed to 12.5 km shutting down its engines one by one, fell on its belly and flipped upright. Pressure in the small methane tank dropped, the engines faded and it hit the pad too fast.')],
    history: [
      'Before the flight Elon Musk gave it about one chance in three. It did everything on the list except the last ten seconds.',
      'Pieces of the pad thrown up during an engine test in November 2020 had already damaged it once.',
    ],
    sources: [VEHICLES, TESTS], body: { ...TALL, look: 'proto' },
  },
  {
    id: 'sn9', name: 'Starship SN9', group: 'proto', tag: 'Fell over, then flew', status: 'Destroyed on landing, 2021',
    summary: 'It tipped against the wall of its own building, was repaired in days, and flew. One engine would not relight for the landing.',
    spec: tallSpec('10 km', '6 minutes 26 seconds'),
    science: [...BELLY,
      'Two engines were meant to flip it and one failed to start. With half the push on one side it kept turning past upright and hit the pad at an angle.'],
    missions: [flight('High flight', '2 February 2021', 'partial', 'Climb and fall went as planned. One engine did not relight, so the ship turned too far and crashed.')],
    history: [
      'In December 2020 the stand under it gave way and it leaned against the inside of the High Bay. It got a new front flap.',
      'After this flight SpaceX changed the landing: light all three engines, then switch off the ones you do not need.',
    ],
    sources: [VEHICLES, TESTS], body: { ...TALL, look: 'proto' },
  },
  {
    id: 'sn10', name: 'Starship SN10', group: 'proto', tag: 'Landed, then exploded', status: 'Destroyed after landing, 2021',
    summary: 'The first to land in one piece. It stood on the pad for eight minutes, leaning, and then blew up.',
    spec: tallSpec('10 km', '6 minutes 20 seconds'),
    science: [...BELLY,
      'It touched down at about 10 m/s, five times faster than a lift. Helium used to pressurise the small tank had probably mixed into the methane, so the engine pushed less than ordered.'],
    missions: [flight('High flight', '3 March 2021', 'partial', 'Second try of the day. It landed hard, crushed its legs, leaned over with a fire at its base, and exploded eight minutes later.')],
    history: ['The first attempt that day stopped itself at ignition because one engine pushed slightly too hard. Three hours later the limit was raised and it flew.'],
    sources: [VEHICLES, TESTS], body: { ...TALL, look: 'proto' },
  },
  {
    id: 'sn11', name: 'Starship SN11', group: 'proto', tag: 'Lost in the fog', status: 'Destroyed in the air, 2021',
    summary: 'It flew in fog so thick that nobody saw it. Pieces came down around the pad before the landing burn was over.',
    spec: tallSpec('10 km', '5 minutes 49 seconds, until contact was lost'),
    science: [...BELLY,
      'A small methane leak on the way up burned the wiring of one engine. When that engine was relit, fuel had pooled where it should not, and it went off like a bomb. Engineers call it a hard start.'],
    missions: [flight('High flight', '30 March 2021', 'failure', 'The climb and fall looked normal on the data. Just after an engine relit for the landing, contact was lost and the ship broke apart.')],
    history: ['SN12, SN13 and SN14 were never flown. SpaceX went straight on to SN15, with hundreds of changes.'],
    sources: [VEHICLES, TESTS], body: { ...TALL, look: 'proto' },
  },
  {
    id: 'sn15', name: 'Starship SN15', group: 'proto', tag: 'It worked', status: 'Landed in 2021',
    summary: 'The fifth try. It went up through the clouds, fell back through them on its belly, and landed softly.',
    spec: tallSpec('10 km', '5 minutes 59 seconds'),
    science: [...BELLY,
      'Flat on its belly near the ground it falls at roughly 70 m/s, about 250 km/h. That is an estimate from its weight and size. Nose first it would be several times faster, and the landing burn far longer.'],
    missions: [flight('High flight', '5 May 2021', 'success', 'Up to 10 km in cloudy weather and down to a soft landing. A small fire at the base was out within 20 minutes.')],
    history: [
      'It had new engines, new electronics and new plumbing at the base. It also carried a Starlink dish on its side.',
      'It never flew again. It stood on show in the Rocket Garden until it was scrapped in July 2023. The next Starship to fly was the full stack.',
    ],
    sources: [VEHICLES, TESTS], body: { ...TALL, look: 'proto' },
  },
  {
    id: 'its2016', name: 'ITS', group: 'paper', tag: '2016', status: 'Shown in 2016, never built',
    summary: 'The Interplanetary Transport System: a black carbon fibre giant with 42 engines, meant to carry a hundred people to Mars.',
    spec: [
      row('Height', '122 m'), row('Diameter', '12 m, up to 17 m across the ship'), row('Booster', '77.5 m, 42 Raptor engines'), guess('Ship', '44.5 m, 3 sea level and 6 vacuum engines'),
      row('Thrust at liftoff', '128 MN'), row('Propellant', '6,700 t booster, 1,950 t ship'), row('Empty mass', '275 t booster, 150 t ship'),
      row('Hull', 'Carbon fibre'),
    ],
    science: [
      '128 MN would have been nearly four Saturn Vs. It is still more than any rocket that has flown.',
      'The booster was to land back on the launch mount itself, guided into slots. No legs, no arms.',
      'Its fuel was chosen for Mars: methane and oxygen can be made there from carbon dioxide in the air and ice in the ground.',
      'A trip was to take about 115 days on average. Leaving faster costs fuel, but saves food, air and radiation.',
    ],
    missions: [],
    history: [
      'Elon Musk presented it in Guadalajara, Mexico, in September 2016. SpaceX had already built one full-size carbon fibre tank, 12 m wide.',
      'The tank was later burst in a pressure test at sea. A year after the talk the rocket had shrunk to 9 m.',
    ],
    sources: [DESIGN, { name: 'SpaceX: Making Humans a Multiplanetary Species (2016)', url: 'https://www.spacex.com/media/making_life_multiplanetary_2016.pdf' }],
    body: {
      dia: 12, look: 'its', stand: true, nose: 19.5, push: 3.05e6,
      booster: { height: 77.5, dry: 275e3, prop: 6700e3, engines: [[7, 1.6, 0, 'sea', true], [14, 3.4, 0.1, 'sea', false], [21, 5.2, 0, 'sea', false]] },
      ship: { height: 44.5, dry: 150e3, prop: 1950e3, engines: [[3, 1.3, A, 'sea', true], [6, 3.9, 0, 'vac', false]] },
    },
  },
  {
    id: 'bfr2017', name: 'BFR 2017', group: 'paper', tag: '2017', status: 'Shown in 2017, never built',
    summary: 'The same dream at a size SpaceX could afford: 9 metres wide, one rocket to replace all the others.',
    spec: [
      row('Height', '106 m'), row('Diameter', '9 m'), row('Booster', '58 m, 31 Raptor engines'), row('Ship', '48 m, 3 sea level and 4 vacuum engines'),
      row('Thrust at liftoff', 'about 53 MN (5,400 t)'), row('Mass at liftoff', '4,400 t'), row('Payload to low orbit', '150 t, reusable'), row('Hull', 'Carbon fibre'),
    ],
    science: [
      'A small delta wing with split flaps. It was not for flying like a plane but for keeping the nose at the right angle in thin and thick air.',
      'Width was the big saving. A 9 m hull has a little over half the cross-section of a 12 m one, and it fits in buildings that already exist.',
      'Refuelling in orbit was the key idea. A ship that arrives with empty tanks and is filled up there can carry its full load on to Mars.',
    ],
    missions: [],
    history: [
      'Shown in Adelaide, Australia, in September 2017 with two sea level engines. A third was added weeks later, so that it could still land if one failed.',
      'Cargo, tanker and passenger ships were planned, and flights between cities on Earth in under an hour.',
    ],
    sources: [DESIGN, { name: 'SpaceX: Making Life Multiplanetary (2017)', url: 'https://www.spacex.com/media/making_life_multiplanetary_transcript_2017.pdf' }],
    body: {
      dia: 9, look: 'bfr2017', stand: true, nose: 27, push: 1.7e6,
      booster: { height: 58, dry: 200e3, prop: 2865e3, engines: R31 },
      ship: { height: 48, dry: 85e3, prop: 1100e3, engines: [[3, 1.1, A, 'sea', true], [4, 2.9, Math.PI / 4, 'vac', false]] },
    },
  },
  {
    id: 'bfr2018', name: 'BFR 2018', group: 'paper', tag: '2018', status: 'Shown in 2018, never built',
    summary: 'The Tintin rocket: three great tail fins that were also its legs, shown the day a passenger bought a trip round the Moon.',
    spec: [
      row('Height', '118 m'), row('Diameter', '9 m'), guess('Booster', '63 m, 31 Raptor engines'), row('Ship', '55 m, 7 engines'),
      row('Payload', '100 t to the surface of Mars'), row('Fins', '3 at the tail, 2 at the nose'), row('Hull', 'Carbon fibre'),
    ],
    science: [
      'Two of the tail fins fold to steer the fall. The third does nothing in the air: it is there because a stool needs three legs.',
      'Seven identical engines instead of two kinds. Less efficient in space, but only one engine to develop, and it can lose one or two and still land.',
      'This was the first design to fall flat and steer like a skydiver. Every Starship since has kept that.',
    ],
    missions: [],
    history: [
      'Shown on 17 September 2018 with its first customer, Yusaku Maezawa, who planned to fly round the Moon with a group of artists. That project was cancelled in 2024.',
      'Three months later carbon fibre was dropped for stainless steel, and in 2019 the name became Starship.',
    ],
    sources: [DESIGN, { name: 'Space.com: How SpaceX\'s giant rocket has changed', url: 'https://www.space.com/41901-spacex-bfr-mars-spaceship-rocket-design-changes.html' }],
    body: {
      dia: 9, look: 'bfr2018', stand: true, nose: 32, push: 1.7e6,
      booster: { height: 63, dry: 220e3, prop: 3000e3, engines: R31 },
      ship: { height: 55, dry: 85e3, prop: 1100e3, engines: [[1, 0, 0, 'sea', true], [6, 1.9, 0, 'sea', true]] },
    },
  },
  {
    id: 'starship2019', name: 'Starship 2019', group: 'paper', tag: '2019', status: 'Shown in 2019, never flew',
    summary: 'The first in shining steel, with two tail fins, legs that fold out of the hull, and room for 37 engines underneath.',
    spec: [
      row('Height', '118 m'), row('Diameter', '9 m'), row('Booster', '68 m, room for 37 Raptor engines'), row('Ship', '50 m, 3 sea level and 3 vacuum engines'),
      row('Empty mass of the ship', '120 t (goal)'), row('Payload to low orbit', '100 t, later 150 t'), row('Hull', '301 stainless steel'),
    ],
    science: [
      'Steel costs about a fiftieth as much as aerospace carbon fibre and keeps its strength up to about 800 °C. Only the belly needs a heat shield.',
      'An early plan was to sweat: let methane seep out through tiny holes in the belly to cool it. Tiles turned out simpler.',
      'With 37 places for engines, a flight could start with as few as 24 and still lift off.',
    ],
    missions: [],
    history: [
      'Shown at Boca Chica in September 2019 in front of Mk1, a full-size prototype about 50 m tall that weighed 200 t.',
      'Mk1 burst in a pressure test on 20 November 2019. Its twin in Florida, Mk2, was never finished. The next ones were called SN.',
    ],
    sources: [DESIGN, VEHICLES, { name: 'NASASpaceflight: Musk\'s Starship update, September 2019', url: 'https://www.nasaspaceflight.com/2019/09/spacex-musk-update-starship-program/' }],
    body: {
      dia: 9, look: 's2019', stand: true, nose: 34.5, push: 2e6,
      booster: { height: 68, dry: 230e3, prop: 3300e3, engines: [[7, 1.5, 0, 'sea', true], [12, 2.65, 0, 'sea', false], [18, 3.7, 0, 'sea', false]] },
      ship: { height: 50, dry: 120e3, prop: 1200e3, engines: R6 },
    },
  },
  {
    id: 'starship2', name: 'Starship 2.0', group: 'paper', tag: '18 metres wide', status: 'An idea from 2019',
    summary: 'Elon Musk once wrote that the next Starship would probably be 18 metres wide. Nobody has drawn it officially. This is what it could be.',
    spec: [
      guess('Height', '240 m'), row('Diameter', '18 m'), guess('Booster', '140 m, about 108 engines'), guess('Ship', '100 m, about 18 engines'),
      guess('Thrust at liftoff', 'about 265 MN'), guess('Mass at liftoff', 'about 21,000 t'),
    ],
    science: [
      'Double the width and you get four times the area, so four times the engines and four times the propellant at the same height.',
      'Height is limited by the engines, not by courage. Each square metre of base has to lift the column of propellant above it, and today\'s engines manage about 100 m of it with some push left over to climb. Going to 240 m needs stronger ones.',
      'Large tanks waste less. Propellant grows with volume but the steel around it with area, so a bigger rocket is a lighter shell for its size.',
      'Sound would be a problem. Four times the power is only 6 decibels more, but that is enough to double the distance at which windows rattle.',
    ],
    missions: [],
    history: [
      'The 18 m figure comes from one post in August 2019. The height comes from a fan\'s size chart. Everything else here is worked out from those two numbers.',
    ],
    sources: [DESIGN],
    body: {
      dia: 18, look: 'big', stand: true, push: 2.45e6,
      booster: { height: 140, dry: 1300e3, prop: 14600e3, engines: [[18, 2.6, 0, 'sea', true], [36, 5.2, 0, 'sea', false], [54, 7.9, 0, 'sea', false]] },
      ship: { height: 100, dry: 500e3, prop: 5000e3, engines: [[6, 2.4, 0, 'sea', true], [12, 6.3, 0, 'vac', false]] },
    },
  },
  {
    id: 'heliotrope', name: 'Heliotrope', group: 'fantasy', tag: 'Invented for this app', status: 'Never built, but the physics is real',
    summary: 'A black dart with no engine bells. Magnets hold its flame, four petals of glowing metal open in space, and it comes home wrapped in an aurora.',
    spec: [
      row('Height', '62 m'), row('Diameter', '12 m'), row('Stages', '1: it goes up whole and comes back whole'), row('Reactor', 'Fusion. This is the invented part'),
      row('Thrust at liftoff', '21.7 MN, 1.4 times its weight'), row('Exhaust speed', '9 km/s at launch, 200 km/s in space'),
      row('Power in the exhaust', '98 GW at launch, 3.6 GW in space'), row('Mass', '1,580 t full, 420 t empty, 100 t payload'), row('Propellant', '1,060 t of liquid methane, no oxygen'),
      row('Ion engines', '56 thin lines on the hull, 50 MN each. Invented, like the reactor'), row('Sideways', '3 g with people aboard, up to 50 g empty'),
    ],
    science: [
      'It needs less power than Super Heavy. Its exhaust leaves nearly three times faster, so each tonne of propellant pushes nearly three times longer, and one stage is enough.',
      'The flame is blue-green in air, from glowing carbon and CH, the colours of a gas cooker. In space only hydrogen is left to glow, and hydrogen glows magenta.',
      'In space heat can only leave as light. Its petals shed 400 MW, and to do that with their area they must be at 1,930 K. That is why they glow orange, and that exact orange.',
      'On re-entry its magnets push the hot gas away from the hull. Magnetic pressure falls with the sixth power of distance, so the glowing shock settles about two hull radii out.',
      'The green lines are ion engines, and each one can only push straight away from the hull. So to go left the right side fires, hardest in the middle. To swap ends fast, the tip fires on one side and the lowest engines on the other, like a firecracker on each end of a stick.',
      'At full power the ion engines would hit the people inside like a car crash. With people aboard the ship holds itself to 3 g.',
      'Labs in Europe and Japan are testing magnetic heat shields today. Nobody has flown one yet.',
    ],
    engine: {
      name: 'The main engine',
      about: 'A rocket engine with no bell. A fusion reactor heats methane until its molecules come apart, and magnets do the work of the metal: no metal could hold gas this hot. Only the reactor, the strength of its magnets and the current in the flame are invented. The numbers below follow from the thrust and the exhaust speed by ordinary rocket equations.',
      spec: [
        row('Thrust', '21.7 MN, nearly ten Raptor 2 engines'), row('Exhaust speed', '9 km/s, or 918 s of specific impulse. Raptor: about 3.3 km/s'), row('Propellant flow', '2.4 t of methane a second, no oxygen'),
        row('Gas temperature', '6,000 K, hotter than the face of the sun'), guess('Chamber pressure', '77 bar'), guess('Throat', '1.5 m across'), guess('Last magnet ring lets go at', '3.6 m across, Mach 2.9, about 2 bar'),
        guess('Magnets at the throat', '5 T. Holding 77 bar takes at least 4.4 T'), guess('Current down the flame', '3.5 million amperes'), guess('Flame at sea level', '4 m wide, a diamond every 15 m'), guess('Flame in space', '6 m wide, a diamond every 28 m'),
        row('Second mode, in space', 'Hydrogen at 200 km/s, 36 kN, 400 MW of waste heat'),
      ],
      parts: [
        ['Reactor', 'Fusion, and invented. It has to put at least 98 GW into the exhaust, about as much as a hundred large power stations.'],
        ['Heating chamber', 'Methane comes in cold round the edge and is heated in the middle. At 6,000 K it is mostly single atoms of carbon and hydrogen. Light atoms leave faster than heavy molecules, and that is where the exhaust speed comes from.'],
        ['Magnetic throat', 'The gas conducts electricity, so a strong field squeezes it like a wall that cannot melt. The walls still see its light, 70 MW on every square metre, so the cold methane flows along them first.'],
        ['Three open rings', 'They guide the flame as it speeds up and turn the push over to the hull through eight carbon spars. You can see right through them, because there is no bell to hide behind.'],
        ['Current in the flame', 'The last ring sends a current down the exhaust. Its own magnetic field squeezes the flame, which physicists call a pinch. Together with the air it keeps the flame narrow, also where the air is thin. Pinches like to buckle. Here the fast flow is assumed to keep it straight, as some fusion experiments do over about half a metre.'],
        ['Shock diamonds', 'The gas leaves at a little more pressure than there is round it. It swells, is pushed back in, and the shock waves cross in the middle again and again. At each crossing it heats up and shines. The app works out the spacing from the throttle and the height while you watch.'],
        ['No flame', 'An ordinary rocket sends out unburnt fuel that burns in the air, and that is the orange fire you see. This jet is held together until it is far behind the ship. The app leaves out the faint burning at its far end.'],
      ],
      start: [
        ['2.5 s before liftoff', 'The magnets are on and hold a charge of gas.'],
        ['2.3 s before', 'First light. A current turns the whole charge into plasma at once, and the blue-green flash drowns out everything for about half a second. Its strength is a choice, not a calculation. The effects menu (F6, Flames) has a slider for it.'],
        ['Until liftoff', 'The throttle climbs to half. The diamonds start close together and move apart as the pressure rises.'],
        ['Liftoff', 'Full thrust, 1.4 times the weight of the ship.'],
      ],
      limits: 'What nobody can build: the reactor, for one. Pulling methane apart into atoms also takes up to 250 GW more than the exhaust carries away as speed. How much of that comes back as the atoms join up again in the jet is a guess in these numbers. Exact figures would need a proper simulation of the gas.',
    },
    missions: [],
    history: [
      'A heliotrope is a purple flower that turns towards the sun. This ship was designed for this app, not by SpaceX.',
      'The rule was that only the reactor may be made up. The colour of the flame, the glow of the petals and the size of the aurora are calculated from the ship\'s own numbers while you watch.',
    ],
    sources: [
      { name: 'Aerospaceweb: shock diamonds in rocket exhaust', url: 'https://aerospaceweb.org/question/propulsion/q0224.shtml' },
      { name: 'Zap Energy: a pinch kept straight by its own flow', url: 'https://www.zapenergy.com/how-it-works' },
      { name: 'ESA: Magnetohydrodynamic flow control during re-entry', url: 'https://www.esa.int/gsp/ACT/projects/mhd_reentry/' },
      { name: 'CORDIS: A world-first magnetic shield for spacecraft re-entry', url: 'https://cordis.europa.eu/article/id/456306-a-world-first-magnetic-shield-for-spacecraft-re-entry' },
    ],
    body: { dia: 12, look: 'heliotrope', foot: 2.4, booster: null, ship: { height: 62, dry: 520e3, prop: 1060e3, engines: [[1, 0, 0, 'mag', true]], jet: { thrust: 21.7e6, ve: 9000 }, ions: true } },
  },
  ...TOMORROW,
];

export const engineCount = (rings) => rings.reduce((n, r) => n + r[0], 0);

/** The ship with this id, or the V3 for anything else. */
export const shipById = (id) => SHIPS.find((s) => s.id === id) || SHIPS[0];
