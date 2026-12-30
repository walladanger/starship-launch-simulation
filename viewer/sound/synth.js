/* The instruments: loops of noise made here from a fixed seed, shaped by
 * filters. Works in a live AudioContext and in an OfflineAudioContext, so what
 * is heard can also be written to a file. Nothing is a recording. */
function random(a) { // mulberry32, as everywhere in the viewer
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Samples of one loop: 'white' | 'pink' | 'brown' | 'crackle', peak 1. */
export function noise(kind, n, rate, seed = 7) {
  const rnd = random(seed);
  const o = new Float32Array(n);
  if (kind === 'crackle') {
    // spikes of pressure: up at once, down slower, then a shallow dip
    for (let at = 0; at < n; at += Math.ceil(rate * (0.004 - 0.045 * Math.log(1 - 0.98 * rnd()) * (0.4 + rnd())))) {
      const size = 0.15 + 0.85 * rnd() ** 3;
      const fall = rate * (0.0012 + 0.0025 * rnd());
      for (let i = 0; i < fall * 6; i++) {
        const x = i / fall;
        o[(at + i) % n] += size * (x < 1 ? 1 - 1.35 * x : -0.35 * Math.exp(-(x - 1)));
      }
    }
  } else {
    let [a, b, c, low] = [0, 0, 0, 0];
    const turn = Math.floor(rate * 0.4); // run in, so the loop's ends can be crossfaded
    const all = new Float32Array(n + turn);
    for (let i = 0; i < all.length; i++) {
      const w = rnd() * 2 - 1;
      if (kind === 'white') all[i] = w;
      else if (kind === 'brown') all[i] = low = low * 0.998 + w * 0.05;
      else { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; all[i] = a + b + c + w * 0.1848; }
    }
    for (let i = 0; i < n; i++) {
      const u = i / turn;
      o[i] = u < 1 ? all[i] * Math.sqrt(u) + all[n + i] * Math.sqrt(1 - u) : all[i];
    }
  }
  let top = 0;
  for (const x of o) top = Math.max(top, Math.abs(x));
  for (let i = 0; i < n; i++) o[i] /= top || 1;
  return o;
}

export function createSynth(ctx) {
  const loops = {};
  const loop = (kind, secs, seed) => {
    if (!loops[kind]) {
      const n = Math.round(secs * ctx.sampleRate);
      loops[kind] = ctx.createBuffer(1, n, ctx.sampleRate);
      loops[kind].copyToChannel(noise(kind, n, ctx.sampleRate, seed), 0);
    }
    const s = ctx.createBufferSource();
    s.buffer = loops[kind];
    s.loop = true;
    s.start();
    return s;
  };
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filter = (type, frequency, q = 0.7, db = 0) => {
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = frequency; f.Q.value = q; f.gain.value = db;
    return f;
  };
  const chain = (...nodes) => { nodes.reduce((a, b) => (a.connect(b), b)); return nodes[nodes.length - 1]; };

  const master = gain(0);
  const squash = ctx.createDynamicsCompressor();
  Object.entries({ threshold: -14, knee: 14, ratio: 6, attack: 0.004, release: 0.2 }).forEach(([k, v]) => { squash[k].value = v; });
  chain(squash, master, ctx.destination);
  const pan = ctx.createStereoPanner();
  pan.connect(squash);

  // slow unevenness, so the roar rolls instead of hissing steadily
  const roll = loop('brown', 11, 3);
  roll.playbackRate.value = 0.12;
  const L = {};
  const layer = (name, src, filters, out = squash, uneven = 0) => {
    const g = gain();
    const wobble = gain(1);
    chain(src, ...filters, wobble, g, out);
    if (uneven) { const u = gain(uneven); roll.connect(u); u.connect(wobble.gain); }
    L[name] = { src, g, filters };
  };
  // the real peak, 4 to 16 Hz, is below any speaker, so the weight goes to 25 to 80 Hz
  layer('rumble', loop('brown', 11, 3), [filter('highpass', 24), filter('peaking', 46, 0.8, 9), filter('lowpass', 150)], pan, 1.3);
  layer('roar', loop('pink', 13, 5), [filter('highpass', 60), filter('peaking', 190, 0.6, 5), filter('lowpass', 4000, 0.4)], pan, 0.8);
  layer('crackle', loop('crackle', 9, 11), [filter('highpass', 130), filter('lowpass', 5000, 0.4)], pan, 0.9);
  layer('water', loop('white', 5, 13), [filter('bandpass', 1500, 0.35), filter('highshelf', 5000, 0.7, -8)], squash, 0.5);
  layer('vents', loop('white', 5, 13), [filter('highpass', 2600), filter('lowpass', 8500)], squash, 1.2);
  layer('wind', loop('pink', 13, 5), [filter('lowpass', 420), filter('highpass', 70)], squash, 1.4);
  layer('hull', loop('brown', 11, 3), [filter('highpass', 30), filter('lowpass', 210)], squash, 1.0);

  const LEVEL = { rumble: 1.9, roar: 1.0, crackle: 0.9, water: 0.45, vents: 0.05, wind: 0.06, hull: 0.8 };
  const glide = (p, v, when, tau) => p.setTargetAtTime(v, when, tau);

  /** m: from mixAt. slow: playback speed below 1 deepens everything. */
  function set(m, tune, { when = ctx.currentTime, slow = 1, side = 0, tau = 0.06 } = {}) {
    const own = { rumble: tune.engines * tune.bass, roar: tune.engines, crackle: tune.engines * tune.crackle, water: tune.water, vents: tune.wind, wind: tune.wind, hull: tune.engines };
    for (const k in L) glide(L[k].g.gain, LEVEL[k] * m[k] * own[k], when, tau);
    const speed = Math.max(slow, 0.2) ** 0.6;
    for (const k of ['roar', 'crackle']) {
      glide(L[k].src.playbackRate, m.pitch * speed, when, tau * 3);
      glide(L[k].filters.at(-1).frequency, Math.min(m.cut * speed, 16000), when, tau);
    }
    glide(L.rumble.src.playbackRate, Math.sqrt(m.pitch) * speed, when, tau * 3);
    glide(L.water.src.playbackRate, speed, when, tau);
    glide(pan.pan, side, when, tau * 2);
  }

  /** A single bang: 'thump' | 'boom' | 'clunk'. */
  function hit(kind, level, when = ctx.currentTime) {
    const g = gain(0);
    g.connect(squash);
    const puff = (at, peak, len) => {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.004);
      g.gain.exponentialRampToValueAtTime(1e-3, at + len);
    };
    if (kind === 'clunk') {
      for (const [f, a] of [[92, 1], [213, 0.5], [371, 0.3], [640, 0.15]]) {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        chain(o, gain(a * 0.6), g);
        o.start(when);
        o.stop(when + 1.6);
      }
      return puff(when, level, 1.4);
    }
    // a boom from a returning booster is three cracks: nose, fins and tail
    const cracks = kind === 'boom' ? [0, 0.13, 0.42] : [0];
    cracks.forEach((d, i) => puff(when + d, level * [1.6, 0.9, 1.3][i], kind === 'boom' ? (i === 2 ? 1.6 : 0.12) : 0.9));
    const s = loop('brown', 11, 3);
    chain(s, filter('lowpass', kind === 'boom' ? 900 : 120), filter('peaking', 55, 0.8, 10), g);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(70, when);
    o.frequency.exponentialRampToValueAtTime(28, when + 0.5);
    chain(o, gain(0.7), g);
    o.start(when);
    for (const x of [o, s]) x.stop(when + 2.4);
  }

  return { set, hit, volume: (v, when = ctx.currentTime, tau = 0.08) => glide(master.gain, v, when, tau) };
}
