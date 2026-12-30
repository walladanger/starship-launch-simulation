/* Sound of the launch, following the show and the camera.
 *
 * update() is called once per frame. A browser only lets a page make sound
 * after a click or key press, so it starts with the first of those.
 */
import { TUNE, onTune, setTune } from '../fx/tuning.js';
import { mixAt, bangsHeard, calls } from './mix.js';
import { createSynth } from './synth.js';

export function createSound(anim) {
  let ctx = null;
  let synth = null;
  let last = null; // show time of the frame before
  let script = null; // the radio calls of the ending on show
  let from = '';
  const S = TUNE.sound;

  function wake() {
    if (!S.on) return;
    try {
      ctx ||= new AudioContext();
      synth ||= createSynth(ctx);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { ctx = synth = null; } // no sound device: the show goes on without
  }
  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, wake, true);
  if (navigator.userAgent.includes('Electron') || navigator.userActivation?.hasBeenActive) wake();

  const toggle = () => { setTune('sound.on', !S.on); wake(); };
  const wait = setInterval(() => { // the launch's icon bar is built when it first plays
    if (!anim.bar) return;
    clearInterval(wait);
    const b = anim.bar.add({ id: 'sound', group: 'screen', icon: 'sound', label: 'Sound', key: 'M', onClick: toggle });
    const show = () => b.set(S.on ? 'sound' : 'mute', S.on ? 'Sound is on' : 'Sound is off');
    onTune((path) => { if (path === 'sound.on') show(); });
    show();
  }, 300);

  const hush = () => { if (window.speechSynthesis?.speaking) window.speechSynthesis.cancel(); };
  function say(text) {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.volume = Math.min(S.volume * S.callVolume, 1);
    u.rate = 1.1;
    if (window.speechSynthesis.pending) window.speechSynthesis.cancel(); // never fall behind
    window.speechSynthesis.speak(u);
  }

  // a hidden page draws no frames, so it would drone on
  document.addEventListener('visibilitychange', () => { if (document.hidden) { synth?.volume(0); hush(); } });

  /** s: { t, playing, rate, landing, flying }; camera: a three.js camera. */
  function update(s, camera) {
    const was = last;
    last = s.t;
    const on = S.on && s.playing && !document.hidden;
    if (!on) hush();
    if (!synth) return;
    synth.volume(on ? S.volume * 0.9 : 0);
    if (!on) return;
    const e = camera.matrixWorld.elements;
    const ears = [e[12], e[13], e[14]];
    const m = mixAt(s.t, ears, S);
    const to = m.from.map((v, i) => v - ears[i]);
    const side = (to[0] * e[0] + to[1] * e[1] + to[2] * e[2]) / Math.max(Math.hypot(...to), 1);
    synth.set(m, S, { slow: s.rate, side: 0.5 * side });
    if (was === null || s.t <= was || s.t - was > 1) return; // jumped: nothing to catch up on
    for (const b of bangsHeard(was, s.t, ears, S)) synth.hit(b.kind, b.gain * S.booms);
    if (from !== s.landing) { from = s.landing; script = calls(); }
    // spoken words cannot be slowed down or sped up with the film
    if (S.calls && !s.flying && s.rate === 1) script.filter((c) => c.t > was && c.t <= s.t).forEach((c) => say(c.text));
  }

  /** The same sound as samples, without playing it: [left, right] at `rate`.
   *  ears(t) gives the place to listen from. */
  async function render(t0, t1, ears, rate = 44100) {
    const off = new OfflineAudioContext(2, Math.ceil((t1 - t0) * rate), rate);
    const y = createSynth(off);
    y.volume(S.volume * 0.9, 0, 0.001);
    const step = 0.05;
    for (let t = t0; t < t1; t += step) {
      const at = ears(t);
      y.set(mixAt(t, at, S), S, { when: t - t0 });
      for (const b of bangsHeard(t - step, t, at, S)) y.hit(b.kind, b.gain * S.booms, t - t0);
    }
    const buf = await off.startRendering();
    return [buf.getChannelData(0), buf.getChannelData(1)];
  }

  return { update, render, toggle, get state() { return ctx ? ctx.state : 'none'; } };
}
