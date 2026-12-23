"""Ray of Ra: the score, and its rendering.   python compose.py [day|night|finale] [--work DIR] [--stems]

Key: D Hijaz (D Eb F# G A Bb C), the scale of the game's own plucks. The middle of each piece leans to G Nahawand, the same notes heard from G.
Motif: a rising fifth and a sigh (D A~ Bb A | G F#~), answered by a fall through the augmented second (G A G F# Eb | D~).
The finale is in three, on a clock of fixed seconds (src/finale-time.js); there the motif at last comes in D major: Bb becomes B, Eb becomes E.
A bar is 8 eighths (6 in the finale). In a line, `A4:3s` = A4 for 3 eighths, scooped into; `r` rests; lines are checked bar by bar.
"""
import os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
import numpy as np
import synth as S
from synth import SR, midi, rng, db

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'music')


class Piece:
    def __init__(self, name, bpm, bars, breaths=(), at=None):
        """A loop at a steady tempo with breaths; or, with `at` (the second at which each bar begins, and the end), a piece in three on a fixed clock."""
        self.name, self.per, self.tasks = name, 8, []
        if at:
            self.per, self.bars, self.n = 6, len(at) - 1, int(round(at[-1] * SR))
            self.clock = np.interp(np.arange(self.bars * 96 + 1), np.arange(len(at)) * 96, at)
            return
        self.bars, self.n = bars, int(round(bars * 4 * 60 / bpm * SR))
        assert self.n % 160 == 0, 'the loop must be a whole number of samples at 44.1 kHz too'
        g = np.ones(bars * 8 * 16) # rubato: time stretches a little where a phrase breathes
        x = (np.arange(len(g)) + .5) / 128
        for b, amt in breaths: g += amt * np.exp(-((x - b) / .30) ** 2)
        g -= .02 * np.cos(2 * np.pi * x / 4 + .6)
        self.clock = np.concatenate([[0], np.cumsum(g)]) / g.sum() * self.n / SR

    def t(self, bar, e=0.0):
        """Seconds at bar (1-based) and eighth."""
        k = ((bar - 1) * self.per + e) * 16; m = self.bars * self.per * 16; w, k = divmod(k, m)
        return np.interp(k, np.arange(m + 1), self.clock) + w * self.n / SR

    def add(self, stem, t, pan, gain, fn, *a, **k): self.tasks.append((stem, t, pan, gain, fn, a, k))

    def parse(self, bar, text):
        ev = []
        for i, b in enumerate(text.split('|')):
            e = 0
            for tok in b.split():
                m = re.fullmatch(r"(r|[A-G][b#]?\d)(?::([\d.]+))?([a-z/]*)", tok); assert m, tok
                L = float(m[2] or 1)
                if m[1] == 'r': ev.append(None)
                else: ev.append([bar + i, e, L, midi(m[1]), m[3]])
                e += L
            assert abs(e - self.per) < 1e-6, f'{self.name} bar {bar + i} has {e} eighths: {b}'
        out = [] # join ties across the bar line: a first note marked `t` continues the one before
        for x in ev:
            if x and 't' in x[4]: out[-1][2] += x[2]
            else: out.append(x)
        return out

    def ney(self, bar, text, dyn=0, gain=1.0, pan=.16, breath=1.0, major=False, stem='ney', solo=False):
        phrase = []
        def flush():
            if not phrase: return
            t0 = phrase[0][0]; top = max(p[2] for p in phrase)
            notes = [(a - t0, b - t0, m, f, dyn - .28 * (top - m) + rng('nd', bar, a).uniform(-.5, .5)) for a, b, m, f in phrase]
            if stem == 'ney': self.add('ney', t0, pan, gain, 'ney', notes, (self.name, bar, t0), breath=breath, **({'major': True} if major else {}))
            else: self.add(stem, t0, pan, gain, 'bowed', notes, (self.name, bar, t0), major=major, solo=solo)
            phrase.clear()
        for x in self.parse(bar, text):
            if x is None: flush(); continue
            b, e, L, m, f = x; j = rng('nt', b, e).normal(.012, .010)
            phrase.append((self.t(b, e) + (j if phrase else 0), self.t(b, e + L), m, f))
        flush()

    def tune(self, stem, bar, text, vel=.6, gain=1.0, pan=None, late=.008, over=.22):
        """A plucked melody. Its loudness follows its shape; a string is damped soon after the next is played."""
        kind = 'oud' if stem == 'oud' else 'harp'; ev = [x for x in self.parse(bar, text) if x]; lo, hi = min(x[3] for x in ev), max(x[3] for x in ev)
        for i, (b, e, L, m, f) in enumerate(ev):
            r = rng(self.name, stem, b, e); v = vel * (.86 + .24 * (m - lo) / max(1, hi - lo) + (.10 if e == 0 else -.03 if e % 2 else 0) + r.normal(0, .035))
            at = self.t(b, e) + late + r.normal(0, .007); ring = self.t(b, e + L) - self.t(b, e) + (over if L < 3 or self.per == 6 else .9)
            p = pan if pan is not None else -.20 + .014 * (m - 62)
            if 'g' in f: self.add(stem, at - .085, p, gain, 'pluck', kind, m + (1 if m % 12 in (2, 6, 9) else 2), v * .5, .10, (b, e, 'g'))
            if 'o' in f: self.add(stem, at + .012, p - .06, gain, 'pluck', kind, m - 12, v * .62, ring + .5, (b, e, 'o')) # octave below
            self.add(stem, at, p, gain, 'pluck', kind, m, v, ring, (b, e))

    def arp(self, bar, bars, vel=.42, gain=1.0, stem='harp'):
        """Accompaniment, written out: eight places to a bar, `.` rests, + joins a rolled chord. Strings ring to the bar's end, or to a `/`
        where the hand stops them for a new chord; a string also stops when it, or its semitone neighbour, is played again."""
        kind = 'oud' if stem == 'oud' else 'harp'
        for i, text in enumerate(bars.split('|')):
            tok = []; stops = []
            for x in text.split():
                if x == '/': stops.append(len(tok))
                else: tok.append(x)
            assert self.per % len(tok) == 0 or len(tok) == 2 * self.per, f'{self.name} bar {bar + i}: {tok}'; step = self.per // len(tok) if self.per % len(tok) == 0 else self.per / len(tok); stops = [q * step for q in stops]
            accent = [1.12, .82, .94, .80, 1.0, .82, .92, .78] if self.per == 8 else [1.1] + [.80, .86] * 7
            hits = [(e * step, j, midi(nm), x) for e, x in enumerate(tok) if x != '.' for j, nm in enumerate(x.split('+'))]
            for e, j, m, x in hits:
                r = rng(self.name, 'arp', bar + i, e, j); end = min([self.per + .3] + [q for q in stops if q > e] + [f for f, _, k, _ in hits if f > e and abs(k - m) <= 1])
                v = vel * (accent[int(e / step)] + r.normal(0, .05)) * (1.08 if m < 55 else 1)
                at = self.t(bar + i, e) + r.normal(0, .009) + j * r.uniform(.034, .05) - .02 * ('+' in x)
                self.add(stem, at, -.20 + .014 * (m - 62) if kind == 'harp' else .12, gain, 'pluck', kind, m, v, self.t(bar + i, end) - self.t(bar + i, e), (bar + i, e, j))

    def choir(self, bar, e, L, chord, vowels='u', lev=0.0, rise=1.5, fall=2.2, voices=10):
        at = self.t(bar, e) - .25; dur = self.t(bar, e + L) - at
        for j, nm in enumerate(chord.split()):
            m = midi(nm); self.add('choir', at, 0, db(lev - .10 * abs(m - 55)), 'choir', m, dur, vowels, (bar, e, j), voices=voices, rise=rise, fall=fall)

    def drums(self, bar, text, vel=1.0):
        """`D0:.5` a deep stroke on eighth 0 at velocity .5; T a rim stroke, k a ghost finger, j riq plates."""
        for i, b in enumerate(text.split('|')):
            for tok in b.split():
                k, e, v = re.fullmatch(r'([DTkj])([\d.]+):([\d.]+)', tok).groups(); e, v = float(e), float(v) * vel; r = rng(self.name, 'dr', bar + i, tok)
                at = self.t(bar + i, e) + r.normal(.004, .006); v *= r.uniform(.92, 1.08)
                if k == 'D': self.add('drum', at, .05, 1, 'skin', 73.4, v, (bar + i, e))
                if k == 'T': self.add('drum', at, .16, .30, 'skin', 196, v, (bar + i, e), kind='tek')
                if k == 'k': self.add('drum', at, .24 - .12 * (e % 1 > 0), .22, 'skin', 233 * r.uniform(.97, 1.03), v, (bar + i, e), kind='tek')
                if k == 'j': self.add('metal', at, 0, .55, 'rattle', .07, v, (bar + i, e), dense=160, lo=4600, hi=10500)

    def shimmer(self, bar, e, dur, v): self.add('metal', self.t(bar, e), 0, 1, 'rattle', dur, v, (bar, e))
    def bowl(self, bar, e, note, dur, v): self.add('bowl', self.t(bar, e) - .3, 0, v, 'bowl', midi(note), dur, (bar, e))
    def drone(self, bar, e, bars, notes, v, fade=(6, 6)):
        self.add('drone', self.t(bar, e), 0, v, 'drone', [(midi(a), l) for a, l in notes], self.t(bar + bars, e) - self.t(bar, e), (bar,), fade=fade)


