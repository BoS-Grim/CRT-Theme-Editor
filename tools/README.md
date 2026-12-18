# Tools

`mkchk3.py` builds the hum in pieces for `SOUNDS OVER HUM: ALL SOUNDS`
(`CHK11.bin` to `CHK35.bin`) from the loudest hum loop of each pitch:

```
python3 mkchk3.py <folder with HUM15.wav, HUM25.wav, HUM35.wav> <out folder>
```

It needs Python 3, NumPy and ffmpeg (to read the IMA ADPCM loops). Each loop
is cut into pieces about a quarter of a second apart that crossfade into each
other, turned down 6 dB with its peaks limited, and stored at the five
volumes (6 dB apart). The format is described at the top of `mkchk3.py`; the
piece counts and spacing it prints must match `CHK_N` and `CHK_H` in
`source/storage/APP.ts`. `mkmixes.py` and `mkmixes4.py` hold the shared
helpers (the WAV reader, the IMA ADPCM encoder and the limiter); they come
from Nuka Pour, where the same scheme mixes its sound effects over its music.

The `HUM` and `OPEN` files were cut by hand from the recording: whole cycles
of the steady hum for each loop, and its start-up and click for each opening,
as 16 kHz mono IMA ADPCM.
