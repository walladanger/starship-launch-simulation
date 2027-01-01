# Selene redesign and one standard spec sheet: plan

Requested 1 January 2027. **Plan only: nothing here is built, and it waits for the user's yes.**
The Moon base (landing site, tower, tanks, cranes) is deliberately not designed here.

## Part 1: Selene, the Moon freighter

![Planned shape](2027-01-01-selene-shape.svg)

| What | Now | Planned |
|---|---|---|
| Width at the middle | 9 m | 15.2 m: a hold 3.1 m wide on each side, from 11 m to 37.5 m up, sloping into the nose |
| Added cargo room | none | about 1,480 m3 outside measure; less inside the walls |
| Front flaps | on the nose | on the outside of the holds, as in the user's sketch |
| Landing | upright | flat, on 6 legs that fold out of doors in the hull |
| Landing engines | ring high on the hull | 12 along the underside, in a front and a rear group |
| Cargo | lift down the side | 3 wide doors per hold, floor about 2.5 m up, pallets on rails |

The legs, engines and doors are on the side opposite the heat shield. On the Moon the shield faces
up, so no door has to cut through it.

### Getting off the Moon

1. **Normal: from the launch tower.** The base stands the ship on its tail, fills it, and the tail
   engines take it straight towards Earth.
2. **On its own: flat lift-off.** The 12 landing engines raise it about 200 m, it tips up, and the
   tail engines light. This costs about 53 m/s extra, 2% of the trip. It is for emergencies and for
   places without a tower. It still needs enough propellant on board.

An electric launch track was considered. For a direct flight home it would be 94 to 142 km long at
2 to 3 g, so it is not the first choice.

Calculated with 185 t empty (estimate), 90 t cargo and 380 s engines:

| Step | Number |
|---|---|
| Propellant from Earth orbit to the Moon's surface | 1,063 t of a 1,100 t tank |
| Propellant from the Moon home with 90 t | 300 t (about 65 t methane, 234 t oxygen) |
| Mass leaving the Moon | 575 t |
| Landing engines | 12 x 120 kN, 1.55 times the full ship's Moon weight |

It lands nearly empty, so refuelling on the Moon is what makes the return possible. Oxygen can be
made from Moon rock; methane mostly has to be brought.

From Earth it cannot reach orbit alone. Plan: it rides a Super Heavy, like the real Moon lander, and
is refuelled in orbit. The sums give about 9.4 km/s with empty tanks, which is tight. On Earth it is
caught by the tower, because the landing engines are too weak for Earth's gravity.

What the ship needs from any future base: lifting points at nose and tail, one filling port at the
tail, hold points for a tower, flat ground at door height. Nothing more is decided.

## Part 2: one standard spec sheet for all 26 ships

Today the 26 ships use **55 different titles** in 224 rows. Only Height and Diameter are on every
ship. Some put two numbers in one row, and "empty" sometimes includes cargo and sometimes does not.

Every ship gets the same rows, in this order, with the same units:

| Group | Rows |
|---|---|
| Size | Height (m), Hull diameter (m), Widest point (m), Stages |
| Mass | Mass at liftoff (t), Empty mass without cargo (t), Propellant (t) |
| Engines | Engines at liftoff, Total engines, Propellant type, Thrust at liftoff (MN), Thrust to weight (x), Exhaust speed (km/s), Exhaust power (GW) |
| Ability | Payload to low Earth orbit (t), Highest point reached (km), Crew |
| Use | How it lands, What is reused, First flight, Flights |

- A second table, **By stage**, always has the columns Booster and Ship: height, empty mass,
  propellant, engines, thrust.
- **Special features**: at most four rows for what only this ship has, such as Thunderhead's pulse
  energy or Selene's hold volume and Moon payload. Facts removed from the old lists go here or into
  the page text; none are dropped.
- Missing values say "Not published" or "Does not apply". A row is never left out.
- Each value is marked Published, Calculated, Estimate or Invented.
- One number per row, one unit, thousands separated, no "about" in the value: the mark says that.
- A **Compare with** menu puts a second ship in the next column. It starts on Starship V3.

Example of the same rows on two ships:

| Row | Starship V3 | Selene |
|---|---|---|
| Height | 124.4 m | 124.3 m (with booster) |
| Hull diameter | 9 m | 9 m |
| Mass at liftoff | 5,795 t with 100 t cargo | 5,305 t with 90 t cargo |
| Propellant | 5,250 t | 4,750 t |
| Thrust at liftoff | 80.8 MN | 80.8 MN |
| Thrust to weight | 1.42 | 1.55 |

Chosen way: numbers are stored once as numbers, and the sheet writes the titles, units and order.
Hand-editing 26 text lists would drift apart again.

## Order of work, after a yes

1. `viewer/vehicle/tomorrow/selene.js`: new shape, legs, engines, doors. Show pictures, get a yes.
2. `viewer/ships/specs.js` (new): row list, units, marks, formatting, calculated rows. Tests: every
   ship has every row in order; calculated rows agree with `body`; empty mass excludes cargo.
3. Fill in the 17 existing ships from their current sources; look up gaps, never guess silently.
4. Replace the six dropped ships' entries and flights with Kestrel, Meridian, Perseus, Tricorn,
   Selene, Parasol, using the new rows. Research their real counterparts first.
5. Ship page in `desktop/home/`: both tables, features, marks, Compare with; check at 960x540.
6. All tests, pictures of several pages for the user.

## Could go wrong

- The tower arms were built round a 9 m hull; check that the holds clear them.
- Selene becomes a two-stage ship, so it uses the shared launch film instead of a flight of its own.
- Its flat Moon landing cannot be shown until there is a Moon site. Until then only the model shows it.
- Selene's 185 t empty mass is an estimate; a heavier ship carries less cargo.