def day():
    p = Piece('day', 64, 36, [(4.95, .05), (8.9, .07), (12.9, .06), (16.9, .07), (20.95, .04), (24.8, .12), (28.9, .08), (32.9, .10), (36.7, .10)])
    # 1-4 first light: the harp alone over the drone
    p.arp(1, 'D3 . A3 D4 . F#4 . A3 | D3 . A3 . Eb4 D4 . . | D3 . Bb3 Eb4 . G4 . Bb3 | D3 . A3 D4 . F#4 . .', .44)
    p.bowl(36, 6, 'A3', 11, .5); p.shimmer(4, 4, 1.5, .34)
    # 5-8 the harp tells the motif
    p.tune('harp', 5, 'D4:2 A4:4 Bb4:1 A4:1 | G4:2 F#4:5 r:1 | G4:2 A4:3 G4:1 F#4:1 Eb4:1 | D4:6 r:2', .57)
    p.arp(5, 'D3 . A3 . . F#4 . . | D3 . A3 . D4 . A3 . | G2 . D3 . Bb3 / C3 . G3 | D3 . A3 . . F#4 A4 .', .36)
    # 9-12 the ney takes it up, and leaves the question open
    p.ney(9, 'D4:2s A4:4v Bb4:1g A4:1 | G4:2 F#4:5v r:1 | G4:1s A4:1 Bb4:3m A4:1 G4:1 F#4:1 | A4:6v/ r:2', -2.5)
    p.arp(9, 'D3 A3 . D4 . F#4 . A3 | D3 . A3 D4 . A3 . F#4 | G2 D3 . G3 Bb3 / A2 D3 . | D3 A3 . D4 . G4 F#4 .', .37)
    p.choir(9, 0, 16, 'D3 A3', 'u', -5)
    p.choir(11, 0, 5.5, 'G2 D3 Bb3', 'u', -4, fall=1.4); p.choir(11, 5.5, 10.5, 'D3 A3', 'uo', -4, fall=3)
    # 13-16 question and answer
    p.tune('harp', 13, 'D5:1 C5:1 Bb4:1 A4:3 r:2 | r:8 | C5:1 Bb4:1 A4:1 G4:3 r:2 | r:8', .53)
    p.ney(14, 'r:2 G4:1s A4:1 Bb4:1g A4:3f | r:8 | r:2 F#4:1s G4:1 A4:4v', -3)
    p.arp(13, 'D3 . . . . A3 C4 F#4 | G2 . D3 . Bb3 . D4 . | C3 . . . . G3 C4 Eb4 | D3 . A3 . C4 . F#4 .', .36)
    p.tune('oud', 13, 'D3:3 r:2 D3:1 A2:2 | G2:3 r:2 D3:1 G2:2 | C3:3 r:2 C3:1 G2:2 | D3:3 r:1 A2:2 C3:1 D3:1', .46)
    p.drums(13, 'D0:.42 k5:.3 k7:.22 | D0:.42 k3:.25 T5:.26 k7:.2 | D0:.45 k5:.3 k7:.22 | D0:.45 k3:.25 T5:.3 k6.5:.2 k7:.3')
    p.shimmer(16, 4, 1.6, .42)
    # 17-24 the same motif from G: warm Nahawand, up to the high G and down through the tail
    p.ney(17, 'G4:2s D5:4v Eb5:1g D5:1 | C5:2 Bb4:5v r:1 | C5:2s D5:3 C5:1 Bb4:1 A4:1 | G4:3 A4:1 Bb4:1 C5:1 D5:1 r:1', -1.5)
    p.ney(21, 'G4:1s Bb4:1 Eb5:4v D5:2 | C5:2 Eb5:2 G5:4v | F#5:3g Eb5:1 D5:3v r:1 | C5:1s Bb4:1 A4:4vf r:2', 0)
    p.arp(17, 'G2 D3 G3 Bb3 D4 Bb3 G3 . | G2 Eb3 Bb3 Eb4 G4 Eb4 Bb3 . | C3 G3 Eb4 G4 . Eb4 C4 G3 | G2 D3 Bb3 D4 . Bb3 G3 . | '
              'Eb3 Bb3 Eb4 G4 Bb4 G4 Eb4 . | C3 G3 C4 Eb4 G4 Eb4 C4 G3 | D3 A3 D4 F#4 A4 F#4 D4 . | D3 . A3 C4 . F#4 . .', .37)
    p.tune('oud', 17, 'G2:3 D3:2 G2:3 | G2:3 Bb2:2 Eb3:3 | C3:3 G2:2 C3:3 | G2:3 D3:2 G2:1 A2:1 Bb2:1 | Eb3:3 Bb2:2 Eb3:3 | C3:3 G2:2 C3:2 G2:1 | D3:3 A2:2 D3:3 | D3:4 r:4', .50)
    for b, c, v, l in [(17, 'G2 D3 G3 Bb3', 'uo', -3), (18, 'G2 Eb3 G3 Bb3', 'o', -3), (19, 'C3 Eb3 G3 C4', 'o', -2.5), (20, 'G2 D3 G3 Bb3', 'o', -2.5),
                       (21, 'G2 Eb3 Bb3 Eb4', 'oa', -1.5), (22, 'G2 C3 G3 C4 Eb4', 'a', -.5), (23, 'D3 A3 D4 F#4', 'ao', -.5), (24, 'D3 A3 C4', 'ou', -3)]:
        p.choir(b, 0, 8, c, v, l, rise=1.2, fall=1.7 if b < 24 else 3)
    p.drums(17, 'D0:.55 k2:.24 D3:.30 T5:.36 k6:.2 k7:.26 j2:.3 j6:.3 | D0:.5 T3:.32 D5:.34 k6.5:.2 k7:.3 j4:.3 j7:.22 | D0:.55 k2:.24 D3:.30 T5:.36 k6:.2 k7:.26 j2:.3 j6:.3 | '
                'D0:.5 T3:.32 D5:.34 k6:.26 k6.5:.2 k7:.3 j4:.3 | D0:.6 k2:.26 D3:.34 T5:.4 k6:.22 k7:.28 j2:.34 j6:.34 | D0:.6 T3:.36 D5:.38 k6.5:.22 k7:.32 j4:.34 j7:.26 | '
                'D0:.62 k2:.24 D3:.30 T5:.34 k7:.22 j2:.3 j6:.24 | D0:.42 k5:.2')
    p.bowl(24, 0, 'D4', 9, .45); p.shimmer(24, 4, 1.8, .36)
    # 25-28 the oud remembers it in the dark; harp and ney answer
    p.tune('oud', 25, 'D3:2 A3:4 Bb3:1g A3:1 | G3:2 F#3:5 r:1 | G3:2 A3:3 G3:1 F#3:1 Eb3:1 | D3:6o r:2', .60, 1.0, .1)
    p.arp(25, '. . . . . . . . | . . . . D5 Eb5 D5 A4 | . . . . . . . . | . . A3 D4 . F#4 . A4', .40)
    p.ney(28, 'r:4 Bb4:1gs A4:3vf', -6)
    p.drums(25, 'D0:.36 | D0:.30 | D0:.36 | D0:.30 k7:.2')
    # 29-32 harp in the light above, ney in tenths below
    p.tune('harp', 29, 'D5:2 A5:4 Bb5:1 A5:1 | G5:2 F#5:5 r:1 | G5:2 A5:3 G5:1 F#5:1 Eb5:1 | D5:6o r:2', .55)
    p.ney(29, 'r:1 D4:1s F#4:4v G4:1 F#4:1 | Eb4:2 D4:5v r:1 | r:2 D4:3s Eb4:1 D4:1 C4:1 | D4:6vf r:2', -4)
    p.arp(29, 'D3 A3 D4 . . . A3 . | D3 A3 . D4 . F#4 A3 . | G2 D3 Bb3 . . / C3 G3 . | D3 A3 D4 F#4 . A4 . .', .36)
    p.choir(29, 0, 16, 'D3 F#3 A3', 'uo', -4)
    p.choir(31, 0, 5, 'G2 D3 Bb3', 'o', -4, .9, 1.4); p.choir(31, 5, 3, 'C3 G3 Eb4', 'o', -4.5, .8, 1.0); p.choir(32, 0, 8, 'D3 A3 D4', 'ou', -4, .9, 3.5)
    p.tune('oud', 29, 'D3:6 A2:2 | D3:6 A2:2 | G2:5 C3:3 | D3:8', .42)
    p.drums(29, 'D0:.42 k5:.22 k7:.2 | D0:.36 T5:.2 k7:.18 | D0:.42 k5:.22 k7:.2 | D0:.36')
    # 33-36 the light moves on
    p.arp(33, 'D3 . A3 D4 . Eb4 D4 . | D3 . Bb3 Eb4 . G4 . . | D3 . A3 D4 . F#4 . . | D3 . . . A3 . . .', .38)
    p.bowl(33, 0, 'D4', 10, .4); p.ney(34, 'r:4 D5:1s C5:1 Bb4:2 | A4:5tv r:3'.replace('A4:5tv', 'A4:5vf'), -8)
    p.shimmer(36, 2, 1.6, .26)
    p.drone(24, 0, 29, [('D2', .35), ('A2', .55), ('D3', .50)], 1, (9, 9))
    return p


