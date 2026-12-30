/* Launch timeline: what happens when, and where "now" sits on the arc.
 *
 * Pure data + pure functions, no DOM and no three.js, so the same table can be
 * carried to another engine unchanged.
 *
 * Every event has a mission time in seconds for each real flight:
 *   flight15  13 Nov 2026, the one flown now (viewer/flights/flight15.js). Up to
 *             the booster's landing burn: when the chart in tools/flight15 shows
 *             it. MAX Q, SECO, and all later events: SpaceX's planned times, from
 *             https://thespaceroad.com/launches/starship-flight-15/
 *   flight5   13 Oct 2024. Source: event table at
 *             https://en.wikipedia.org/wiki/Starship_flight_test_5
 * The show has two endings (viewer/flight.js): `landing` marks the events that
 * belong to one of them. 'barge': the booster is caught early in the flight and
 * the ship lands on a barge when the real ones came down. 'tower': both are
 * caught together, so the booster's landing moves to the end.
 * null = the flight did not have, or we have no time for, this event.
 *
 * `label` is the dot on the arc, `stage` is the phase that starts there, and
 * `vehicle` says whose phase it is; `shipStage` is the ship's name for it.
 */
/** The flight on show. */
export const ACTIVE = 'flight15';

export const EVENTS = [
  // stacking takes the real crew hours, days ahead; here it leads into the countdown
  { label: 'SHIP LIFT', stage: 'ARMS LIFTING THE SHIP', vehicle: 'both', flight5: null, flight15: -7200 },
  { label: 'SHIP STACKED', stage: 'PROPELLANT LOADING', vehicle: 'both', flight5: null, flight15: -2400 },
  { label: 'SHIP LOADED', stage: 'TERMINAL COUNT', vehicle: 'both', flight5: -200, flight15: -200 },
  { label: 'BOOSTER LOADED', stage: 'TERMINAL COUNT', vehicle: 'both', flight5: -170, flight15: -170 },
  { label: 'GO FOR LAUNCH', stage: 'GO FOR LAUNCH', vehicle: 'both', flight5: -30, flight15: -30 },
  { label: 'WATER DELUGE', stage: 'WATER DELUGE', vehicle: 'both', flight5: -10, flight15: -8 },
  { label: 'IGNITION', stage: 'ENGINE IGNITION', vehicle: 'both', flight5: -3, flight15: -3 },
  { label: 'LIFTOFF', stage: 'LIFTOFF', vehicle: 'both', flight5: 2, flight15: 2 },
  { label: 'MAX Q', stage: 'ASCENT', vehicle: 'both', flight5: 62, flight15: 58 },
  { label: 'MECO', stage: 'MAIN ENGINE CUTOFF', vehicle: 'both', flight5: 155, flight15: 138 },
  { label: 'HOT-STAGING', stage: 'STAGE SEPARATION', shipStage: 'SHIP ASCENT', vehicle: 'both', flight5: 160, flight15: 141 },
  { label: 'BOOSTBACK BURN', stage: 'BOOSTBACK BURN', vehicle: 'booster', flight5: 165, flight15: 149 },
  { label: 'BOOSTBACK END', stage: 'BOOSTER DESCENT', vehicle: 'booster', flight5: 221, flight15: 184 },
  { label: 'RING JETTISON', stage: 'BOOSTER DESCENT', vehicle: 'booster', flight5: 223, flight15: null },
  { landing: 'barge', label: 'LANDING BURN', stage: 'BOOSTER LANDING BURN', vehicle: 'booster', flight5: 390, flight15: 371 },
  { landing: 'barge', label: 'BOOSTER CATCH', stage: 'BOOSTER CAUGHT', vehicle: 'booster', flight5: 414, flight15: 395 },
  { label: 'SECO', stage: 'SHIP COAST', vehicle: 'ship', flight5: 507, flight15: 489 },
  { label: 'ORBIT INSERTION', stage: 'ORBIT INSERTION BURN', vehicle: 'ship', flight5: null, flight15: 1570 },
  { label: 'IN ORBIT', stage: 'IN ORBIT', vehicle: 'ship', flight5: null, flight15: 1590 },
  { label: 'DEORBIT BURN', stage: 'DEORBIT BURN', vehicle: 'ship', flight5: null, flight15: 77757 },
  { label: 'RE-ENTRY', stage: 'SHIP RE-ENTRY', vehicle: 'ship', flight5: 2883, flight15: 79846 },
  { label: 'TRANSONIC', stage: 'SHIP DESCENT', vehicle: 'ship', flight5: 3754, flight15: 80974 },
  { label: 'LANDING FLIP', stage: 'LANDING FLIP', vehicle: 'ship', flight5: 3915, flight15: 81138 },
  { label: 'SHIP LANDING BURN', stage: 'SHIP LANDING BURN', vehicle: 'ship', flight5: 3920, flight15: 81136 },
  { landing: 'barge', label: 'BARGE LANDING', stage: 'SHIP ON DECK', vehicle: 'ship', flight5: 3940, flight15: 81154 },
  { landing: 'tower', label: 'ARMS RISE', stage: 'TOWER ARMS RISING', shipStage: 'SHIP DESCENT', vehicle: 'both', flight5: null, flight15: 81097 },
  { landing: 'tower', label: 'BOOSTER LANDING BURN', stage: 'BOOSTER LANDING BURN', vehicle: 'booster', flight5: null, flight15: 81139 },
  { landing: 'tower', label: 'DOUBLE CATCH', stage: 'BOTH VEHICLES CAUGHT', vehicle: 'both', flight5: null, flight15: 81163 },
];

/** Events of one flight profile ('flight15' | 'flight5') in time order, for one
 *  ending ('barge' | 'tower'). */
export function eventsFor(profile, landing = 'barge') {
  return EVENTS.filter((e) => e[profile] !== null && (!e.landing || e.landing === landing))
    .map(({ label, stage, shipStage = stage, vehicle, [profile]: time }) => ({ label, stage, shipStage, vehicle, time }))
    .sort((a, b) => a.time - b.time);
}

/** Position of "now" in event slots: 3 = exactly on event 3, 3.5 = halfway to
 * event 4. Even slots keep a 5-second gap and a 40-minute coast both legible. */
export function arcPosition(events, time) {
  if (time <= events[0].time) return 0;
  const last = events.length - 1;
  if (time >= events[last].time) return last;
  let i = 0;
  while (events[i + 1].time <= time) i++;
  return i + (time - events[i].time) / (events[i + 1].time - events[i].time);
}

/** Name of the phase `vehicle` ('booster' | 'ship') is in at `time`. */
export function stageAt(events, time, vehicle) {
  let stage = '';
  for (const e of events) {
    if (e.time > time) break;
    if (e.vehicle === 'both' || e.vehicle === vehicle) stage = vehicle === 'ship' ? e.shipStage : e.stage;
  }
  return stage;
}

/** 'T-00:00:10' / 'T+01:05:40'. Counts whole seconds the way a clock does. */
export function formatClock(time) {
  const s = Math.abs(Math.floor(time));
  const two = (n) => String(n).padStart(2, '0');
  return `T${time < 0 ? '-' : '+'}${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
