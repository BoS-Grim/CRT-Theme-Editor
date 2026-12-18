#!/usr/bin/env python3
"""Build MIXES.BIN (format 4) for Nuka Pour's SOUND: MUSIC + EFFECTS (1.7.0).

usage: mkmixes4.py <dir of 16 kHz mono PCM effect WAVs> <out MIXES.BIN> [report.json]

Each effect (not OVER) is cut into pieces of PL = 4608 samples, one every
H = 4096, so neighbours overlap by O = 512 and crossfade there (raised
cosine, summing to one). A one-shot's first piece has no fade-in and its
last no fade-out; the pour loops (2-5) are resampled (circularly) to a whole
number of pieces and every piece fades in and out. Peaks are limited first
(look-ahead, no overshoot) so music (peaking at 0.575) plus an effect stays
below full scale.

Pieces are IMA ADPCM with blocks of BA = 20 bytes (S = 33 samples), which the
firmware decodes natively. Each piece is stored as K = 91 silent blocks and
then its NB = 140 blocks (4620 samples), so the game can read, in one go,
exactly as many silent blocks as it needs in front (to within 16 samples)
to make the piece start where it belongs. Pieces are STRIDE = 4620 bytes.

Header: 64 bytes, per effect in the game's order its first piece and its
number of pieces (two uint16 LE). Piece p is at 64 + p * STRIDE.
"""
import json
import struct
import sys

import numpy as np

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import mkmixes as M  # noqa: E402  (reader, limiter, loop resampler, step tables)

LIMIT = 0.34
BA, S = 20, 33
H, O = 4096, 512
PL = H + O
NB = -(-PL // S)          # 140
K = 91                    # silent blocks in front (3003 samples)
STRIDE = (K + NB) * BA    # 4620


def enc(x):
    """IMA ADPCM, mono, blocks of BA bytes (S samples)."""
    out = bytearray()
    idx = 0
    for b in range(0, len(x), S):
        s = [max(-32768, min(32767, int(round(v)))) for v in x[b:b + S]]
        s += [0] * (S - len(s))
        if b == 0:
            d = max([abs(s[i + 1] - s[i]) for i in range(S - 1)] + [1])
            idx = 0
            while idx < 88 and M.STEP[idx] < d // 2:
                idx += 1
        pred = s[0]
        blk = bytearray(struct.pack('<hBB', pred, idx, 0))
        nib = []
        for v in s[1:]:
            step = M.STEP[idx]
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
            idx = max(0, min(88, idx + M.IDX[n & 7]))
            nib.append(n)
        for i in range(0, len(nib), 2):
            blk.append(nib[i] | (nib[i + 1] << 4))
        assert len(blk) == BA
        out += blk
    return bytes(out)


def dec(data):
    out = []
    for b in range(0, len(data), BA):
        blk = data[b:b + BA]
        pred, idx = struct.unpack('<hB', blk[:3])
        out.append(pred)
        for byte in blk[4:]:
            for n in (byte & 15, byte >> 4):
                step = M.STEP[idx]
                delta = step >> 3
                if n & 4:
                    delta += step
                if n & 2:
                    delta += step >> 1
                if n & 1:
                    delta += step >> 2
                pred = pred - delta if n & 8 else pred + delta
                pred = max(-32768, min(32767, pred))
                idx = max(0, min(88, idx + M.IDX[n & 7]))
                out.append(pred)
    return np.array(out, np.float64)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    rep = sys.argv[3] if len(sys.argv) > 3 else None
    M.LIMIT = LIMIT * 32768
    i = np.arange(O)
    fin = np.sin(np.pi / 2 * (i + 0.5) / O) ** 2
    fout = 1.0 - fin
    silent = bytes(K * BA)
    head = bytearray()
    body = bytearray()
    report = {}
    npieces = 0
    for e, name in enumerate(M.NAMES):
        if name == 'OVER':
            head += struct.pack('<HH', npieces, 0)
            continue
        x = M.read(f'{src}/{name}.wav')
        loop = e in M.LOOPS
        if loop:
            n = max(1, int(round(len(x) / H)))
            x = M.resample_loop(x, n * H)
        x, gmin = M.limiter(x, loop)
        pieces = []
        if loop:
            for j in range(n):
                p = x[(j * H + np.arange(PL)) % len(x)].copy()
                p[:O] *= fin
                p[H:] *= fout
                pieces.append(p)
        else:
            n = max(1, -(-(len(x) - O) // H))
            xx = np.concatenate([x, np.zeros(n * H + PL)])
            for j in range(n):
                p = xx[j * H:j * H + PL].copy()
                if j:
                    p[:O] *= fin
                if j < n - 1:
                    p[H:] *= fout
                pieces.append(p)
        head += struct.pack('<HH', npieces, len(pieces))
        peak = 0.0
        err = 0.0
        sig = 0.0
        for p in pieces:
            b = enc(np.concatenate([p, np.zeros(NB * S - PL)]))
            d = dec(b)[:PL]
            peak = max(peak, float(np.abs(d).max()))
            err += float(np.sum((d - p) ** 2))
            sig += float(np.sum(p * p))
            body += silent + b
        npieces += len(pieces)
        report[name] = {'pieces': len(pieces), 'loop': loop,
                        'limited_db': round(20 * np.log10(gmin), 2),
                        'decoded_peak': round(peak / 32768, 4),
                        'snr_db': round(10 * np.log10(sig / max(err, 1)), 1)}
    assert len(head) == 64
    assert len(body) == npieces * STRIDE
    open(dst, 'wb').write(bytes(head) + bytes(body))
    report['_bytes'] = 64 + len(body)
    report['_pieces'] = npieces
    if rep:
        json.dump(report, open(rep, 'w'), indent=1)
    print(json.dumps(report))


if __name__ == '__main__':
    main()
