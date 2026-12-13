"""Trovami (founder, 13/12/2026): the long sound of the iPhone notification.

A heartbeat we synthesise ourselves (no licence): «lub-dub» at 72 beats a
minute for 28 s, growing a little louder in the first seconds. iOS plays a
notification sound of up to 30 s and vibrates with it while the ringer is on.

Writes ios/App/App/trovami.caf (Core Audio Format, mono µ-law 16 kHz, small)
and, with --wav <path>, a 16-bit WAV of the same sound to listen to.
Only the Python standard library; the output is the same on every run.

    python scripts/make-trovami-sound.py [--wav preview.wav]
"""
import math
import os
import random
import struct
import sys

RATE = 16000
SECONDS = 28.0
BPM = 72
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAF = os.path.join(ROOT, 'ios', 'App', 'App', 'trovami.caf')


def beat(t, f0, length, gain):
    """One thump: a falling low tone with its harmonics (phones have no deep bass) and a soft click."""
    if t < 0 or t > length:
        return 0.0
    env = math.exp(-t * 7.0 / length) * min(1.0, t / 0.004)
    f = f0 * (1.0 + 0.6 * math.exp(-t * 40.0))
    phase = 2 * math.pi * f * t
    tone = math.sin(phase) + 0.7 * math.sin(2 * phase) + 0.45 * math.sin(3 * phase) + 0.25 * math.sin(4 * phase)
    return gain * env * tone


def samples():
    rng = random.Random(1312)
    period = 60.0 / BPM
    n = int(RATE * SECONDS)
    out = []
    click_noise = [rng.uniform(-1, 1) for _ in range(int(RATE * 0.012))]
    for i in range(n):
        t = i / RATE
        k = int(t // period)
        u = t - k * period
        v = beat(u, 72.0, 0.16, 1.0) + beat(u - 0.26, 92.0, 0.12, 0.7)
        if u < len(click_noise) / RATE:
            v += 0.18 * click_noise[int(u * RATE)] * (1 - u / (len(click_noise) / RATE))
        # The first beats grow, the last second fades: it never starts or stops with a jump.
        swell = 0.55 + 0.45 * min(1.0, t / 3.0)
        fade = min(1.0, (SECONDS - t) / 1.0)
        out.append(v * swell * fade)
    peak = max(abs(x) for x in out) or 1.0
    return [x / peak * 0.89 for x in out]


def ulaw(x):
    """G.711 µ-law of a sample in [-1, 1]."""
    BIAS, CLIP = 0x84, 32635
    s = int(max(-1.0, min(1.0, x)) * 32767)
    sign = 0x80 if s < 0 else 0
    if s < 0:
        s = -s
    s = min(s, CLIP) + BIAS
    exponent = 7
    mask = 0x4000
    while exponent > 0 and not (s & mask):
        exponent -= 1
        mask >>= 1
    mantissa = (s >> (exponent + 3)) & 0x0F
    return ~(sign | (exponent << 4) | mantissa) & 0xFF


def write_caf(path, data):
    body = bytes(ulaw(x) for x in data)
    desc = struct.pack('>dIIIIII', float(RATE), int.from_bytes(b'ulaw', 'big'), 0, 1, 1, 1, 8)
    with open(path, 'wb') as f:
        f.write(b'caff' + struct.pack('>HH', 1, 0))
        f.write(b'desc' + struct.pack('>q', len(desc)) + desc)
        f.write(b'data' + struct.pack('>q', 4 + len(body)) + struct.pack('>I', 0) + body)


def write_wav(path, data):
    body = b''.join(struct.pack('<h', int(x * 32767)) for x in data)
    with open(path, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + len(body)) + b'WAVE')
        f.write(b'fmt ' + struct.pack('<IHHIIHH', 16, 1, 1, RATE, RATE * 2, 2, 16))
        f.write(b'data' + struct.pack('<I', len(body)) + body)


if __name__ == '__main__':
    sound = samples()
    write_caf(CAF, sound)
    if '--wav' in sys.argv:
        write_wav(sys.argv[sys.argv.index('--wav') + 1], sound)
    print(f'{CAF}: {os.path.getsize(CAF)} bytes, {SECONDS:.0f} s')
