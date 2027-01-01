/* Tomorrow's Rockets: nine ships invented for this app. Pure data, like
 * catalogue.js, with four more fields:
 *   abilities, materials: each marked real, theory or fiction (see FACT)
 *   log, next: invented flights, flown and planned. `missions` is for real
 *   flights only, so here it is always empty.
 * body.ship.jet: thrust (N), exhaust speed (m/s); air: exhaust speed counted in
 * the ship's own propellant while it breathes air, below `ceiling` metres.
 * The first six obey the rocket equation (tomorrow.test.mjs); the last three
 * do not pretend to. The papers are in papers.js.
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
  {
    id: 'stormpetrel', name: 'Stormpetrel', group: 'tomorrow', tag: 'Breathes the air', status: 'Imagined for 2044',
    summary: 'A winged dart that drinks the sky. Up to 26 kilometres it burns air instead of carrying oxygen, tears through the sound barrier in its own cloud, and only then becomes a rocket.',
    spec: [
      row('Height', '58 m, standing on its tail'), row('Diameter', '8 m hull, 34 m across the wings'), row('Stages', '1'), row('Engines', '2 combined-cycle, at the wing tips'),
      row('Thrust at liftoff', '5.4 MN, 1.5 times its weight'), row('Exhaust speed', '33 km/s per kg of fuel in air, 5.2 km/s as a rocket'), row('Switch to rocket', 'Mach 5.5 at 26 km'),
      row('Mass', '366 t full, 80 t empty with 12 t of cargo'), row('Propellant', '286 t of slush hydrogen and red oxygen'), row('Air swallowed', '2.6 t every second'),
    ],
    abilities: [
      has('Free oxygen', 'real', 'Most of a rocket\'s weight is oxygen. While it breathes, its fuel goes six times as far.'),
      has('Cools air in a twentieth of a second', 'real', 'Air at 1,000 °C goes to cold in 50 milliseconds through thousands of hair-thin tubes. A test did this in 2019.'),
      has('Real wings', 'real', 'It can glide 2,000 km to either side on the way home, and wait out bad weather.'),
      has('Any pad, any runway', 'theory', 'Stands up to land on a pad, or stays flat and uses a runway.'),
    ],
    materials: [
      stuff('Titanium aluminide', 'γ-TiAl', 'real', 'The ribs. Half the weight of nickel alloys; jet engines already have blades of it.'),
      stuff('Zirconium diboride', 'ZrB₂-SiC', 'real', 'The sharp edges. Stays hard at 2,000 °C, so the wing can stay thin.'),
      stuff('Red oxygen', 'ε-O₈', 'theory', 'Oxygen pressed until eight atoms join and it turns dark red. Real under pressure; that it could be kept in a tank is a guess.'),
      stuff('Helium loop', 'He', 'real', 'Carries the heat of the air to the fuel, and drives the pumps on the way.'),
    ],
    science: [
      'At Mach 5.5 the air coming in heats itself to about 1,000 °C just by being stopped. Cool it quickly and an ordinary engine can use it.',
      'The white cone at Mach 1 is real weather. Air that rushes round the hull expands, cools below its dew point and becomes a cloud for a moment.',
      'The bright beads in the flame are shock waves. The exhaust is pinched by the air, bounces, and lights up at every pinch.',
      'It loses time to gain weight. It stays low for over two minutes to gather speed on free oxygen, where a rocket would hurry out of the drag.',
    ],
    log: [
      trip('Petrel Zero', '3 June 2044', 'success', 'Took off, flew to Mach 2 and glided back. No rocket used.'),
      trip('Petrel 2', '28 February 2045', 'partial', 'Ice blocked one cooler at 19 km. It turned home on one engine.'),
      trip('Petrel 5', '12 August 2045', 'success', 'First winged ship to reach orbit in one piece and come back in one piece.'),
      trip('Petrel 31', '1 May 2047', 'success', 'Took an emergency crew to the station four hours after the call.'),
    ],
    next: [
      trip('Petrel Night Mail', 'October 2048', 'planned', 'Texas to Sydney in 52 minutes, every evening.'),
      trip('Petrel Medic', 'June 2049', 'planned', 'Ten ships on standby, so nobody in orbit is ever more than six hours from a hospital.'),
    ],
    history: [
      'The engine follows SABRE, a real British design. Its cooler passed a test at the heat of Mach 5 in October 2019. The company that built it, Reaction Engines, closed in 2024.',
      'A storm petrel is a small sea bird that feeds while flying, a hand\'s width above the waves.',
    ],
    sources: [
      link('ESA: Precooler achieves record-breaking Mach 5 performance', 'https://www.esa.int/Enabling_Support/Space_Engineering_Technology/Air-breathing_engine_precooler_achieves_record-breaking_Mach_5_performance'),
      link('eoPortal: SABRE', 'https://www.eoportal.org/other-space-activities/sabre'),
    ],
    missions: [],
    body: { dia: 8, look: 'stormpetrel', foot: 2.2, flat: true, booster: null, ship: { height: 58, dry: 80e3, prop: 286e3, wing: 620, engines: [[2, 12.4, Math.PI / 2, 'duct', true]], jet: { thrust: 5.4e6, ve: 5200, air: 33000, ceiling: 27000, switchAt: 1650 } } },
  },
  {
    id: 'ariadne', name: 'Ariadne', group: 'tomorrow', tag: 'Hangs on a beam of light', status: 'Imagined for 2052',
    summary: 'The engine stays at home. A light beam from the ground follows a mirror-bottomed saucer all the way up, and once in space it opens a sail as wide as two football pitches.',
    spec: [
      row('Height', '24 m'), row('Diameter', '20 m'), row('Stages', '1'), row('Engine', 'None on board: a mirror and a beam'),
      row('Thrust at liftoff', '2.8 MN, 1.59 times its weight'), row('Exhaust speed', '15 km/s (1,530 s)'), row('Power of the beam', '21 GW'),
      row('Mass', '180 t full, 70 t empty with 20 t of cargo'), row('Propellant', '110 t of water'), row('Sail', '180 m wide, 2 grams per square metre'),
    ],
    abilities: [
      has('No engine, no fuel', 'theory', 'Its tank holds only water. All the power comes up the beam, so nothing on board can explode.'),
      has('Rings of fire', 'real', 'The mirror focuses each flash of the beam into a ring of air, which bursts and pushes. Palm-sized models have flown this way.'),
      has('Sailing on light', 'real', 'In space the same beam pushes the sail. Small sails have flown in space since 2010.'),
      has('Painted sky', 'fiction', 'The sail can turn any colour, so a whole continent can read a message on it after sunset.'),
    ],
    materials: [
      stuff('Molybdenum disulfide film', 'MoS₂', 'real', 'The sail: a few hundred atoms thick and hard to heat, because it lets through what it does not reflect.'),
      stuff('Diamond mirror', 'C', 'real', 'The belly. Diamond moves heat five times better than copper, so no spot gets hot.'),
      stuff('Graphene stays', 'C', 'theory', 'Sixteen lines that hold the sail. Together they weigh less than a bicycle.'),
      stuff('Photonic glass', 'SiO₂/TiO₂', 'real', '300 thin layers, tuned to the beam\'s one colour. It reflects 99.999 percent of it.'),
    ],
    science: [
      'A rocket must lift its own power station. Take it off the ship and even water becomes a good fuel.',
      '21 gigawatts is the output of about twenty large power stations, for nine minutes. The ground can store that overnight; a ship never could.',
      'Light pushes, but not hard. All 21 gigawatts on the sail give 140 newtons, about the weight of a car wheel.',
      'You see the beam only because of dust and air. Above 40 km it goes dark, though it is still there.',
    ],
    log: [
      trip('Thread 1', '20 March 2052', 'success', 'Straight up to 100 km and down again with an empty tank.'),
      trip('Thread 6', '9 December 2052', 'failure', 'A flock of geese crossed the beam. It switched off in a thousandth of a second, as it should, and the ship came down by parachute. The geese were fine.'),
      trip('Thread 20', '7 May 2054', 'success', 'Opened its sail for the first time and was seen by half the planet.'),
      trip('Thread 88', '15 October 2056', 'success', 'Eighth flight of the same day.'),
    ],
    next: [
      trip('Thread to Mars', 'July 2058', 'planned', 'The beam pushes for eleven days. After that it is all sailing.'),
      trip('Needle', 'February 2061', 'planned', 'A one-gram probe on a small sail, to one fifth of the speed of light.'),
    ],
    history: [
      'In October 2000 a 50 gram model flew to 71 metres in New Mexico on a 10 kilowatt laser. Ariadne needs a beam two million times stronger.',
      'In the old story Ariadne gave Theseus a thread, so that he could find his way back.',
    ],
    sources: [
      link('Laser Focus World: High-power laser beam launches fuel-less craft', 'https://www.laserfocusworld.com/lasers-sources/article/16547598/highpower-laser-beam-launches-fuelless-craft'),
      link('National Space Society: Laser-propelled lightsails and Lightcraft', 'https://space.nss.org/wp-content/uploads/Space-Manufacturing-conference-13-203-Laser-Propelled-Lightcraft.pdf'),
      link('Wikipedia: Lightcraft', 'https://en.wikipedia.org/wiki/Lightcraft'),
    ],
    missions: [],
    body: { dia: 20, look: 'ariadne', foot: 2.2, flat: true, booster: null, ship: { height: 24, dry: 70e3, prop: 110e3, engines: ONE, jet: { thrust: 2.8e6, ve: 15000 } } },
  },
  {
    id: 'vesper', name: 'Vesper', group: 'tomorrow', tag: 'Antimatter and molten tin', status: 'Imagined for 2078',
    summary: 'A needle built for the long way. Antimatter lights a thread of gold behind it, and it keeps cool by throwing curtains of glowing liquid metal through open space and catching every drop.',
    spec: [
      row('Height', '104 m'), row('Diameter', '9 m'), row('Stages', '1'), row('Engine', 'Antimatter, in two gears'),
      row('Thrust at liftoff', '8.8 MN, 1.42 times its weight'), row('Exhaust speed', '14 km/s at launch, 93,000 km/s in space'), row('Power in the exhaust', '62 GW'),
      row('Mass', '630 t full, 300 t empty with 60 t of cargo'), row('Propellant', '330 t of water, half a gram of antimatter for the climb'), row('Droplet curtains', '4, each 30 m by 44 m'),
    ],
    abilities: [
      has('A third of light speed', 'theory', 'In its space gear nothing but the sparks of matter and antimatter leaves the ship. They leave at 31 percent of the speed of light.'),
      has('Radiators that cannot be holed', 'theory', 'A speck of dust ruins a metal radiator. It flies straight through a curtain of drops.'),
      has('Steam at launch', 'real', 'Near the ground it pours water over the fire. What comes out is steam, hotter than any flame.'),
      has('Alone for forty years', 'fiction', 'It repairs itself from its own tin.'),
    ],
    materials: [
      stuff('Liquid tin', 'Sn', 'real', 'The curtains. Melts at 232 °C and hardly boils away, even in vacuum.'),
      stuff('Antihydrogen ice', 'H̄₂', 'theory', 'Snowflakes of it float in a magnetic bottle at the far end of the ship.'),
      stuff('Magnesium diboride', 'MgB₂', 'real', 'The magnets of the nozzle. Carries current without loss at 39 K.'),
      stuff('Tantalum hydride', 'TaH', 'theory', 'The shadow shield, one metre thick. It stops gamma rays and neutrons at once.'),
      stuff('Gold-plated carbon', 'Au/C', 'real', 'The long truss, bright enough to stay cool next to the fire.'),
    ],
    science: [
      'A gram of antimatter that meets a gram of matter gives 180 terajoules, as much as 43,000 tonnes of TNT. All the antimatter ever made by people would not boil a kettle.',
      'In space heat can leave only as light. Small drops have a lot of skin for their weight, so a curtain of them is the lightest radiator there is.',
      'The colour runs from orange to dark red across each curtain, because the drops cool as they fly. By the far side they have lost 250 degrees.',
      'The beam is really gamma rays and pions, which nobody can see. The gold thread is gas from the nozzle that they set alight.',
    ],
    log: [
      trip('Evening Star', '12 September 2078', 'success', 'To orbit on steam, then four minutes on the beam.'),
      trip('Vesper 3', '5 May 2080', 'partial', 'A catcher missed and 200 kg of tin drifted off. It glittered over Europe for three nights.'),
      trip('Neptune Direct', '30 January 2083', 'success', 'Seven months to Neptune. The first people to see it as more than a dot.'),
      trip('Vesper 9', '18 June 2088', 'success', 'Passed the distance of Voyager 1 after two years.'),
    ],
    next: [
      trip('Lens', 'March 2091', 'planned', 'To 550 times the distance of the Sun, where the Sun itself becomes a telescope.'),
      trip('Proxima Letter', 'December 2099', 'planned', 'Nobody on board. Arrives in about forty years.'),
    ],
    history: [
      'Droplet radiators were studied for NASA in the 1980s. In 2012 two physicists calculated that a beamed antimatter engine could reach 31 percent of light speed.',
      'Vesper is the evening star. It is the light you see first and the one that leads the others out.',
    ],
    sources: [
      link('Keane and Zhang, 2012: Beamed core antimatter propulsion', 'https://arxiv.org/pdf/1205.2281'),
      link('NASA: Liquid droplet radiators', 'https://ntrs.nasa.gov/citations/19810062992'),
      link('Wikipedia: Liquid droplet radiator', 'https://en.wikipedia.org/wiki/Liquid_droplet_radiator'),
    ],
    missions: [],
    body: { dia: 9, look: 'vesper', foot: 2.4, flat: true, booster: null, ship: { height: 104, dry: 300e3, prop: 330e3, engines: ONE, jet: { thrust: 8.8e6, ve: 14000 } } },
  },
  {
    id: 'halcyon', name: 'Halcyon', group: 'tomorrow', tag: 'Bends the stars', status: 'Impossible. Imagined for 2131', beyond: true,
    summary: 'It does not move fast. It folds the space in front of it and lets it out again behind. Saturn is 80 minutes away for light and 11 seconds for Halcyon.',
    spec: [
      row('Height', '88 m'), row('Diameter', '8 m hull, 34 m across the rings'), row('Stages', '1'), row('Drive', '2 counter-turning field rings'),
      row('Top speed', '440 times light, without moving'), row('Felt by the crew', 'Nothing at all'), row('Earth to Saturn', '11 seconds'),
      row('Mass', '320 t on the ground, less than zero in flight'), row('Field charge', '60 t, for 3 jumps'), row('Width of the bubble', '120 m'),
    ],
    abilities: [
      has('Faster than light', 'fiction', 'Nothing in the bubble breaks the speed limit. The bubble itself does.'),
      has('Silent launch', 'fiction', 'The rings make the ground a little further away, again and again. There is no flame.'),
      has('Starbow', 'theory', 'The stars ahead crowd together and turn blue. Those behind turn red and go out. That part follows from real equations.'),
      has('Bubble shield', 'fiction', 'On the way home the air slides round the bubble and never touches the hull.'),
    ],
    materials: [
      stuff('Casimir lattice', 'no formula', 'fiction', 'Two mirrors very close together really do pull on each other, as if the gap weighed less than nothing. This stacks a billion billion such gaps in every gram.'),
      stuff('Lanthanum hydride', 'LaH₁₀', 'real', 'Carries current without loss at minus 23 °C, but only under crushing pressure. Here it somehow does not mind.'),
      stuff('Osmiridium', 'Os-Ir', 'real', 'The ring bearings. The densest natural alloy, once used for the tips of fountain pens.'),
      stuff('Opal ceramic', 'SiO₂', 'real', 'The white skin. Its colours come from its structure, and shift when the space around it bends.'),
    ],
    science: [
      'In 1994 Miguel Alcubierre found that Einstein\'s equations allow such a bubble. He also found the catch: it needs negative energy, and far more than anyone could ever make.',
      'Inside the bubble space is flat and quiet. The ship floats, clocks on board keep time with those at home, and the coffee stays in the cup.',
      'Nobody knows how to steer one. The front of the bubble is cut off from the ship, so the captain cannot send it a signal to stop.',
      'If it did work it could also be used to travel in time, which is one good reason to think that it cannot.',
    ],
    log: [
      trip('Kingfisher', '2 January 2131', 'success', 'A bubble the size of a pea, for a billionth of a second. It arrived before its own light.'),
      trip('Halcyon 1', '16 July 2134', 'success', 'To the Moon in the blink of an eye. The crew asked when they would be leaving.'),
      trip('Halcyon 2', '25 December 2134', 'partial', 'Aimed for Mars, stopped at Saturn. The photographs made up for it.'),
      trip('Halcyon 7', '9 April 2139', 'success', 'To Proxima Centauri in four days. There is a coast there, and it is red.'),
    ],
    next: [
      trip('Halcyon 12', 'August 2140', 'planned', 'To the Trapezium in Orion, where stars are being born.'),
      trip('Long Look Back', 'May 2142', 'planned', 'Out to 1,969 light years, with a telescope, to watch Rome.'),
    ],
    history: [
      'The warp metric is real mathematics from a real paper. Everything that would make it work is made up here.',
      'A halcyon is a kingfisher. In the Greek story the sea goes calm for the days when it nests.',
    ],
    sources: [
      link('Alcubierre, 1994: The warp drive, hyper-fast travel within general relativity', 'https://arxiv.org/abs/gr-qc/0009013'),
      link('Lobo and Visser, 2004: Linearized warp drive and the energy conditions', 'https://arxiv.org/pdf/gr-qc/0412065'),
    ],
    missions: [],
    body: { dia: 8, look: 'halcyon', foot: 2.6, flat: true, booster: null, ship: { height: 88, dry: 260e3, prop: 60e3, engines: ONE, jet: { thrust: 9.4e6, ve: 80000 } } },
  },
  {
    id: 'threshold', name: 'Threshold', group: 'tomorrow', tag: 'Opens a door in the sky', status: 'Impossible. Imagined for 2164', beyond: true,
    summary: 'It hardly flies at all. It rises a few hundred metres, opens a round hole in the sky, and goes through. On the other side a black hole is turning.',
    spec: [
      row('Height', '50 m'), row('Diameter', '12 m hull, 28 m across the cage'), row('Stages', '1'), row('Drive', 'A caged wormhole mouth'),
      row('Range', 'Anywhere a mouth has been left'), row('Time to cross', 'None'), row('Width of the door', '84 m'),
      row('Mass', '550 t'), row('Field charge', '50 t, for 2 doors'), row('Length of the tunnel', '0 m'),
    ],
    abilities: [
      has('Doors', 'fiction', 'It pulls one end of a wormhole out to 84 metres and holds it open for 20 seconds.'),
      has('You can see through', 'theory', 'The door is a ball, not a hole in a wall. From every side you look at the sky on the other end. This is how a wormhole would really look.'),
      has('Falls up', 'fiction', 'The cage cancels its weight, so it drifts up like a balloon.'),
      has('Always the way home', 'fiction', 'One mouth is kept over the landing pad. Coming back is a matter of stepping out.'),
    ],
    materials: [
      stuff('Phantom matter', 'w < -1', 'theory', 'Props the throat open. Physicists have a name and equations for it, but no one has seen any.'),
      stuff('Quantum foam, strained', 'ℓ = 10⁻³⁵ m', 'theory', 'At the smallest scale space may be full of tiny wormholes. The ship catches one and blows it up like a bubble.'),
      stuff('Nanotube black', 'C', 'real', 'The dark parts of the hull. It swallows 99.9 percent of light, so the crew can look at the sky without glare.'),
      stuff('Star-forged gold', 'Au', 'real', 'The cage rings. All gold is star-forged: most of it was made when neutron stars collided.'),
    ],
    science: [
      'Light bends at the edge of the door. Near the rim you see the whole other sky squeezed into a ring, some of it twice.',
      'The black hole is black only in the middle. The bright band over the top is the back half of the disc, lifted into view because its light is bent round.',
      'One side of the disc is brighter. That side is coming towards you at half the speed of light.',
      'A wormhole without something to prop it open shuts faster than light can cross it. What it would take is the same trouble as with the warp drive: energy below zero.',
    ],
    log: [
      trip('Keyhole', '8 August 2164', 'success', 'A door two centimetres wide. Someone passed a pencil through to Perth.'),
      trip('Threshold 1', '1 March 2167', 'success', 'To the orbit of Mars and back before the coffee was cold.'),
      trip('Threshold 4', '27 October 2169', 'partial', 'The door closed early. The crew waited nine days next to a star without a name, and gave it one.'),
      trip('Gate of Night', '21 June 2171', 'success', 'To a black hole 100 million times as heavy as the Sun. This is the flight you can watch here.'),
    ],
    next: [
      trip('Andromeda Step', 'January 2173', 'planned', '2.5 million light years, one step, and a good camera.'),
      trip('The Long Hall', 'June 2175', 'planned', 'Leaves thirty doors along the edge of the Milky Way.'),
    ],
    history: [
      'Einstein and Rosen wrote about such bridges in 1935. In 2015 the team behind a film published how light really passes through one, and the door here is drawn in that way.',
      'A threshold is the strip of wood under a door. You are never on it for long.',
    ],
    sources: [
      link('James, von Tunzelmann, Franklin and Thorne, 2015: Visualizing Interstellar\'s wormhole', 'https://arxiv.org/abs/1502.03809'),
      link('Wikipedia: Wormhole', 'https://en.wikipedia.org/wiki/Wormhole'),
    ],
    missions: [],
    body: { dia: 12, look: 'threshold', foot: 5.4, flat: true, booster: null, ship: { height: 50, dry: 500e3, prop: 50e3, engines: ONE, jet: { thrust: 9.5e6, ve: 110000 } } },
  },
  {
    id: 'ouroboros', name: 'Ouroboros', group: 'tomorrow', tag: 'Lands before it leaves', status: 'Impossible. Imagined for 2207', beyond: true,
    summary: 'Seven rings of liquid metal with nothing in between. It comes back 34 seconds before it goes, so for a short while there are two of it on the same site.',
    spec: [
      row('Height', '60 m'), row('Diameter', '12 m'), row('Stages', '7 pieces that never touch'), row('Drive', 'Gravity, turned round'),
      row('Push', '8 g, and nobody on board feels it'), row('Time to orbit', '2 minutes'), row('Reach in time', '12 minutes back, never more'),
      row('Mass', '300 t, or 600 t while there are two'), row('Field charge', '100 t'), row('Made by', 'Nobody. The plans came back with it'),
    ],
    abilities: [
      has('Arrives first', 'fiction', 'It ends its flight before it begins it. Everyone on the site has seen it land by the time it takes off.'),
      has('Cannot fail', 'theory', 'If loops in time exist, only stories that fit together can happen. You saw it land, so it will.'),
      has('Falls upwards', 'fiction', 'Dust, water and small birds rise with it for the first few metres, then think better of it.'),
      has('Healing hull', 'fiction', 'Each ring is liquid. Cut one and it closes.'),
    ],
    materials: [
      stuff('Time crystal', 'YbₙCa', 'real', 'A state of matter that keeps ticking without using energy. Labs made the first ones in 2016. Here it is the ship\'s clock, and its rudder.'),
      stuff('Gallium mirror', 'Ga-In-Sn', 'real', 'The skin. A metal that is liquid in your hand, held in shape by a field.'),
      stuff('Metallic helium', 'He', 'theory', 'Should exist deep inside white dwarf stars. The glowing thread down the middle.'),
      stuff('Chronite', 'no formula', 'fiction', 'Nobody knows what it is. There are 4 grams, always the same 4 grams, and it was never made.'),
    ],
    science: [
      'Einstein\'s equations do allow paths that meet their own past. Kurt Gödel showed him one in 1949, as a birthday present.',
      'The rule that saves us from nonsense is called self-consistency: what happened, happened. You cannot stop yourself from leaving, because you did leave.',
      'Its plans have no author. They were found on board when it landed, and it was built from them. Physicists call that a bootstrap loop.',
      'While both are there the site holds 300 tonnes too much. The energy for that is borrowed, and paid back on time, to the second.',
    ],
    log: [
      trip('Flight 2', '11 November 2207', 'success', 'Landed first. Flight 1 had not been planned yet.'),
      trip('Flight 1', '12 November 2207', 'success', 'Took off a day after it came back. The crew shook hands with themselves.'),
      trip('Flight 3', '30 March 2208', 'partial', 'Came back with a scratch. They spent a week trying not to scratch it, and then dropped a wrench.'),
      trip('Flight 4', '4 July 2208', 'success', 'Took a photograph of its own departure, from both sides.'),
    ],
    next: [
      trip('Flight 9', 'Already landed', 'planned', 'It has been standing in hangar 2 since May. Nobody knows yet where it will have been.'),
      trip('Flight 0', 'No date', 'planned', 'Somebody has to fly it, or none of this happened.'),
    ],
    history: [
      'Loops in time are a real subject. In 1990 seven physicists, among them Igor Novikov and Kip Thorne, showed that simple ones need not lead to contradictions.',
      'An ouroboros is a snake that eats its own tail. It is one of the oldest drawings of something without a beginning.',
    ],
    sources: [
      link('Friedman, Morris, Novikov, Thorne and others, 1990: Cauchy problem in spacetimes with closed timelike curves', 'https://www.osti.gov/biblio/6061781'),
      link('Wikipedia: Novikov self-consistency principle', 'https://en.wikipedia.org/wiki/Novikov_self-consistency_principle'),
      link('Wikipedia: Time crystal', 'https://en.wikipedia.org/wiki/Time_crystal'),
    ],
    missions: [],
    body: { dia: 12, look: 'ouroboros', foot: 1.2, flat: true, booster: null, ship: { height: 60, dry: 300e3, prop: 100e3, engines: ONE, jet: { thrust: 32e6, ve: 200000 } } },
  },
];