def night():
    p = Piece('night', 60, 32, [(4.9, .08), (6.9, .06), (8.9, .10), (12.9, .10), (16.9, .06), (20.9, .08), (24.9, .12), (28.9, .10), (32.6, .10)])
    p.drone(1, 0, 32 + 3, [('A2', .7), ('D3', .55), ('A1', .32)], .9, (12, 12))
    # 1-4 men far off in the stone
    p.choir(32, 6, 13, 'D3 A3', 'u', -2, 4, 4); p.choir(3, 0, 13, 'A2 D3 G3', 'u', -2.5, 3, 4)
    p.bowl(1, 0, 'A3', 13, .55); p.bowl(3, 0, 'D4', 12, .45); p.shimmer(4, 3, 2.0, .26)
    p.arp(2, '. . . . . . D5 . | A4 . . . . . . . | . . . . . . . .', .34)
    # 5-12 the ney, alone, the motif at half speed
    p.ney(5, 'D4:3s A4:5v | A4:2t Bb4:3g A4:3 | G4:3 F#4:5vf | r:8 | G4:3s A4:5v | G4:2 F#4:2 Eb4:4v | D4:7vf r:1 | r:8', -3, breath=1.15)
    p.arp(8, '. . D4 . F#4 . A4 .', .36); p.arp(12, '. . A3 . D4 . Eb4 D4', .36)
    p.choir(5, 0, 24, 'A2 D3 A3', 'u', -6, 3, 3); p.choir(9, 0, 10, 'G2 D3 Bb3', 'o', -5.5, 2, 2.4); p.choir(10, 2, 20, 'A2 D3 A3', 'ou', -5.5, 2, 4)
    p.bowl(8, 0, 'D4', 11, .4); p.bowl(11, 4, 'A3', 12, .4)
    # 13-16 the choir opens; the harp lets fall a few stars
    p.choir(13, 0, 8, 'G2 D3 G3 Bb3', 'uo', -1, 1.8); p.choir(14, 0, 8, 'G2 Eb3 G3 D4', 'o', -1, 1.6); p.choir(15, 0, 8, 'A2 C3 G3 Eb4', 'o', -1.5, 1.6); p.choir(16, 0, 9, 'A2 D3 A3 D4', 'ou', -2, 1.6, 4)
    p.tune('harp', 13, 'r:2 D5:2 Bb4:4 | r:2 D5:2 G5:4 | r:2 Eb5:2 C5:4 | r:2 D5:1 A4:5 ', .46)
    p.arp(13, 'G2 . . . . . . . | G2 . . . . . . . | C3 . . . . . . . | D3 . . . . . . .', .42, stem='oud')
    p.drums(13, 'D0:.34 | D0:.30 | D0:.34 | D0:.30')
    # 17-24 the ney climbs to D in the warm mode, and comes home to A
    p.ney(17, 'G4:3s D5:5v | D5:3t Eb5:2g D5:3 | C5:3 Bb4:4vf r:1 | r:8 | C5:3s Bb4:2 A4:3 | Bb4:2 A4:2 G4:4v | F#4:3 G4:1 A4:4vf | r:8', -2.5, breath=1.1)
    p.choir(17, 0, 15, 'G2 D3 G3 Bb3', 'uo', -4, 2); p.choir(19, 0, 15, 'G2 Eb3 Bb3', 'o', -4, 2); p.choir(21, 0, 8, 'C3 G3 Eb4', 'o', -4.5, 1.8); p.choir(22, 0, 8, 'G2 D3 Bb3', 'o', -4, 1.8)
    p.choir(23, 0, 16, 'A2 D3 F#3 D4', 'ou', -3.5, 2, 4)
    p.arp(20, '. . Bb3 . Eb4 . G4 Bb4', .38); p.arp(24, '. . A3 . D4 . F#4 .', .36)
    p.arp(17, 'G2 . . . . . . . | . . . . . . . . | Eb3 . . . . . . . | . . . . . . . . | C3 . . . . . . . | G2 . . . . . . . | A2 . . . . . . . | D3 . . . . . . .', .40, stem='oud')
    p.drums(17, 'D0:.36 D1:.20 | D0:.30 | D0:.36 D1:.20 | D0:.30 | D0:.36 D1:.20 | D0:.30 | D0:.36 D1:.20 | D0:.28')
    p.bowl(20, 0, 'G3', 11, .35); p.bowl(24, 0, 'D4', 11, .4); p.shimmer(24, 4, 2.0, .26)
    # 25-28 the harp says it once, plainly
    p.tune('harp', 25, 'D4:2 A4:4 Bb4:1 A4:1 | G4:2 F#4:6 | G4:2 A4:3 G4:1 F#4:1 Eb4:1 | D4:8o', .50)
    p.arp(25, 'D3 . A3 . . . . . | . . . . D3 . A3 . | G2 . D3 . . . . . | . . . . . A3 . D4', .34)
    p.choir(26, 0, 14, 'A2 D3 A3', 'u', -6, 3, 3); p.choir(28, 0, 12, 'A2 D3 A3', 'u', -5, 2.5, 4)
    # 29-32 the lamp goes down
    p.ney(29, 'r:4 Bb4:2gs A4:2 | A4:5tvf r:3', -7, breath=1.25)
    p.bowl(29, 0, 'A3', 13, .5); p.bowl(31, 0, 'D4', 12, .4); p.arp(31, '. . D4 . . Eb4 D4 . | . . . . A3 . . .', .34); p.shimmer(32, 2, 1.8, .22)
    return p


