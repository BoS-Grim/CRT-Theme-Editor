// A model of the Pip-Boy 3000 Mk V (firmware 2.04) for testing CRT Theme
// Editor on a PC: the built app (USER/crtline.js) and hum routine
// (USER/CRTLINE/HUM.js) run unchanged in a Node vm on top of it.
//
// What is modelled, and where each rule comes from:
// - Sound (measured on the user's unit, pipboy-app-rulebook 8b): a queue of
//   13,568 samples that the chip empties 1,024 at a time (62.7 ms a step at
//   16,331 Hz); a file streams into it; Pip.audioStartVar adds to its end,
//   or with overlap:true mixes into it from the next step on. Whatever of an
//   overlap sound does not fit in what is queued, and all of one that is not
//   in one flat block, is ADDED after the queue instead (counted here as an
//   overrun). A file started while sound is queued waits behind it and plays
//   at the rate the queue was started with. Pip.streamPlaying() is null once
//   a file has been read to its end, while what is queued still plays.
// - The DMA registers the hum reads: 0x40026070 bit 0 (running) and
//   0x40026074 (2048 down to 0 over a step).
// - Menu: checkMode called by name every 50 ms while the menu is up,
//   MODEINFO, sm0, Pip.mode, a new Pip.removeSubmenu function for each page,
//   the header, content and footer buffers bH, bC and bF.
// - Radio: rd.enable / isOn / seek / readReg, Pip.radioOn, BTN_PLAY and the
//   tuning light, and what the firmware does for the radio button.
// - world.slowCard and world.jitter make the card slow and timers late, to
//   reach the cases a perfectly regular model never does.
// - Espruino 2v29.402's String.indexOf fault, getTime() as the date, timers
//   visible under global["\xFF"].timers, and that an error nothing catches
//   in a timer is fatal on the device (recorded in world.uncaught).
const vm = require('vm'), fs = require('fs'), path = require('path');
const STEP = 0.0627, RING = 13568, T0 = 1.8e9;

function wavInfo(b) {
  if (!b || b.length < 44 || b.toString('latin1', 0, 4) !== 'RIFF') return null;
  const fmt = b.readUInt16LE(20), rate = b.readUInt32LE(24), align = b.readUInt16LE(32);
  let k = b.indexOf('data', 12, 'latin1');
  if (k < 0) return null;
  const n = Math.min(b.readUInt32LE(k + 4), b.length - k - 8);
  const samples = fmt === 1 ? n / 2 : Math.floor(n / align) * ((align - 4) * 2 + 1);
  return { fmt, rate, align, data: k + 8, bytes: n, samples, chunk: fmt === 1 ? 1024 : (align - 4) * 2 + 1 };
}
function pcmWav(samples, rate) {
  const b = Buffer.alloc(44 + samples * 2);
  b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(36 + samples * 2, 4); b.write('WAVEfmt ', 8, 'latin1'); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36, 'latin1'); b.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) b.writeInt16LE(((i * 37) % 200) - 100, 44 + i * 2);
  return b;
}
function adpcmWav(blocks, rate) {
  const b = Buffer.alloc(60 + blocks * 1024);
  b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(52 + blocks * 1024, 4); b.write('WAVEfmt ', 8, 'latin1'); b.writeUInt32LE(20, 16);
  b.writeUInt16LE(0x11, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate / 2, 28); b.writeUInt16LE(1024, 32); b.writeUInt16LE(4, 34); b.writeUInt16LE(2, 36); b.writeUInt16LE(2041, 38);
  b.write('fact', 40, 'latin1'); b.writeUInt32LE(4, 44); b.writeUInt32LE(blocks * 2041, 48); b.write('data', 52, 'latin1'); b.writeUInt32LE(blocks * 1024, 56);
  return b;
}
// An AVI-like header: the stream list names 'auds' about 5.4 KB in when the
// video has sound, and the frames ('movi') start about 7 KB in, as in the
// firmware's own videos.
function avi(sound) {
  const b = Buffer.alloc(12000, 32);
  b.write('RIFF', 0, 'latin1'); b.write('AVI LIST', 8, 'latin1'); b.write('vids', 108, 'latin1');
  if (sound) b.write('auds', 5400, 'latin1');
  b.write('movi', 7000, 'latin1');
  return b;
}

