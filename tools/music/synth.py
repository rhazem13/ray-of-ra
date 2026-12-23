"""Instruments, room and mastering for the Ray of Ra score. numpy only; every sound is modelled here, no samples."""
import zlib
import numpy as np

SR = 48000
TAU = 2 * np.pi
NAMES = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}


def midi(name): return NAMES[name[:-1]] + 12 * (int(name[-1]) + 1)
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def db(x): return 10 ** (x / 20)
def rng(*key): return np.random.default_rng(zlib.crc32(repr(key).encode()))
def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def fast(n):
    """Next 2^a 3^b 5^c length: the FFT stays quick."""
    best = 1 << int(np.ceil(np.log2(n)))
    for p3 in (1, 3, 9, 27):
        for p5 in (1, 5, 25):
            m = p3 * p5
            while m < n: m *= 2
            best = min(best, m)
    return best


def shape(x, mag, pad=6000):
    """Zero-phase filter by magnitude curve mag(f)."""
    n = fast(len(x) + pad)
    return np.fft.irfft(np.fft.rfft(x, n) * mag(np.fft.rfftfreq(n, 1 / SR)), n)[:len(x)]


def peak(f, f0, bw): return 1 / (1 + ((f - f0) / (bw / 2)) ** 2)
def slow_noise(r, n, rate, step=240):
    """Random curve, about unit deviation, that moves at `rate` Hz."""
    m = int(n / SR * rate * 2) + 6
    p = r.standard_normal(m)
    x = np.arange(0, n + step, step) / SR * rate * 2 + r.uniform(0, 1)
    i = x.astype(int); u = smooth(x - i)
    return np.interp(np.arange(n), np.arange(len(x)) * step, p[i] * (1 - u) + p[i + 1] * u)


# ---------------------------------------------------------------- plucked strings
PLUCK = {
    # finger on gut, near the middle: round, long
    'harp': dict(t60=5.2, slope=.5, B=3e-5, beta=.235, fc0=600, fc1=5600, fd=1900, tilt=.92, course=[(0, 0, 1)], attack=.0022,
                 modes=[(98, .5), (151, .8), (212, 1), (304, .8), (437, .5), (640, .3)], knock=.05, nail=.03, body=1),
    # plectrum on a double course, nearer the bridge: woody, short
    'oud': dict(t60=3.1, slope=.45, B=5e-5, beta=.17, fc0=1000, fc1=3400, fd=850, tilt=1.05, course=[(0, 0, 1), (1.7, .006, .6)], attack=.0012,
                modes=[(94, 1), (137, .9), (206, 1), (331, .7), (478, .4), (720, .25)], knock=.10, nail=.05, body=2),
}


def body(f, k):
    """Uneven response of a wooden box, in dB: the same for every note, so each pitch gets its own colour."""
    return 2.2 * np.sin(f / 53 + k) + 1.7 * np.sin(f / 131 + 2.2 * k) + 1.2 * np.sin(f / 23 + .7 * k)


