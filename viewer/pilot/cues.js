/* What each of the seven guide inputs is asking for right now, worked out from
 * the same bars the falling-bar guide draws (lanes.js barsOf). The 3D guides
 * (rig.js, keycaps.js, pad3d.js) and the falling bars turn this into colour and
 * motion. Pure functions, no three.js, no DOM.
 *
 * cuesOf(bars, down, auto, memo, now) -> one cue an input:
 *   { state: 'idle' | 'soon' | 'now' | 'held' | 'wrong', in, hold, taps, heat }
 *   soon  a press starts within SOON seconds (shown orange)
 *   now   it should be pressed and is not (green, pressing itself)
 *   held  pressed, and wanted (green)
 *   wrong pressed when nothing is wanted on it (red), for as long as it is held
 *   in    seconds until the next press starts (Infinity when none is coming)
 *   hold  how long that press lasts, seconds
 *   taps  short presses on it in the next RAPID seconds; 2 or more means
 *         tap it quickly over and over
 *   heat  0..1, how close the next press is (1 = now)
 * memo: an object kept between calls, so a press that runs a moment past its
 * bar, or starts a moment early, is not called wrong.
 */
export const COLOURS_SOON = '#ffa53c';
export const COLOURS_WRONG = '#ff4d4d';
export const SOON = 1.6; // seconds ahead that an input turns orange
export const DUE = 0.12; // as close as the falling bars count as "press now"
export const RAPID = 1.4; // seconds ahead to count quick taps in
export const TAP = 0.45; // a press this short or shorter is a tap
export const SLACK = 0.2; // seconds early or late a press still counts as on time

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export function cuesOf(bars, down = [], auto = false, memo = null, now = 0) {
  const out = [];
  if (memo && !memo.wanted) memo.wanted = new Array(7).fill(-Infinity);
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
    const wanted = next && next[1] <= DUE + SLACK;
    if (memo && wanted) memo.wanted[i] = now;
    if (down[i] && !wanted) {
      const late = memo ? now - memo.wanted[i] > SLACK : true;
      // the autopilot never presses out of turn; a person can
      cue.state = !auto && late ? 'wrong' : 'held';
    }
    out.push(cue);
  }
  return out;
}

/** How hard a due input shakes and flashes: grows the longer it waits, 0..1.
 *  overdue: seconds it has been due without being pressed. */
export const urgency = (overdue) => clamp(0.35 + overdue * 0.9, 0, 1);

/** The short tag shown above an input, or '' for none. */
export function tagOf(cue, overdue = 0) {
  if (cue.state === 'wrong') return 'WRONG';
  if (cue.state === 'now') return overdue > 0.6 ? 'PRESS!' : cue.taps >= 2 ? `TAP ×${cue.taps}` : 'NOW';
  if (cue.taps >= 2 && cue.in < RAPID) return `TAP ×${cue.taps}`;
  if (cue.state === 'held' && cue.hold > 0.5) return `HOLD ${cue.hold.toFixed(1)} s`;
  if (cue.state === 'soon') return `${cue.in.toFixed(1)} s`;
  return '';
}