def finale():
    """Three layers on one clock: the tomb (cut off when we step outside), the open air, and the quiet loop that the ending rests in."""
    at = [0, 3.25, 7.6, 10.4, 13, 15.6, 18.1, 20.5, 22.8, 25, 27.25, 29.5, 31.75, 34, 36.5, 39, 41.5, 44, 46.35, 48.8, 51.35] + [54 + 3 * k for k in range(19)] + [110]
    a, b = Piece('finale', 0, 0, at=at), Piece('finale', 0, 0, at=at)
    # ---- 0 the last note of the tomb: breath, drone, footsteps; the light grows until it is everything
    a.add('drone', 0, 0, 1.0, 'drone', [(midi('D2'), .7), (midi('A2'), .6), (midi('D3'), .5)], 9, ('f',), fade=(.9, 1))
    a.add('ney', .12, .16, 1, 'ney', [(0, 2.6, 62, '', -5), (2.6, 4.5, 62, 'vf', -8)], 'last breath', breath=1.3)
    for i, t in enumerate([.45, 1.40, 2.33, 3.25, 4.15, 5.0]): # left, right, left ... slower than a clock
        a.add('drum', t, -.10 if i % 2 else .14, 1, 'skin', 73.4, .34 + .02 * i, ('step', i)); a.add('drum', t + .15, -.10 if i % 2 else .14, .20, 'skin', 150, .20, ('toe', i), kind='tek')
    for nm, t, d, g in [('D3', .9, 5.9, -7), ('A3', 1.3, 5.5, -7), ('G3', 2.3, 2.6, -6), ('Eb4', 2.6, 2.3, -8), ('A3', 4.4, 2.4, 1), ('D4', 4.3, 2.5, 2), ('F#4', 4.4, 2.4, 1), ('A4', 4.6, 2.2, 1)]:
        a.add('choir', t, 0, db(g), 'choir', midi(nm), d, 'ua' if d > 5 or t > 4 else 'uo', ('swell', nm), voices=9, rise=3.4 if d > 5 else 2.0 if t < 4 else .8, fall=.7)
    for m, g in (('A3', -4), ('D4', -3), ('D5', -5), ('A5', -9)):
        a.add('bowed', 1.6, 0, db(g), 'bowed', [(0, 1.7, midi(m), '', -20), (1.7, 3.4, midi(m), '', -10), (3.4, 5.2, midi(m), 'v', -2)], ('light', m))
    a.add('metal', 2.7, 0, .9, 'rattle', 3.6, .75, 'light', dense=90, rise=True); a.add('bowl', .8, 0, .8, 'bowl', midi('D5'), 12, 'l1'); a.add('bowl', 1.2, 0, .6, 'bowl', midi('A5'), 11.5, 'l2')
    # ---- 6.5 outside: wind, distance, the motif alone
    b.add('wind', 6.2, 0, 1.9, 'wind', 17, 'first air', fade=(.7, 9)); b.add('wind', 15, 0, .45, 'wind', 52, 'air', fade=(9, 10))
    b.ney(3, 'D4:2s A4:4v | Bb4:1g A4:1 G4:1 F#4:3vf', -6, breath=1.15)
    # ---- 13 the land: the harmony leaves its pedal for the first time and climbs, Gm Eb Bb C A
    b.arp(5, 'G2 D3 G3 Bb3 D4 G4 | G2 Eb3 G3 Bb3 Eb4 G4 | Bb2 F3 Bb3 D4 F4 Bb4 | C3 G3 C4 E4 G4 C5', .32)
    b.arp(9, 'A2 E3 A3 D4 E4 A4 / C#4 E4 A4 C#5 E5 A5', .33)
    for bar, e, L, c, v, g in [(5, 0, 6, 'G2 D3 G3', 'u', -7), (6, 0, 6, 'G2 Eb3 Bb3', 'uo', -6.5), (7, 0, 6, 'Bb2 F3 D4', 'o', -5.5), (8, 0, 6, 'C3 G3 C4 E4', 'oa', -4), (9, 0, 3, 'A2 E3 A3 D4', 'a', -2.5), (9, 3, 2.7, 'A2 E3 A3 C#4 E4', 'a', -1.5)]:
        b.choir(bar, e, L, c, v, g, rise=.9 if bar < 9 else .5, fall=1.3 if bar < 9 else .8)
    b.ney(6, 'r:3 G4:1s Bb4:2 | D5:4v C5:1 Bb4:1 | C5:2 E5:4v | D5:3g E5:1 C#5:1.6 r:.4', -5, major=True)
    for v, d in (('Bb2:6 | C3:6 | A2:6', -11), ('D4:6 | E4:6 | D4:3 C#4:3', -12)): b.ney(7, v, d, stem='bowed', pan=0, major=True)
    b.tune('oud', 7, 'Bb2:3 F3:3 | C3:3 G2:3 | A2:3 A2:3', .36)
    b.drums(7, 'D0:.26 | D0:.32 k3:.16 k4:.2 | D0:.36 T2:.2 D3:.28 k4:.26 k4.5:.26 T5:.3 k5.5:.34'); b.add('metal', b.t(9, 1.6), 0, .8, 'rattle', 1.7, .7, 'dawn', dense=95, rise=True)
    b.bowl(5, 0, 'G3', 10, .4)
    # ---- 25 the sun: the motif whole, in the major at last
    for m, v in (('D3', .95), ('A3', .45)): b.add('bronze', 25.0, 0, 1, 'bronze', midi(m), v, 'sun')
    theme = '{0}5:2 A5:4v | B5:1g A5:1 G5:1 F#5:3v | G5:1 A5:3v G5:1 F#5:1 | E5:2g D5:4v'.format('D')
    b.ney(10, theme, 0, stem='bowed', pan=0, major=True, gain=.95); b.ney(10, theme.replace('5:', '4:'), 0, stem='bowed', pan=0, major=True, gain=1.15)
    b.ney(10, theme.replace('5:', '4:'), -3, stem='bowed', pan=-.12, major=True, solo=True, gain=.55)
    b.ney(10, 'D2:6 | G2:3 F#2:3 | E2:2 A2:4 | A2:2 B2:4', -4, stem='bowed', pan=0, major=True, gain=.9)
    b.ney(11, 'r:3 A5:3s | B5:3v A5:3 | G5:2 F#5:4vf', -3, major=True)
    for bar, e, L, c, v, g in [(10, 0, 6, 'D3 A3 D4 F#4 A4', 'a', 3.5), (11, 0, 3, 'G2 D3 B3 D4 G4', 'a', 3), (11, 3, 3, 'D3 A3 D4 F#4', 'a', 3), (12, 0, 2, 'E3 B3 E4 G4', 'a', 2.5), (12, 2, 4, 'A2 E3 A3 D4', 'a', 2.5),
                               (13, 0, 2, 'A2 E3 C#4 G4', 'ao', 1.5), (13, 2, 4, 'B2 F#3 B3 D4', 'ou', 0)]:
        b.choir(bar, e, L, c, v, g, rise=.45, fall=.75 if bar < 13 else 1.4)
    b.arp(10, 'D3 A3 D4 F#4 A4 D5 F#5 D5 A4 F#4 D4 A3 | G2 D3 G3 B3 D4 G4 / F#3 A3 D4 F#4 A4 D5 | E3 B3 E4 G4 / A2 E3 A3 D4 E4 A4 E4 D4 | A2 E3 C#4 E4 / B2 F#3 B3 D4 F#4 B4 F#4 D4', .35)
    b.tune('oud', 10, 'D3:3 A2:3 | G2:3 F#2:3 | E3:2 A2:4 | A2:2 B2:4', .56)
    b.drums(10, 'D0:.85 k1.5:.24 T2:.42 D3:.46 k4:.28 T4.5:.34 k5:.3 j0:.5 j2:.34 j4:.4 | D0:.7 k1:.2 T2:.42 D3:.55 k4:.28 T4.5:.34 k5:.3 j0:.45 j2:.34 j4:.4 | '
                'D0:.7 k1.5:.24 D2:.55 T4:.42 k5:.3 j0:.45 j2:.4 j4:.36 | D0:.55 k1.5:.2 D2:.42 k4:.2 j2:.3')
    for bar, v in ((10, .95), (11, .6), (12, .6)): b.shimmer(bar, 0, 1.7, v)
    # ---- 34 his name: one ney, near, over a hum
    tender = 'D4:2s A4:4v | B4:1g A4:1 G4:1 F#4:2.6v r:.4 | G4:1s A4:3v G4:1 F#4:1 | E4:2g D4:4vf'
    b.ney(14, tender, -3.5, major=True, breath=1.1)
    b.arp(14, 'G2 D3 B3 D4 F#4 B4 | D3 A3 D4 F#4 . A3 | E3 B3 / A2 E3 A3 D4 | A2 E3 / D3 A3 D4 F#4', .32)
    for bar, e, L, c, v, g in [(14, 0, 6, 'G2 D3 B3 F#4', 'u', -5), (15, 0, 6, 'A2 D3 F#3 A3', 'u', -5.5), (16, 0, 2, 'G2 E3 B3', 'u', -5.5), (16, 2, 4, 'A2 D3 E3 A3', 'u', -5.5), (17, 0, 2, 'A2 E3 G3 C#4', 'uo', -5), (17, 2, 10, 'D3 F#3 A3', 'ou', -5.5)]:
        b.choir(bar, e, L, c, v, g, rise=.7, fall=1.3)
    for v in ('B3:6 | A3:6 | G3:2 A3:4 | C#4:2 A3:4', 'G2:6 | F#2:6 | E2:2 A2:4 | A2:2 D2:4'): b.ney(14, v, -13, stem='bowed', pan=0, major=True)
    b.ney(16, 'r:4 D4:1s E4:1 | r:2 F#4:3v E4:1 | D4:5vf r:1', -8, stem='bowed', pan=-.2, major=True, solo=True)
    b.add('bronze', 34.0, 0, 1, 'bronze', midi('D3'), .22, 'name'); b.drums(14, 'D0:.34 | D0:.24 | D0:.28 | D0:.24')
    # ---- 44 settling: the harp remembers the tomb's B flat, the ney lays it down
    b.tune('harp', 18, 'D5:2 A5:4 | Bb5:1 A5:1 G5:1 F#5:3 | r:6 | r:6', .37); b.arp(18, 'D3 A3 D4 . F#4 . | G2 D3 Bb3 / D3 A3 . | G2 D3 B3 E4 . . | A2 E3 A3 D4 . .', .30)
    b.ney(20, 'G4:1s A4:3v G4:1 F#4:1 | E4:6v | D4:5vf r:1', -4.5, major=True, breath=1.1)
    for bar, e, L, c, v, g in [(19, 0, 3, 'D3 G3 Bb3', 'u', -5.5), (19, 3, 3, 'D3 F#3 A3', 'u', -5.5), (20, 0, 6, 'G2 D3 G3 B3', 'u', -5.5), (21, 0, 6, 'A2 D3 E3 A3', 'u', -5.5), (22, 0, 15, 'D3 F#3 A3 D4', 'u', -5)]:
        b.choir(bar, e, L, c, v, g, rise=.9, fall=1.4 if bar < 22 else 5)
    b.bowl(18, 0, 'D4', 11, .45)
    # ---- 54 rest
    b.arp(22, 'D3+A3+D4+F#4+A4+D5 . . . . . | . . . A4 . . | . . D5 . . .', .25); b.add('bronze', 54.0, 0, 1, 'bronze', midi('D3'), .20, 'rest'); b.bowl(22, 0, 'A3', 12, .5); b.drums(22, 'D0:.22')
    # ---- the loop: four slow breaths, major, sixth, major, and the tomb's own G minor for a moment
    h = Piece('hold', 60, 8, [(4, .05), (8, .05)])
    for bar, c in ((1, 'A2 D3 F#3 A3'), (3, 'B2 D3 G3 B3'), (5, 'A2 D3 F#3 A3'), (7, 'Bb2 D3 G3 Bb3')): h.choir(bar, 0, 16, c, 'u', -7, rise=2.2, fall=3.2)
    h.add('drone', 0, 0, .8, 'drone', [(midi('D2'), .5), (midi('A2'), .4), (midi('D3'), .5)], 42, ('hold',), fade=(10, 10)); h.add('wind', 0, 0, .32, 'wind', 38, 'hold', fade=(6, 6))
    h.arp(1, 'D4 . . . A4 . F#4 . | . . . . . . . . | D4 . G4 . B4 . . . | . . . . . . A4 . | D4 . F#4 . . . D5 . | . . . . . . . . | D4 . G4 . . . . . | . . . . D4 . . .', .34)
    h.ney(7, 'Bb4:3s A4:5v | G4:2 A4:3f r:3', -9, breath=1.2, major=True); h.bowl(1, 0, 'D4', 13, .4); h.bowl(5, 0, 'A3', 13, .4)
    return a, b, h


