// DOM interface: title, how to play, HUD, win panel, level select, the words of the ending, and the way out of the loader (drawn in index.html).
// Level indexes are 0-based everywhere.
import { howArt } from './ui-art.js';
import { FINALE } from './finale-time.js';

const T = {
  ar: {
    title: 'شعاع رع', logo: 'شعاع ر\u200a\u200aع', other: 'Ray of Ra', tag: 'لفّ المرايات، نوّر أقراص الشمس، وافتح الباب.',
    play: 'ابدأ', levels: 'المراحل', how: 'طريقة اللعب', count: (a, b) => ['المرحلة', `${a} من ${b}`],
    step1: ['اضغط على المراية تلفّ، أو اسحبها.', 'المس المراية تلفّ، أو اسحبها.'], step2: 'نوّر كل أقراص الشمس، الباب يتفتح.', step3: 'إوعى النور يلمس الكوبرا.',
    begin: 'يلا نلعب', gotIt: 'تمام', soundOn: 'شغّل الصوت', soundOff: 'اقفل الصوت',
    lang: 'EN', langLabel: 'Switch to English', reset: 'من الأول', hint: 'تلميح', close: 'رجوع',
    moves: 'الحركات', par: 'أقل عدد ممكن', compare: (a, b) => `حركاتك ${a}، وأقل عدد ممكن ${b}.`,
    tap: 'المس المراية تلفّ خطوة، أو اسحبها تلفّ معاك.', click: 'اضغط على المراية تلفّ خطوة، أو اسحبها تلفّ معاك.',
    lit: (a, b) => `نوّرت ${a} من ${b}`, stars: (n) => `${n} من 3`, level: (n) => `مرحلة ${n}`, locked: 'مقفولة',
    won: 'الباب اتفتح', best: 'حلّيتها بأقل عدد حركات ممكن.', next: 'المرحلة الجاية', replay: 'العبها تاني',
    end: 'النور وصل لآخر باب', endText: () => 'خلّصت المراحل كلها.', out: 'اطلع للنور', again: 'العب من الأول', loading: 'جاري التحميل',
    ending: 'النهاية', skip: 'تخطّي', by: 'صُنع بإيد', name: 'حازم رجب', demo: 'نسخة تجريبية', thanks: 'شكرًا إنك نوّرت الطريق.',
  },
  en: {
    title: 'Ray of Ra', logo: 'Ray of Ra', other: 'شعاع رع', tag: 'Turn the mirrors, light the sun discs, open the door.',
    play: 'Play', levels: 'Levels', how: 'How to play', count: (a, b) => ['Level', `${a} of ${b}`],
    step1: ['Click a mirror to turn it, or drag it.', 'Tap a mirror to turn it, or drag it.'], step2: 'Light every sun disc to open the door.', step3: 'Keep the light off the cobra.',
    begin: 'Start', gotIt: 'Got it', soundOn: 'Turn sound on', soundOff: 'Turn sound off',
    lang: 'ع', langLabel: 'التبديل للعربي', reset: 'Restart', hint: 'Hint', close: 'Back',
    moves: 'Moves', par: 'Fewest possible', compare: (a, b) => `${a} moves. Fewest possible: ${b}.`,
    tap: 'Tap a mirror to turn it one step, or drag it.', click: 'Click a mirror to turn it one step, or drag it.',
    lit: (a, b) => `${a} of ${b} discs lit`, stars: (n) => `${n} of 3`, level: (n) => `Level ${n}`, locked: 'locked',
    won: 'The door is open', best: 'Solved in the fewest moves possible.', next: 'Next level', replay: 'Replay',
    end: 'The light reached the last door', endText: (n) => `You finished all ${n} levels.`, out: 'Step into the light', again: 'Play again', loading: 'Loading',
    ending: 'The ending', skip: 'Skip', by: 'Made by', name: 'Hazem Ragab', demo: 'Prototype', thanks: 'Thank you for lighting the way.',
  },
};

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  how: svg('<path d="M8.500 9.200a3.600 3.600 0 1 1 5.600 3c-1.400.9-2.100 1.600-2.100 3.100M12 19v.1"/>'),
  sound: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.5z"/><path class="on" d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/><path class="off" d="M16 9.500l5 5M21 9.500l-5 5"/>'),
  reset: svg('<path d="M5.200 9.200A7.500 7.500 0 1 1 4.500 13"/><path d="M4.500 4.500v5h5"/>'),
  // the eye of Ra
  hint: svg('<path d="M2.500 10.500C6 6.500 10 5.500 13 6c4 .6 6.500 3 8.500 4.500-3 2-6 3.500-9.500 3.500s-6.500-1.500-9.500-3.500z"/><circle cx="12.200" cy="9.900" r="2.300"/><path d="M11 14l-1 5.500M14.500 13.700c.5 3 2.500 5 5 4.800 1.700-.2 2-2.400.4-2.600"/>'),
  lock: svg('<path d="M7 11V8a5 5 0 0 1 10 0v3M5.500 11h13v9h-13zM12 14.500v2.500"/>'),
};

