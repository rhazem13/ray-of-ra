// The score plays at the ending only; the levels have just the faint hum, wind and rare flute notes of audio.js. (LEVEL_MUSIC brings the two level loops back.) All rendered offline by tools/music/compose.py.
// Nothing is created or fetched before start().
const VOLUME = .55; // overall music level, 0..1. Raise for more music; the effects in audio.js are not touched.

// Seconds between which each file loops. day and night carry half a second of the loop's own end and start on either side, so any window
// of that length is seamless; it turns round in the quiet tail before bar 1. The finale plays once from 0 and then rests in its last 32 s.
const PIECES = { day: { a: .3, b: 135.3 }, night: { a: .3, b: 128.3 }, finale: { a: 70, b: 102, level: 1.55 } };
const LEVEL_MUSIC = false;
const FADE_IN = 4, CROSS = 3, CUT = .9;
const pieceFor = (theme) => (!LEVEL_MUSIC ? '' : theme === 'dawn' || theme === 'noon' || theme === 'dusk' ? 'day' : 'night');

export function createMusic() {
  let muted = false;
  try { muted = localStorage.getItem('ra.muted') === '1'; } catch { /* private mode */ }
  let ctx, out, dip, want = pieceFor('night'), now = null, loading = '', sleepTimer = 0, asleep = false;
  let cue = null, clock = null; // the ending: where and when it was asked for; the last time told to the picture
  const kept = {}; // preloaded pieces

  async function load(name) {
    const res = await fetch(new URL(`music/${name}.m4a`, document.baseURI));
    if (!res.ok) throw new Error(res.status);
    return ctx.decodeAudioData(await res.arrayBuffer());
  }
  const preload = (name) => { if (ctx && PIECES[name]) (kept[name] ??= load(name)).catch(() => { delete kept[name]; }); };
  /** Brings in the wanted piece, unless it is playing, on its way, or nobody would hear it. The ending runs even when muted: the picture follows its clock. */
  async function sync() {
    if (!want || !ctx || document.hidden || now?.name === want || loading === want || (muted && want !== 'finale')) return;
    const name = loading = want;
    let buffer;
    try { buffer = await (kept[name] ?? load(name)); } catch { /* offline or missing: try again at the next start() or theme */ }
    if (loading === name) loading = '';
    if (!buffer || name !== want || now?.name === name) return; // the wish may have changed, or changed back, while loading
    const ending = name === 'finale', { a, b, level = 1 } = PIECES[name], t = ctx.currentTime + (ending ? 0 : .05);
    const late = ending ? (performance.now() - cue.at) / 1000 : 0, from = ending ? cue.from + (late > .05 ? late : 0) : a; // late: join where the picture already is
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; src.loopStart = a; src.loopEnd = b;
    ramp(gain.gain, t, ending ? (from ? CUT : .02) : now ? CROSS : FADE_IN, 0, 1, level);
    src.connect(gain).connect(dip);
    src.onended = () => { src.disconnect(); gain.disconnect(); };
    src.start(t, from);
    leave(ending ? CUT : CROSS);
    now = { name, src, gain, level, zero: t - from };
  }
  /** Equal-power curve, so a crossfade has no hole in the middle. */
  function ramp(param, t, dur, from, to, level) {
    param.cancelScheduledValues(0);
    param.setValueCurveAtTime(Float32Array.from({ length: 33 }, (_, i) => level * Math.sin(Math.PI / 2 * (from + (to - from) * i / 32))), t, dur);
  }
  function leave(dur) {
    if (!now) return;
    const { gain, src, level } = now, t = ctx.currentTime + .01;
    ramp(gain.gain, t, dur, Math.asin(Math.min(1, gain.gain.value / level)) / (Math.PI / 2), 0, level);
    src.stop(t + dur + .05);
    now = null;
  }
  /** Mute fades, then sleeps. A hidden page sleeps at once, and the ending waits with it. */
  function power() {
    if (!ctx) return;
    clearTimeout(sleepTimer);
    const quiet = () => ctx.suspend().catch(() => {});
    if (document.hidden) { asleep = true; quiet(); return; }
    if (muted && want !== 'finale') sleepTimer = setTimeout(quiet, 700); else ctx.resume().catch(() => {}).then(() => { asleep = false; });
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, muted ? .12 : .4);
    sync();
  }
  document.addEventListener('visibilitychange', power);

  return {
    /** Call from a user gesture; safe to call on every one. */
    start() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // the files' own rate: exact loop points, and no needless memory on 96 kHz devices
        ctx = new AC({ latencyHint: 'playback', sampleRate: 48000 });
        out = ctx.createGain(); out.gain.value = muted ? 0 : VOLUME;
        dip = ctx.createGain(); dip.connect(out).connect(ctx.destination);
        if (muted) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
      } else if (ctx.state !== 'running' && !muted) power();
      queueMicrotask(sync); // so that start(); setTheme(x) fetches one piece, not two
    },
    /** A level theme (dawn, noon, dusk: day piece; night and anything else, such as 'title': night piece). Leaves the ending. */
    setTheme(name) {
      const ending = want === 'finale';
      want = pieceFor(name);
      if (ending && ctx && (muted || !want)) { leave(muted ? .5 : CUT); power(); }
      queueMicrotask(sync);
    },
    /** Fetches and decodes a piece ahead of time: preload('finale'). */
    preload,
    /** The ending, from `from` seconds into it, over a quick fade of whatever plays. After its rest it holds a quiet loop until setTheme(). */
    finale(from = 0) {
      if (!ctx) return;
      want = 'finale'; cue = { from, at: performance.now() }; clock = null;
      if (now?.name === want) leave(CUT);
      preload(want);
      dip.gain.cancelScheduledValues(ctx.currentTime); dip.gain.setTargetAtTime(1, ctx.currentTime, .1); // the win's duck is over
      if (muted) power(); else sync();
    },
    /** Seconds into the ending as it is heard now, or null while it is not playing. Smooth enough to drive the picture; stands still with a hidden page. */
    finaleTime() {
      if (now?.name !== 'finale' || (ctx.state !== 'running' && !asleep)) return clock = null;
      const at = performance.now() / 1000, heard = Math.max(0, ctx.currentTime - now.zero - (ctx.outputLatency || 0));
      let t = heard;
      if (clock && !asleep) { // the audio clock moves in steps of a whole buffer: run on the page's clock and lean toward it
        const guess = clock.t + at - clock.at;
        if (Math.abs(heard - guess) < .2) t = Math.max(clock.t, guess + (heard - guess) * .06);
      }
      clock = { t, at };
      return t;
    },
    /** Lowers the music by `amount` (0..1) for `seconds`, for the win phrase. */
    duck(seconds = 3, amount = .55) {
      if (!ctx) return;
      const g = dip.gain, t = ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(1 - amount, t, .12);
      g.setTargetAtTime(1, t + seconds, .6);
    },
    setMuted(b) { muted = !!b; power(); },
  };
}