# stem: level dB, reverb send dB, position in the room (x, y, z), tone
MIX = {
    'harp': (-9.0, -9, (2.9, 5.4, 1.1), lambda f: db(3.5 * S.smooth((f - 800) / 2600))),
    'oud': (-9.5, -11, (4.8, 5.8, .9), lambda f: np.ones_like(f)),
    'ney': (-19.5, -4, (5.5, 7.2, 1.5), lambda f: np.ones_like(f)),
    'choir': (-18.0, -1, (4.2, 10.8, 1.7), lambda f: 1 / (1 + (f / 4500) ** 2)),
    'drum': (-6.5, -9, (4.6, 7.8, 1.0), lambda f: np.ones_like(f)),
    'metal': (-31.0, -5, (6.6, 9.0, 1.4), lambda f: 1 / (1 + (f / 9000) ** 4)),
    'bowl': (-23.0, -4, (2.2, 9.6, .8), lambda f: np.ones_like(f)),
    'drone': (-25.0, -12, (4.2, 9.0, .6), lambda f: np.ones_like(f)),
}


MIX_FINALE = {
    **{k: MIX[k] for k in ('harp', 'oud', 'drum', 'metal', 'bowl', 'drone')},
    'ney': (-17.5, -3, *MIX['ney'][2:]), 'choir': (-17.0, -2, *MIX['choir'][2:]),
    'bowed': (-15.5, -5, (4.6, 8.5, 1.3), lambda f: np.ones_like(f)),
    'bronze': (-17.0, -6, (3.6, 10, 1.2), lambda f: np.ones_like(f)),
    'wind': (-17.0, -20, (4.2, 9, 2), lambda f: np.ones_like(f)),
}