/** Winged sun disc, drawn feather by feather. */
function emblem() {
  const rad = Math.PI / 180, f = (n) => n.toFixed(1);
  const feather = (x, y, ang, len, w, cls) => {
    const c = Math.cos(ang), s = Math.sin(ang), h = w / 2;
    const p = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
    return `<path class="${cls}" d="M${p(0, -h * .7)}L${p(len - h, -h)}Q${p(len + h * .5, -h * .8)} ${p(len, h * .2)}Q${p(len - h * .4, h)} ${p(len - w, h)}L${p(2, h * .7)}Z"/>`;
  };
  const edge = (t) => [36 + 214 * t, -14 - 26 * Math.sin(t * 2.500)];
  const row = (n, len, w, cls) => {
    let out = '';
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), [x, y] = edge(t);
      out += feather(x, y + 2, (86 - 74 * t ** 1.300) * rad, len(t), w, cls(i));
    }
    return out;
  };
  const wing = row(19, (t) => 56 + 74 * t ** .8, 15, (i) => (i % 2 ? 'f1' : 'f2'))
    + row(17, (t) => 40 + 32 * t, 14, () => 'f3')
    + row(15, (t) => 23 + 12 * t, 14, (i) => (i % 3 === 1 ? 'f5' : 'f4'));
  // the arm of the wing: a long tapering bar that covers the feather roots
  let top = '', under = '';
  for (let i = 0; i <= 20; i++) {
    const t = i / 20 * 1.180, [x, y] = edge(t), h = 6.500 * (1 - t / 1.180) ** .5;
    top += `${i ? 'L' : 'M'}${f(x)} ${f(y - h)}`;
    under = `L${f(x)} ${f(y + h * .8)}` + under;
  }
  const half = `${wing}<path class="bone" d="${top}${under}Z"/>`;
  return `<svg class="wing r" viewBox="0 -62 340 160" aria-hidden="true">${half}</svg><svg class="wing l" viewBox="-340 -62 340 160" aria-hidden="true"><g transform="scale(-1 1)">${half}</g></svg>`;
}

const disc = (on) => `<i class="disc${on ? ' on' : ''}"></i>`;

/** The levels as a row of doors, from dawn to night. Finished ones are lit; the sun stands over the current one. */
const PATH = '<span class="path" aria-hidden="true"><b></b></span>';
const THEMES = ['dawn', 'noon', 'dusk', 'night'];

/** A line that light draws: whole-word copies under a soft edge that travels in reading order, so Arabic keeps its joins. */
const drawn = (key) => `<span class="edge"><span class="hold"><span class="shade" data-t="${key}" aria-hidden="true"></span><span class="glow" data-t="${key}" aria-hidden="true"></span><span class="gold" data-t="${key}"></span></span></span><i class="spark"></i>`;

