# Tests

A simulator test for the built app and hum routine. It needs only Node.js.

```
node test/crt_test.cjs        # 392 checks, about a second
node test/crt_mutants.cjs     # checks the test itself, about half a minute
```

- `crt_sim.cjs` is a model of the Pip-Boy 3000 Mk V (firmware 2.04): the
  menu, the colour tables, files, timers, the radio, and the sound queue
  (13,568 samples, emptied 1,024 at a time) with the registers the hum reads.
  Its header says where each rule comes from.
- `crt_test.cjs` runs `sdcard/USER/CRTLINE/APP.js` and `sdcard/USER/CRTLINE/HUM.js`
  unchanged on that model, with the sound files in `optional-sounds/`, and
  checks the menu, the colour tables, saving and undo, the line over the
  bars, and the hum (start, clicks, other sounds, the pieces mixed under
  music, the radio button, memory, the error catches). To test another
  build: `node test/crt_test.cjs <folder with crtline.js, CRTLINE/APP.js and CRTLINE/HUM.js>`.
  The launcher `crtline.js` is only read, not run: it loads the app with
  evals that Node scopes differently from the Pip-Boy.
- `crt_mutants.cjs` breaks the two built files in 63 deliberate ways, one at
  a time, and expects `crt_test.cjs` to fail each time. Run it after changing
  the test or the model. Its patterns are from the 1.7.1 build: after a
  rebuild some will read "PATTERN NOT FOUND" and need bringing up to date.

One set of colour tables in the test was read from a real Pip-Boy (the
palette the app stored there); the sweep and piece counts are compared with
the figures in the main README's "Tested" section. Everything else is what
the code is meant to do. A simulator cannot show how the line looks or how
the hum sounds: that still needs the device.

The test found one fault in 1.7.0 (a removed hum routine could be started
again through another app's wrapper); 1.7.1 fixes it and the test checks for
it.