def pluck(kind, m, vel, ring, seed):
    P, r, f0 = PLUCK[kind], rng(kind, m, seed), hz(m)
    T = P['t60'] * (220 / f0) ** P['slope']
    n = int(SR * min(ring + .45, T * 1.25)); t = np.arange(n) / SR
    y = np.zeros(n)
    beta = P['beta'] + r.uniform(-.03, .03); fc = P['fc0'] + P['fc1'] * vel ** 1.4
    for cents, late, lev in P['course']:
        f = f0 * 2 ** ((cents * r.uniform(.6, 1.3)) / 1200); s = np.zeros(n)
        for k in range(1, int(min(44, 10500 / f)) + 1):
            fk = k * f * np.sqrt(1 + P['B'] * k * k)
            a = (abs(np.sin(k * np.pi * beta)) + .04) / k ** P['tilt'] * np.exp(-(fk / fc) ** 1.05) * db(body(fk, P['body']) + r.normal(0, .8))
            if a < 2e-5: continue
            sig = 6.91 / (T / (1 + (fk / P['fd']) ** 1.35)); q = min(n, int(7.5 / sig * 1.3 * SR)); tt = t[:q]
            glide = .0011 * vel * .06 * (1 - np.exp(-tt / .06)) # the string starts a little sharp
            ph = r.uniform(-.5, .5)
            # two planes of vibration: one couples to the box and dies fast, the other sings on, slightly detuned
            s[:q] += a * .62 * np.exp(-sig * 2.0 * tt) * np.sin(TAU * fk * (tt + glide) + ph)
            s[:q] += a * .38 * np.exp(-sig * .8 * tt) * np.sin(TAU * (fk + r.uniform(.1, .45)) * (tt + glide) + ph)
        d = int((late * r.uniform(.7, 1.3)) * SR)
        y[d:] += lev * s[:n - d]
    y *= smooth(t / (P['attack'] * (1.6 - .8 * vel)))
    y /= np.sqrt(np.mean(y[:int(.25 * SR)] ** 2)) + 1e-9
    q = int(.3 * SR); tt = t[:min(q, n)]; w = r.standard_normal(len(tt))
    for fm, a in P['modes']: # the box answers the finger
        y[:len(tt)] += P['knock'] * (.4 + vel) * a * np.exp(-tt / r.uniform(.022, .045)) * np.sin(TAU * fm * tt)
    y[:len(tt)] += P['nail'] * (.3 + vel) * shape(w, lambda f: peak(f, 1700, 2600)) * np.exp(-tt / .005) * smooth(tt / .0008) * 2
    end = np.clip((ring + .4 - t) / .4, 0, 1)
    return (y * end ** 1.5 * vel ** 1.35).astype(np.float32)


# ---------------------------------------------------------------- ney
REG = np.log2([250, 330, 440, 620, 900]) # harmonic levels in dB, by register: reedy and hollow low, pure high
HARM = np.array([[-3, 0, -4, -9, -12, -17, -22, -27, -33, -39], [-1, 0, -6, -11, -15, -21, -26, -31, -37, -43],
                 [0, -3, -8, -14, -19, -25, -31, -37, -44, -50], [0, -6, -12, -19, -26, -33, -40, -47, -54, -60],
                 [0, -9, -16, -25, -33, -40, -48, -56, -64, -70]])


