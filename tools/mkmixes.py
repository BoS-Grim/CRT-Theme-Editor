#!/usr/bin/env python3
"""Shared helpers for mkmixes4.py (WAV reader, IMA ADPCM step tables, peak
limiter, loop resampler).

Run as a script it builds an EARLIER test format of MIXES.BIN that the
released game does not read; use mkmixes4.py for the shipped file. The old
description follows.


usage: mkmixes.py <dir of 16 kHz mono PCM effect WAVs> <out MIXES.BIN> [report.json]

Every effect but OVER is cut into pieces of three IMA ADPCM blocks of 1024
bytes (3 x 2041 = 6123 samples). The game mixes one piece every 5120 samples
(five 64 ms steps of the sound chip), so neighbouring pieces overlap by 1003
samples and crossfade there (raised-cosine, summing to one). A one-shot's
first piece has no fade-in and its last no fade-out; the pour loops (2-5) are
resampled to a whole number of pieces and cut round the loop, every piece
fading in and out. Peaks are limited first (look-ahead, no overshoot) so that
an effect never goes past LIMIT: the music peaks at -4.8 dBFS (0.575), so
music + effect stays below full scale and the firmware never clips the sum.

File: 64 header bytes, per effect (in the game's order) its first block
(uint16 LE), its number of pieces (uint8) and 0; then the pieces, 3072 bytes
each, block k of the file at 64 + k * 1024.
"""
import json
import struct
import sys
import wave

import numpy as np

NAMES = ['GLASS', 'OPEN', 'SLOW', 'STEADY', 'FAST', 'FROTH', 'TAIL', 'SETTLE',
         'KNOCK', 'SPILL', 'SERVE', 'CAPS', 'PERFECT', 'REJECT', 'SHIFT', 'OVER']
LOOPS = {2, 3, 4, 5}
BLK = 2041            # samples per 1024-byte IMA ADPCM block
P = 3 * BLK           # piece length, 6123
H = 5 * 1024          # hop: five DMA steps, 5120
O = P - H             # crossfade, 1003
LIMIT = 0.38 * 32768  # effect peak (decoded, with ADPCM error, under 0.425)

STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37,
        41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173,
        190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658,
        724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
        2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484,
        7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818,
        18500, 20350, 22385, 24623, 27086, 29794, 32767]
IDX = [-1, -1, -1, -1, 2, 4, 6, 8]


def read(path):
    w = wave.open(path)
    assert w.getframerate() == 16000 and w.getnchannels() == 1 and w.getsampwidth() == 2
    return np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float64)


