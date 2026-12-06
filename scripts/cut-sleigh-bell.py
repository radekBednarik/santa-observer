#!/usr/bin/env python3
"""Cut one sleigh-bell shake from the Wikimedia Commons recording (specs/008 research R1).

Source: https://commons.wikimedia.org/wiki/File:Sleigh_bells.wav (CC0 1.0, The Midnite Wolf).
Input is the original 24-bit mono 44.1 kHz WAV. Output is a 16-bit mono 44.1 kHz WAV of one
0.8 s shake: 5 ms fade-in, 0.45 s linear fade-out, peak normalised to 0.89.

Usage: python3 -I scripts/cut-sleigh-bell.py <Sleigh_bells.wav> apps/web/src/audio/assets/sleigh-bell.wav
Python standard library only.
"""
import struct
import sys
import wave

START_S = 6.545
LENGTH_S = 0.8
FADE_IN_S = 0.005
FADE_OUT_S = 0.45
PEAK = 0.89


def read_mono(path):
    with wave.open(path) as w:
        if w.getnchannels() != 1:
            raise SystemExit('expected a mono recording')
        width = w.getsampwidth()
        rate = w.getframerate()
        raw = w.readframes(w.getnframes())
    scale = float(1 << (8 * width - 1))
    samples = [
        int.from_bytes(raw[i : i + width], 'little', signed=width > 1) / scale
        for i in range(0, len(raw), width)
    ]
    return samples, rate


def main(source, target):
    samples, rate = read_mono(source)
    start = round(START_S * rate)
    cut = samples[start : start + round(LENGTH_S * rate)]
    fade_in = round(FADE_IN_S * rate)
    fade_out = round(FADE_OUT_S * rate)
    n = len(cut)
    for i in range(n):
        g = 1.0
        if i < fade_in:
            g = i / fade_in
        if i >= n - fade_out:
            g = min(g, (n - 1 - i) / fade_out)
        cut[i] *= g
    peak = max(abs(x) for x in cut)
    k = PEAK / peak
    frames = b''.join(struct.pack('<h', max(-32768, min(32767, round(x * k * 32767)))) for x in cut)
    with wave.open(target, 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(frames)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