def run(task):
    stem, t, pan, gain, fn, a, k = task
    x = getattr(S, fn)(*a, **k)
    if fn in ('ney', 'bowed'): x, lead = x; t -= lead + (.035 if fn == 'ney' else .06) # a breath speaks slowly, so the player starts early
    return stem, t, pan, gain, x


def tpeak(x): return 20 * np.log10(np.abs(S.over(x, 4)).max())


def lufs(path):
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = log[log.rindex('Summary'):]; g = lambda k: float(re.search(k + r':\s+(-?[\d.]+)', tail)[1])
    return g('I'), g('LRA'), g('Peak')


def write(path, x, args=()):
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', *args, path], input=x.T.astype('<f4').tobytes(), capture_output=True)
    assert p.returncode == 0, p.stderr.decode()


LUFS = {'day': -20, 'night': -21} # the night piece is sparser, so it may sit a little lower
ENCODER = 'aac_mf' if os.name == 'nt' else 'aac' # at 96k Windows' own encoder measured 3-6 dB cleaner than ffmpeg's
WORKERS = 4
PAD = SR // 2 # half a second of the loop's own end and start on either side: any window of one loop's length is seamless, whatever the codec's delay


def mixdown(p, pool, mix, room):
    """Plays every sound of a piece, seats each instrument in the room, and returns the stems."""
    buf = {}
    for s, t, pan, g, x in pool.imap_unordered(run, p.tasks, 2):
        if s not in buf: buf[s] = np.zeros((2, p.n), np.float32)
        S.place(buf[s], x, t, pan, g)
    def seat(s): # the FFTs release the interpreter lock, so threads do help
        lev, send, pos, tone = mix[s]; x = S.circ(buf[s], tone)
        return db(lev) * (x + db(send) * S.reverb(x, room(pos, s)))
    with ThreadPoolExecutor(WORKERS) as ex: return dict(zip(buf, ex.map(seat, buf)))