def resample_loop(x, m):
    """Band-limited circular resampling of a seamless loop to m samples."""
    n = len(x)
    X = np.fft.rfft(x)
    Y = np.zeros(m // 2 + 1, complex)
    k = min(len(X), len(Y))
    Y[:k] = X[:k]
    return np.fft.irfft(Y, m) * (m / n)


def limiter(x, cyclic):
    """Gain <= LIMIT/|x| everywhere: 5 ms min-hold, 5 ms average, 40 ms release."""
    A = 80
    n = len(x)
    xx = np.concatenate([x[-3 * A:], x, x[:3 * A]]) if cyclic else np.concatenate(
        [np.zeros(3 * A), x, np.zeros(3 * A)])
    g = np.minimum(1.0, LIMIT / np.maximum(np.abs(xx), 1e-9))
    win = np.lib.stride_tricks.sliding_window_view(np.pad(g, A, constant_values=1.0), 2 * A + 1)
    gmin = win.min(axis=1)
    c = np.concatenate([[0], np.cumsum(np.pad(gmin, A, constant_values=1.0))])
    gs = (c[2 * A + 1:] - c[:-(2 * A + 1)]) / (2 * A + 1)
    gs = np.minimum(gs, gmin)  # the average never rises above the hold
    # Release: rise back towards 1 no faster than over 40 ms (never above gs).
    alpha = 1.0 / (0.04 * 16000)
    y = np.empty_like(gs)
    prev = 1.0
    for i in range(len(gs)):
        prev = min(gs[i], prev + (1.0 - prev) * alpha)
        y[i] = prev
    if cyclic:
        # Second pass so the release at the loop's start follows its end.
        prev = y[-1]
        for i in range(len(gs)):
            prev = min(gs[i], prev + (1.0 - prev) * alpha)
            y[i] = prev
    out = (xx * y)[3 * A:3 * A + n]
    return out, float(y.min())


def enc_blocks(x):
    """IMA ADPCM (WAV, mono) blocks of 2041 samples; returns bytes."""
    out = bytearray()
    idx = 0
    for b in range(0, len(x), BLK):
        s = [int(round(v)) for v in x[b:b + BLK]]
        s = [max(-32768, min(32767, v)) for v in s]
        if b == 0:
            d = max([abs(s[i + 1] - s[i]) for i in range(16)] + [1])
            idx = 0
            while idx < 88 and STEP[idx] < d // 2:
                idx += 1
        pred = s[0]
        blk = bytearray(struct.pack('<hBB', pred, idx, 0))
        nib = []
        for v in s[1:]:
            step = STEP[idx]
            diff = v - pred
            n = 0
            if diff < 0:
                n = 8
                diff = -diff
            delta = step >> 3
            if diff >= step:
                n |= 4
                diff -= step
                delta += step
            if diff >= step >> 1:
                n |= 2
                diff -= step >> 1
                delta += step >> 1
            if diff >= step >> 2:
                n |= 1
                delta += step >> 2
            pred = pred - delta if n & 8 else pred + delta
            pred = max(-32768, min(32767, pred))
            idx = max(0, min(88, idx + IDX[n & 7]))
            nib.append(n)
        for i in range(0, len(nib), 2):
            blk.append(nib[i] | (nib[i + 1] << 4))
        assert len(blk) == 1024, len(blk)
        out += blk
    return bytes(out)


def dec_blocks(data):
    out = []
    for b in range(0, len(data), 1024):
        blk = data[b:b + 1024]
        pred, idx = struct.unpack('<hB', blk[:3])
        out.append(pred)
        for byte in blk[4:]:
            for n in (byte & 15, byte >> 4):
                step = STEP[idx]
                delta = step >> 3
                if n & 4:
                    delta += step
                if n & 2:
                    delta += step >> 1
                if n & 1:
                    delta += step >> 2
                pred = pred - delta if n & 8 else pred + delta
                pred = max(-32768, min(32767, pred))
                idx = max(0, min(88, idx + IDX[n & 7]))
                out.append(pred)
    return np.array(out, np.float64)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    rep_path = sys.argv[3] if len(sys.argv) > 3 else None
    i = np.arange(O)
    fin = np.sin(np.pi / 2 * (i + 0.5) / O) ** 2
    fout = 1.0 - fin
    head = bytearray()
    body = bytearray()
    report = {}
    for e, name in enumerate(NAMES):
        if name == 'OVER':
            head += struct.pack('<HBB', 0, 0, 0)
            continue
        x = read(f'{src}/{name}.wav')
        loop = e in LOOPS
        if loop:
            nP = max(1, int(round(len(x) / H)))
            x = resample_loop(x, nP * H)
        x, gmin = limiter(x, loop)
        pieces = []
        if loop:
            for j in range(nP):
                p = x[(j * H + np.arange(P)) % len(x)].copy()
                p[:O] *= fin
                p[H:] *= fout
                pieces.append(p)
        else:
            nP = 1 if len(x) <= P else 1 + -(-(len(x) - P) // H)
            xx = np.concatenate([x, np.zeros(nP * H + P)])
            for j in range(nP):
                p = xx[j * H:j * H + P].copy()
                if j:
                    p[:O] *= fin
                if j < nP - 1:
                    p[H:] *= fout
                pieces.append(p)
        first = len(body) // 1024
        dec_peak = 0.0
        snr = []
        for p in pieces:
            b = enc_blocks(p)
            d = dec_blocks(b)
            dec_peak = max(dec_peak, float(np.abs(d).max()))
            err = d - p
            if np.any(p):
                snr.append(10 * np.log10(np.sum(p * p) / max(np.sum(err * err), 1)))
            body += b
        head += struct.pack('<HBB', first, len(pieces), 0)
        report[name] = {
            'pieces': len(pieces), 'first': first, 'loop': loop,
            'limited_db': round(20 * np.log10(gmin), 2),
            'peak': round(float(np.abs(x).max()) / 32768, 4),
            'decoded_peak': round(dec_peak / 32768, 4),
            'snr_db_min': round(min(snr), 1) if snr else None,
        }
    assert len(head) == 64
    open(dst, 'wb').write(bytes(head) + bytes(body))
    report['_bytes'] = 64 + len(body)
    if rep_path:
        json.dump(report, open(rep_path, 'w'), indent=1)
    print(json.dumps(report))


if __name__ == '__main__':
    main()
