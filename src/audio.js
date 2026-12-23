// All sound is synthesised. Nothing exists before unlock(); every one-shot voice disconnects itself when it ends.
const HIJAZ = [0, 1, 4, 5, 7, 8, 10]; // semitones over D: D Eb F# G A Bb C
const hz = (deg, base = 146.83) => base * 2 ** (Math.floor(deg / 7) + HIJAZ[((deg % 7) + 7) % 7] / 12);
const LIT = [0, 2, 3, 4, 5, 7, 9, 10, 11];
const THEMES = {
  dawn: { root: 73.42, cut: 420, wind: 620, windGain: .05, ney: 7 },
  noon: { root: 73.42, cut: 620, wind: 900, windGain: .035, ney: 9 },
  dusk: { root: 65.41, cut: 340, wind: 480, windGain: .06, ney: 4 },
  night: { root: 55, cut: 240, wind: 360, windGain: .075, ney: 2 },
};
const MAX_VOICES = 36;

export function createAudio() {
  let muted = false;
  try { muted = localStorage.getItem('ra.muted') === '1'; } catch { /* private mode */ }
  let ctx, master, dry, wet, white, theme = 'dawn', bed, neyTimer = 0, away = false, sleepTimer = 0, voices = 0;
  const strings = new Map(), last = {};

  // ---- plumbing ----
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9; limit.knee.value = 6; limit.ratio.value = 18; limit.attack.value = .002; limit.release.value = .2;
    master.connect(limit).connect(ctx.destination);
    dry = ctx.createGain(); dry.connect(master);
    // a stone room: decaying noise, darker with time
    wet = ctx.createGain(); wet.gain.value = .55;
    const verb = ctx.createConvolver(), sr = ctx.sampleRate, n = sr * 2.400 | 0, ir = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let y = 0;
      for (let i = 0; i < n; i++) { const t = i / n; y += (Math.random() * 2 - 1 - y) * (.5 - .42 * t); d[i] = y * (1 - t) ** 3.200; }
    }
    verb.buffer = ir;
    wet.connect(verb).connect(master);
    white = ctx.createBuffer(1, sr * 3, sr);
    const w = white.getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    // cross-fade the ends so the loop has no seam
    const f = sr * .05 | 0;
    for (let i = 0; i < f; i++) { const k = i / f; w[w.length - f + i] = w[w.length - f + i] * Math.sqrt(1 - k) + (i ? w[i] : 0) * Math.sqrt(k); }
    return true;
  }

  const ready = () => ctx && !muted && !document.hidden && ctx.state !== 'closed' && voices < MAX_VOICES;
  const every = (key, s) => { // rate limit
    if (ctx.currentTime - (last[key] ?? -9) < s) return false;
    last[key] = ctx.currentTime;
    return true;
  };
  /** Runs `src` through `chain` to the room for `dur` seconds, then drops all of it. */
  function voice(src, chain, t, dur, send = .3, offset) {
    const all = [src, ...chain], out = all.at(-1), s = ctx.createGain();
    s.gain.value = send;
    for (let i = 1; i < all.length; i++) all[i - 1].connect(all[i]);
    out.connect(dry); out.connect(s); s.connect(wet);
    voices++;
    src.onended = () => { voices--; for (const n of all) n.disconnect(); s.disconnect(); };
    if (offset === undefined) src.start(t); else src.start(t, offset);
    src.stop(t + dur);
  }
  function env(t, peak, attack, decay) { // exponential fall that ends at true zero
    const g = ctx.createGain(), p = g.gain;
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + attack);
    p.exponentialRampToValueAtTime(peak * .001, t + attack + decay); p.linearRampToValueAtTime(0, t + attack + decay + .02);
    return g;
  }
  function filter(type, f, q = .7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  function noise(t, dur, type, f, q, peak, attack, send) {
    const src = ctx.createBufferSource(), b = filter(type, f, q);
    src.buffer = white; src.loop = true;
    voice(src, [b, env(t, peak, attack, dur - attack)], t, dur + .03, send, Math.random() * 2);
    return b;
  }
  function tone(t, f, dur, peak, attack = .004, send = .3, type = 'sine') {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    voice(o, [env(t, peak, attack, dur - attack)], t, dur + .03, send);
    return o;
  }

  // ---- instruments ----
  function string(f) { // Karplus-Strong oud string, rendered once per pitch
    const key = Math.round(f);
    if (strings.has(key)) return strings.get(key);
    const sr = ctx.sampleRate, n = sr * 1.800 | 0, buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const period = sr / f - .5, N = Math.floor(period), frac = period - N, line = new Float32Array(N + 2), damp = .5 ** (1 / (f * .32));
    let lp = 0, mean = 0;
    for (let i = 0; i < N; i++) { lp += (Math.random() * 2 - 1 - lp) * .3; line[i] = lp; mean += lp / N; }
    for (let i = 0; i < N; i++) line[i] -= mean;
    for (let i = 0; i < N; i++) d[i] = line[i];
    let prev = 0;
    for (let i = N; i < n; i++) {
      const a = d[i - N], b = i - N - 1 >= 0 ? d[i - N - 1] : 0, x = a + (b - a) * frac;
      d[i] = damp * .5 * (x + prev); prev = x;
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / 60) * Math.min(1, (n - i) / (sr * .2)) / peak;
    strings.set(key, buf);
    return buf;
  }
  function pluck(f, t, v, send = .4) {
    const src = ctx.createBufferSource(), body = filter('peaking', 260, 1), g = ctx.createGain();
    src.buffer = string(f); body.gain.value = 5; g.gain.value = v;
    voice(src, [body, g], t, 1.800, send);
  }
  function bell(f, t, v) {
    tone(t, f, 2.200, v, .003, .5);
    tone(t, f * 2.010, 1.300, v * .35, .002, .5);
    tone(t, f * 2.980, .7, v * .16, .002, .5);
  }
  function thud(t, f, dur, v) {
    const o = tone(t, f * 2.200, dur, v, .004, .25);
    o.frequency.exponentialRampToValueAtTime(f, t + .09);
    noise(t, .12, 'lowpass', 420, .5, v * .8, .003, .3);
  }

  // ---- ambient bed ----
  function startBed() {
    const g = ctx.createGain(), lp = filter('lowpass', 420, .4), oscs = [];
    g.gain.value = 0; g.gain.linearRampToValueAtTime(.42, ctx.currentTime + 5);
    lp.connect(g);
    for (const [ratio, type, v, cents] of [[1, 'triangle', .05, -4], [1, 'triangle', .05, 5], [1.500, 'sine', .022, 2], [2, 'sine', .014, -3]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = type; o.detune.value = cents; a.gain.value = v;
      o.connect(a).connect(lp); o.start(); oscs.push([o, ratio]);
    }
    const src = ctx.createBufferSource(), wf = filter('bandpass', 600, .8), wg = ctx.createGain(), swell = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    src.buffer = white; src.loop = true; src.loopStart = 0;
    lfo.frequency.value = .07; depth.gain.value = .45; swell.gain.value = .55;
    lfo.connect(depth).connect(swell.gain);
    src.connect(wf).connect(swell).connect(wg).connect(g);
    src.start(); lfo.start();
    g.connect(master);
    bed = { g, lp, wf, wg, oscs };
    applyTheme(.01);
  }
  function applyTheme(slow = 2.500) {
    if (!bed) return;
    const p = THEMES[theme], t = ctx.currentTime;
    bed.lp.frequency.setTargetAtTime(p.cut, t, slow);
    bed.wf.frequency.setTargetAtTime(p.wind, t, slow);
    bed.wg.gain.setTargetAtTime(p.windGain, t, slow);
    for (const [o, ratio] of bed.oscs) o.frequency.setTargetAtTime(p.root * ratio, t, slow);
  }
  function neyNote(f, t, dur, v) {
    const o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f * .975, t); o.frequency.linearRampToValueAtTime(f, t + .22);
    vib.frequency.value = 4.700; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * .007, t + dur * .7);
    vib.connect(vg).connect(o.frequency); vib.start(t); vib.stop(t + dur + .05);
    vib.onended = () => { vib.disconnect(); vg.disconnect(); };
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * .35);
    g.gain.setValueAtTime(v, t + dur * .55); g.gain.linearRampToValueAtTime(0, t + dur);
    voice(o, [filter('lowpass', f * 2.200), g], t, dur + .05, 1.300);
    noise(t, dur, 'bandpass', f * 2, 6, v * .5, dur * .4, 1);
  }
  function scheduleNey(wait = 9 + Math.random() * 8) {
    clearTimeout(neyTimer);
    neyTimer = setTimeout(() => {
      if (!away && ready() && ctx.state === 'running') {
        const d = THEMES[theme].ney, line = [[d], [d, d - 1], [d, d + 1, d - 1]][Math.random() * 3 | 0];
        let t = ctx.currentTime + .05;
        for (const k of line) { const dur = 1.300 + Math.random() * 1.200; neyNote(hz(k), t, dur, .016); t += dur * .82; }
      }
      scheduleNey(16 + Math.random() * 18);
    }, wait * 1000);
  }

  // Fade, then sleep when muted; sleep at once when the page is hidden.
  function sync() {
    if (!ctx) return;
    clearTimeout(sleepTimer);
    const quiet = () => ctx.suspend?.()?.catch?.(() => {});
    if (document.hidden) { quiet(); return; }
    if (muted) sleepTimer = setTimeout(quiet, 350);
    else ctx.resume?.()?.catch?.(() => {});
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(muted ? 0 : .8, t, .06);
  }
  document.addEventListener('visibilitychange', sync);

  return {
    get muted() { return muted; },
    /** Call from a user gesture; safe to call on every one. */
    unlock() {
      if (!ctx) { if (!build()) return; startBed(); scheduleNey(); sync(); return; }
      if (ctx.state !== 'running' && !muted) sync();
    },
    /** One stop of a mirror turn. */
    rotate() {
      if (!ready() || !every('rotate', .05)) return;
      const t = ctx.currentTime + .005, j = .85 + Math.random() * .3;
      const b = noise(t, .13, 'bandpass', 520 * j, 1.100, 1.300, .025, .18);
      b.frequency.linearRampToValueAtTime(330 * j, t + .13);
      noise(t, .1, 'lowpass', 190, .8, 1.300, .02, .1);
      tone(t + .07, 1240 * j, .045, .12, .001, .25, 'triangle');
      noise(t + .07, .03, 'bandpass', 2600 * j, 2, .4, .001, .2);
    },
    /** n = how many discs are lit now (1-based). */
    lit(n = 1) {
      if (!ready() || !every('lit' + n, .15)) return;
      const f = hz(LIT[Math.min(LIT.length, Math.max(1, n)) - 1], 293.660), t = ctx.currentTime + .005;
      pluck(f / 2, t, .34); pluck(f, t + .035, .26); bell(f * 2, t + .03, .06);
    },
    unlit() {
      if (!ready() || !every('unlit', .15)) return;
      const t = ctx.currentTime + .005;
      pluck(hz(1), t, .13, .3); pluck(hz(0), t + .09, .11, .3);
    },
    cobra() {
      if (!ready() || !every('cobra', .6)) return;
      const t = ctx.currentTime + .005;
      thud(t, 46, .8, .55);
      const b = noise(t + .02, .85, 'bandpass', 5200, .9, .13, .09, .35);
      b.frequency.linearRampToValueAtTime(3400, t + .8);
      noise(t + .3, .6, 'highpass', 6200, .5, .035, .12, .3);
      tone(t, 77.780, .9, .1, .02, .4, 'triangle'); // a semitone rub under the drone
    },
    door() {
      if (!ready() || !every('door', 1.500)) return;
      const t = ctx.currentTime + .02;
      thud(t, 52, .5, .4);
      const src = ctx.createBufferSource(), lp = filter('lowpass', 130, 1.200), g = ctx.createGain();
      src.buffer = white; src.loop = true; src.playbackRate.value = .5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .5);
      for (let i = 1; i < 14; i++) g.gain.linearRampToValueAtTime(.65 + Math.random() * .5, t + .5 + i * .14);
      g.gain.linearRampToValueAtTime(0, t + 2.750);
      lp.frequency.setValueAtTime(110, t); lp.frequency.linearRampToValueAtTime(210, t + 1.500); lp.frequency.linearRampToValueAtTime(90, t + 2.700);
      voice(src, [lp, g], t, 2.800, .35, 0);
      for (let i = 0; i < 9; i++) noise(t + .3 + i * .24 + Math.random() * .1, .3, 'bandpass', 260 + Math.random() * 260, 1.500, .13, .08, .35);
      thud(t + 2.550, 40, 1, .42);
    },
    win() {
      if (!ready() || !every('win', 1)) return;
      const t = ctx.currentTime + .02;
      [[0, 0], [2, .16], [3, .32], [4, .48], [5, .7], [4, .86], [7, 1.080]].forEach(([d, at]) => pluck(hz(d, 293.660), t + at, .2, .5));
      pluck(hz(0), t, .24); pluck(hz(4), t + .48, .2); pluck(hz(0), t + 1.100, .26);
      for (const d of [7, 9, 11]) bell(hz(d, 293.660), t + 1.080 + (d - 7) * .035, .05);
    },
    setMuted(b) {
      muted = !!b;
      try { localStorage.setItem('ra.muted', muted ? '1' : '0'); } catch { /* private mode */ }
      sync();
    },
    /** The ending has its own music: the tomb's hum, wind and ney stay behind the door. */
    outside(on) {
      if (on === away) return;
      away = on;
      if (bed) { const g = bed.g.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(on ? 0 : .42, t, 1.5); }
    },
    setTheme(name) { if (THEMES[name] && name !== theme) { theme = name; applyTheme(); } },
  };
}