export function createUI(on = {}) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)');
  const saved = store.get('ra.lang');
  let lang = saved === 'ar' || saved === 'en' ? saved : (navigator.language || '').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  const s = {
    screen: 'title', muted: store.get('ra.muted') === '1', game: null, moves: 0, lit: 0, total: 0,
    win: null, levels: { total: 8, stars: [] }, toast: null, hint: true, loaded: false,
    seen: store.get('ra.intro') === '1', after: null, // how to play: shown already? what to start when it closes
  };

  const veil = document.getElementById('veil'); // not there in the preview page

  const root = document.createElement('div');
  root.id = 'ui';
  root.innerHTML = `
    <nav class="controls">
      <button class="ico" data-a="how" data-label="how">${ICON.how}</button>
      <button class="ico" data-a="mute">${ICON.sound}</button>
      <button class="ico lang" data-a="lang"></button>
    </nav>
    <main class="title" tabindex="-1">
      <div class="emblem">${emblem()}<span class="disc on"></span></div>
      <h1 data-t="logo" data-label="title"></h1>
      <p class="other" data-t="other"></p>
      <p class="tag" data-t="tag"></p>
      <div class="go"><button class="cartouche" data-a="play"><span data-t="play"></span></button>
        <div class="links"><button class="plain" data-a="levels" data-t="levels"></button><button class="plain" data-a="how" data-t="how"></button></div></div>
    </main>
    <section class="hud" tabindex="-1">
      <button class="where" data-a="levels"><span class="name"></span><span class="row">${PATH}<span class="count"><span></span> <b></b></span></span></button>
      <div class="pips" role="img"></div>
      <div class="moves"><p><span data-t="moves"></span> <b class="n"></b></p><p class="par"><span data-t="par"></span> <b></b></p></div>
      <div class="tools">
        <button class="ico wide" data-a="reset" data-label="reset">${ICON.reset}<span data-t="reset"></span></button>
        <button class="ico wide" data-a="hint" data-label="hint">${ICON.hint}<span data-t="hint"></span></button>
      </div>
    </section>
    <p class="toast" role="status"></p>
    <section class="win slab" role="dialog" aria-labelledby="win-h" aria-describedby="win-p">
      <div class="tally"><div class="stars" role="img">${disc()}${disc()}${disc()}</div>${PATH}</div>
      <div class="said"><h2 id="win-h"></h2><p id="win-p"></p></div>
      <div class="acts"><button class="plain" data-a="alt"></button><button class="cartouche" data-a="next"><span></span></button></div>
    </section>
    <dialog class="levels slab" role="dialog" hidden aria-labelledby="lv-h">
      <header><h2 id="lv-h" data-t="levels"></h2><button class="plain" data-a="close" data-t="close"></button></header>
      <ol></ol>
    </dialog>
    <dialog class="intro slab" role="dialog" hidden aria-labelledby="how-h">
      <header><h2 id="how-h" data-t="how"></h2></header>
      <ol>${howArt.map((art, i) => `<li><div class="art">${art}</div><p data-step="${i + 1}"></p></li>`).join('')}</ol>
      <button class="cartouche" data-a="begin" autofocus><span></span></button>
    </dialog>
    <section class="fin" tabindex="-1">
      <div class="card" data-from="title">
        <div class="emblem">${emblem()}</div><h2 class="drawn">${drawn('logo')}</h2>
        <p class="fade demo" data-from="name" data-t="demo"></p><p class="fade thanks" data-from="thanks" data-t="thanks"></p>
      </div>
      <p class="sign" data-from="name"><span data-t="by"></span> <b data-t="name"></b></p>
      <button class="quiet skip" data-a="skip" data-t="skip"></button>
      <div class="ends" data-from="rest"><button class="quiet" data-a="replay" data-t="again"></button><button class="quiet" data-a="finLevels" data-t="levels"></button></div>
    </section>
    <p class="sr" aria-live="polite"></p>`;
  document.body.append(root);
  const $ = (q) => root.querySelector(q);
  const el = {
    controls: $('.controls'), title: $('.title'), hud: $('.hud'), win: $('.win'), dlg: $('.levels'), intro: $('.intro'), toast: $('.toast'),
    fin: $('.fin'), pips: $('.pips'), live: $('.sr'), n: $('.moves .n'), hint: $('[data-a=hint]'), tools: $('.tools'),
  };
  const text = (node, v) => { if (node.textContent !== String(v)) node.textContent = v; };
  const focus = (node) => node.focus({ preventScroll: true });

  function render() {
    const t = T[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = s.game && !['title', 'finale'].includes(s.screen) ? `${s.game.name[lang]} | ${t.title}` : t.title;
    root.dataset.screen = s.screen;
    for (const n of root.querySelectorAll('[data-t]')) text(n, t[n.dataset.t]);
    for (const n of root.querySelectorAll('[data-label]')) { n.setAttribute('aria-label', t[n.dataset.label]); if (n.matches('button')) n.title = t[n.dataset.label]; }
    for (const n of root.querySelectorAll('[data-t^=other]')) n.lang = lang === 'ar' ? 'en' : 'ar';
    veil?.setAttribute('aria-label', t.loading);

    const mute = $('[data-a=mute]'), lb = $('.lang');
    mute.classList.toggle('muted', s.muted);
    mute.title = s.muted ? t.soundOn : t.soundOff;
    mute.setAttribute('aria-label', mute.title);
    lb.textContent = t.lang;
    lb.setAttribute('aria-label', t.langLabel);
    lb.lang = lang === 'ar' ? 'en' : 'ar';

    el.title.inert = s.screen !== 'title';
    el.hud.inert = s.screen === 'title' || s.screen === 'finale';
    el.controls.inert = s.screen === 'finale';
    el.fin.inert = s.screen !== 'finale';
    el.tools.inert = s.screen !== 'game';
    el.win.inert = el.win.hidden = s.screen !== 'win'; // [hidden] tells the keyboard handler that no dialog is open
    el.hint.disabled = !s.hint;

    if (s.game) {
      const [word, of] = t.count(s.game.index + 1, s.game.total);
      text($('.where .name'), s.game.name[lang]);
      text($('.count span'), word); text($('.count b'), of);
      $('.where').setAttribute('aria-label', `${word} ${of}: ${s.game.name[lang]}. ${t.levels}`);
      $('.where').title = t.levels;
      text(el.n, s.moves);
      text($('.par b'), s.game.par);
    }
    for (const n of root.querySelectorAll('[data-step]')) {
      const line = t[`step${n.dataset.step}`];
      text(n, Array.isArray(line) ? line[+touch.matches] : line);
    }
    text($('.intro .cartouche span'), s.after ? t.begin : t.gotIt);
    renderPips();
    renderPaths();
    renderWin();
    renderLevels();
    renderToast();
  }

  function renderPips() {
    if (el.pips.childElementCount !== s.total) el.pips.innerHTML = disc().repeat(s.total);
    [...el.pips.children].forEach((d, i) => d.classList.toggle('on', i < s.lit));
    el.pips.setAttribute('aria-label', T[lang].lit(s.lit, s.total));
  }

  function renderPaths() {
    if (!s.game) return;
    const { index, total } = s.game;
    for (const p of root.querySelectorAll('.path')) {
      if (p.childElementCount !== total + 1) p.innerHTML = `<b></b>${Array.from({ length: total }, (_, i) => `<i class="${THEMES[i * 4 / total | 0]}"></i>`).join('')}`;
      const inWin = !!p.closest('.win'), at = inWin && s.win?.moved ? Math.min(index + 1, total - 1) : index;
      p.style.setProperty('--at', at);
      [...p.children].slice(1).forEach((d, i) => {
        d.classList.toggle('lit', s.levels.stars[i] > 0 && !(inWin && i === index && !s.win?.moved));
        d.classList.toggle('here', i === at);
      });
    }
  }

  function renderWin() {
    const t = T[lang], w = s.win;
    if (!w) return;
    const said = w.moves <= w.par ? t.best : t.compare(w.moves, w.par);
    el.win.classList.toggle('last', w.last);
    text($('#win-h'), w.last ? t.end : t.won);
    text($('#win-p'), w.last ? `${t.endText(s.game?.total ?? s.levels.total)}\n${said}` : said);
    text($('[data-a=alt]'), w.last ? t.levels : t.replay);
    text($('[data-a=next] span'), w.last ? t.out : t.next);
    $('.stars').setAttribute('aria-label', t.stars(w.stars));
  }

  function renderLevels() {
    const t = T[lang], { total, stars } = s.levels;
    const open = Array.from({ length: total }, (_, i) => stars[i] > 0).indexOf(false); // first unsolved level
    const here = s.game && s.screen !== 'title' ? s.game.index : open < 0 ? 0 : open;
    $('.levels ol').innerHTML = Array.from({ length: total }, (_, i) => {
      const got = stars[i] || 0, locked = open >= 0 && i > open && !got && i !== here;
      return `<li><button class="stela" data-level="${i}" ${locked ? 'disabled' : ''} ${i === here ? 'aria-current="true"' : ''}
        aria-label="${t.level(i + 1)}: ${locked ? t.locked : t.stars(got)}"><b>${i + 1}</b>${locked ? ICON.lock : `<span>${disc(got > 0)}${disc(got > 1)}${disc(got > 2)}</span>`}</button></li>`;
    }).join('') + (open < 0 && on.onEnding ? `<li class="last"><button class="stela" data-a="ending">${t.ending}</button></li>` : '');
  }

  // One slot: a passing message wins over the level 1 control hint, which stays until the first move.
  let toastTimer = 0;
  function renderToast() {
    const t = T[lang];
    const teach = s.screen === 'game' && s.game?.index === 0 && s.moves === 0;
    const msg = s.screen !== 'game' ? null : s.toast ? s.toast[lang] : teach ? t[touch.matches ? 'tap' : 'click'] : null;
    if (msg) text(el.toast, msg);
    el.toast.classList.toggle('show', !!msg);
  }

  function toast(msg, base = 2600) {
    clearTimeout(toastTimer);
    s.toast = msg;
    renderToast();
    if (msg) toastTimer = setTimeout(() => { s.toast = null; renderToast(); }, base + 45 * msg[lang].length);
  }

  function setScreen(name) {
    s.screen = name;
    for (const d of [el.dlg, el.intro]) if (d.open) d.close();
    render();
  }

  function setLevels(data) {
    s.levels = { total: data.total, stars: [...(data.stars || [])] };
    renderLevels();
    renderPaths();
  }

  function open(dialog) { // [hidden] is what the keyboard handler in main.js looks at
    if (dialog.open) return false;
    dialog.hidden = false;
    dialog.showModal();
    return true;
  }
  /** The first way into the game goes through "how to play". */
  function enter(go) {
    if (s.seen) return go();
    s.after = go;
    render();
    open(el.intro);
  }

  function openLevels() {
    renderLevels();
    if (open(el.dlg)) focus($('.stela[aria-current]') || $('.stela'));
  }

  /** The words of the ending. `at(t)` gets the clock on every frame and only switches classes; CSS does all the moving. */
  let film = null;
  function finale(calls) {
    const parts = [...el.fin.querySelectorAll('[data-from]')], skip = $('.skip');
    let last = 0;
    const show = (node, yes, jumped) => {
      if (node.classList.contains('on') === yes) return false;
      node.classList.toggle('now', yes && jumped); // skipped, or back from a hidden tab: a plain fade instead of the long drawing
      node.classList.toggle('on', yes);
      return yes;
    };
    const esc = (e) => { if (e.key === 'Escape' && last >= 3 && last < FINALE.rest) calls.onSkip(); };
    for (const n of [...parts, skip]) n.classList.remove('on', 'now');
    film = calls;
    setScreen('finale');
    focus(el.fin);
    addEventListener('keydown', esc);
    return {
      at(now) {
        const t = Math.max(last, now), jumped = t - last > 1, line = T[lang];
        last = t;
        show(skip, t >= 3 && t < FINALE.rest);
        skip.disabled = !skip.classList.contains('on');
        for (const n of parts) {
          const from = n.dataset.from;
          if (!show(n, t >= FINALE[from], jumped)) continue;
          if (from === 'rest') focus($('[data-a=replay]'));
          else text(el.live, from === 'title' ? line.title : from === 'name' ? `${line.by} ${line.name}` : line.thanks);
        }
      },
      close() {
        removeEventListener('keydown', esc);
        film = null;
        if (s.screen === 'finale') { setScreen('title'); focus(el.title); }
      },
    };
  }

  const act = {
    play: () => enter(() => on.onStart?.()),
    how: () => { render(); open(el.intro); },
    begin: () => el.intro.close(),
    levels: () => (on.onLevels ? on.onLevels() : openLevels()),
    close: () => el.dlg.close(),
    reset: () => on.onReset?.(),
    hint: () => on.onHint?.(),
    mute: () => { s.muted = !s.muted; store.set('ra.muted', s.muted ? '1' : '0'); render(); on.onMute?.(s.muted); },
    lang: () => { lang = lang === 'ar' ? 'en' : 'ar'; store.set('ra.lang', lang); render(); on.onLang?.(lang); },
    next: () => on.onNext?.(), // after the last level: the ending
    ending: () => { el.dlg.close(); on.onEnding?.(); },
    skip: () => film?.onSkip(),
    replay: () => film?.onAgain(),
    finLevels: () => film?.onLevels(),
    alt: () => { if (s.win?.last) act.levels(); else { setScreen('game'); focus(el.hud); on.onReset?.(); } },
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.level) { el.dlg.close(); enter(() => on.onLevel?.(+b.dataset.level)); } else if (b) act[b.dataset.a]?.();
    else if (e.target === el.dlg || e.target === el.intro) e.target.close(); // backdrop
  });

  el.dlg.addEventListener('close', () => { el.dlg.hidden = true; });
  el.intro.addEventListener('close', () => { // by the button, Escape or the backdrop
    const go = s.after;
    el.intro.hidden = true; s.after = null; s.seen = true;
    store.set('ra.intro', '1');
    go?.();
  });

  /** Resolves once the scene draws steadily (or after `cap` ms), so the exit does not play over its first slow frames. */
  const steady = (cap) => new Promise((done) => {
    let last = 0, good = 0;
    const see = (now) => { good = last && now - last < 50 ? good + 1 : 0; last = now; if (good < 4) requestAnimationFrame(see); else done(); };
    requestAnimationFrame(see);
    setTimeout(done, cap);
  });

  /** Dawn: the sun swells, leaves the boat and lands as the disc of the title emblem while the night fades. Compositor only. */
  async function reveal() {
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([
      Promise.race([document.fonts?.ready, pause(1500)]),
      steady(2500),
      veil && pause(Math.max(700, 2200 - performance.now())), // long enough to be seen, and for the last hours to light
    ]);
    if (!veil) { root.classList.add('ready'); return; }
    veil.style.pointerEvents = 'none';
    const v = (q) => veil.querySelector(q), run = (n, frames, duration, delay = 0, easing = 'ease-in-out') => n.animate(frames, { duration, delay, easing, fill: 'both' });
    if (calm.matches) {
      root.classList.add('ready');
      await run(veil, [{ opacity: 1 }, { opacity: 0 }], 500).finished;
      veil.remove();
      return;
    }
    const sun = v('.sun'), orb = v('.orb'), to = $('.emblem .disc').getBoundingClientRect(), rest = getComputedStyle(sun).transform;
    const land = s.screen === 'title'
      ? `translate(${to.left + to.width / 2 - innerWidth / 2}px, ${to.top + to.height / 2 - innerHeight / 2}px) scale(${to.width / orb.offsetWidth})`
      : 'scale(3)';
    sun.style.animation = 'none';
    run(sun, [{ transform: rest }, { transform: 'none' }], 500);
    const flight = run(orb, [
      { transform: 'none', easing: 'cubic-bezier(.3, 0, .3, 1)' },
      { transform: 'scale(1.18)', offset: 0.36, easing: 'cubic-bezier(.5, 0, .15, 1)' },
      { transform: land },
    ], 1700, 0, 'linear');
    if (s.screen !== 'title') run(orb, [{ opacity: 1 }, { opacity: 0 }], 700, 500);
    for (const n of veil.querySelectorAll('.glow, .rays')) run(n, [{ opacity: 1 }, { opacity: 0 }], 600, 450);
    run(v('.dawn'), [{ transform: 'scale(.1)', opacity: 0 }, { transform: 'scale(.6)', opacity: 0.8, offset: 0.4 }, { transform: 'scale(1.5)', opacity: 0 }], 1500, 150);
    run(v('.front'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(9vh)' }], 800, 350, 'ease-in');
    run(v('.back'), [{ opacity: 1 }, { opacity: 0 }], 900, 650);
    setTimeout(() => root.classList.add('ready'), 1250);
    await flight.finished;
    await pause(150);
    veil.remove();
  }

  render();

  return {
    get lang() { return lang; },
    get muted() { return s.muted; },
    setLoading(v) {
      if (s.loaded) return;
      const p = Math.min(1, Math.max(0, +v || 0));
      veil?.setAttribute('aria-valuenow', Math.round(p * 100));
      // the hours of the night light one after the other up to here
      [...(veil?.querySelectorAll('.hour') ?? [])].slice(0, Math.max(1, Math.round(p * 12))).filter((h) => !h.classList.contains('lit'))
        .forEach((h, i) => { h.lastElementChild.style.transitionDelay = `${i * 110}ms`; h.classList.add('lit'); });
      if (p >= 1) { s.loaded = true; reveal(); }
    },
    showTitle() { setScreen('title'); },
    showGame({ index, total, level, moves = 0, par = level.par }) {
      const from = s.screen, fresh = s.game?.index !== index;
      if (fresh || from !== 'game') { s.lit = 0; s.total = level.items.filter((i) => i.type === 'target').length; }
      Object.assign(s, { game: { index, total, par, name: level.name }, moves, win: null, toast: null });
      clearTimeout(toastTimer);
      s.levels.total = total;
      setScreen('game');
      if (from !== 'game') focus(el.hud);
      text(el.live, `${T[lang].level(index + 1)}: ${level.name[lang]}`);
      if (fresh && index > 0 && level.hint) toast(level.hint, 4500); // level 1 has the control hint in this slot
    },
    setMoves(n) {
      if (n === s.moves) return;
      s.moves = n;
      text(el.n, n);
      if (!calm.matches && n) el.n.animate([{ color: '#ffcf6e', transform: 'translateY(-3px)' }, {}], { duration: 260, easing: 'ease-out' });
      renderToast();
    },
    setProgress(lit, total) {
      if (lit === s.lit && total === s.total) return;
      s.lit = lit; s.total = total;
      renderPips();
      text(el.live, T[lang].lit(lit, total));
    },
    showWin({ moves, par, stars, last = false }) {
      s.win = { moves, par, stars, last, moved: false };
      if (s.game) s.levels.stars[s.game.index] = Math.max(s.levels.stars[s.game.index] || 0, stars);
      const ds = [...$('.stars').children];
      ds.forEach((d) => d.classList.remove('on'));
      setScreen('win');
      ds.forEach((d, i) => setTimeout(() => { if (s.win) d.classList.toggle('on', i < s.win.stars); }, calm.matches ? 0 : 450 + i * 260));
      const mine = s.win;
      setTimeout(() => { if (s.win === mine) { mine.moved = true; renderPaths(); } }, calm.matches ? 0 : 1350); // the door lights, the sun moves on
      focus($('[data-a=next]'));
      text(el.live, `${$('#win-h').textContent}. ${$('.stars').getAttribute('aria-label')}. ${$('#win-p').textContent}`);
    },
    /** Store saved stars without opening the panel, so the levels button is right from the start. */
    setLevels,
    showLevels(data) { if (data) setLevels(data); openLevels(); },
    finale,
    toast: (msg) => toast(msg),
    setHintAvailable(v) { s.hint = !!v; el.hint.disabled = !v; },
  };
}