def line(notes, r, lead, tail, major=False):
    """Pitch, vibrato depth and loudness of one legato phrase, 1000 points a second.
    notes = [(start, end, midi, flags, dyn dB)], times from the first note. Flags: s scoop, g grace, m mordent, / slide, v wide vibrato, f fall."""
    near = (1, 6) if major else (2, 6, 9) # notes whose upper neighbour is a semitone away
    n = int((notes[-1][1] + lead + tail) * SR); step = 48; nc = n // step + 2; tc = np.arange(nc) * step / SR - lead
    p = np.full(nc, float(notes[0][2])); vib = np.zeros(nc); lev = np.full(nc, -60.0)
    prev = notes[0][2]
    for i, (a, b, m, flags, dyn) in enumerate(notes):
        if not major: m = m + {3: .10, 6: -.09}.get(m % 12, 0) # a living Hijaz: Eb a shade high, F# a shade low
        last, L = i == len(notes) - 1, b - a
        seq = [(a, m)]
        if 'g' in flags: seq = [(a - .01, m + (1 if (m + .5) % 12 // 1 in near else 2)), (a + .075, m)]
        if 'm' in flags: seq = [(a, m), (a + .10, m + (1 if round(m) % 12 in near else 2)), (a + .19, m)]
        for at, q in seq:
            w = .20 if '/' in flags else .05 + r.uniform(0, .02) if len(seq) == 1 else .032
            if i == 0 and at == seq[0][0]: prev = q - (1.3 if 's' in flags else .35); w = .17 if 's' in flags else .10
            lean = .38 * min(1, abs(q - prev) / 4 + .25) if i and L > .55 and q >= prev else 0 # leans up into the longer notes
            u = smooth((tc - at + (0 if i == 0 else w * .5)) / w); p = np.where(tc > at - w, prev + (q - prev) * u - lean * u * np.exp(-np.clip(tc - at, 0, None) / .075), p); prev = q
        if L > .7: vib += (.31 if 'v' in flags else .19) * smooth((tc - a - .28) / min(1.3, L * .55)) * smooth((b + .05 - tc) / .15) * (tc < b + .1)
        x = np.clip((tc - a) / L, 0, 1); inside = (tc >= a) & (tc < b)
        swell = -8.0 * (1 - np.sin(np.pi * np.clip(x * .86 + .10, 0, 1) ** .85)) if L > .9 else -2.2 * (1 - np.sin(np.pi * x))
        lev = np.where(inside, dyn + swell, lev)
        if not last: lev = np.where(abs(tc - b) < .022, dyn - 7, lev)
        if last: p = p - (.55 if 'f' in flags else .18) * smooth((tc - b + .10) / .30)
    a0, b1 = notes[0][0], notes[-1][1]
    lev = np.where(tc >= b1, notes[-1][4] - 6, np.where(tc < a0, notes[0][4] - 5, lev))
    k = np.hanning(75); lev = np.convolve(np.pad(lev, 37, 'edge'), k / k.sum(), 'valid')
    return n, nc, step, tc, p, vib, lev, a0, b1


def ney(notes, seed, breath=1.0, major=False):
    """One breath through the reed."""
    r = rng('ney', seed); lead = .12
    n, nc, step, tc, p, vib, lev, a0, b1 = line(notes, r, lead, .5, major)
    gate = smooth((tc - a0 + .03) / .15) ** 1.3 * (1 - smooth((tc - b1 + .06) / .30)) # soft tongue, soft end
    T = np.arange(n); up = lambda c: np.interp(T, np.arange(nc) * step, c)
    rate = 4.9 + .35 * slow_noise(r, nc * step, .5)[::step][:nc] + .4 * smooth(vib / .2)
    vp = TAU * np.cumsum(rate) * step / SR; v = np.sin(vp)
    p = p + vib * v + .035 * slow_noise(r, nc * step, 1.1)[::step][:nc] + .018 * slow_noise(r, nc * step, 9)[::step][:nc]
    lev = lev + 7.0 * vib * np.sin(vp - .5) + .7 * slow_noise(r, nc * step, 2.5)[::step][:nc]
    f = up(hz(p)); phi = TAU * np.cumsum(f) / SR; L2 = up(np.log2(hz(p))); g = up(gate); ld = up(lev)
    y = np.zeros(n)
    for h in range(10):
        hd = np.interp(L2, REG, HARM[:, h]) + ld * (1 + .32 * min(h, 5)) + (.5 + .28 * h) * slow_noise(r, n, 4)
        a = db(hd) * g * (f * (h + 1) < 11000)
        nb = [slow_noise(r, n, 34 + 14 * h, 48) for _ in 'ab'] # breath noise gathers round the harmonics, as in a real tube
        q = .14 * (1 + .30 * h) * breath
        y += a * ((1 + q * nb[0]) * np.sin((h + 1) * phi + .3 * h) + q * nb[1] * np.cos((h + 1) * phi + .3 * h))
    air = shape(r.standard_normal(n), lambda x: (.8 * peak(x, 1300, 1200) + peak(x, 2700, 2200) + .3 * peak(x, 5200, 4200)) * smooth((x - 350) / 700) / (1 + (x / 7000) ** 4))
    puff = up(np.exp(-np.clip(tc - a0 + .05, 0, None) / .07) * (tc > a0 - .07)) * 1.2
    ag = up(smooth((tc - a0 + .09) / .16) * (1 - smooth((tc - b1 + .10) / .52)) * db(2.2 * slow_noise(r, nc * step, 1.7)[::step][:nc]))
    y += .10 * breath * air * db(ld * 1.1) * (ag + puff)
    over = up(np.exp(-np.clip(tc - a0, 0, None) / .035) * smooth((tc - a0 + .02) / .03)) # the edge speaks an octave and a fifth up for an instant
    y += .05 * over * np.sin(3 * phi * .996) * db(ld)
    return y.astype(np.float32), lead


# ---------------------------------------------------------------- bowed strings
def bowed(notes, seed, voices=9, major=True, solo=False):
    """A small string section, or one rababa (solo): bowed sawtooth, each player with his own time, pitch and vibrato, through a wooden (or skin) belly."""
    r = rng('bow', seed, solo); lead = .15
    n, nc, step, tc, p, vib, lev, a0, b1 = line(notes, r, lead, .7, major)
    k = np.arange(1, 1 + int(min(60, 9000 / hz(p.max())))); T = np.arange(4096) / 4096
    wave = (np.sin(TAU * np.outer(k, T)) / k[:, None]).sum(0); wave = np.append(wave, wave[0])
    att, rel = (.16, .30) if solo else (.26, .50); gate = smooth((tc - a0 + .05) / att) * (1 - smooth((tc - b1 + .08) / rel))
    g = db(lev) * gate; at = np.arange(n) / step; grid = np.arange(nc); out = np.zeros((2, n))
    for v in range(voices):
        late = 0 if solo else r.normal(0, .022) * 1000; read = lambda c: np.interp(at - late, grid, c)
        w = np.sin(TAU * np.cumsum(r.uniform(5.0, 5.9) + .4 * slow_noise(r, n, .6)) / SR + r.uniform(0, 6))
        cents = (0 if solo else r.normal(0, 7)) + 4 * slow_noise(r, n, 2.5) + 2.5 * slow_noise(r, n, 11) + read(vib) * 100 * r.uniform(.75, 1.1) * w
        ph = np.cumsum(hz(read(p) + cents / 100)) / SR + r.uniform()
        sig = np.interp((ph % 1) * 4096, np.arange(4097), wave) * read(g) * (1 + .06 * slow_noise(r, n, 5) + .05 * w)
        x = 0 if solo else r.uniform(-1, 1) * .7; a = (x + 1) * np.pi / 4; out[0] += sig * np.cos(a); out[1] += sig * np.sin(a)
    rosin = [shape(r.standard_normal(n), lambda f: peak(f, 2600, 3600) * smooth((f - 700) / 900)) * np.interp(at, grid, g) for _ in 'lr']
    out = out / np.sqrt(voices) + (.05 if solo else .022) * np.array(rosin)
    belly = (lambda f: .25 + 1.0 * peak(f, 340, 160) + .9 * peak(f, 780, 420) + .75 * peak(f, 1500, 800) + .3 * peak(f, 2700, 1300)) if solo else \
            (lambda f: .42 + .75 * peak(f, 285, 90) + .8 * peak(f, 470, 170) + .45 * peak(f, 1000, 600) + .60 * peak(f, 2600, 2000))
    soft = [shape(o, lambda f: belly(f) / (1 + (f / 1500) ** 2)) for o in out]; loud = [shape(o, lambda f: belly(f) / (1 + (f / 5600) ** 3)) for o in out]
    u = np.interp(at, grid, smooth((lev + 14) / 14)) # more bow, more edge
    return (np.array(soft) * (1 - u) + np.array(loud) * u).astype(np.float32), lead


# ---------------------------------------------------------------- choir
VOWEL = { # formant Hz, dB, bandwidth: bass voice
    'a': [(600, 0, 90), (1040, -7, 100), (2250, -13, 150), (2450, -14, 160), (2750, -24, 180)],
    'o': [(400, 0, 70), (750, -11, 100), (2400, -24, 150), (2600, -25, 160), (2900, -40, 180)],
    'u': [(350, 0, 70), (600, -17, 100), (2400, -34, 150), (2675, -32, 160), (2950, -40, 180)],
}


def choir(m, dur, vowels, seed, voices=10, rise=1.5, fall=2.0):
    """One chord note sung by a few men. Returns stereo: every man stands somewhere else."""
    r = rng('choir', m, seed); n = int((dur + fall) * SR); t = np.arange(n) / SR
    k = np.arange(1, 60); table_t = np.arange(4096) / 4096
    wave = (np.sin(TAU * np.outer(k, table_t) + .35 * k[:, None]) / k[:, None] ** 1.15 / (1 + (k[:, None] * hz(m) / 4200) ** 6)).sum(0)
    wave = np.append(wave, wave[0]); out = np.zeros((2, n))
    for v in range(voices):
        rise_v, d = rise * r.uniform(.7, 1.35), r.uniform(0, .28)
        env = smooth((t - d) / rise_v) * (1 - smooth((t - dur + r.uniform(0, .4)) / fall)) * (1 + .10 * slow_noise(r, n, .8))
        cents = r.normal(0, 9) + 13 * smooth((t - d - .5) / 1.5) * np.sin(TAU * (r.uniform(4.6, 5.7) * t + .12 * slow_noise(r, n, .7)) + r.uniform(0, 6)) \
            + 5 * slow_noise(r, n, 3) - 45 * np.exp(-np.clip(t - d, 0, None) / .16)
        ph = np.cumsum(hz(m) * 2 ** (cents / 1200)) / SR + r.uniform()
        s = np.interp((ph % 1) * 4096, np.arange(4097), wave) * env
        s += .02 * r.standard_normal(n) * env
        x = r.uniform(-1, 1) * .85; a = (x + 1) * np.pi / 4
        out[0] += s * np.cos(a); out[1] += s * np.sin(a)
    form = lambda V: lambda f: sum(db(g) * np.sqrt(peak(f, c, b)) for c, g, b in VOWEL[V]) * .9 + .05 * np.exp(-f / 500)
    A, B = vowels[0], vowels[-1]; u = smooth(t / dur * 1.6 - .3)
    res = [shape(o, form(A)) * (1 - u) + shape(o, form(B)) * u if A != B else shape(o, form(A)) for o in out]
    return (np.array(res) / np.sqrt(voices)).astype(np.float32)


# ---------------------------------------------------------------- bronze, drone, skins
def bowl(m, dur, seed):
    """A bronze bowl rubbed into song: partials swell one after another and beat slowly."""
    r = rng('bowl', m, seed); n = int(dur * SR); t = np.arange(n) / SR; y = np.zeros((2, n)); f = hz(m)
    for i, (ratio, a) in enumerate([(1, 1), (2.003, .30), (2.99, .34), (5.03, .10), (7.96, .035)]):
        top = dur * (.34 + .05 * i) * r.uniform(.9, 1.1)
        env = np.where(t < top, np.sin(np.pi / 2 * np.clip(t / top, 0, 1)) ** 2.4, np.exp(-(t - top) / (dur * .20 / (1 + .3 * i)))) * smooth((dur - t) / 1.0)
        beat = r.uniform(.22, .5) * (1 + .3 * i)
        for ch in (0, 1):
            y[ch] += a * env * (np.sin(TAU * (f * ratio - beat / 2) * t + r.uniform(0, 6)) + .7 * np.sin(TAU * (f * ratio + beat / 2) * t + r.uniform(0, 6))) / 1.7
    return y.astype(np.float32)


def bronze(m, vel, seed):
    """A large bronze struck with a soft beater: the low partials first, the shimmer blooming after them."""
    r = rng('bronze', m, seed); n = int(9 * SR); t = np.arange(n) / SR; y = np.zeros((2, n)); f = hz(m)
    for i, (q, a) in enumerate(zip([.5, 1, 1.5, 2.003, 2.51, 2.99, 4.02, 5.03, 6.24, 7.96, 9.5, 11.9, 14.2, 17.1], [.5, 1, .35, .6, .16, .42, .22, .24, .12, .12, .08, .06, .04, .025])):
        a *= 1 if i < 6 else vel; tau = 3.4 / (1 + .22 * i)
        for ch in (0, 1):
            d = r.uniform(.15, .6) * (1 + .3 * i)
            y[ch] += a * smooth(t / (.012 + .030 * i)) * np.exp(-t / tau) * (np.sin(TAU * f * q * t + r.uniform(0, 6)) + .6 * np.sin(TAU * (f * q + d) * t + r.uniform(0, 6)))
    return (y * .3 * vel * smooth((9 - t) / 2)).astype(np.float32)


def wind(dur, seed, fade=(1, 4)):
    """Night air over sand: each gust lifts the level and opens the sound."""
    r = rng('wind', seed); n = int(dur * SR); t = np.arange(n) / SR; gust = .8 * slow_noise(r, n, .13) + .35 * slow_noise(r, n, .5); y = np.zeros((2, n))
    for i, (c, bw, lev) in enumerate([(140, 160, -4), (300, 260, 0), (560, 420, -4), (980, 700, -10), (1800, 1400, -19), (3600, 2600, -31)]):
        for ch in (0, 1):
            own = gust + .45 * slow_noise(r, n, .3)
            y[ch] += shape(r.standard_normal(n), lambda f: np.sqrt(peak(f, c, bw)) * peak(f, c, 2 * bw) * np.sqrt(600 / bw)) * db(lev + own * (2.5 + 1.1 * i))
    return (y * np.sin(np.pi / 2 * np.clip(t / fade[0], 0, 1)) * np.sin(np.pi / 2 * np.clip((dur - t) / fade[1], 0, 1))).astype(np.float32)


def drone(notes, dur, seed, fade=(6, 6)):
    """Low strings that never stand still: each harmonic drifts on its own. Made at 6 kHz (nothing here is above 1.2 kHz), then brought up."""
    r = rng('drone', seed); lo = SR // 8; n = int(dur * lo) // 2 * 2; t = np.arange(n) / lo; y = np.zeros((2, n))
    slow = lambda rate: slow_noise(r, n, rate * 8, 60)
    for m, lev in notes:
        for k in range(1, 9):
            a = lev * [1, .5, .30, .17, .11, .07, .045, .03][k - 1]
            for ch in (0, 1):
                y[ch] += a * np.clip(.55 + .38 * slow(.11 + .02 * k), .05, 1.5) * np.sin(TAU * (hz(m) * k * t + .05 * slow(.3) * k) + (r.uniform(0, 6) if k > 2 else k))
    return over(y * smooth(t / fade[0]) * smooth((dur - t) / fade[1]), 8).astype(np.float32)


def skin(f0, vel, seed, kind='doum'):
    """Frame drum: loaded-membrane modes, a soft hand, a pitch that settles."""
    r = rng('skin', f0, seed, kind); n = int(SR * (1.5 if kind == 'doum' else .5)); t = np.arange(n) / SR; y = np.zeros(n)
    modes = [(1, 1, .27), (1.51, .38, .15), (1.99, .26, .11), (2.44, .16, .085), (2.89, .12, .07), (3.36, .08, .055), (4.1, .05, .04)] if kind == 'doum' else \
            [(1, .10, .05), (1.59, .35, .055), (2.14, .55, .05), (2.65, .60, .042), (3.16, .5, .038), (3.6, .42, .032), (4.24, .30, .025), (5.1, .2, .02), (6.2, .12, .015)]
    for i, (q, a, tau) in enumerate(modes):
        f = f0 * q * r.uniform(.992, 1.008); a = a * r.uniform(.8, 1.2) * (vel ** (.35 * i) if kind == 'doum' else 1)
        y += a * np.exp(-t / (tau * r.uniform(.9, 1.1))) * np.sin(TAU * f * (t + .055 * vel * .045 * (1 - np.exp(-t / .045))) + .2)
    att = .006 if kind == 'doum' else .0015; w = r.standard_normal(n)
    hand = shape(w, (lambda f: np.exp(-(f / 300) ** 1.2)) if kind == 'doum' else (lambda f: peak(f, 1100, 1500) + .35 * peak(f, 2600, 2500)))
    y += (1.1 if kind == 'doum' else .9) * hand * np.exp(-t / (.022 if kind == 'doum' else .010))
    return (y * smooth(t / att) * smooth((n / SR - t) / .1) * vel ** 1.2).astype(np.float32)


JINGLES = rng('bronze plates').uniform(0, 1, (26, 2))
def rattle(dur, vel, seed, dense=70, lo=3300, hi=9800, rise=False):
    """Sistrum / riq plates: a cloud of tiny strikes on the same set of bronze modes."""
    r = rng('rattle', seed); n = int((dur + .5) * SR); hits = np.zeros((26, n))
    for _ in range(max(3, int(dense * dur))):
        u = np.clip(r.beta(2.6, 1) if rise else r.beta(2, 2.4), 0, 1); at = int(u * dur * SR)
        for j in r.choice(26, 5, replace=False): hits[j, at] += r.uniform(.2, 1) * (u ** 1.6 if rise else np.sin(np.pi * np.clip(u, .08, .92))) * r.choice([-1, 1])
    q = int(.35 * SR); tt = np.arange(q) / SR; N = fast(n + q); y = np.zeros((2, n))
    for j, (a, b) in enumerate(JINGLES):
        f = lo * (hi / lo) ** a; ring = np.sin(TAU * f * tt) * np.exp(-tt / (.018 + .07 * b)) / (1 + (f / 6500) ** 2)
        s = np.fft.irfft(np.fft.rfft(hits[j], N) * np.fft.rfft(ring, N), N)[:n]; x = (b * 1.4 + .3 * a) * np.pi / 3.4
        y[0] += s * np.cos(x); y[1] += s * np.sin(x)
    return (y * vel * 2.2).astype(np.float32)


# ---------------------------------------------------------------- the chamber
def chamber(src, seed, late=1.0):
    """Impulse response of a stone room, 8.5 x 12 x 4.6 m. src = (x, y, z) of the player. Early echoes by image sources, then a dense dark tail."""
    n = int(4.2 * SR); r = rng('stone'); size = np.array([8.5, 12, 4.6]); ear = np.array([4.25, 3.2, 1.6]); ir = np.zeros((2, n)); by = [np.zeros((2, n)) for _ in range(4)]
    for a in range(-2, 3):
        for b in range(-2, 3):
            for c in range(-2, 3):
                order = abs(a) + abs(b) + abs(c)
                if not 1 <= order <= 4: continue
                p = np.array([k * L + (s if k % 2 == 0 else L - s) for k, L, s in zip((a, b, c), size, src)]); d = p - ear; dist = np.linalg.norm(d); side = d[0] / dist
                for ch, sg in ((0, -1), (1, 1)):
                    at = (dist - sg * side * .09) / 343 + r.normal(0, .0002)
                    by[min(order, 4) - 1][ch, int(at * SR)] += .82 ** order / dist * (1 + sg * side * .45) * (1 if order < 3 else r.choice([-1, 1]))
    for o, x in enumerate(by):
        for ch in (0, 1): ir[ch] += shape(x[ch], lambda f: 1 / (1 + (f / (5200 / (1 + .6 * o))) ** 2) ** .75 * smooth(f / 90))
    t = np.arange(n) / SR; tail = np.zeros((2, n)); w = r.standard_normal((3, n))
    for lo, hi, rt, g in [(20, 180, 2.9, .75), (180, 360, 3.1, 1), (360, 720, 2.9, 1), (720, 1440, 2.5, .8), (1440, 2880, 1.85, .52), (2880, 5760, 1.15, .28), (5760, 14000, .65, .11)]:
        band = lambda f: smooth((f - lo * .8) / (lo * .4 + 1)) * (1 - smooth((f - hi * .8) / (hi * .4)))
        x = [shape(k, band) for k in w]; mono = .8 if lo < 100 else .55 if lo < 300 else .35
        for ch in (0, 1): tail[ch] += g * (mono * x[2] + np.sqrt(1 - mono ** 2) * x[ch]) * 10 ** (-3 * t / rt)
    tail *= smooth((t - .012) / .07) # builds up, as in a real room
    ir = ir / np.sqrt((ir ** 2).sum()) * .55 + late * tail / np.sqrt((tail ** 2).sum()) * 1.25
    return ir * smooth((n / SR - t) / .3)


def desert(seed, level=.95):
    """Open land at night: no walls, only a late, dark, very wide bloom, and the cliff answering from far away."""
    n = int(7.5 * SR); r = rng('sand'); q = rng('cliff', seed); t = np.arange(n) / SR; tail = np.zeros((2, n)); w = r.standard_normal((3, n))
    for lo, hi, rt, g in [(60, 180, 3.6, .45), (180, 360, 4.6, .9), (360, 720, 4.8, 1), (720, 1440, 4.2, .85), (1440, 2880, 3.0, .55), (2880, 5760, 1.7, .26), (5760, 14000, .8, .08)]:
        band = lambda f: smooth((f - lo * .8) / (lo * .4 + 1)) * (1 - smooth((f - hi * .8) / (hi * .4)))
        x = [shape(k, band) for k in w]; mono = .6 if lo < 300 else .15
        for ch in (0, 1): tail[ch] += g * (mono * x[2] + np.sqrt(1 - mono ** 2) * x[ch]) * 10 ** (-3 * t / rt)
    tail *= smooth((t - .035) / .30); echo = np.zeros((2, n))
    for at, l, rr, g in [(.29, 1, .35, 1), (.43, .3, 1, .8), (.67, .8, .6, .5), (.98, .5, .9, .3)]:
        b = shape(q.standard_normal(n), lambda f: smooth((f - 150) / 200) / (1 + (f / 1700) ** 2)) * np.exp(-((t - at) / .016) ** 2)
        echo[0] += g * l * b; echo[1] += g * rr * np.roll(b, 211)
    return (tail / np.sqrt((tail ** 2).sum()) * level + echo / np.sqrt((echo ** 2).sum()) * .28) * smooth((n / SR - t) / .5)


def reverb(x, ir):
    """Circular convolution: the tail of the last bar rings on into the first."""
    n = x.shape[1]
    return np.array([np.fft.irfft(np.fft.rfft(x[c]) * np.fft.rfft(ir[c], n), n) for c in (0, 1)], np.float32)


def circ(x, mag):
    n = x.shape[-1]
    return np.fft.irfft(np.fft.rfft(x) * mag(np.fft.rfftfreq(n, 1 / SR)), n)


def place(buf, sig, t, pan=0.0, gain=1.0):
    """Adds a sound at t seconds, wrapping round the loop. Pan by level and by arrival time."""
    n = buf.shape[1]; at = int(round(t * SR))
    if sig.ndim == 1:
        a = (pan + 1) * np.pi / 4; d = int(abs(pan) * .00034 * SR)
        far = np.concatenate([np.zeros(d, sig.dtype), sig]); near = np.concatenate([sig, np.zeros(d, sig.dtype)])
        sig = np.stack([(near if pan <= 0 else far) * np.cos(a), (near if pan >= 0 else far) * np.sin(a)]) * 1.414
    at %= n; i = 0
    while i < sig.shape[1]: # a sound may be longer than the loop itself
        k = min(n - at, sig.shape[1] - i); buf[:, at:at + k] += (gain * sig[:, i:i + k]).astype(buf.dtype); i += k; at = 0


def over(x, k=4):
    """Band-limited oversampling of a loop."""
    n = x.shape[-1]; X = np.fft.rfft(x); Y = np.zeros(x.shape[:-1] + (n * k // 2 + 1,), complex); Y[..., :n // 2] = X[..., :n // 2]
    return np.fft.irfft(Y, n * k) * k


def under(x, k=4):
    n = x.shape[-1] // k; return np.fft.irfft(np.fft.rfft(x)[..., :n // 2 + 1], n) / k


def master(x, target_peak=-3.0, drive=1.0, glue=.22):
    """Glue compression, tape-like saturation, true-peak limiter. All circular, so the loop stays seamless."""
    x = circ(x, lambda f: smooth((f - 22) / 14) * db(-1.5 * peak(f, 260, 260) + 5.5 * smooth((f - 1200) / 5200) + 2.0 * (1 - smooth((f - 80) / 150))))
    n = x.shape[1]; e = np.maximum(circ((x ** 2).mean(0), lambda f: 1 / (1 + (f / .8) ** 2)), 1e-9) # about 200 ms, no pumping
    lev = 10 * np.log10(e); thr = 10 * np.log10(np.mean(x ** 2)) - 1
    x = x * db(-glue * np.logaddexp(0, (lev - thr) / 2) * 2)
    x = x / np.sqrt(np.mean(x ** 2)) * db(-20)
    y = over(x, 2) * drive * 1.2
    y = np.tanh(y + .04) - np.tanh(.04)
    x = under(y, 2) / (drive * 1.2); x -= x.mean(1, keepdims=True)
    return x


def limit(x, ceiling):
    c = db(ceiling); p = np.abs(over(x, 4)).max(0).reshape(-1, 4).max(1); g = np.minimum(1, c / np.maximum(p, 1e-9))
    if g.min() >= 1: return x
    w = 480; blocks = g # sliding minimum by doubling, then a Hann average no wider than the minimum
    s = 1
    while s < w: blocks = np.minimum(blocks, np.roll(blocks, -min(s, w - s))); s *= 2
    blocks = np.roll(blocks, w // 2); h = np.zeros(len(g)); h[:w] = np.hanning(w) / np.hanning(w).sum(); h = np.roll(h, -w // 2)
    return x * np.fft.irfft(np.fft.rfft(blocks) * np.fft.rfft(h), len(g))