function make(opt) {
  opt = opt || {};
  const dir = opt.dir, files = {};
  const world = { files, log: [], uncaught: [], prints: [], palettes: [], blits: [], checkCalls: 0, defrags: 0, saves: 0, free: opt.free === undefined ? 4000 : opt.free, frag: false, audioRead: 'flat', readCost: 3.4e-6 };
  let now = T0 + 100, timers = [], tid = 0, listeners = {}, seed = 12345;
  // ---- files
  // Since 1.7.2 crtline.js is a launcher that evaluates CRTLINE/APP.js in
  // pieces. Node scopes those evals differently from Espruino, so the app is
  // run whole here; the launcher needs the real interpreter to be tested.
  const whole = path.join(dir, 'CRTLINE/APP.js');
  files['USER/crtline.js'] = fs.readFileSync(fs.existsSync(whole) ? whole : path.join(dir, 'crtline.js'));
  files['USER/CRTLINE/HUM.js'] = fs.readFileSync(path.join(dir, 'CRTLINE/HUM.js'));
  if (opt.sounds !== false) {
    const sd = opt.soundDir;
    for (const n of fs.readdirSync(sd)) if (opt.sounds !== 'nochk' || !/^CHK/.test(n)) files['USER/CRTLINE/' + n] = fs.readFileSync(path.join(sd, n));
  }
  files['UI/ROT_V_1.wav'] = pcmWav(1632, 16000);      // scroll click, 3,308 bytes
  files['UI/ROT_V_2.wav'] = pcmWav(1632, 16000);
  files['UI/ROT_H_1.wav'] = pcmWav(5632, 16000);      // tab click, 11,308 bytes
  files['UI/RADIO_ON.wav'] = pcmWav(4000, 16000);
  files['UI/RADIO_OFF.wav'] = pcmWav(4000, 16000);
  files['RADIO/TUNING.wav'] = pcmWav(4000, 16000);
  files['GAME/MUSIC16.wav'] = adpcmWav(48, 16000);    // 6.1 s at 16 kHz
  files['GAME/FX22.wav'] = pcmWav(22050, 22050);      // 1 s at another rate
  files['VID/SOUND.avi'] = avi(true);
  files['VID/SILENT.avi'] = avi(false);
  if (opt.files) for (const k in opt.files) { if (opt.files[k] === null) delete files[k]; else files[k] = Buffer.from(opt.files[k], 'latin1'); }
  const str = b => Buffer.from(b).toString('latin1');
  // ---- sound
  const A = { queued: 0, running: false, stepStart: 0, steps: 0, rate: 0, stream: null, video: null, calls: [], mixes: [], overruns: 0, dry: 0, wrongRate: 0, runs: 0 };
  world.audio = A;
  // world.slowCard: the card gives one chunk of a file a step, so the queue
  // fills slowly after a start (it is full at once otherwise).
  function refill(max) {
    const s = A.stream;
    if (world.slowCard && max === undefined) return;
    while (A.stream && RING - A.queued >= s.chunk && (max === undefined || max-- > 0)) {
      const n = Math.min(s.chunk, s.total - s.pos);
      A.queued += n; s.pos += n;
      if (s.pos >= s.total) { if (s.repeat) s.pos = 0; else { A.stream = null; A.calls.push({ t: now, op: 'eof', path: s.path }); } }
    }
  }
  function begin() { if (!A.running && A.queued > 0) { A.running = true; A.stepStart = now; A.steps = 0; A.runs++; A.queued -= Math.min(1024, A.queued); refill(); } }
  function sync() {
    while (A.running && now - A.stepStart >= STEP) {
      A.stepStart += STEP; A.steps++;
      refill(world.slowCard ? 1 : undefined);
      if (A.queued > 0) { if (A.queued < 1024 && A.stream) A.dry++; A.queued -= Math.min(1024, A.queued); } else A.running = false;
    }
    refill();
  }
  const flat = v => !(v && v.buffer && ctx.__nf.has(v.buffer)) && !(v && v.__pieces);
  const stock = {
    audioStart(p, o) {
      sync();
      const w = wavInfo(files[p]);
      A.calls.push({ t: now, op: 'start', path: p, repeat: !!(o && o.repeat), ok: !!w });
      if (!files[p]) throw new Error('File not found: ' + p);
      if (!w) throw new Error('Not a RIFF WAV file');
      if (A.running && A.rate !== w.rate) A.wrongRate++;
      if (!A.running) A.rate = w.rate;
      A.stream = { path: p, pos: 0, total: w.samples, chunk: w.chunk, repeat: !!(o && o.repeat), rate: w.rate };
      refill(world.slowCard ? 1 : undefined); begin();
    },
    audioStop() { sync(); A.calls.push({ t: now, op: 'stop' }); A.stream = null; A.queued = 0; A.running = false; },
    audioStartVar(b, o) {
      sync();
      const bytes = typeof b === 'string' ? b.length : b.byteLength !== undefined ? b.byteLength : b.length;
      const ad = o && o.encoding === 'adpcm';
      const samples = ad ? Math.floor(bytes / (o.blockAlign || 1024)) * ((((o.blockAlign || 1024) - 4) * 2) + 1) : bytes / 2;
      const rec = { t: now, bytes, samples, overlap: !!(o && o.overlap), enc: o && o.encoding, align: o && o.blockAlign, rate: o && o.sampleRate, flat: flat(b), queued: A.queued, step: A.steps, run: A.runs, stream: A.stream && A.stream.path, fit: true };
      if (rec.overlap) {
        rec.fit = rec.flat && A.running && samples <= A.queued;
        if (!rec.fit) { A.overruns++; A.queued = Math.min(RING, A.queued + (rec.flat && A.running ? samples - A.queued : samples)); }
      } else { A.stream = null; A.queued = Math.min(RING, A.queued + samples); if (!A.running && o && o.sampleRate) A.rate = o.sampleRate; }
      A.mixes.push(rec); A.calls.push({ t: now, op: 'var', overlap: rec.overlap });
      begin();
    },
    streamPlaying() { sync(); return A.video ? (A.video.sound || A.stream ? 'both' : 'video') : A.stream ? 'audio' : null; },
    videoStart(p, o) { sync(); if (!files[p]) throw new Error('File not found: ' + p); A.video = { path: p, sound: files[p].indexOf('auds', 0, 'latin1') >= 0 }; A.calls.push({ t: now, op: 'video', path: p }); },
  };
  world.stock = stock;
  world.videoEnd = () => { A.video = null; };
  // ---- drawing
  function gfx(name, w, h) {
    const o = { name, w, h, flips: 0, texts: [], col: 3, font: 18, rects: [] };
    for (const k of ['setFontAlign', 'drawLine', 'drawRect', 'fillPoly', 'setBgColor', 'clearRect', 'reset', 'drawImage']) o[k] = () => o;
    o.clear = () => { o.texts = []; o.rects = []; return o; };
    o.setColor = c => { o.col = c; return o; };
    o.setFontMonofonto18 = () => { o.font = 18; return o; };
    o.setFontMonofonto16 = () => { o.font = 16; return o; };
    o.setFontMonofonto23 = () => { o.font = 23; return o; };
    o.fillRect = (a, b, c, d) => { o.rects.push([o.col, a, b, c, d]); return o; };
    o.drawString = (s, x, y) => { o.texts.push({ s: String(s), x, y, col: o.col, font: o.font }); return o; };
    o.flip = () => { o.flips++; return o; };
    o.toColor = (r, g, b) => { const q = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n))); return (q(r, 32) << 11) | (q(g, 64) << 5) | q(b, 32); };
    return o;
  }
  const bC = gfx('bC', 400, 210), bH = gfx('bH', 370, 51), bF = gfx('bF', 380, 25), g = gfx('g', 480, 320);
  world.bC = bC; world.bH = bH; world.bF = bF; world.g = g;
  // ---- radio
  const radio = { chip: false, enables: [], seeks: [], led: [] };
  world.radio = radio;
  const pins = { BTN_POWER: false, BTN_PLAY: false };
  world.pins = pins;
  const pin = n => ({ read: () => pins[n], name: n });
  // ---- the interpreter's world
  const Pip = {
    sleeping: false, brightness: 10, mode: 2, radioOn: false, radioKPSS: false, hideFooter: false,
    updateBrightness() { world.brightSet = (world.brightSet || 0) + 1; },
    setPalette(p) { world.palettes.push(Array.from(p, t => Array.from(t))); },
    on(e, f) { (listeners[e] = listeners[e] || []).push(f); }, removeListener(e, f) { listeners[e] = (listeners[e] || []).filter(x => x !== f); },
    emit(e, a) { (listeners[e] || []).slice().forEach(f => f(a)); },
    knob1Click() { ctx.Pip.audioStart('UI/ROT_V_1.wav'); }, knob2Click() { ctx.Pip.audioStartVar(ctx.Pip.audioBuiltin('NEXT')); },
    audioStart: stock.audioStart, audioStop: stock.audioStop, audioStartVar: stock.audioStartVar, streamPlaying: stock.streamPlaying, videoStart: stock.videoStart,
    audioGetFree() { sync(); return RING - A.queued; },
    audioBuiltin() { return vm.runInContext('new __U8(800)', ctx); },
    audioRead(p, info) {
      const w = wavInfo(files[p]); if (!w) throw new Error('no file');
      if (world.audioRead === 'throw' || world.frag) throw new Error("Couldn't allocate flat string of size " + w.bytes);
      info.encoding = w.fmt === 1 ? 16 : 'adpcm'; info.blockAlign = w.align;
      const v = vm.runInContext('new __U8(' + w.bytes + ')', ctx);
      if (world.audioRead === 'pieces') ctx.__nf.add(v.buffer);
      return v;
    },
    blitImage(im, x, y, o) { if (world.blitThrows) throw new Error('blit failed'); world.blits.push({ t: now, what: x === 53 && y === 7 ? 'header' : x === 52 && y === 290 ? 'footer' : x === 40 && y === 58 ? 'stripA' : x === 40 && y === 275 ? 'stripB' : 'other', scale: o && o.scale, noScan: o && o.noScanEffect }); },
  };
  const fsm = {
    statSync: p => files[p] ? { size: files[p].length } : Object.keys(files).some(k => k.startsWith(p + '/')) || world.dirs[p] ? { dir: true, size: 0 } : undefined,
    readFile: p => { if (!files[p]) throw new Error('no file ' + p); return str(files[p]); },
    readFileSync: p => { if (!files[p]) throw new Error('no file ' + p); return str(files[p]); },
    writeFileSync: (p, d) => { if (world.cardFails) throw new Error('DISK_ERR'); files[p] = Buffer.from(String(d), 'latin1'); return true; },
    writeFile: (p, d) => { if (world.cardFails) throw new Error('DISK_ERR'); files[p] = Buffer.from(String(d), 'latin1'); return true; },
    mkdir: p => { world.dirs[p] = 1; return true; },
  };
  world.dirs = {}; world.opened = 0; world.seeks = [];
  const ctx = {
    Pip, bC, bH, bF, g, console,
    settings: opt.settings || { color: { r: 255, g: 143, b: 0, scanline: 128, overscan: 128 } },
    saveSettings() { world.saves++; world.savedPalette = ctx.settings.palette; },
    print: (...a) => world.prints.push(a.join(' ')),
    getTime: () => now,
    setTimeout: (f, ms) => { timers.push({ id: ++tid, f, t: now + (ms || 0) / 1000 }); return tid; },
    setInterval: (f, ms) => { timers.push({ id: ++tid, f, t: now + ms / 1000, iv: ms / 1000 }); return tid; },
    clearTimeout: id => { if (id === undefined) throw new Error('clearTimeout(undefined)'); timers = timers.filter(t => t.id !== id); },
    clearInterval: id => { if (id === undefined) throw new Error('clearInterval(undefined)'); timers = timers.filter(t => t.id !== id); },
    peek32: a => { sync(); if (a === 0x40026070) return A.running ? 1 : 0; if (a === 0x40026074) return A.running ? Math.max(0, 2048 - Math.floor(((now - A.stepStart) / STEP) * 2048)) : 0; return 0; },
    analogWrite: (p, v, o) => { radio.led.push({ t: now, v }); },
    Graphics: { createArrayBuffer: (w, h) => gfx('strip' + w, w, h) },
    BTN_POWER: pin('BTN_POWER'), BTN_PLAY: pin('BTN_PLAY'), LED_TUNING: { name: 'LED_TUNING' },
    MODEINFO: { 1: { submenu: { STATUS: 1, CONNECT: 1, DIAGNOSTICS: 1 } }, 2: { submenu: { ATTACHMENTS: 1, APPAREL: 1, APPS: 1, AID: 1, ID: 1, SERIAL: 1 } }, 3: { submenu: { CLOCK: 1, STATS: 1, LISTS: 1, FEEDS: 1, MAINTENANCE: 1 } }, 4: {}, 5: {} },
    sm0: 2,
    rd: {
      enable(a, b) { radio.enables.push({ t: now, a: !!a, b: !!b }); radio.chip = !!a; if (!b) Pip.radioOn = !!a; },
      isOn() { Pip.radioOn = radio.chip; return radio.chip; },
      seek(u) { radio.seeks.push(u); },
      readReg(n) { return n === 2 ? (radio.chip ? 1 : 0) : 0; },
    },
    checkMode() { world.checkCalls++; if (world.checkThrows) throw new Error('stock checkMode failed'); },
    showMainMenu() { world.log.push('showMainMenu'); world.menuOn(); },
    submenuApps() { world.log.push('submenuApps'); },
    E: {
      reboot() { world.log.push('REBOOT'); }, defrag() { world.defrags++; }, clip: (v, a, b) => Math.min(b, Math.max(a, v)),
      getAddressOf: v => (v && v.buffer && ctx.__nf.has(v.buffer)) || (v && v.__pieces) ? 0 : 0x20004000,
      openFile(p, m) {
        if (!files[p]) throw new Error('no file ' + p);
        let pos = 0, open = true; world.opened++;
        return { seek(n) { pos = n; world.seeks.push({ t: now, path: p, pos: n }); }, read(n) { const b = files[p].slice(pos, pos + n); pos += b.length; now += b.length * world.readCost; return b.length ? str(b) : undefined; }, close() { if (open) world.opened--; open = false; } };
      },
    },
    require: () => fsm,
    process: { memory: () => { if (world.memoryThrows) throw new Error('memory'); return { free: world.free, blocksize: 13 }; } },
    btoa: x => typeof x === 'string' ? Buffer.from(x, 'latin1').toString('base64') : Buffer.from(new Uint8Array(x.buffer || x)).toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('latin1'),
  };
  ctx.global = ctx;
  vm.createContext(ctx);
  // Inside the context: the indexOf fault, a Uint8Array that can come out in
  // pieces while memory is broken up, strings as array buffers, the timers
  // table, and eval for string timers.
  vm.runInContext(`(function(){
    var o=String.prototype.indexOf;String.prototype.indexOf=function(n,f){var r=o.call(this,n,f),k;if(r<0&&typeof n=='string')for(k=n.length-1;k>0;k--)if(this.slice(-k)==n.slice(0,k))return this.length-k;return r;};
    var R=Uint8Array;global.__U8=R;global.__nf=new WeakSet();
    Uint8Array=function(a,b,c){var v=arguments.length<2?new R(a):arguments.length==2?new R(a,b):new R(a,b,c);if(typeof a=='number'&&a>=1024&&global.__frag)__nf.add(v.buffer);return v;};Uint8Array.prototype=R.prototype;
    E.toArrayBuffer=function(s){if(typeof s!='string')return s.buffer||s;var a=new ArrayBuffer(s.length),v=new R(a),i;for(i=0;i<s.length;i++)v[i]=s.charCodeAt(i);return a;};
  })()`, ctx);
  Object.defineProperty(ctx, '\xff', { get() { const t = {}; timers.forEach(x => { t[x.id] = { cb: x.f, intr: (x.iv || 0) * 1048576 }; }); return world.timersHidden ? undefined : { timers: t, watches: {} }; } });
  Object.defineProperty(world, 'frag', { get() { return !!ctx.__frag; }, set(v) { ctx.__frag = !!v; } });
  world.ctx = ctx; world.Pip = Pip; world.listeners = () => listeners;
  Object.defineProperty(world, 'now', { get: () => now });
  Object.defineProperty(world, 'timers', { get: () => timers });
  function fire(t) {
    try { if (typeof t.f === 'string') vm.runInContext(t.f, ctx); else t.f(); } catch (e) { world.uncaught.push({ t: now, e: String(e), stack: String(e && e.stack).split('\n').slice(0, 3).join(' | ') }); }
  }
  world.run = sec => {
    const end = now + sec;
    for (;;) {
      timers.sort((a, b) => a.t - b.t || a.id - b.id);
      const t = timers[0];
      if (!t || t.t > end) break;
      if (t.t > now) now = t.t;
      // world.jitter: every timer fires up to that many seconds late, as
      // when other code is running on the device.
      if (world.jitter) { seed = (seed * 1103515245 + 12345) >>> 0; now += (seed / 4294967296) * world.jitter; }
      if (t.iv) t.t = Math.max(t.t + t.iv, now); else timers.shift();
      sync(); fire(t); sync();
    }
    if (end > now) now = end;
    sync();
  };
  // ---- the firmware's menu
  let menuId = 0;
  world.menuOn = () => { if (!menuId) menuId = ctx.setInterval(function menuTick() { ctx.checkMode(); }, 50); };
  world.menuOff = () => { if (menuId) ctx.clearInterval(menuId); menuId = 0; };
  world.menuUp = () => !!menuId;
  world.page = (mode, sm, fn) => { Pip.mode = mode; ctx.sm0 = sm || 0; Pip.removeSubmenu = fn === null ? undefined : fn || function () {}; return Pip.removeSubmenu; };
  // The firmware's handler for the radio button (play held with a press of
  // the left wheel): the radio toggles and its click plays.
  world.radioButton = () => {
    pins.BTN_PLAY = true;
    try { if (ctx.rd.isOn()) { ctx.rd.enable(false); ctx.Pip.audioStart('UI/RADIO_OFF.wav'); } else { ctx.rd.enable(true); ctx.Pip.audioStart('UI/RADIO_ON.wav'); } } finally { pins.BTN_PLAY = false; }
  };
  // Opening the app as the firmware does from INV > APPS: the menu's tick
  // stops, then the file is evaluated.
  world.openApp = () => { world.menuOff(); try { vm.runInContext(str(files['USER/crtline.js']), ctx); } catch (e) { world.uncaught.push({ t: now, e: 'APP: ' + e }); } world.run(0.12); };
  world.k1 = d => { Pip.emit('knob1', d); world.run(0.06); };
  world.k2 = d => { Pip.emit('knob2', d); world.run(0.06); };
  world.texts = () => bC.texts.map(t => t.s);
  world.lit = () => { const t = bC.texts.find(t => t.col === 0 && t.font === 18); return t ? t.s : ''; };
  world.has = s => bC.texts.some(t => t.s.indexOf(s) >= 0 && t.s.indexOf(s) + s.length <= t.s.length);
  world.goto = label => { for (let i = 0; i < 24; i++) { if (world.lit().slice(0, label.length) === label) return true; world.k1(-1); } return false; };
  world.press = label => { if (!world.goto(label)) return false; world.run(0.05); world.k1(0); return true; };
  world.wav = wavInfo; world.pcmWav = pcmWav; world.adpcmWav = adpcmWav;
  return world;
}
module.exports = { make, wavInfo, pcmWav, adpcmWav, STEP, RING };
