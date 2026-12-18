#!/usr/bin/env python3
"""Build the CRT Theme Editor's hum pieces for SOUNDS OVER HUM: ALL SOUNDS (1.4.0,
format 3: CHK<pitch><volume>.bin).

usage: mkchk2.py <dir with HUM15.wav, HUM25.wav, HUM35.wav (the loudest loops)> <out dir>

Under another 16 kHz sound the hum routine mixes the hum in from memory, one
piece at a time, each placed to within 16 samples of where it belongs (the
same scheme as Nuka Pour's MIXES.BIN). Each pitch's loop (L samples, seamless)
is cut into n pieces, one every H = L / n samples (H at most 4100), each
running on for O = 512 samples into the next and crossfading with it (raised
cosine, summing to one), so whatever the order of play the hum is continuous.

Under another sound the hum is ducked 6 dB (DUCK) and its peaks limited to
LIMIT, so hum plus a loud sound clips as little as possible. Volumes are the
loudest loop 6 dB apart, as the HUM files.

Pieces are IMA ADPCM, blocks of BA = 20 bytes (S = 33 samples), NB = 140 blocks
each, STRIDE = 2800 bytes, piece j at j * STRIDE. The 91 silent blocks the hum
routine puts in front (to place a piece to within 16 samples) live in its own
buffer, not in the file (format 2 stored them in front of every piece). No
header: the app passes n and H.
"""
import json
import math
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mkmixes as M  # noqa: E402
import mkmixes4 as M4  # noqa: E402

DUCK = 0.5
LIMIT = 0.2
O = 512
K, NB, S = M4.K, M4.NB, M4.S
STRIDE = NB * M4.BA
HMAX = 4100


def decode(path):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-'],
                       capture_output=True, check=True).stdout
    return np.frombuffer(r, '<i2').astype(np.float64)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    i = np.arange(O)
    fin = np.sin(np.pi / 2 * (i + 0.5) / O) ** 2
    fout = 1.0 - fin
    M.LIMIT = LIMIT * 32768
    report = {}
    for p in (1, 2, 3):
        x5 = decode(f'{src}/HUM{p}5.wav')
        L = len(x5)
        n = math.ceil(L / HMAX)
        H = L / n
        starts = [int(round(j * H)) for j in range(n + 1)]
        report[f'pitch{p}'] = {'L': L, 'n': n, 'H': round(H, 4)}
        for v in range(1, 6):
            x = x5 * (0.5 ** (5 - v)) * DUCK
            x, gmin = M.limiter(x, True)
            body = bytearray()
            peak = 0.0
            for j in range(n):
                ln = starts[j + 1] - starts[j] + O
                assert ln <= NB * S
                seg = x[(starts[j] + np.arange(ln)) % L].copy()
                seg[:O] *= fin
                seg[-O:] *= fout
                b = M4.enc(np.concatenate([seg, np.zeros(NB * S - ln)]))
                peak = max(peak, float(np.abs(M4.dec(b)).max()))
                body += b
            assert len(body) == n * STRIDE
            open(f'{dst}/CHK{p}{v}.bin', 'wb').write(bytes(body))
            report[f'CHK{p}{v}'] = {'bytes': len(body), 'limited_db': round(20 * np.log10(gmin), 2),
                                    'peak': round(peak / 32768, 4)}
    json.dump(report, open(f'{dst}/report.json', 'w'), indent=1)
    print(json.dumps(report))


if __name__ == '__main__':
    main()
