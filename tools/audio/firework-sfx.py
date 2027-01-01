"""Synthesises the fireworks' three far-off bursts and encodes them.  python tools/audio/firework-sfx.py public/audio/sfx"""
import subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np

RATE, SECONDS = 44100, 2.6
t = np.arange(int(RATE * SECONDS)) / RATE


def low(signal, hertz):
    """A one-pole low-pass, twice."""
    k, out = 1 - np.exp(-2 * np.pi * hertz / RATE), signal
    for _ in range(2):
        held, passed = 0.0, np.empty_like(out)
        for i, v in enumerate(out):
            held += (v - held) * k
            passed[i] = held
        out = passed
    return out


def burst(seed, pitch, crackle):
    noise = np.random.default_rng(seed)
    thump = np.sin(2 * np.pi * (pitch * t + 34 * (1 - np.exp(-t * 16)) / 16)) * np.exp(-t * 5.5)
    air = low(noise.normal(size=t.size), 420) * np.exp(-t * 4) * 5
    # The sound comes back off the sea wall and the cliffs.
    dry, echo = thump + air, np.zeros_like(t)
    for delay, share in [(0.19, .3), (0.37, .2), (0.62, .13)]:
        n = int(delay * RATE)
        echo[n:] += dry[:-n] * share
    out = dry + low(echo, 500)
    if crackle:
        for at in noise.uniform(.45, 1.9, 70):
            n, m = int(at * RATE), int(.012 * RATE)
            out[n:n + m] += low(noise.normal(size=m), 5200) * np.exp(-np.arange(m) / m * 6) * noise.uniform(.1, .4) * (2.1 - at)
    out *= np.minimum(1, t * 250) * np.clip((SECONDS - t) / .5, 0, 1)
    return out / np.abs(out).max() * 10 ** (-3 / 20)


out = Path(sys.argv[1])
for i, spec in enumerate([(1, 52, False), (2, 61, True), (3, 46, True)], 1):
    with tempfile.TemporaryDirectory() as folder:
        raw = Path(folder) / 'raw.wav'
        with wave.open(str(raw), 'wb') as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE); f.writeframes((burst(*spec) * 32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '4', str(out / f'firework-0{i}.ogg')], check=True)
