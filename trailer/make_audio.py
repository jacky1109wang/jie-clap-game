"""Generate a 60 s trailer soundtrack, no VO."""
from __future__ import annotations

import math
import wave
from pathlib import Path

import numpy as np

SR = 44100
DUR = 60.0
N = int(SR * DUR)
rng = np.random.default_rng(803803)
t = np.arange(N) / SR


def env(start: float, length: float, attack: float = 0.01, release: float = 0.2) -> np.ndarray:
    x = np.clip((t - start) / max(length, 1e-6), 0, 1)
    a = np.clip((t - start) / max(attack, 1e-6), 0, 1)
    r = np.clip((start + length - t) / max(release, 1e-6), 0, 1)
    return x * a * r


def lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    a = math.exp(-2 * math.pi * cutoff / SR)
    y = np.empty_like(x)
    prev = 0.0
    for i, v in enumerate(x):
        prev = a * prev + (1 - a) * v
        y[i] = prev
    return y


def highpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    return x - lowpass(x, cutoff)


def add(buf: np.ndarray, sig: np.ndarray, start: float, gain: float = 1.0, pan: float = 0.0):
    i = int(start * SR)
    if i >= len(t):
        return
    n = min(len(sig), len(t) - i)
    if n <= 0:
        return
    left = math.sqrt(max(0.0, 0.5 * (1 - pan)))
    right = math.sqrt(max(0.0, 0.5 * (1 + pan)))
    buf[i:i + n, 0] += sig[:n] * gain * left
    buf[i:i + n, 1] += sig[:n] * gain * right


