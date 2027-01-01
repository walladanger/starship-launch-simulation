/* Tomorrow's Rockets: three ships invented for this app. Pure data, like
 * catalogue.js, with four more fields:
 *   abilities, materials: each marked real, theory or fiction (see FACT)
 *   log, next: invented flights, flown and planned. `missions` is for real
 *   flights only, so here it is always empty.
 * body.ship.jet: thrust (N), exhaust speed (m/s).
 * They obey the rocket equation (tomorrow.test.mjs). The papers are in papers.js.
 */
const row = (label, value) => ({ label, value });
const has = (name, fact, text) => ({ name, fact, text });
const stuff = (name, formula, fact, text) => ({ name, formula, fact, text });
const trip = (name, date, result, text) => ({ name, date, result, text });
const link = (name, url) => ({ name, url });
const ONE = [[1, 0, 0, 'mag', true]];

/** What the three marks mean. */
export const FACT = { real: 'Exists today', theory: 'Allowed by physics', fiction: 'Made up' };

export const TOMORROW = [
  {
    id: 'emberlance', name: 'Emberlance', group: 'tomorrow', tag: 'Burns metal hydrogen', status: 'Imagined for 2049',
    summary: 'A squat cone that burns hydrogen squeezed until it turned to metal. Its fire runs down a glowing plug instead of out of a bell, and its nose opens like a flower.',
    spec: [
      row('Height', '46 m'), row('Diameter', '14 m at the base'), row('Stages', '1'), row('Engine', 'Ring of 24 chambers around a cooled plug'),
      row('Thrust at liftoff', '12.6 MN, 1.44 times its weight'), row('Exhaust speed', '10.6 km/s (1,080 s)'), row('Power in the exhaust', '67 GW'),
      row('Mass', '890 t full, 330 t empty with 120 t of cargo'), row('Propellant', '560 t: metallic hydrogen in liquid hydrogen'), row('Peak chamber heat', '3,900 K'),
    ],
    abilities: [
      has('Altitude-proof engine', 'real', 'Air presses the flame against the plug, so the engine fits itself to every height. Plug engines have been fired on test stands since the 1960s.'),
      has('The engine is the heat shield', 'theory', 'It comes home tail first. The same cold hydrogen that cools the plug in flight cools it against the air.'),
      has('Petal nose', 'real', 'Six hull panels swing out and hand over the cargo. The ship never throws anything away.'),
      has('Turnaround in 40 minutes', 'theory', 'One tank, one engine, no stage to stack and no tiles to check.'),
    ],
    materials: [
      stuff('Metastable metallic hydrogen', 'H', 'theory', 'Hydrogen pressed at about 5 million atmospheres. If it stays metal when the pressure is gone, which nobody knows, turning back releases 216 MJ per kilogram.'),
      stuff('Hafnium carbonitride', 'HfC₀.₇₅N₀.₂₂', 'real', 'The plug. Calculated to melt at 4,110 °C, the highest of any known material.'),
      stuff('Iridium on rhenium', 'Ir/Re', 'real', 'Chamber walls. Satellites already use small engines made of this pair.'),
      stuff('Amorphous boron lace', 'B', 'theory', 'The frame under the skin: stiffer than steel at a third of the weight.'),
    ],
    science: [
      'Nothing burns here. Each pair of hydrogen atoms that joins into a molecule gives off heat, and there is no oxygen on board at all.',
      'Pure metallic hydrogen would run above 6,000 K, hotter than anything can hold. Mixing in plain liquid hydrogen cools it to 3,900 K and still leaves twice the exhaust speed of the best engines today.',
      'The crimson is the colour of hydrogen itself: its strongest visible line is at 656 nanometres.',
      'A bell is right at only one height. A plug has no outer wall, so the air shapes the flame, and the thin air up high simply lets it spread.',
    ],
    log: [
      trip('Ember 1', '9 May 2049', 'partial', 'First flight. Two chambers went out at 31 km; the other 22 took over and it reached a lower orbit than planned.'),
      trip('Ember 4', '2 October 2049', 'success', 'Put a 110 t mirror segment into orbit and was back on its pad 96 minutes later.'),
      trip('Ember 11', '17 January 2051', 'success', 'Flew three times in one day, with the same crew and the same engine.'),
      trip('Ember 19', '30 August 2052', 'failure', 'A tank warmed past 91 K and the metal turned back to gas on the ground. Nobody was near. Every ship since carries two coolers.'),
    ],
    next: [
      trip('Ember 40', 'March 2055', 'planned', 'Carries the last of 64 petals for the Far Side Telescope.'),
      trip('Ember Deep', 'November 2056', 'planned', 'Refuelled in orbit, to the Moon and back without staging.'),
    ],
    history: [
      'The idea is that of a real 2010 paper from Harvard: metallic hydrogen could be the most powerful chemical rocket fuel there is. No lab has yet shown a lasting piece of it.',
      'The shape goes back to single-stage designs of the 1960s, which also came home on their engines. Emberlance itself was drawn for this app.',
    ],
    sources: [
      link('Silvera and Cole, 2010: Metallic hydrogen, the most powerful rocket fuel yet to exist', 'https://ui.adsabs.harvard.edu/abs/2010JPhCS.215a2194S'),
      link('NASA: Metallic hydrogen as a propellant', 'https://ntrs.nasa.gov/citations/20160010446'),
      link('Wikipedia: Hafnium carbonitride', 'https://en.wikipedia.org/wiki/Hafnium_carbonitride'),
    ],
    missions: [],
    body: { dia: 14, look: 'emberlance', foot: 1.6, flat: true, booster: null, ship: { height: 46, dry: 330e3, prop: 560e3, engines: [[24, 4.7, 0, 'cell', true]], jet: { thrust: 12.6e6, ve: 10600 } } },
  },
  {
    id: 'thunderhead', name: 'Thunderhead', group: 'tomorrow', tag: 'Rides on explosions', status: 'Imagined for 2061',
    summary: 'The biggest idea of the 1950s, made clean. Once a second a bead of fusion fuel goes off under a steel plate as wide as a house is long, and 3,300 tonnes climb on the blasts.',
    spec: [
      row('Height', '84 m'), row('Diameter', '26 m at the plate, 15 m hull'), row('Stages', '1'), row('Engine', '1 fusion pulse every second'),
      row('Average thrust', '46 MN, 1.42 times its weight'), row('Exhaust speed', '42 km/s (4,280 s)'), row('Energy of one pulse', '970 GJ, as much as 230 t of TNT'),
      row('Mass', '3,300 t full, 2,400 t empty with 900 t of cargo'), row('Propellant', '900 t of fuel beads and tungsten'), row('Shock absorber travel', '7 m'),
    ],
    abilities: [
      has('Lifts a whole town', 'theory', '900 tonnes of cargo on one stage: a Moon base in a single flight.'),
      has('Two-step shock absorbers', 'theory', 'The plate jumps up at thousands of g. Gas bags and 7 metre pistons stretch that into a push of about 2 g for the crew.'),
      has('No fallout', 'fiction', 'A speck of antimatter lights each bead, so no uranium or plutonium is needed. Nobody has made or stored that much antimatter.'),
      has('Plate-first return', 'theory', 'A plate built for a blast every second does not mind re-entry.'),
    ],
    materials: [
      stuff('Lithium-6 deuteride', '⁶LiD', 'real', 'The fuel bead. A solid, grey salt that is easy to store.'),
      stuff('Antihydrogen ice', 'H̄₂', 'theory', 'A few micrograms in each bead, hanging in a magnetic field. Antihydrogen atoms have been made and held since 2010, a few at a time.'),
      stuff('Tungsten-rhenium', 'W-26Re', 'real', 'Each bead drives a disc of tungsten into the plate. The plate itself is faced with the same alloy.'),
      stuff('Graphite oil', 'C', 'real', 'Sprayed on the plate before every pulse. Project Orion found that a thin film is enough to save it.'),
      stuff('Boron nitride nanotubes', 'BN', 'real', 'Woven gas bags that stay springy at 900 °C and also stop neutrons.'),
    ],
    science: [
      'A plate survives because each blast is so short. The gas at its face is far hotter than the Sun, but it is gone again before the heat gets in.',
      'Bigger is better with pulses. A heavy ship moves less with each kick, so the ride gets smoother the larger it is built.',
      'The flash is violet because the gas starts at tens of thousands of degrees. As the shell grows it thins, cools and turns red.',
      'In space there is no boom and no mushroom. The shell runs out as a clean, growing ball, and the plate cuts a shadow into it.',
    ],
    log: [
      trip('Anvil', '4 April 2061', 'success', 'A plate and a ballast tower, 40 pulses, 11 km high. Windows rattled 60 km away.'),
      trip('Thunderhead 1', '21 June 2062', 'success', 'To orbit with 400 t of water. The crew said it felt like being on a swing.'),
      trip('Thunderhead 3', '8 February 2064', 'partial', 'Pulse 212 did not light. The pistons overshot and bent, and it limped to orbit on half stroke.'),
      trip('Tycho Town', '19 September 2065', 'success', 'Set down a base for 80 people on the Moon, lights already on.'),
    ],
    next: [
      trip('Europa Anvil', 'May 2070', 'planned', 'Ten months to Jupiter with a 300 t drill and 24 people.'),
      trip('Ceres Ferry', 'January 2072', 'planned', 'The first regular line to the asteroid belt.'),
    ],
    history: [
      'Project Orion was real. From 1958 to 1965 American engineers worked on a ship that would ride on small atomic bombs, and flew a model on ordinary explosives. The treaty of 1963 against blasts in air and space ended it.',
      'Thunderhead keeps their plate and pistons and swaps the bombs for clean fusion beads, which is the part nobody knows how to do.',
    ],
    sources: [
      link('NASA: Nuclear pulse propulsion, Orion and beyond', 'https://ntrs.nasa.gov/api/citations/20000021516/downloads/20000021516.pdf'),
      link('Wikipedia: Project Orion', 'https://en.wikipedia.org/wiki/Project_Orion_(nuclear_propulsion)'),
      link('Wikipedia: Nuclear pulse propulsion', 'https://en.wikipedia.org/wiki/Nuclear_pulse_propulsion'),
    ],
    missions: [],
    body: { dia: 26, look: 'thunderhead', foot: 0.8, flat: true, booster: null, ship: { height: 84, dry: 2400e3, prop: 900e3, engines: ONE, jet: { thrust: 46e6, ve: 42000 } } },
  },
  {
    id: 'lantern', name: 'Lantern', group: 'tomorrow', tag: 'A star behind glass', status: 'Imagined for 2057',
    summary: 'Seven tubes of sapphire, each with a thread of white-hot uranium gas inside. The gas never leaves the glass. Only its light does, and the light alone heats the exhaust.',
    spec: [
      row('Height', '78 m'), row('Diameter', '13 m'), row('Stages', '1'), row('Engine', '7 gas-core reactors behind sapphire'),
      row('Thrust at liftoff', '10.8 MN, 1.41 times its weight'), row('Exhaust speed', '18.3 km/s (1,870 s)'), row('Power in the exhaust', '99 GW'),
      row('Mass', '780 t full, 420 t empty with 130 t of cargo'), row('Propellant', '360 t of liquid hydrogen with tungsten dust'), row('Heat of the glowing core', '22,000 K'),
    ],
    abilities: [
      has('Clean nuclear exhaust', 'theory', 'The uranium stays behind the wall. What comes out is hot hydrogen that never touched it.'),
      has('Runs on light', 'theory', 'At 22,000 K a gas shines mostly in ultraviolet, and sapphire lets that through. Tungsten dust in the hydrogen soaks it up.'),
      has('Seven hearts', 'theory', 'Any tube can go dark and the other six carry on.'),
      has('Night light', 'fiction', 'Landed on the Moon, two tubes on low power light and heat a whole base through the night.'),
    ],
    materials: [
      stuff('Grown sapphire', 'Al₂O₃', 'real', 'Single crystals 14 m long. Today the largest are about half a metre.'),
      stuff('Uranium-233 plasma', '²³³U', 'real', 'The glowing thread. About 20 kg in each tube, all of it gas.'),
      stuff('Spinning neon', 'Ne', 'theory', 'A cold whirl of gas between the thread and the wall, so the glass is never touched.'),
      stuff('Tungsten dust', 'W', 'real', 'Grains a thousandth of a hair wide. Clear hydrogen would let the light straight through.'),
      stuff('Beryllium mirrors', 'Be', 'real', 'Behind each tube, to send the neutrons back.'),
    ],
    science: [
      'Solid reactors stop at about 2,800 K, because past that the fuel melts. Let the fuel be a gas and the limit is gone.',
      'Light carries heat with the fourth power of temperature. A core at 22,000 K gives off over 200 times as much per square metre as the face of a 5,800 K sun.',
      'Engineers at United Aircraft built parts of this in the 1960s, with lamps in place of uranium, and worked out speeds between 1,500 and 3,000 seconds.',
      'The violet is the edge of what we can see. Most of the light is further out, in the ultraviolet.',
    ],
    log: [
      trip('First Light', '11 November 2057', 'success', 'One tube, 90 seconds, on a test stand in the desert. It was seen from the space station.'),
      trip('Lantern 2', '6 March 2059', 'success', 'To orbit and back with seven tubes lit.'),
      trip('Lantern 5', '23 July 2060', 'partial', 'Tube 4 went cloudy and was shut down. It came home on six.'),
      trip('Long Night', '14 February 2062', 'success', 'Spent a whole lunar night at the south pole as the base\'s lamp and heater.'),
    ],
    next: [
      trip('Mars in 80 Days', 'April 2065', 'planned', 'Crew of twelve, no stops, and enough left to come straight back.'),
      trip('Lantern Nine', 'August 2067', 'planned', 'Tows a 600 t observatory to where the Sun\'s gravity bends starlight.'),
    ],
    history: [
      'The nuclear light bulb was a real NASA study. It ended in the early 1970s with the rest of the nuclear rocket programme, before any uranium was used.',
      'Their engine was hidden in a steel tank. This one shows it, because it would be a shame not to.',
    ],
    sources: [
      link('NASA, 1971: Nuclear light bulb heat transfer and performance', 'https://ntrs.nasa.gov/api/citations/19710028762/downloads/19710028762.pdf'),
      link('Wikipedia: Nuclear lightbulb', 'https://en.wikipedia.org/wiki/Nuclear_lightbulb'),
    ],
    missions: [],
    body: { dia: 13, look: 'lantern', foot: 2.6, flat: true, booster: null, ship: { height: 78, dry: 420e3, prop: 360e3, engines: [[7, 3.4, 0, 'light', true]], jet: { thrust: 10.8e6, ve: 18300 } } },
  },
];
