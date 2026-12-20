// CRT Theme Editor: the routine behind CRT HUM (USER/CRTLINE/HUM.js).
//
// Like the bars it must outlive the app, so the app starts it from a string
// timer (eval of this file): it runs in the global scope and keeps nothing of
// the app. It reads its choice from Pip.humCfg, and does nothing if
// Pip.humWant is not set or a routine is already running. Until 1.4.0 v15 the
// app held this code itself and started it as text made from it (toString):
// the app, its copy and the text were all in memory at once, and opening the
// app from INV > APPS with about 3,900 blocks free ran out of memory.
//
// How the Pip-Boy plays sound (firmware 2.04): one file streams from the
// card into a queue of about a second; Pip.audioStartVar adds sound from
// memory, and with overlap:true mixes it into the queue at the point now
// playing. A file started while sound is queued waits behind it, and plays
// at the rate the queue was started with, so after anything else the hum
// restarts the audio (start, stop, start) to begin at its own 16 kHz.
// - SOUNDS OVER HUM: CLICKS (humCfg.a 0): the firmware's clicks (any file
//   in UI/ of half a second or less) and sounds from memory are mixed in
//   over the hum. Anything else stops the hum first, so it starts at once,
//   and the hum comes back 2.5 s after it ends (0.6 s after a click).
// - ALL (a 1): the same, and under any other 16 kHz sound file the hum is
//   mixed in from memory, 6 dB down and with its peaks limited, one piece
//   about every quarter second (CHK<pitch><volume>.bin: n pieces of the
//   loop, H samples apart, each running on 512 samples into the next and
//   crossfading with it). How it is placed (1.4.0 v10-v15, the same scheme
//   as Nuka Pour's MUSIC + EFFECTS):
//   - The queue is a ring of 13568 samples on this firmware (not 16384),
//     emptied by the sound chip 1024 samples (62.7 ms) at a time. A sound
//     mixed in with overlap starts at the next of those steps; any part
//     that runs past what is queued is ADDED after it, pushing the rest of
//     the other sound later. Up to v9 the routine counted on 16384, so a
//     piece often ran past the end and the other sound lagged and broke up.
//   - A piece is only mixed in when all of it fits, and only from a flat
//     block of memory: the firmware turns overlap off for a buffer in
//     pieces and adds it after the queue. Under a game memory is too broken
//     up for a fresh 4.6 KB read to be flat (v10 lost every piece under Nuka
//     Pour), so the routine keeps one flat buffer of its own (v15: taken
//     when the routine starts, at the menu where memory is plentiful, and
//     kept while the hum is on, about 360 blocks): 91 silent blocks of 33
//     samples, then room for a piece, which is read from the card (in
//     pieces or not) and copied in. v12-v14 took it only when the other
//     sound started, and inside games (Zion Trail's music) memory was by
//     then too broken up, so the hum was missing behind game music.
//   - It wakes only when the next piece is nearly due (a timeout, not a
//     15 ms interval: under Nuka Pour the interval cost about a quarter of
//     the frame rate).
//   - The DMA registers (peek32) say how far into the current step the chip
//     is, so the routine passes as many of the silent blocks as needed for
//     the piece to start where it is due, to within 16 samples, up to 0.18 s
//     ahead. A piece already late is skipped rather than played late.
//   When that sound ends the pieces carry on through what is left of it (the
//   last one may run past its end), and the hum file follows straight after.
//   An app that mixes sounds in itself with overlap (Nuka Pour's MUSIC +
//   EFFECTS) gets the sound to itself: its first such sound stops the
//   pieces (and frees their buffer) until its own sound ends, then the hum
//   file follows as usual. Two mixers at once were too much for the
//   Pip-Boy (v12 under Nuka Pour: 10.8 frames a second against 13.9, and
//   most of its effects lost for want of flat memory; a piece costs about
//   23 ms there: 9.5 to read, 10 to copy, 3 to mix).
// - Pip.streamPlaying() does not count the hum, so apps and the firmware
//   (its radio plays a clip whenever nothing streams) carry on as if all
//   were quiet.
// - Silent while the FM radio or the radio's clips are on, on the RADIO
//   page (its static is fed from memory and needs the queue), and in
//   sleep. Page videos without sound play over the hum; a video with sound
//   stops it until the video ends.
// - A fresh start (switched on, woken from sleep, the radio turned off)
//   plays the recording's opening once, OPEN<pitch><volume>.wav (its
//   start-up and click, running on into the first cycle), then
//   HUM<pitch><volume>.wav: whole 3-second cycles of the steady hum, looped,
//   whose end runs into its start. A new choice in the menu is heard at
//   once, with the loop.
// - 1.6.0 (v25), so that the routine can never break the Pip-Boy's own
//   functions it stands in for: each one runs the stock function as if the
//   routine were not there, and an error in the routine's own part is
//   caught (oops). After three such errors within 10 s the routine takes
//   itself out and puts every stock function back; the app shows the error
//   the next time it opens. The radio's functions are replaced only while
//   RADIO BUTTON: LIGHT ONLY needs them. With memory short (under 1,200
//   blocks free) the buffer is given back. v26: a click is mixed only when
//   it fits in what is queued and the last one has ended (see mix).
// - 1.6.1 (v27): memory is never tidied (E.defrag) when the routine starts;
//   on the device that could freeze the Pip-Boy (see the end of this file).
// - 1.7.1 (v28): once the routine has been taken out (humOff), whatever of
//   it can still be reached does nothing but call the function it stood in
//   for (dd). When another app has wrapped Pip.audioStart after the hum,
//   humOff has to leave that app's wrapper in place, and through it the
//   hum's own wrapper is still called. Up to v27 the next sound then started
//   the removed routine's timer again (alive), and with a newer routine
//   loaded the old one could mix pieces or take the radio button as well.
(function (): void {
  const Q = Pip as CrtPip;
  const R = Pip as CrtAudio;
  if (!Q.humWant || Q.humTick) return;
  const A = R.audioStart;
  const V = R.audioStartVar;
  const O = R.audioStop;
  const S = R.streamPlaying;
  const W = R.videoStart;
  // The FM radio (RADIO BUTTON): the firmware's radio object and its enable.
  const GL = global as CrtGlobal;
  const RD = GL.rd;
  const EN = RD ? RD.enable : undefined;
  const IO = RD ? RD.isOn : undefined;
  const SK = RD ? RD.seek : undefined;
  // m: the hum is the file streaming. h: when another sound was last seen.
  // q: that sound was a click. o: the opening is due. z: the timeout that
  // switches from the opening to the loop. g counts the hum's starts, so a
  // switch meant for an opening that was cut off does nothing. x: the audio
  // must be restarted before the hum (something else may have set its
  // rate). v: the video playing has no sound. ALL: F the pieces file, fi
  // its interval, fw when to look again, fb when the chip's current step
  // began (at the last look), fd the samples from the next step to where the
  // next piece is due, fj that piece, fe the other sound has ended, hb the
  // buffer the routine keeps (clicks; or 91 silent blocks and a piece).
  let m = false,
    h = 0,
    q = false,
    o = true,
    z = 0,
    g = 0,
    x = true,
    v = false,
    F: EspruinoFile | undefined = undefined,
    fi = 0,
    fw = 0,
    fb = 0,
    fd = 0,
    fj = 0,
    fe = false,
    hb: Uint8Array | undefined = undefined,
    hw = 0,
    // lo: the radio is "on" with the tuning light only (RADIO BUTTON).
    lo = false,
    // tb: when the tick last ran (see alive). ws: the Pip-Boy was asleep at
    // the last tick.
    tb = 0,
    ws = false,
    // en, et: errors caught in the routine's own part, and when the last
    // came (see oops). hm: when free memory is next looked at. rw: the
    // radio's functions are the routine's (LIGHT ONLY only).
    en = 0,
    et = 0,
    hm = 0,
    rw = false,
    // lm: the buffer was given back for want of memory; not taken again
    // (by a click or a sound either) until there is plenty.
    lm = false,
    // mc: when the click last mixed over the hum ends (see mix).
    mc = 0,
    // dd: the routine has been taken out (1.7.1, see humOff). Its wrappers
    // then only pass the call on.
    dd = false;
  const quiet = function (): boolean {
    return !!(
      Pip.sleeping ||
      (R.radioOn && !lo) ||
      R.radioKPSS ||
      Pip.mode === 5
    );
  };
  const stopHum = function (): void {
    if (m) {
      m = false;
      O.call(Pip);
    }
  };
  const feedOff = function (): void {
    if (fi) clearTimeout(fi);
    fi = 0;
    if (F) F.close();
    F = undefined;
  };
  // An error in the routine's own part. The stock function still runs (each
  // wrapper calls it as if the routine were not there, and an error from the
  // stock function itself reaches its caller unchanged). The error is kept
  // for the app to show; after three within 10 s the routine takes itself
  // out (humOff), putting back everything it replaced.
  const oops = function (s: string): void {
    const t = getTime();
    if (t - et > 10) en = 0;
    et = t;
    Q.humErr = s;
    en++;
    if (en > 2 && Q.humOff) Q.humOff(true);
  };
  // The routine's buffer, taken while memory is in one piece, and kept.
  const hold = function (): void {
    if (!hb && !lm) {
      hb = new Uint8Array(4620);
      if (!E.getAddressOf(hb, true)) hb = undefined;
    }
  };
  // The tick once stopped for good on the device during radio tests (its
  // interval gone from the timers, no error logged; cause not found). If it
  // has not run for 1.5 s and is no longer among the timers, it is started
  // again: checked whenever a sound or the radio is started, and when the
  // app opens. (If the timers cannot be read, only after 5 s.)
  const alive = function (): void {
    if (dd || getTime() - tb < 1.5) return;
    let ok = false;
    try {
      // (the key built here: a literal \xff would be written to the file as
      // two UTF-8 bytes)
      const T = (global as CrtGlobal)[String.fromCharCode(255) as '\xff'];
      const L = T && T.timers;
      if (!L) throw new Error('no timers');
      for (const k in L) if (L[k].cb === tick) ok = true;
    } catch (er) {
      ok = getTime() - tb < 5;
    }
    if (!ok) {
      Q.humI = setInterval(tick, 100);
      tb = getTime();
    }
  };
  // A sample rate from a WAV file's header (0 when unreadable).
  const rate = function (p: string): number {
    try {
      const f = E.openFile(p, 'r');
      const d = f.read(28);
      f.close();
      if (typeof d !== 'string') return 0;
      return (
        d.charCodeAt(24) | (d.charCodeAt(25) << 8) | (d.charCodeAt(26) << 16)
      );
    } catch (er) {
      return 0;
    }
  };
  // ALL: the next piece of hum mixed into what is queued, when due.
  // Returns how many ms to wait before looking again.
  const feed = function (): number {
    const c = Q.humCfg;
    const s = S.call(Pip);
    if (!c || !F || !hb || m || quiet() || (s && s !== 'audio')) {
      feedOff();
      return 0;
    }
    if (!s) fe = true;
    const t = getTime();
    if (t < fw) return (fw - t) * 1000;
    if (!(peek32(0x40026070) & 1)) {
      if (fe) feedOff();
      return 30;
    }
    const n0 = peek32(0x40026074);
    const b = getTime() - (2048 - n0) * 0.0000306;
    let d = fb ? fd - (((b - fb) / 0.0627 + 0.5) | 0) * 1024 : 0;
    fb = b;
    while (d < 0) {
      fj++;
      d += c.H;
    }
    fd = d;
    if (d > 3003) {
      fw = b + (d - 3003) / 16331 - 0.02;
      return (fw - t) * 1000;
    }
    let k = (d / 33 + 0.5) | 0;
    // Room for all of it. After the other sound has ended the last piece
    // may run on past the end: nothing follows it there but the hum.
    const r = (k + 140) * 33 <= 13568 - Pip.audioGetFree();
    if (!r && !fe) return 30;
    F.seek((fj++ % c.n) * 2800);
    const p = F.read(2800);
    fd = d + c.H;
    fw = b + (fd - 3003) / 16331 - 0.02;
    if (p && p.length === 2800)
      hb.set(new Uint8Array(E.toArrayBuffer(p)), 1820);
    // A step went by meanwhile: the next step is 1024 samples on.
    if (peek32(0x40026074) > n0) k -= 31;
    if (k >= 0 && p && p.length === 2800) {
      V.call(Pip, new Uint8Array(hb.buffer, (91 - k) * 20), {
        overlap: true,
        encoding: 'adpcm',
        blockAlign: 20,
      });
    }
    if (!r) feedOff();
    return (fw - getTime()) * 1000;
  };
  // (An error in a piece, such as running out of memory under a game,
  // ends the pieces for that sound instead of leaving them stuck.)
  const step = function (): void {
    fi = 0;
    let w = 0;
    try {
      w = feed();
    } catch (er) {
      feedOff();
    }
    if (F) fi = setTimeout(step, w > 10 ? w : 10);
  };
  const feedOn = function (k: string): void {
    hold();
    if (!hb) return;
    // (a click may have left its sound where the silence goes)
    hb.fill(0);
    try {
      F = E.openFile(k, 'r');
    } catch (er) {
      F = undefined;
      return;
    }
    fw = fb = 0;
    fe = false;
    fi = setTimeout(step, 10);
  };
  // A short click file mixed in over the hum; false if it cannot be.
  // A click of 16-bit 16 kHz sound up to 4620 bytes (the scroll clicks are
  // 3.3 KB) is read in any form and copied into the routine's buffer: in
  // the apps list memory is too broken up for the 3.3 KB the firmware's
  // audioRead needs in one piece, and every click stopped the hum (v10-
  // v14). Longer ones (a tab's 11 KB click) still go through audioRead.
  // 1.6.0: a click is mixed only when it fits in what is queued (mixed past
  // the end, the rest is added after the queue and pushes the hum back, which
  // the user heard as the hum stopping while clicking fast), and not while
  // the last one is still sounding (a burst of clicks piled up the same way).
  // A click left out that way is skipped, and the hum plays on.
  const room = function (s: number): boolean {
    return 13568 - Pip.audioGetFree() >= 1024 + s;
  };
  const mix = function (p: string): boolean {
    // Memory short: nothing read in for mixing (the click plays on its own).
    if (lm) return false;
    const t = getTime();
    if (t < mc) return true;
    try {
      const f = E.openFile(p, 'r');
      const d = f.read(4800);
      f.close();
      hold();
      if (hb && typeof d === 'string') {
        const w = d.indexOf('fmt ');
        const k = d.indexOf('data');
        const n =
          k > 0 && k + 8 <= d.length
            ? (d.charCodeAt(k + 4) | (d.charCodeAt(k + 5) << 8)) & 0xfffe
            : 0;
        if (
          w > 0 &&
          w + 24 <= d.length &&
          d.charCodeAt(w + 8) === 1 &&
          d.charCodeAt(w + 22) === 16 &&
          (d.charCodeAt(w + 12) | (d.charCodeAt(w + 13) << 8)) === 16000 &&
          n &&
          n <= 4620 &&
          k + 8 + n <= d.length
        ) {
          if (!room(n / 2)) return true;
          hb.set(new Uint8Array(E.toArrayBuffer(d), k + 8, n));
          V.call(Pip, new Uint8Array(hb.buffer, 0, n), { overlap: true });
          mc = t + n / 32000;
          return true;
        }
      }
      const i: PipAudioReadInfo = {};
      const a = Pip.audioRead(p, i);
      // Only from flat memory: a buffer in pieces would be added after the
      // queued hum (up to a second late) instead of mixed in.
      if (!a || a.length > 16000 || !E.getAddressOf(a, true)) return false;
      // (16-bit: two bytes a sample; ADPCM about four samples a byte)
      const sm = i.encoding === 16 ? a.length / 2 : a.length * 4;
      if (!room(sm)) return true;
      V.call(Pip, a, {
        overlap: true,
        encoding: i.encoding,
        blockAlign: i.blockAlign,
      });
      mc = t + sm / 16000;
      return true;
    } catch (er) {
      return false;
    }
  };
  // (d in the wrappers: 0 the stock call not made yet, 1 making it, 2 made)
  const wA = function (p: string, op?: PipAudioStartOptions): void {
    if (dd) {
      A.call(Pip, p, op);
      return;
    }
    let d = 0;
    try {
      alive();
      const c = Q.humCfg;
      // RADIO BUTTON: LIGHT ONLY (1.5.0): the radio's on and off clicks are
      // not played off the RADIO page, so they do not stop the hum.
      // With the light on alone, the tune buttons' sound is skipped too.
      if (
        c &&
        c.r &&
        Pip.mode !== 5 &&
        (p === 'UI/RADIO_ON.wav' ||
          p === 'UI/RADIO_OFF.wav' ||
          (lo && p === 'RADIO/TUNING.wav'))
      )
        return;
      const ui = ('' + p).substr(0, 3) === 'UI/';
      if (m && c && ui && mix(p)) return;
      // Anything else starts at once: the hum stops first.
      stopHum();
      feedOff();
      h = getTime();
      q = ui;
      x = true;
      d = 1;
      A.call(Pip, p, op);
      d = 2;
      // ALL: the hum goes on under a 16 kHz file, which it then follows.
      if (c && c.a && !ui && rate(p) === 16000) {
        x = false;
        feedOn(c.k);
      }
    } catch (er) {
      if (d === 1) throw er;
      oops(String(er));
      if (!d) A.call(Pip, p, op);
    }
  };
  const wV = function (
    b: Uint8Array | ArrayBuffer | string,
    op?: PipAudioVarOptions,
  ): void {
    if (dd) {
      V.call(Pip, b, op);
      return;
    }
    let d = 0;
    try {
      alive();
      // Over the hum, or mixed in by its app (with overlap): just mixed in.
      if (
        (m || (op && op.overlap)) &&
        !(op && op.sampleRate && op.sampleRate !== 16000)
      ) {
        // An app that mixes its own: ALL's pieces stop for its sound.
        if (!m) feedOff();
        const n: PipAudioVarOptions = { overlap: true };
        if (op && op.encoding) n.encoding = op.encoding;
        if (op && op.blockAlign) n.blockAlign = op.blockAlign;
        d = 1;
        V.call(Pip, b, n);
        d = 2;
        return;
      }
      // At another rate: the hum stops first, so it plays at once and right.
      stopHum();
      feedOff();
      h = getTime();
      q = true;
      x = true;
      d = 1;
      V.call(Pip, b, op);
      d = 2;
    } catch (er) {
      if (d === 1) throw er;
      oops(String(er));
      if (!d) V.call(Pip, b, op);
    }
  };
  const wO = function (): void {
    m = false;
    try {
      feedOff();
    } catch (er) {
      oops(String(er));
    }
    O.call(Pip);
  };
  const wS = function (): 'video' | 'audio' | 'both' | undefined {
    const s = S.call(Pip);
    if (m && s === 'audio') return undefined;
    if (m && s === 'both') return 'video';
    return s;
  };
  // A video: one with sound stops the hum until it ends.
  // Whether it has sound: an 'auds' stream listed before the frames
  // ('movi'). Up to v13 only the first 4 KB were read, and every firmware
  // video with sound lists it about 5.4 KB in (the Overseer's AID video,
  // FUSION5, MAP02, BOOT and others; 'movi' comes at 6.7 to 11 KB), so the
  // hum played on over them and the two sounds garbled each other. Reads
  // run on to 16 KB with 3 characters carried over between reads. A match
  // must end inside the text: this firmware's indexOf also reports one
  // where the end of the text starts the word. Neither found: treated as
  // having sound.
  const wW = function (p: string, op?: PipVideoOptions): void {
    if (dd) {
      W.call(Pip, p, op);
      return;
    }
    let a = true;
    try {
      const f = E.openFile(p, 'r');
      let d = '';
      for (let i = 0; i < 4; i++) {
        const r = f.read(4096);
        if (typeof r !== 'string') break;
        d = d.substr(-3) + r;
        let k = d.indexOf('auds');
        if (k >= 0 && k + 4 <= d.length) break;
        k = d.indexOf('movi');
        if (k >= 0 && k + 4 <= d.length) {
          a = false;
          break;
        }
      }
      f.close();
    } catch (er) {
      a = true;
    }
    v = !a;
    if (a) {
      try {
        stopHum();
        feedOff();
      } catch (er) {
        oops(String(er));
      }
      h = getTime();
      q = false;
      x = true;
    }
    W.call(Pip, p, op);
  };
  // The tuning light at the screen's brightness, as the firmware lights it.
  const lite = function (): void {
    try {
      if (GL.LED_TUNING)
        analogWrite(GL.LED_TUNING, Math.pow(2, Pip.brightness / 2) / 1024, {
          soft: true,
          freq: 200,
        });
    } catch (er) {
      // (no light: the flag still lets the button turn it off)
    }
  };
  // RADIO BUTTON: LIGHT ONLY. Off the RADIO page, the radio button (play
  // held, with a press of the left wheel) only lights the tuning light (as
  // the firmware does, at the screen's brightness) and sets the flag, so the
  // button still turns it off again; the FM chip stays off, so the radio is
  // silent and the hum plays on. Anything else (turning it off, on from the
  // RADIO page, or the alarm's radio) is the firmware's own.
  const wE = function (a: boolean, b?: boolean): void {
    if (dd) {
      if (EN && RD) EN.call(RD, a, b);
      return;
    }
    let d = 0;
    try {
      alive();
      const c = Q.humCfg;
      const k = GL.BTN_PLAY;
      if (a && c && c.r && Pip.mode !== 5 && GL.LED_TUNING && k && k.read()) {
        lo = true;
        lite();
        if (!b) R.radioOn = true;
        return;
      }
      // Powering off (the chip off, the flag kept for waking) with the light
      // on alone: the light stays the hum's, so after waking (the firmware
      // lights it again from the flag) the hum plays on. Up to the first
      // 1.5.0 build this ended the light only, and the hum stayed quiet
      // after waking until the button was pressed off and on.
      if (!(!a && b && lo)) lo = false;
      d = 1;
      if (EN && RD) EN.call(RD, a, b);
      d = 2;
    } catch (er) {
      if (d === 1) throw er;
      oops(String(er));
      if (!d && EN && RD) EN.call(RD, a, b);
    }
  };
  // The tune buttons seek a station while the radio is on: with the light
  // on alone there is no radio to tune (and a seek would start the chip).
  const wK = function (u: number): void {
    if ((dd || !lo) && SK && RD) SK.call(RD, u);
  };
  // The firmware's isOn reads the chip and sets the flag from it: with the
  // light only, the radio counts as on (so the button turns it off with one
  // press, and the RADIO page can turn it off or start it properly).
  const wI = function (): boolean {
    if (lo && !dd) {
      R.radioOn = true;
      return true;
    }
    return IO && RD ? IO.call(RD) : false;
  };
  // RADIO BUTTON: LIGHT ONLY needs the radio's enable, isOn and seek (1.6.0:
  // only then; with RADIO they stay the firmware's own). Kept while the
  // light is still on alone after a switch back to RADIO, until it is off.
  const radioWrap = function (): void {
    if (rw || !RD || !EN || !IO) return;
    RD.enable = wE;
    RD.isOn = wI;
    if (SK) RD.seek = wK;
    rw = true;
  };
  const radioUnwrap = function (): void {
    if (!rw || !RD) return;
    if (EN && RD.enable === wE) RD.enable = EN;
    if (IO && RD.isOn === wI) RD.isOn = IO;
    if (SK && RD.seek === wK) RD.seek = SK;
    rw = false;
  };
  // Whether the hum may play now; notes when someone else's sound is seen.
  const free = function (t: number, c: CrtHumCfg): boolean {
    if (quiet()) {
      stopHum();
      feedOff();
      h = t;
      q = false;
      x = true;
      if (Pip.mode !== 5) o = true;
      return false;
    }
    const s = S.call(Pip);
    const ours = m && (s === 'audio' || (s === 'both' && v));
    if (s && !ours && !(s === 'video' && v)) {
      if (m) stopHum();
      h = t;
      return false;
    }
    if (!s || s === 'video') m = false;
    // (whole tenths: a decimal after ? minifies to ?.6, optional chaining)
    return (t - h) * 10 >= (c.a && !x ? 0 : q ? 6 : 25);
  };
  // Start a file of the hum. After anything else the audio is restarted
  // first, so the queue runs at 16 kHz; a missing file is tried again
  // 2.5 s later.
  const start = function (f: string, r: boolean, t: number): boolean {
    try {
      if (x) {
        A.call(Pip, f);
        O.call(Pip);
        x = false;
      }
      m = true;
      if (r) A.call(Pip, f, { repeat: true });
      else A.call(Pip, f);
      return true;
    } catch (er) {
      m = false;
      h = t;
      q = false;
      x = true;
      return false;
    }
  };
  // The loop.
  const play = function (f: string, t: number): void {
    o = false;
    g++;
    start(f, true, t);
  };
  // The opening, and the switch to the loop. Without the opening's file,
  // the loop.
  const open = function (c: CrtHumCfg, t: number): void {
    o = false;
    const k = ++g;
    if (!start(c.o, false, t)) {
      play(c.f, t);
      return;
    }
    if (z) clearTimeout(z);
    z = setTimeout(function () {
      z = 0;
      const n = Q.humCfg;
      if (m && g === k && n) play(n.f, getTime());
    }, c.d * 1000);
  };
  const tick = function (): void {
    try {
      const c = Q.humCfg;
      const t = getTime();
      tb = t;
      if ((c && c.r) || lo) radioWrap();
      else radioUnwrap();
      // Woken with the light on alone: the firmware's wake lights the screen
      // and its other lights but not the tuning light, so the radio counted
      // as on with the light dark, and the first press of the button only
      // flashed it off. Light it again once the Pip-Boy is awake.
      const sl = !!Pip.sleeping;
      if (ws && !sl && lo && R.radioOn) lite();
      ws = sl;
      // The buffer and free memory, looked at once a second (1.6.0; the
      // reading does no collection). Memory short (under 1,200 blocks free:
      // a big game, or another app that stays in memory): the buffer is
      // given back, and sounds then stop the hum instead of playing over it.
      // Without it, it is tried again now and then, only with plenty to
      // spare (over 2,000 blocks, as at the menu), so clicks and music can
      // be mixed over the hum once it is had.
      if (t > hm) {
        hm = t + 1;
        // (unreadable, as when memory has run out: counted as short)
        let fr = 0;
        try {
          fr = process.memory(false).free;
        } catch (er) {
          fr = 0;
        }
        if (hb && fr < 1200) {
          feedOff();
          hb = undefined;
          lm = true;
          hw = t + 5;
        } else if (!hb && t > hw) {
          hw = t + 5;
          if (fr > 2000) lm = false;
          try {
            if (!lm) hold();
          } catch (er) {
            hb = undefined;
          }
        }
      }
      // (not while ALL's pieces still run on after a sound)
      if (c && !F && free(t, c) && !m) {
        if (o) open(c, t);
        else play(c.f, t);
      }
    } catch (er) {
      oops(String(er));
    }
  };
  R.audioStart = wA;
  R.audioStartVar = wV;
  R.audioStop = wO;
  R.streamPlaying = wS;
  R.videoStart = wW;
  if (RD && EN && IO) {
    // Started (or replaced by a newer version) while the light is on alone:
    // the flag is set and the chip is off. Carry on with the light only.
    try {
      if (R.radioOn && !(RD.readReg(2) & 1)) {
        lo = true;
        lite();
      }
    } catch (er) {
      lo = false;
    }
    const c0 = Q.humCfg;
    if ((c0 && c0.r) || lo) radioWrap();
  }
  Q.humVer = 28;
  Q.humAlive = alive;
  Q.humTick = tick;
  // A new choice: the loop again at once with the new file (stopped first,
  // so it does not wait behind the old one). Someone else's sound is never
  // cut.
  Q.humNew = function (): void {
    const c = Q.humCfg;
    h = 0;
    q = false;
    if (c && !quiet() && (m || !S.call(Pip))) {
      stopHum();
      feedOff();
      play(c.f, getTime());
    } else stopHum();
  };
  // Take the routine out: put the stock functions back if they are still
  // the hum's, and stop the hum if it is playing. gone (1.6.0): for good (the
  // hum turned off, FREE MEMORY AND EXIT, or after errors), not replaced by
  // a newer version. With the light on alone the radio is then turned off
  // properly: the menu turns the real radio on whenever the flag is set and
  // the chip is off (found on the device: FREE MEMORY AND EXIT with the light
  // on alone switched the FM radio on at the next menu).
  Q.humOff = function (gone?: boolean): void {
    dd = true;
    if (Q.humI) clearInterval(Q.humI);
    if (z) clearTimeout(z);
    z = 0;
    feedOff();
    if (gone && lo && EN && RD) {
      lo = false;
      try {
        EN.call(RD, false);
      } catch (er) {
        // (the radio could not be reached: nothing more to do)
      }
    }
    if (R.audioStart === wA) R.audioStart = A;
    if (R.audioStartVar === wV) R.audioStartVar = V;
    if (R.audioStop === wO) R.audioStop = O;
    if (R.streamPlaying === wS) R.streamPlaying = S;
    if (R.videoStart === wW) R.videoStart = W;
    radioUnwrap();
    if (m) O.call(Pip);
    m = false;
    hb = undefined;
    delete Q.humI;
    delete Q.humTick;
    delete Q.humNew;
    delete Q.humOff;
    delete Q.humVer;
    delete Q.humAlive;
  };
  // The buffer is taken now, inside the app. If memory is too broken up for
  // one 4620-byte piece, tick() tries again every 5 s (see hm and hw).
  // 1.4.1 to 1.6.0 also tidied memory here (E.defrag) when the piece was
  // missing. On the device that can move the text of this very file while it
  // is still being run: the next statement fails, and the firmware's crash
  // handler stops every timer and watch, freezing the Pip-Boy until it is
  // switched off (seen on the device in the 1.6.1 tests). So it is never
  // called.
  hold();
  Q.humI = setInterval(tick, 100);
})();
