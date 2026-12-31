/* What each of the seven guide keys is asking for right now, worked out from the
 * same bars the falling-bar guide draws (lanes.js barsOf). The 3D keycaps
 * (keycaps.js) turn this into glow, flashing, shaking and rapid taps.
 * Pure functions, no three.js, no DOM.
 *
 * cuesOf(bars, down, auto) -> one cue a key:
 *   { state: 'idle' | 'soon' | 'now' | 'held', in, hold, taps, heat }
 *   in    seconds until the next press starts (Infinity when none is coming)
 *   hold  how long that press lasts, seconds
 *   taps  short presses on this key in the next RAPID seconds; 2 or more means
 *         tap it quickly over and over
 *   heat  0..1, how close the next press is (1 = now)
 */
export const SOON = 1.2; // seconds ahead that a key starts to glow
export const DUE = 0.12; // as close as the falling bars count as "press now"
export const RAPID = 1.4; // seconds ahead to count quick taps in
export const TAP = 0.45; // a press this short or shorter is a tap

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export function cuesOf(bars, down = [], auto = false) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const mine = bars.filter(([j]) => j === i);
    const next = mine.find(([, , b]) => b >= 0);
    const cue = { state: 'idle', in: Infinity, hold: 0, taps: 0, heat: 0 };
    if (next) {
      const [, a, b] = next;
      cue.in = Math.max(a, 0);
      cue.hold = b - a;
      cue.taps = mine.filter(([, a2, b2]) => b2 >= 0 && a2 < RAPID && b2 - a2 <= TAP).length;
      if (a <= SOON) {
        cue.heat = clamp(1 - a / SOON, 0, 1);
        cue.state = a > DUE ? 'soon' : down[i] || auto ? 'held' : 'now';
      }
    }
    // a key held down by the person or the autopilot with nothing more to come
    if (cue.state === 'idle' && down[i]) cue.state = 'held';
    out.push(cue);
  }
  return out;
}

/** How hard a due key shakes and flashes: grows the longer it waits, 0..1.
 *  overdue: seconds it has been due without being pressed. */
export const urgency = (overdue) => clamp(0.35 + overdue * 0.9, 0, 1);

/** The short tag shown above a key, or '' for none. */
export function tagOf(cue, overdue = 0) {
  if (cue.state === 'now') return overdue > 0.6 ? 'PRESS!' : cue.taps >= 2 ? `TAP ×${cue.taps}` : 'NOW';
  if (cue.taps >= 2 && cue.in < RAPID) return `TAP ×${cue.taps}`;
  if (cue.state === 'held' && cue.hold > 0.5) return `HOLD ${cue.hold.toFixed(1)} s`;
  if (cue.state === 'soon' && cue.in < 1) return `${cue.in.toFixed(1)} s`;
  return '';
}