def render(p, pool, work, stems):
    parts = mixdown(p, pool, MIX, S.chamber); total = sum(parts.values())
    y = S.master(total); path = os.path.join(work, p.name + '.wav')
    for _ in range(3): # loudness, then peaks
        write(path, y); y = y * db(LUFS[p.name] - lufs(path)[0]); y = S.limit(y, -8.5) # low, so that music at the game's volume plus the loudest effect still cannot clip
    write(path, y); I, lra, tp = lufs(path)
    np.save(os.path.join(work, p.name + '.npy'), y.astype(np.float32))
    if stems:
        for s, x in parts.items(): np.save(os.path.join(work, f'{p.name}-{s}.npy'), x.astype(np.float32))
    seam = np.abs(np.diff(np.concatenate([y[:, -2:], y[:, :2]], 1), axis=1)).max(); usual = np.percentile(np.abs(np.diff(y, axis=1)), 99.9)
    print(f'{p.name}: {p.n / SR:.3f} s, {len(p.tasks)} sounds, {I} LUFS, LRA {lra}, true peak {tp} dBTP, DC {np.abs(y.mean(1)).max():.1e}, seam step {seam:.4f} (usual max {usual:.4f})')
    assert tp < -2 and abs(I - LUFS[p.name]) < .6 and seam < usual * 1.5 and np.abs(y.mean(1)).max() < 1e-4
    loop = np.concatenate([y[:, -PAD:], y, y[:, :PAD]], 1)
    for path in (os.path.join(OUT, p.name + '.m4a'), os.path.join(HERE, f'preview-{p.name}.m4a')):
        write(path, loop, ['-c:a', ENCODER, '-b:a', '96k', '-movflags', '+faststart', '-map_metadata', '-1'])
    print('  ', os.path.getsize(path) // 1000, 'kB')


HOLD = (70, 102) # seconds: the finale loops here once it has come to rest


def render_finale(pool, work, stems):
    a, b, h = finale(); t = np.arange(b.n) / SR; lo, hi = HOLD
    A, B, H = mixdown(a, pool, MIX_FINALE, S.chamber), mixdown(b, pool, MIX_FINALE, lambda pos, s: S.desert(s)), mixdown(h, pool, MIX_FINALE, lambda pos, s: S.desert(s))
    assert h.n == (hi - lo) * SR
    inside = 1 - S.smooth((t - 6.40) / .35); calm = S.smooth((t - 54) / 12) * (1 - S.smooth((t - hi - 3) / 2)); turn = (np.arange(b.n) - lo * SR) % h.n # the walls fall away; the loop comes up under the last chord
    parts = {}
    for s in MIX_FINALE:
        x = np.zeros((2, b.n))
        if s in A: x += A[s] * inside
        if s in B: x += B[s] * (t < hi)
        if s in H: x += H[s][:, turn] * calm
        parts[s] = x
    y = S.master(sum(parts.values()), glue=.12); path = os.path.join(work, 'finale.wav'); sun = slice(25 * SR, 34 * SR)
    for _ in range(3): # the loudness is that of the sunrise; the rest lies where it lies
        write(path, y[:, sun]); y = y * db(-16.5 - lufs(path)[0]); y = S.limit(y, -2.6)
    write(path, y[:, sun]); loud = lufs(path)[0]
    seam = 20 * np.log10(np.sqrt(np.mean((y[:, lo * SR:(lo + 3) * SR] - y[:, hi * SR:(hi + 3) * SR]) ** 2)) + 1e-12); y = y[:, :hi * SR + PAD]; y -= y.mean(1, keepdims=True)
    write(path, y); I, lra, tp = lufs(path); np.save(os.path.join(work, 'finale.npy'), y.astype(np.float32))
    if stems:
        for s, x in parts.items(): np.save(os.path.join(work, f'finale-{s}.npy'), x[:, :y.shape[1]].astype(np.float32))
    print(f'finale: {y.shape[1] / SR:.2f} s, {len(a.tasks + b.tasks + h.tasks)} sounds, 25-34 s at {loud} LUFS, whole {I}, LRA {lra}, true peak {tp} dBTP, loop mismatch {seam:.0f} dBFS')
    assert tp < -2 and abs(loud + 16.5) < .6 and seam < -65
    for path in (os.path.join(OUT, 'finale.m4a'), os.path.join(HERE, 'preview-finale.m4a')): write(path, y, ['-c:a', ENCODER, '-b:a', '128k', '-movflags', '+faststart', '-map_metadata', '-1'])
    print('  ', os.path.getsize(path) // 1000, 'kB')


if __name__ == '__main__':
    a = sys.argv[1:]; work = a[a.index('--work') + 1] if '--work' in a else os.path.join(tempfile.gettempdir(), 'ray-of-ra-music'); os.makedirs(work, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    with Pool(WORKERS) as pool:
        for f in (day, night, finale):
            if f.__name__ in a or not {'day', 'night', 'finale'} & set(a): render_finale(pool, work, '--stems' in a) if f is finale else render(f(), pool, work, '--stems' in a)