def clap(start: float, gain: float = 0.7, pan: float = 0.0):
    length = 0.28
    n = int(length * SR)
    x = rng.normal(0, 1, n)
    # short crack + body
    crack = x * np.exp(-np.linspace(0, 18, n))
    body = lowpass(x, 900) * np.exp(-np.linspace(0, 9, n)) * 0.55
    sig = highpass(crack, 1800) * 0.8 + body
    sig[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
    add(buf, sig, start, gain, pan)


def thump(start: float, gain: float = 0.6, freq: float = 55.0, pan: float = 0.0):
    length = 0.5
    n = int(length * SR)
    tt = np.arange(n) / SR
    sig = np.sin(2 * math.pi * freq * tt) * np.exp(-tt * 8.5)
    sig += np.sin(2 * math.pi * freq * 0.5 * tt) * np.exp(-tt * 5.5) * 0.45
    add(buf, sig, start, gain, pan)


def tone(start: float, length: float, freq: float, gain: float = 0.2, pan: float = 0.0, attack=0.02, release=0.3):
    n = int(length * SR)
    tt = np.arange(n) / SR
    sig = np.sin(2 * math.pi * freq * tt)
    sig += np.sin(2 * math.pi * freq * 2 * tt) * 0.18
    e = np.minimum(1, tt / attack) * np.minimum(1, (length - tt) / release)
    add(buf, sig * e, start, gain, pan)


def noise_sweep(start: float, length: float, gain: float = 0.15, pan: float = 0.0):
    n = int(length * SR)
    x = rng.normal(0, 1, n)
    x = lowpass(x, 4500)
    tt = np.arange(n) / SR
    e = (tt / length) ** 1.6 * np.minimum(1, (length - tt) / 0.1)
    add(buf, x * e, start, gain, pan)


buf = np.zeros((N, 2), dtype=np.float64)

# 0-15: room tone, sub, claps
room = lowpass(rng.normal(0, 1, N), 180) * 0.03
buf[:, 0] += room
buf[:, 1] += lowpass(rng.normal(0, 1, N), 180) * 0.03
add(buf, np.sin(2 * math.pi * 42 * t) * 0.025, 0, 1.0)
clap(5.2, 0.85, -0.08)
clap(5.44, 0.75, 0.08)
thump(5.24, 0.42, 48)
thump(5.48, 0.36, 48)
noise_sweep(10.6, 2.4, 0.025)

# 11-24: heartbeat and rain
for k in range(12):
    thump(11.5 + k * 1.05, 0.11, 52, -0.05)
rain = highpass(rng.normal(0, 1, N), 1200) * 0.018
rain_env = np.clip((t - 15.5) / 0.8, 0, 1) * np.clip((24.0 - t) / 2.0, 0, 1)
buf[:, 0] += rain * rain_env
buf[:, 1] += highpass(rng.normal(0, 1, N), 1400) * 0.014 * rain_env

# 16-24: low string-ish pad
for f, g, p in [(55, 0.035, -0.2), (82.5, 0.022, 0.2), (110, 0.013, 0.0)]:
    tone(15.5, 8.5, f, g, p, 0.8, 1.0)

# 24-40: pulse / montage
for k, start in enumerate(np.arange(24.0, 39.7, 0.6)):
    thump(start, 0.11, 58, 0.0)
    if k % 4 == 0:
        tone(start, 0.5, 110, 0.018, -0.1, 0.01, 0.25)
for start in [24.0, 28.0, 32.0, 36.0]:
    noise_sweep(start, 0.35, 0.035, 0.3)

# attack / skill hits
for start, g, p in [
    (24.7, 0.12, -0.2), (25.9, 0.12, 0.0), (27.1, 0.12, 0.2),
    (28.3, 0.2, -0.2), (29.5, 0.22, 0.1), (30.7, 0.14, 0.0),
]:
    thump(start, g, 70, p)
    noise_sweep(start, 0.25, 0.04, p)

# 32-40: rising tension
noise_sweep(35.5, 4.4, 0.09, 0.0)
for start in np.arange(36.0, 40.0, 0.5):
    thump(start, 0.1, 62, 0.0)

# 40: boss impact + phase accents
thump(39.9, 0.7, 42)
noise_sweep(39.9, 1.0, 0.12)
for start, g in [(41.3, 0.25), (43.2, 0.28), (45.2, 0.34), (47.0, 0.2)]:
    thump(start, g, 46)
    noise_sweep(start, 0.5, 0.05, 0.2)
# low boss drone
tone(39.9, 8.4, 43, 0.045, -0.1, 0.4, 0.8)
tone(39.9, 8.4, 64.5, 0.025, 0.15, 0.4, 0.8)

# 48-55: sparse ending
tone(48.3, 5.0, 220, 0.035, 0.0, 0.3, 1.4)
tone(48.3, 5.0, 330, 0.02, 0.0, 0.3, 1.4)
thump(49.2, 0.2, 55)
# hidden ending hint
tone(52.3, 0.5, 660, 0.025, 0.1, 0.02, 0.4)
clap(52.6, 0.22, 0.2)

# 55-60: final clap + title tail
clap(55.25, 0.9, 0.0)
thump(55.28, 0.32, 42)
tone(55.3, 3.8, 55, 0.035, 0.0, 0.05, 2.5)
tone(55.3, 3.8, 82.5, 0.018, 0.0, 0.05, 2.5)
noise_sweep(57.2, 2.3, 0.02, 0.0)

# gentle overall fade at very end
fade = np.clip((DUR - t) / 1.2, 0, 1)[:, None]
buf *= fade

# soft clip + normalize
buf = np.tanh(buf * 1.4)
peak = float(np.max(np.abs(buf))) or 1.0
buf = buf / peak * 0.92
out = (buf * 32767).astype(np.int16)

path = Path(__file__).with_name("trailer_audio.wav")
with wave.open(str(path), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(out.tobytes())
print(path, f"{DUR:.1f}s", f"{path.stat().st_size / 1e6:.1f} MB")

# 去掉 7.0–7.8 秒的空白段，使成片缩短 0.8 秒
cut_a, cut_b = int(7.0 * SR), int(7.8 * SR)
short = np.concatenate([out[:cut_a], out[cut_b:]])
short_path = Path(__file__).with_name("trailer_audio_short.wav")
with wave.open(str(short_path), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(short.tobytes())
print(short_path, f"{len(short) / SR:.1f}s", f"{short_path.stat().st_size / 1e6:.1f} MB")
