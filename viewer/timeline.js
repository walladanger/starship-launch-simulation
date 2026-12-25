/* Launch timeline: what happens when, and where "now" sits on the arc.
 *
 * Pure data + pure functions, no DOM and no three.js, so the same table can be
 * carried to another engine unchanged.
 *
 * Every event has two mission times in seconds:
 *   flight5  what happened on Starship Flight 5 (13 Oct 2024). Source: event
 *            table at https://en.wikipedia.org/wiki/Starship_flight_test_5
 *   film     when the scripted flight in anim.js shows it. The script is not
 *            a match for Flight 5 yet, and the arc has to agree with what is
 *            on screen. null = the script never shows this event.
 *
 * `label` is the dot on the arc, `stage` is the phase that starts there, and
 * `vehicle` says whose phase it is.
 */
export const EVENTS = [
  { label: 'SHIP LOADED', stage: 'TERMINAL COUNT', vehicle: 'both', flight5: -200, film: -200 },
  { label: 'BOOSTER LOADED', stage: 'TERMINAL COUNT', vehicle: 'both', flight5: -170, film: -170 },
  { label: 'GO FOR LAUNCH', stage: 'GO FOR LAUNCH', vehicle: 'both', flight5: -30, film: -30 },
  { label: 'WATER DELUGE', stage: 'WATER DELUGE', vehicle: 'both', flight5: -10, film: -8 },
  { label: 'IGNITION', stage: 'ENGINE IGNITION', vehicle: 'both', flight5: -3, film: -3 },
  { label: 'LIFTOFF', stage: 'LIFTOFF', vehicle: 'both', flight5: 2, film: 2 },
  { label: 'MAX Q', stage: 'ASCENT', vehicle: 'both', flight5: 62, film: 70 },
  { label: 'MECO', stage: 'MAIN ENGINE CUTOFF', vehicle: 'both', flight5: 155, film: 159 },
  { label: 'HOT-STAGING', stage: 'STAGE SEPARATION', vehicle: 'both', flight5: 160, film: 167 },
  { label: 'BOOSTBACK BURN', stage: 'BOOSTBACK BURN', vehicle: 'booster', flight5: 165, film: 173 },
  { label: 'BOOSTBACK END', stage: 'BOOSTER DESCENT', vehicle: 'booster', flight5: 221, film: 223 },
  { label: 'RING JETTISON', stage: 'BOOSTER DESCENT', vehicle: 'booster', flight5: 223, film: null },
  { label: 'LANDING BURN', stage: 'BOOSTER LANDING BURN', vehicle: 'booster', flight5: 390, film: 378 },
  { label: 'BOOSTER CATCH', stage: 'BOOSTER CAUGHT', vehicle: 'booster', flight5: 414, film: 420 },
  { label: 'SECO', stage: 'SHIP COAST', vehicle: 'ship', flight5: 507, film: 330 },
  { label: 'RE-ENTRY', stage: 'SHIP RE-ENTRY', vehicle: 'ship', flight5: 2883, film: 2640 },
  { label: 'TRANSONIC', stage: 'SHIP DESCENT', vehicle: 'ship', flight5: 3754, film: null },
  { label: 'LANDING FLIP', stage: 'LANDING FLIP', vehicle: 'ship', flight5: 3915, film: null },
  { label: 'SHIP LANDING BURN', stage: 'SHIP LANDING BURN', vehicle: 'ship', flight5: 3920, film: 2849 },
  { label: 'SPLASHDOWN', stage: 'SPLASHDOWN', vehicle: 'ship', flight5: 3940, film: 3900 },
];

/** Events of one flight profile ('film' | 'flight5') in time order. */
export function eventsFor(profile) {
  return EVENTS.filter((e) => e[profile] !== null)
    .map(({ label, stage, vehicle, [profile]: time }) => ({ label, stage, vehicle, time }))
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
    if (e.vehicle === 'both' || e.vehicle === vehicle) stage = e.stage;
  }
  return stage;
}

/** 'T-00:00:10' / 'T+01:05:40'. Counts whole seconds the way a clock does. */
export function formatClock(time) {
  const s = Math.abs(Math.floor(time));
  const two = (n) => String(n).padStart(2, '0');
  return `T${time < 0 ? '-' : '+'}${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
