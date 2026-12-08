# Makes Rewind's UI sounds (public/sfx/*.m4a) from scratch: soft bell and wood tones with quick attacks, smooth decays and
# a short room tail, so every sound belongs to one family. Plain Python (no packages); macOS afconvert writes the AAC.
#   python3 scripts/make-sfx.py
import math, os, struct, subprocess, tempfile, wave

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "sfx")


def silence(sec): return [0.0] * int(SR * sec)


def mix(dst, src, at=0.0, gain=1.0):
    o = int(at * SR)
    if len(dst) < o + len(src): dst.extend([0.0] * (o + len(src) - len(dst)))
    for i, v in enumerate(src): dst[o + i] += v * gain
    return dst


def tone(f, dur, partials=((1, 1.0),), attack=0.004, decay=0.25, glide=0.0):
    """A struck tone: sine partials (ratio, level), each upper partial dying faster, an optional small pitch glide."""
    n = int(SR * dur); out = []
    for i in range(n):
        t = i / SR
        env = (t / attack if t < attack else 1.0) * math.exp(-(t - attack) / decay if t > attack else 0)
        ff = f * (1 + glide * min(t / 0.06, 1.0))
        s = 0.0
        for r, lvl in partials:
            s += lvl * math.exp(-t * (r - 1) * 9) * math.sin(2 * math.pi * ff * r * t)
        out.append(s * env)
    return out


def room(x, wet=0.12, tail=0.35):
    """A small, dark room: a few spaced echoes, low-passed, so the sounds feel soft rather than dry."""
    out = x + [0.0] * int(SR * tail)
    for d, g in ((0.023, 0.5), (0.037, 0.4), (0.051, 0.33), (0.079, 0.25), (0.113, 0.18), (0.157, 0.12)):
        o = int(d * SR); lp = 0.0
        for i, v in enumerate(x):
            lp += 0.25 * (v - lp)
            out[i + o] += lp * g * wet
    return out


def finish(x, peak=0.7, fade=0.03):
    m = max(abs(v) for v in x) or 1
    x = [v / m * peak for v in x]
    f = int(fade * SR)
    for i in range(f): x[-1 - i] *= i / f
    # trim trailing near-silence
    while len(x) > SR // 20 and abs(x[-1]) < 1e-4: x.pop()
    return x


def write(name, x):
    os.makedirs(OUT, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp: path = tmp.name
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v)) * 32767)) for v in x))
    subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "64000", "-c", "1", path, os.path.join(OUT, f"{name}.m4a")], check=True)
    os.remove(path)
    print(name, f"{len(x) / SR:.2f}s")


BELL = ((1, 1.0), (2.0, 0.22), (3.0, 0.08), (4.2, 0.03))   # a soft glass bell
WOOD = ((1, 1.0), (3.93, 0.18), (9.2, 0.03))               # marimba-like: warm, short
NOTE = {"D5": 587.33, "E5": 659.25, "G5": 783.99, "A5": 880.0, "C6": 1046.5, "D6": 1174.66, "E6": 1318.5, "G6": 1567.98, "C7": 2093.0, "A4": 440.0, "F#4": 369.99, "D4": 293.66}

# ok: a warm major third, bell
s = []; mix(s, tone(NOTE["C6"], 0.5, BELL, decay=0.16)); mix(s, tone(NOTE["E6"], 0.7, BELL, decay=0.24), 0.085)
write("ok", finish(room(s), 0.6))
# wrong: two low, muted notes falling, never a buzzer
s = []; mix(s, tone(NOTE["A4"], 0.3, WOOD, decay=0.07)); mix(s, tone(NOTE["F#4"], 0.4, WOOD, decay=0.1), 0.11)
write("wrong", finish(room(s, 0.1), 0.6))
# reply: Revi's answer is ready, a clear two-note glass ding
s = []; mix(s, tone(NOTE["D6"], 0.5, BELL, decay=0.14), 0, 0.7); mix(s, tone(NOTE["G6"], 0.9, BELL, decay=0.32), 0.1)
write("reply", finish(room(s, 0.16, 0.45), 0.55))
# plus: a bright four-note arpeggio with a shimmer tail, for joining Rewind Plus
s = []
for i, k in enumerate(("C6", "E6", "G6", "C7")): mix(s, tone(NOTE[k], 1.1, BELL, decay=0.18 + i * 0.08), i * 0.075, 0.8 + i * 0.05)
mix(s, tone(NOTE["C7"] * 2, 0.9, ((1, 1.0),), attack=0.08, decay=0.3), 0.25, 0.08)
write("plus", finish(room(s, 0.18, 0.6), 0.6))
# mic: on rises, off falls; soft sine bells
s = []; mix(s, tone(NOTE["D5"], 0.25, ((1, 1), (2, 0.1)), decay=0.07)); mix(s, tone(NOTE["A5"], 0.3, ((1, 1), (2, 0.1)), decay=0.09), 0.07)
write("micOn", finish(room(s, 0.08), 0.5))
s = []; mix(s, tone(NOTE["A5"], 0.25, ((1, 1), (2, 0.1)), decay=0.07)); mix(s, tone(NOTE["D5"], 0.3, ((1, 1), (2, 0.1)), decay=0.09), 0.07)
write("micOff", finish(room(s, 0.08), 0.5))
