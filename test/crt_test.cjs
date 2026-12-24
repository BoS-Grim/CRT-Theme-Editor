// CRT Theme Editor: simulator test for the built app and hum routine.
//
//   node crt_test.cjs [folder with crtline.js and CRTLINE/HUM.js] [folder with the optional sounds]
//
// From the repository root the defaults work: sdcard/USER and
// optional-sounds/USER/CRTLINE. It runs the two built files unchanged on the
// model in crt_sim.cjs and checks the app's menu, colour tables and saves,
// the line over the bars, and the hum (start, clicks, other sounds, pieces
// under music, radio button, memory, error catches).
//
// Written 2026-12-20 for 1.7.0 to replace a test that was lost; now at 1.7.1
// (hum routine 28, bars routine 6). Where a number comes from the user's Pip-Boy it says
// "device"; everything else is what the code is meant to do, read from the
// source and the README. A simulator cannot show how the line looks or how
// the hum sounds.
const path = require('path'), fs = require('fs');
const { make, STEP } = require('./crt_sim.cjs');
const ROOT = path.join(__dirname, '..');
const pick = (a, l) => a || l.find(p => fs.existsSync(p)) || l[0];
const DIR = pick(process.argv[2], [path.join(ROOT, 'sdcard/USER'), path.join(ROOT, 'repo/sdcard/USER')]);
const SND = pick(process.argv[3], [path.join(ROOT, 'optional-sounds/USER/CRTLINE'), path.join(ROOT, 'repo/optional-sounds/USER/CRTLINE')]);
let pass = 0, fail = 0, group = '';
const failed = [];
function ok(c, m, d) { if (c) pass++; else { fail++; failed.push(group + ': ' + m); console.log('FAIL [' + group + '] ' + m + (d !== undefined ? '  -> ' + d : '')); } }
function sect(n) { group = n; }
// A fault the test knows about and reports without failing (set CRT_STRICT=1 to make these fail).
const knownIssues = [];
function known(c, m) { if (c) pass++; else if (process.env.CRT_STRICT) ok(false, m); else knownIssues.push(group + ': ' + m); }
const SET = 'USER/CRTLINE/SET.JSON';
const W = (o) => make(Object.assign({ dir: DIR, soundDir: SND }, o || {}));
const withSet = (s, o) => W(Object.assign({}, o || {}, { files: Object.assign({ [SET]: JSON.stringify(s) }, (o && o.files) || {}) }));
const last = a => a[a.length - 1];
const b64 = t => Buffer.from(new Uint16Array(t).buffer).toString('base64');
const rgb = v => [(v >> 11) / 31, ((v >> 5) & 63) / 63, (v & 31) / 31];
const lum = v => { const c = rgb(v); return c[0] + c[1] + c[2]; };
const clean = (w, m) => ok(w.uncaught.length === 0, m || 'no error reached the firmware', JSON.stringify(w.uncaught));
const hash = p => { let h = 0; for (const t of p) for (const v of t) h = (h * 31 + v) >>> 0; return h; };
const starts = (w, from) => w.audio.calls.filter(c => c.op === 'start' && c.t >= (from || 0));
const stops = (w, from) => w.audio.calls.filter(c => c.op === 'stop' && c.t >= (from || 0));
const humOn = w => { const s = w.audio.stream; return !!(s && /HUM\d\d\.wav$/.test(s.path) && s.repeat); };
// The hum's loop or its opening.
const sounding = w => { const s = w.audio.stream; return humOn(w) || !!(s && /OPEN\d\d\.wav$/.test(s.path)); };
const HUMSET = { s: 3, g: 1, b: 0, h: 1, p: 0, v: 0, a: 0, r: 0 };
// A world with the hum saved ON and already looping.
function humming(set, o) { const w = withSet(Object.assign({}, HUMSET, set || {}), o); w.openApp(); w.run(4.5); return w; }
function closeApp(w) { w.Pip.remove(); delete w.Pip.remove; w.menuOn(); w.run(0.2); }

// ---------------------------------------------------------------- the app
sect('first run');
{
  const w = W({ sounds: false });
  w.openApp();
  clean(w);
  ok(w.lit() === 'STYLE: BALANCED', 'starts on BALANCED', w.lit());
  ok(w.has('GLOW ON BLACK: LOW'), 'glow starts LOW');
  ok(w.palettes.length === 1 && w.palettes[0].length === 4 && w.palettes[0].every(t => t.length === 16), 'four tables of 16 set once on opening');
  ok(w.bH.flips === 1 && w.bF.flips === 1, 'header and footer sent again with the new colours', w.bH.flips + ' ' + w.bF.flips);
  const f0 = w.bC.flips; w.run(1);
  ok(w.bC.flips - f0 === 20, 'content sent 20 times a second', w.bC.flips - f0);
  ok(!w.files[SET] && w.saves === 0 && w.ctx.settings.palette === undefined, 'nothing saved by just opening');
  const seen = []; for (let i = 0; i < 7; i++) { seen.push(w.lit()); w.k1(-1); }
  ok(seen.join('|') === 'STYLE: BALANCED|GLOW ON BLACK: LOW|LINE COLOUR: THEME|LINE OVER TOP AND BOTTOM BARS: OFF|SAVE AND EXIT|EXIT WITHOUT SAVING|FREE MEMORY AND EXIT', 'seven rows without the hum files, in order', seen.join('|'));
  ok(w.lit() === 'STYLE: BALANCED', 'the list wraps round');
  w.k1(1); ok(w.lit() === 'FREE MEMORY AND EXIT', 'left wheel up moves to the row above');
  w.k2(1); ok(w.lit() === 'STYLE: BALANCED', 'top wheel moves between rows too');
  const n = w.palettes.length; w.k2(1); w.k2(-1);
  ok(w.palettes.length === n, 'the top wheel never changes a value');
  ok(w.bC.texts.every(t => t.s.length * (t.font === 18 ? 9 : 8) <= 352), 'every line fits between the rounded corners');
}
sect('rows with the hum files');
{
  const w = W(); w.openApp();
  const seen = []; for (let i = 0; i < 12; i++) { seen.push(w.lit().split(':')[0]); w.k1(-1); }
  ok(seen.join('|') === 'STYLE|GLOW ON BLACK|LINE COLOUR|LINE OVER TOP AND BOTTOM BARS|CRT HUM|HUM VOLUME|HUM PITCH|SOUNDS OVER HUM|RADIO BUTTON|SAVE AND EXIT|EXIT WITHOUT SAVING|FREE MEMORY AND EXIT', 'twelve rows with the hum files', seen.join('|'));
  ok(w.goto('HUM VOLUME') && w.lit() === 'HUM VOLUME: 3 OF 5', 'volume starts at 3 of 5', w.lit());
  clean(w);
}
sect('colour tables');
{
  // device: read from the user's Pip-Boy on 2026-12-20 (settings.palette
  // with BALANCED, glow LOW and theme 255,143,0 saved by the app there).
  const DEV = ['AABAEIAg4DAgQWBRwGEAcmCKoJrgqkC7gMsh5KL8Q/0=', 'AAAgCEAQYBiAIKAo4DAAOSBBQElgUaBZwGEhcoKKA5s=', 'IAiAIOAwIEFgUcBhAHJgiqCa4KpAu4DL4Nth9AL9g/0=', 'IAiAGKAo4DAgQWBRoFnAaQByQIKAksCa4Kphu+LTY9w='];
  const w = withSet({ s: 3, g: 1, b: 0, h: 0, c: 0, cc: [255, 0, 68] }, { sounds: false });
  w.openApp();
  ok(last(w.palettes).map(b64).join(',') === DEV.join(','), 'BALANCED, glow LOW, amber theme: the tables are the ones the device stored');
  // Each style in turn, from BALANCED: ORIGINAL, PURE COLOUR, BRIGHT ROWS.
  const T = {}; T[3] = last(w.palettes);
  w.goto('STYLE');
  for (const s of [0, 1, 2]) { w.k1(0); T[s] = last(w.palettes); }
  ok(w.lit() === 'STYLE: BRIGHT ROWS', 'a press steps the style', w.lit());
  const O = T[0];
  ok(O[0][0] === 0 && O[1][0] === 0 && O[2][0] === 0, 'ORIGINAL: black stays black, in the line too');
  ok(O[0][15] === w.g.toColor(1, 143 / 255 + 0.1, 0.1), 'ORIGINAL: top shade is the theme colour with the stock touch of white');
  ok([5, 9, 12].every(b => { const a = rgb(O[0][b]), l = rgb(O[2][b]); return l[0] >= a[0] && l[1] >= a[1] && l[2] > a[2]; }), 'ORIGINAL: the line adds blue to an amber theme (it whitens)');
  ok(O[1].every((v, b) => lum(v) <= lum(O[0][b])), 'ORIGINAL: dim rows are no brighter than bright rows');
  const P = T[1];
  ok([3, 6, 9, 12, 15].every(b => Math.abs(rgb(P[0][b])[0] / rgb(O[0][b])[0] - 0.85) < 0.06), 'PURE COLOUR: the picture is 15% dimmer', [3, 6, 9, 12, 15].map(b => (rgb(P[0][b])[0] / rgb(O[0][b])[0]).toFixed(2)).join(' '));
  ok([6, 9, 12, 15].every(b => lum(P[2][b]) > lum(P[0][b]) && lum(P[2][b]) <= lum(O[2][b]) + 0.05), 'PURE COLOUR: the line lifts the picture back toward full, never past the stock line');
  const B = T[2];
  ok(B[0].join() === O[0].join() && B[1].join() === O[1].join(), 'BRIGHT ROWS: outside the line it is the stock picture');
  ok(B[3].join() === B[2].join(), 'BRIGHT ROWS: inside the line the dim rows rise all the way to the bright ones');
  const L = T[3];
  ok(L[0].join() === O[0].join() && L[1].join() === O[1].join(), 'BALANCED: outside the line it is the stock picture');
  ok([2, 5, 8, 11].every(b => lum(L[3][b]) > lum(L[1][b]) && lum(L[3][b]) < lum(L[2][b])), 'BALANCED: inside the line the dim rows rise part of the way');
  ok([2, 5, 8, 11].every(b => Math.abs(rgb(L[2][b])[0] - rgb(O[0][b + 1])[0]) < 0.04), 'BALANCED: inside the line each shade goes up one step');
  for (const s of [1, 2, 3]) ok(T[s][2].every(v => (v & 31) === 0 || rgb(v)[2] <= 0.11) && T[s][2].slice(0, 13).every(v => (v & 31) === 0), ['', 'PURE COLOUR', 'BRIGHT ROWS', 'BALANCED'][s] + ': the line adds no blue to an amber theme below the top shades');
  // Glow on black.
  w.goto('STYLE'); w.k1(0); w.k1(0); w.k1(0);  // BRIGHT ROWS -> BALANCED -> ORIGINAL -> PURE COLOUR
  w.goto('GLOW ON BLACK'); const gl = {};
  for (let i = 0; i < 3; i++) { gl[w.lit().split(': ')[1]] = last(w.palettes); w.k1(0); }
  ok(gl.OFF && gl.LOW && gl.HIGH, 'glow steps OFF, LOW, HIGH', Object.keys(gl).join());
  ok(gl.OFF[2][0] === 0 && gl.OFF[3][0] === 0, 'glow OFF: black stays black in the line');
  ok(lum(gl.LOW[2][0]) > 0 && lum(gl.HIGH[2][0]) > lum(gl.LOW[2][0]), 'glow LOW and HIGH light the black inside the line, HIGH more');
  ok(gl.LOW[0][0] === 0 && gl.HIGH[0][0] === 0, 'outside the line black stays black with any glow');
  ok((gl.HIGH[2][0] & 31) === 0, 'the glow is in the theme colour (no blue for amber)');
  w.goto('STYLE'); w.k1(0); w.k1(0); w.k1(0);  // back round to ORIGINAL
  ok(w.lit() === 'STYLE: ORIGINAL' && w.has('GLOW ON BLACK: -'), 'ORIGINAL shows no glow value', w.lit());
  const n = w.palettes.length; w.goto('GLOW ON BLACK'); w.k1(0);
  ok(w.palettes.length === n, 'a press on the glow row does nothing with ORIGINAL');
  clean(w);
  // Regression: every style and glow for the amber theme, as 1.7.0 builds
  // them (the BALANCED/LOW one is the device's, checked above).
  const GOLD = { '0,0': 0, '1,0': 0, '1,1': 0, '1,2': 0, '2,0': 0, '2,1': 0, '2,2': 0, '3,0': 0, '3,1': 0, '3,2': 0 };
  const got = {};
  for (const k of Object.keys(GOLD)) { const [s, g] = k.split(',').map(Number); const x = withSet({ s, g }, { sounds: false }); x.openApp(); got[k] = hash(last(x.palettes)); }
  const want = {"0,0":2309210122,"1,0":1011415300,"1,1":4143778084,"1,2":3562433668,"2,0":3742484168,"2,1":2765991624,"2,2":2954765832,"3,0":2952847976,"3,1":4180838952,"3,2":2341853608};
  if (process.env.CRT_GOLD) console.log('GOLD ' + JSON.stringify(got));
  else ok(JSON.stringify(got) === JSON.stringify(want), 'tables for every style and glow are unchanged from 1.7.0', JSON.stringify(got));
  // No theme saved by the colour menu: stock green.
  const x = W({ sounds: false, settings: {} }); x.openApp();
  ok(last(x.palettes)[0][15] === x.g.toColor(0.1, 1, 0.1) && x.uncaught.length === 0, 'no saved theme colour: stock green is used');
  const y = W({ sounds: false, settings: { color: { r: 10, g: 20, b: 5 } } }); y.openApp();
  ok(last(y.palettes)[0][15] === y.g.toColor(0.1, 1, 0.1), 'a theme darker than the firmware accepts counts as stock green');
}
sect('line colour');
{
  const w = W({ sounds: false }); w.openApp();
  const base = last(w.palettes);
  w.press('LINE COLOUR');
  ok(w.lit() === 'LINE COLOUR: CUSTOM', 'a press switches to CUSTOM', w.lit());
  const seen = []; for (let i = 0; i < 4; i++) { w.k1(-1); seen.push(w.lit()); }
  ok(seen.join('|') === 'LINE RED: 255|LINE GREEN: 136|LINE BLUE: 0|LINE OVER TOP AND BOTTOM BARS: OFF', 'three colour rows appear, starting at the theme colour in steps of 17', seen.join('|'));
  ok(last(w.palettes)[0].join() === base[0].join() && last(w.palettes)[1].join() === base[1].join(), 'outside the line nothing changes');
  w.goto('LINE BLUE'); w.run(0.05); w.k1(0);
  ok(w.lit() === '< LINE BLUE: 0 >' && w.has('WHEELS: CHANGE'), 'a press on a colour row starts changing it', w.lit());
  const n = w.palettes.length;
  for (let i = 0; i < 5; i++) { w.Pip.emit('knob2', 1); }
  ok(w.palettes.length === n, 'turning does not rebuild the tables on every click');
  w.run(0.06);
  ok(w.palettes.length === n + 1 && w.lit() === '< LINE BLUE: 85 >', 'the tables are set once, at the next 50 ms send', w.palettes.length - n + ' ' + w.lit());
  ok((last(w.palettes)[2][10] & 31) > 0, 'the line takes on the chosen blue');
  for (let i = 0; i < 20; i++) w.k1(1);
  ok(w.lit() === '< LINE BLUE: 255 >', 'a colour stops at 255', w.lit());
  for (let i = 0; i < 20; i++) w.k1(-1);
  ok(w.lit() === '< LINE BLUE: 0 >', 'and at 0', w.lit());
  w.k1(0); ok(w.lit() === 'LINE BLUE: 0', 'a press ends the change');
  // Black and white.
  for (const r of ['LINE RED', 'LINE GREEN']) { w.goto(r); w.run(0.05); w.k1(0); for (let i = 0; i < 16; i++) w.k1(-1); w.k1(0); }
  ok(w.goto('LINE COLOUR') && w.lit() === 'LINE COLOUR: BLACK', 'all three at 0 reads BLACK', w.lit());
  const blk = last(w.palettes);
  ok([4, 8, 12, 15].every(b => lum(blk[2][b]) < lum(blk[0][b])), 'a black line darkens the picture it crosses');
  for (const r of ['LINE RED', 'LINE GREEN', 'LINE BLUE']) { w.goto(r); w.run(0.05); w.k1(0); for (let i = 0; i < 16; i++) w.k1(1); w.k1(0); }
  ok(w.goto('LINE COLOUR') && w.lit() === 'LINE COLOUR: WHITE', 'all three at 255 reads WHITE', w.lit());
  ok([4, 8, 12].every(b => (last(w.palettes)[2][b] & 31) > 0), 'a white line is pale');
  w.press('SAVE AND EXIT'); w.run(0.1);
  const s = JSON.parse(w.files[SET]);
  ok(s.c === 1 && s.cc.join() === '255,255,255', 'the custom colour is saved', w.files[SET].toString());
  clean(w);
  const x = withSet({ s: 3, g: 1, c: 1, cc: [255, 0, 68] }, { sounds: false }); x.openApp();
  ok(x.goto('LINE COLOUR') && x.lit() === 'LINE COLOUR: CUSTOM' && x.goto('LINE BLUE') && x.lit() === 'LINE BLUE: 68', 'a saved colour comes back', x.lit());
  const z = withSet({ s: 3, g: 1, c: 0, cc: [255, 0, 68] }, { sounds: false }); z.openApp();
  ok(z.goto('LINE COLOUR') && z.lit() === 'LINE COLOUR: THEME', 'saved as THEME it stays THEME, the colour kept for later');
  z.k1(0); ok(z.goto('LINE BLUE') && z.lit() === 'LINE BLUE: 68', 'and CUSTOM brings the kept colour back', z.lit());
  const bad = withSet({ s: 3, g: 1, c: 1, cc: [255, 300, 1.5] }, { sounds: false }); bad.openApp();
  ok(bad.goto('LINE COLOUR') && bad.lit() === 'LINE COLOUR: THEME' && bad.uncaught.length === 0, 'a saved colour out of range is ignored');
}
sect('save, exit and undo');
{
  const w = W({ sounds: false }); w.openApp();
  w.press('STYLE');  // ORIGINAL
  w.press('STYLE');  // PURE COLOUR
  const shown = last(w.palettes);
  w.press('SAVE AND EXIT'); w.run(0.1);
  ok(w.saves === 1, 'SAVE AND EXIT stores the OS settings once');
  ok(w.ctx.settings.palette === shown.map(b64).join(','), 'the palette stored is the one on screen, as four base64 tables');
  ok(w.files[SET] && JSON.stringify(JSON.parse(w.files[SET])) === JSON.stringify({ s: 1, g: 1, b: 0, h: 0, p: 0, v: 2, a: 0, r: 0 }), 'SET.JSON holds the choice', String(w.files[SET]));
  ok(w.log.join() === 'showMainMenu,submenuApps', 'then back to the apps list', w.log.join());
  ok(w.Pip.remove === undefined && Object.values(w.listeners()).every(l => !l.length), 'listeners removed and Pip.remove cleared');
  ok(w.timers.filter(t => t.f.name !== 'menuTick').length === 0, 'no timer of the app left', w.timers.length);
  ok(last(w.palettes) === shown, 'a saved look is not undone on the way out');
  clean(w);
  // ORIGINAL saved. With a theme colour from the colour menu the stock
  // tables for that colour are stored; with none, the stored palette is
  // removed (the firmware then builds its own).
  const o = W({ sounds: false }); o.openApp(); o.press('STYLE'); const stockTables = last(o.palettes); o.press('SAVE AND EXIT'); o.run(0.1);
  ok(o.ctx.settings.palette === stockTables.map(b64).join(',') && o.saves === 1, 'saving ORIGINAL with a theme colour stores the stock tables for it');
  const o2 = W({ sounds: false, settings: { palette: 'AAAA' } }); o2.openApp(); o2.press('STYLE'); o2.press('SAVE AND EXIT'); o2.run(0.1);
  ok(o2.ctx.settings.palette === undefined && o2.saves === 1, 'saving ORIGINAL with no theme colour removes the stored palette');
  // Every way out without saving puts the stored look back.
  const stored = withSet({ s: 2, g: 0 }, { sounds: false }); stored.openApp(); stored.press('SAVE AND EXIT'); stored.run(0.1);
  const keep = stored.ctx.settings.palette;
  const ways = {
    'EXIT WITHOUT SAVING': w => { w.press('EXIT WITHOUT SAVING'); w.run(0.1); },
    'the mode dial (Pip.remove)': w => { w.Pip.remove(); },
    'sleep': w => { w.Pip.sleeping = true; w.run(0.1); },
    'the power button': w => { w.pins.BTN_POWER = true; w.run(0.1); },
  };
  for (const k of Object.keys(ways)) {
    const x = withSet({ s: 2, g: 0 }, { sounds: false, settings: { color: { r: 255, g: 143, b: 0, scanline: 128, overscan: 128 }, palette: keep } });
    x.openApp(); x.press('STYLE'); x.press('STYLE');
    ways[k](x);
    ok(last(x.palettes).map(b64).join(',') === keep, k + ': the stored look is put back');
    ok(x.saves === 0 && x.ctx.settings.palette === keep && JSON.parse(x.files[SET]).s === 2, k + ': nothing saved');
    ok(Object.values(x.listeners()).every(l => !l.length) && x.timers.filter(t => t.f.name !== 'menuTick').length === 0, k + ': the app is fully closed');
    clean(x, k + ': no error');
  }
  const none = W({ sounds: false }); none.openApp(); none.press('STYLE'); const stockT = last(none.palettes); none.press('STYLE'); none.Pip.remove();
  ok(last(none.palettes).join() === stockT.join(), 'with no stored palette, undo sets the stock tables');
  for (const bp of ['AAAAAAAA,AAAAAAAA', 'AAAAAAAA,AAAAAAAA,AAAAAAAA,AAAAAAAA']) { const badp = W({ sounds: false, settings: { color: { r: 255, g: 143, b: 0 }, palette: bp } }); badp.openApp(); badp.press('STYLE'); const st = last(badp.palettes); badp.press('STYLE'); badp.Pip.remove();
    ok(badp.uncaught.length === 0 && last(badp.palettes).join() === st.join(), 'a stored palette that is not four tables of 16 is not used (' + bp.split(',').length + ' tables of 3): the stock tables are set'); }
  // A card that cannot be written.
  const c = W({ sounds: false }); c.openApp(); c.cardFails = true; c.press('SAVE AND EXIT'); c.run(0.1);
  ok(c.has('COULD NOT SAVE (NO SD CARD?)') && c.Pip.remove && c.log.length === 0, 'a failed save says so and the app stays open');
  ok(c.prints.some(p => /save failed/.test(p)), 'and the console says why');
  clean(c);
}
sect('saved choice');
{
  const w = withSet({ s: 1, g: 2, b: 1, h: 1, p: 2, v: 4, a: 1, r: 1 }); w.openApp(); w.run(0.2);
  const t = []; for (let i = 0; i < 12; i++) { t.push(w.lit()); w.k1(-1); }
  ok(t.join('|') === 'STYLE: PURE COLOUR|GLOW ON BLACK: HIGH|LINE COLOUR: THEME|LINE OVER TOP AND BOTTOM BARS: ON|CRT HUM: ON|HUM VOLUME: 5 OF 5|HUM PITCH: HIGHER|SOUNDS OVER HUM: ALL SOUNDS|RADIO BUTTON: LIGHT ONLY|SAVE AND EXIT|EXIT WITHOUT SAVING|FREE MEMORY AND EXIT', 'every saved value is shown', t.join('|'));
  ok(w.Pip.humCfg && w.Pip.humCfg.f === 'USER/CRTLINE/HUM35.wav' && w.Pip.humCfg.o === 'USER/CRTLINE/OPEN35.wav' && w.Pip.humCfg.k === 'USER/CRTLINE/CHK35.bin' && w.Pip.humCfg.a === 1 && w.Pip.humCfg.r === 1, 'the hum is told pitch 3, volume 5, ALL SOUNDS, LIGHT ONLY', JSON.stringify(w.Pip.humCfg));
  ok(w.Pip.humCfg.n === 28 && w.Pip.humCfg.H === 4082 && Math.abs(w.Pip.humCfg.d - 2.3811) < 1e-9, 'with that pitch\'s pieces and opening length');
  clean(w);
  for (const p of [0, 1, 2]) {
    const x = withSet(Object.assign({}, HUMSET, { p })); x.openApp();
    const c = x.Pip.humCfg, chk = x.files[c.k];
    ok(chk.length === c.n * 2800 * 1 || chk.length === c.n * 2800, 'pitch ' + (p + 1) + ': the pieces file holds exactly the ' + c.n + ' pieces the app names', chk.length + ' vs ' + c.n * 2800);
    const loop = x.wav(x.files[c.f]);
    ok(Math.abs(loop.samples - c.n * c.H) < 2100, 'pitch ' + (p + 1) + ': pieces times spacing is the loop\'s length', loop.samples + ' vs ' + (c.n * c.H).toFixed(0));
  }
  const bad = withSet({ s: 9, g: -1, b: 1, h: 0, p: 7, v: 9 }, {}); bad.openApp();
  ok(bad.lit() === 'STYLE: BALANCED' && bad.has('GLOW ON BLACK: LOW') && bad.goto('HUM VOLUME') && bad.lit() === 'HUM VOLUME: 3 OF 5' && bad.goto('HUM PITCH') && bad.lit() === 'HUM PITCH: ORIGINAL', 'values out of range fall back to the defaults', bad.lit());
  const junk = W({ files: { [SET]: '{not json' } }); junk.openApp();
  ok(junk.lit() === 'STYLE: BALANCED' && junk.uncaught.length === 0 && junk.prints.some(p => /saved choice not read/.test(p)), 'an unreadable SET.JSON is reported and the defaults used');
  const old = withSet({ s: 2, g: 0 }); old.openApp();
  ok(old.lit() === 'STYLE: BRIGHT ROWS' && old.goto('CRT HUM') && old.lit() === 'CRT HUM: OFF', 'a 1.0.0 file with only style and glow still loads');
}
sect('other inputs');
{
  const w = W({ sounds: false }); w.openApp();
  w.Pip.emit('knob1', -1); w.Pip.emit('knob1', -1);
  ok(w.lit() === 'GLOW ON BLACK: LOW', 'a second left-wheel event within 0.03 s is ignored', w.lit());
  const b = []; for (let i = 0; i < 6; i++) { w.Pip.emit('torch'); b.push(w.Pip.brightness); }
  ok(b.join() === '15,20,1,5,10,15' && w.brightSet === 6, 'the torch button cycles brightness 1, 5, 10, 15, 20', b.join());
  const n = W({ sounds: false }); delete n.Pip.setPalette; n.openApp();
  ok(n.has('THIS FIRMWARE CANNOT') && n.palettes.length === 0, 'a firmware without Pip.setPalette gets a message');
  n.k1(-1); n.k1(0); n.run(0.1);
  ok(n.log.join() === 'showMainMenu,submenuApps' && n.uncaught.length === 0, 'and a press exits');
  const r = W({ sounds: false }); delete r.ctx.submenuApps; r.openApp(); r.press('EXIT WITHOUT SAVING'); r.run(0.1);
  ok(r.log.join() === 'REBOOT', 'without the apps list function, exit restarts the Pip-Boy', r.log.join());
  const prev = W({ sounds: false }); let closed = 0; prev.Pip.remove = () => closed++; prev.Pip.removeSubmenu = () => closed += 10; prev.openApp();
  ok(closed === 11, 'whatever was open before is closed first');
}
sect('hum warning');
{
  const w = W(); w.openApp();
  w.press('CRT HUM');
  ok(w.has('CRT HUM USES MEMORY') && w.has('TURN THE HUM ON?') && w.lit() === 'NO', 'turning the hum on asks first, with NO lit', w.lit());
  ok(!w.Pip.humWant && w.timers.every(t => typeof t.f !== 'string'), 'nothing started by the question');
  w.Pip.emit('knob1', 0);
  ok(w.has('TURN THE HUM ON?'), 'a press within 0.35 s of it opening is ignored');
  w.run(0.5); w.k1(0);
  ok(!w.has('TURN THE HUM ON?') && w.lit() === 'CRT HUM: OFF' && !w.Pip.humWant, 'NO leaves the hum off');
  w.run(0.5); w.k1(0); w.run(0.5); w.k1(1); ok(w.lit() === 'YES', 'the left wheel moves to YES'); w.k1(1); ok(w.lit() === 'NO', 'and back'); w.k2(1); ok(w.lit() === 'YES', 'the top wheel too');
  w.k1(0); w.run(0.3);
  ok(w.lit() === 'CRT HUM: ON' && w.Pip.humWant === true && typeof w.Pip.humTick === 'function', 'YES turns it on and the routine starts');
  w.run(0.3); w.k1(0);
  ok(w.lit() === 'CRT HUM: OFF' && !w.has('TURN THE HUM ON?') && !w.Pip.humTick, 'turning it off does not ask, and the routine is gone');
  clean(w);
  const s = withSet(HUMSET); s.openApp();
  ok(!s.has('TURN THE HUM ON?') && s.Pip.humWant === true, 'a hum saved ON starts without asking');
  const m = W(); m.openApp(); m.press('CRT HUM'); m.Pip.remove();
  ok(!m.Pip.humWant && m.uncaught.length === 0, 'leaving with the question up starts nothing');
}

// ---------------------------------------------------- line over the bars
const sweep = (w, sec) => { const t = w.now; w.run(sec || 5.3334); const b = w.blits.filter(x => x.t >= t); return { header: b.filter(x => x.what === 'header').length, footer: b.filter(x => x.what === 'footer').length, a: b.filter(x => x.what === 'stripA').length, b: b.filter(x => x.what === 'stripB').length, other: b.filter(x => x.what === 'other').length }; };
function barsWorld(o) { const w = withSet({ s: 3, g: 1, b: 1 }, Object.assign({ sounds: false }, o || {})); w.realCheck = w.ctx.checkMode; w.openApp(); w.run(0.2); return w; }
sect('line over the bars');
{
  const w = barsWorld();
  ok(w.Pip.barVer === 6 && typeof w.Pip.barSend === 'function', 'saved ON: the routine starts when the app opens (version 6)');
  ok(w.ctx.checkMode === w.Pip.barWrap && w.Pip.barWrap.stock === w.realCheck, 'it wraps the menu tick and keeps the stock one');
  const inApp = sweep(w);
  ok(inApp.header > 40 && inApp.footer > 40, 'while the app is open it sends the bars itself', JSON.stringify(inApp));
  const send = w.Pip.barSend;
  closeApp(w); w.page(2, 2);
  const c0 = w.checkCalls, s = sweep(w);
  // device (README, 1.3.0): about 50 header and 48 footer sends a sweep.
  ok(s.header >= 48 && s.header <= 53 && s.footer >= 45 && s.footer <= 50, 'INV > APPS: about 50 header and 48 footer sends in one sweep, as measured on the device', JSON.stringify(s));
  ok(s.a === s.header && s.b === s.footer && s.other === 0, 'each with its black strip, and nothing else', JSON.stringify(s));
  ok(w.checkCalls - c0 >= 106 && w.checkCalls - c0 <= 107, 'the stock menu tick still runs 20 times a second', w.checkCalls - c0);
  ok(w.blits.every(b => !b.noScan), 'sent with the scan effect on');
  for (const [m, sm, name] of [[2, 0, 'INV > ATTACHMENTS'], [2, 1, 'INV > APPAREL'], [2, 5, 'INV > SERIAL'], [3, 0, 'DATA > CLOCK'], [3, 2, 'DATA > LISTS'], [3, 4, 'DATA > MAINTENANCE'], [5, 0, 'RADIO']]) { w.page(m, sm); const x = sweep(w); ok(x.header > 40 && x.footer > 40, name + ': the line crosses the bars', JSON.stringify(x)); }
  for (const [m, sm, name] of [[1, 0, 'STAT'], [4, 0, 'MAP'], [2, 3, 'INV > AID'], [2, 4, 'INV > ID'], [3, 1, 'DATA > STATS'], [3, 3, 'DATA > FEEDS'], [2, 9, 'a page past the end of the list'], [7, 0, 'a mode this firmware does not have']]) { w.page(m, sm); const x = sweep(w); ok(x.header + x.footer + x.a + x.b === 0, name + ': left exactly as the firmware draws it', JSON.stringify(x)); }
  w.ctx.MODEINFO[2].submenu = { PS: 1, APP: 1, 'APPS ': 1 };
  for (const sm of [0, 1, 2]) { w.page(2, sm); const x = sweep(w, 2); ok(x.header + x.footer === 0, 'a page whose name only looks like an allowed one ("' + Object.keys(w.ctx.MODEINFO[2].submenu)[sm] + '") is left alone', JSON.stringify(x)); }
  w.ctx.MODEINFO[2].submenu = { ATTACHMENTS: 1, APPAREL: 1, APPS: 1, AID: 1, ID: 1, SERIAL: 1 };
  // A video or a hidden footer on an allowed page.
  w.page(2, 2); w.run(0.2);
  w.stock.videoStart('VID/SILENT.avi'); let x = sweep(w);
  ok(x.header + x.footer === 0, 'a video on an allowed page stops the sends', JSON.stringify(x));
  w.videoEnd(); x = sweep(w);
  ok(x.header + x.footer === 0, 'and they stay stopped on that page after the video ends', JSON.stringify(x));
  w.page(2, 2); x = sweep(w);
  ok(x.header > 40, 'until the page changes', JSON.stringify(x));
  w.Pip.hideFooter = true; x = sweep(w, 2); ok(x.header + x.footer === 0, 'a hidden footer stops the sends'); w.Pip.hideFooter = false;
  // The same function object used again for another page.
  const fn = w.page(2, 2); w.run(0.3); w.page(2, 3); w.run(0.3); w.page(2, 2, fn); x = sweep(w);
  ok(x.header > 40, 'a page function the firmware uses again still counts as a new page', JSON.stringify(x));
  w.page(2, 3, null); x = sweep(w, 2); ok(x.header + x.footer === 0 && w.uncaught.length === 0, 'a page with no remove function is handled (AID: nothing sent)');
  w.page(2, 2); w.Pip.sleeping = true; x = sweep(w, 2); ok(x.header + x.footer === 0, 'nothing is sent in sleep'); w.Pip.sleeping = false;
  clean(w);
  // Audio alone is not a video.
  w.page(2, 2); w.stock.audioStart('GAME/MUSIC16.wav'); x = sweep(w, 3); ok(x.header + x.footer > 20, 'a sound playing does not stop the sends', JSON.stringify(x)); w.stock.audioStop();
  // Opening the app again keeps the same routine.
  w.openApp(); w.run(0.2);
  ok(w.Pip.barSend === send && w.ctx.checkMode === w.Pip.barWrap && w.Pip.barWrap.stock === w.realCheck, 'opening the app again does not wrap a second time');
  w.press('LINE OVER TOP AND BOTTOM BARS'); w.run(0.1);
  ok(w.ctx.checkMode === w.realCheck && !w.Pip.barSend && !w.Pip.barWrap && !w.Pip.barVer && !w.Pip.barWant, 'OFF puts the stock menu tick back and removes the routine');
  ok(w.g.rects.some(r => r[0] === 0 && r[2] === 58 && r[4] === 64) && w.g.rects.some(r => r[0] === 0 && r[2] === 275 && r[4] === 289), 'and blacks out the rows it had lit');
  w.Pip.remove();
  ok(typeof w.Pip.barSend === 'function' || w.timers.some(t => typeof t.f === 'string'), 'leaving without saving turns the saved ON back on');
  w.run(0.1); ok(w.ctx.checkMode === w.Pip.barWrap, 'and the routine is wrapped in again');
  clean(w);
}
sect('bars: errors and other wrappers');
{
  const w = barsWorld(); closeApp(w); w.page(2, 2);
  w.blitThrows = true; const c0 = w.checkCalls; w.run(5.4);
  ok(w.uncaught.length === 0, 'a failing send never reaches the firmware', JSON.stringify(w.uncaught));
  ok(w.checkCalls - c0 >= 107, 'the stock menu tick ran every time', w.checkCalls - c0);
  ok(w.ctx.checkMode === w.realCheck && !w.Pip.barSend && !w.Pip.barVer, 'after three failed sends in a row the routine takes itself out');
  ok(/blit failed/.test(w.Pip.barErr), 'and keeps the error for the app to show', w.Pip.barErr);
  w.blitThrows = false;
  w.openApp();
  ok(w.has('LINE OVER BARS STOPPED AFTER AN ERROR') && w.prints.some(p => /blit failed/.test(p)) && w.Pip.barErr === undefined, 'the app says so once, and prints the error');
  w.run(0.2); ok(typeof w.Pip.barSend === 'function', 'and starts the routine again (saved ON)');
  w.Pip.remove(); delete w.Pip.remove; w.openApp();
  ok(!w.has('STOPPED AFTER AN ERROR'), 'the note is not shown a second time');
  // Two failures, a good send, two more: not three in a row.
  const v = barsWorld(); closeApp(v); v.page(2, 2);
  const real = v.Pip.blitImage; let bad = 0; v.Pip.blitImage = function () { if (Math.floor(v.now / 0.05 + 0.5) % 10 < 2) { bad++; throw new Error('now and then'); } return real.apply(this, arguments); };
  v.run(5.4);
  ok(bad >= 10 && typeof v.Pip.barSend === 'function' && v.ctx.checkMode === v.Pip.barWrap && v.uncaught.length === 0, 'failed sends that are never three in a row (' + bad + ' of them) leave the routine in');
  // The stock tick's own error is not hidden.
  const s = barsWorld(); closeApp(s); s.page(2, 2); s.checkThrows = true; s.run(0.11);
  ok(s.uncaught.length >= 1 && /stock checkMode failed/.test(s.uncaught[0].e), 'an error from the stock menu tick passes through unchanged');
  ok(typeof s.Pip.barSend === 'function', 'and is not counted against the routine');
  // Something else wraps the tick after the routine.
  const o = barsWorld(); closeApp(o); const inner = o.ctx.checkMode; let outerCalls = 0; const outer = function () { outerCalls++; inner(); }; o.ctx.checkMode = outer;
  o.openApp(); o.press('LINE OVER TOP AND BOTTOM BARS'); o.run(0.1); o.press('SAVE AND EXIT'); o.run(0.2); o.page(2, 2);
  const x = sweep(o);
  ok(o.ctx.checkMode === outer && outerCalls > 100, 'another app\'s wrapper put on later is left in place');
  ok(x.header + x.footer === 0 && o.uncaught.length === 0 && o.checkCalls > 100, 'and the routine underneath does nothing, while the stock tick still runs', JSON.stringify(x));
  // An older routine left in memory is replaced.
  const old = withSet({ s: 3, g: 1, b: 1 }, { sounds: false }); const st = old.ctx.checkMode; const ow = function () { st(); }; ow.stock = st; old.ctx.checkMode = ow; old.Pip.barWrap = ow; old.Pip.barSend = function () { old.oldSends = (old.oldSends || 0) + 1; }; old.Pip.barVer = 5; old.Pip.barWant = true;
  old.openApp(); old.run(0.2);
  ok(old.Pip.barVer === 6 && old.Pip.barWrap !== ow && old.Pip.barWrap.stock === st, 'a routine of an older version is taken out and the new one wraps the stock tick');
  clean(old);
  // FREE MEMORY AND EXIT.
  const f = barsWorld(); f.press('FREE MEMORY AND EXIT'); f.run(0.2);
  ok(f.ctx.checkMode === f.realCheck && !f.Pip.barSend && !f.Pip.barWant && JSON.parse(f.files[SET]).b === 1, 'FREE MEMORY AND EXIT removes the routine and leaves the saved choice ON');
  f.page(2, 2); const y = sweep(f); ok(y.header + y.footer === 0 && f.uncaught.length === 0, 'and the menu runs stock afterwards');
}

// ------------------------------------------------------------------ hum
sect('hum: start');
{
  const w = withSet(HUMSET); const t0 = w.now; w.openApp(); w.run(0.3);
  ok(w.Pip.humVer === 28 && typeof w.Pip.humTick === 'function' && typeof w.Pip.humOff === 'function', 'the routine is loaded from HUM.js (version 28)');
  ok(['audioStart', 'audioStartVar', 'audioStop', 'streamPlaying', 'videoStart'].every(k => w.Pip[k] !== w.stock[k]), 'the five sound and video functions are wrapped');
  ok(w.ctx.rd.enable.name === 'enable' && w.ctx.rd.isOn.name === 'isOn' && w.ctx.rd.seek.name === 'seek', 'the radio is left alone with RADIO BUTTON: RADIO');
  const c = w.audio.calls.filter(x => x.t >= t0).map(x => x.op + (x.path ? ' ' + x.path.split('/').pop() : '') + (x.repeat ? ' repeat' : ''));
  ok(c.join(', ') === 'start OPEN11.wav, stop, start OPEN11.wav', 'the opening is started, stopped and started (so the queue runs at its own rate)', c.join(', '));
  ok(w.audio.rate === 16000 && w.audio.wrongRate === 0, 'the queue runs at 16 kHz');
  ok(w.Pip.streamPlaying() == null && w.stock.streamPlaying() === 'audio', 'Pip.streamPlaying() does not count the hum');
  w.run(4.5);
  const loops = starts(w, t0).filter(x => /HUM11/.test(x.path));
  ok(loops.length === 1 && loops[0].repeat && loops[0].t - t0 < 3.4, 'the loop follows the opening once, set to repeat', loops.map(x => (x.t - t0).toFixed(2)).join());
  ok(stops(w, t0).length === 1 && w.audio.dry === 0, 'the opening is not cut and the queue never runs dry');
  w.run(30);
  ok(starts(w, t0).length === 3 && humOn(w) && w.audio.dry === 0, 'then only the loop plays, for as long as nothing else does');
  ok(w.Pip.streamPlaying() == null, 'and the Pip-Boy still looks silent to other apps');
  ok(w.defrags === 0, 'memory is never tidied (E.defrag)');
  clean(w);
  // The app opened again with the same choice: left playing.
  const n = w.audio.calls.length; closeApp(w); w.openApp(); w.run(0.5);
  ok(w.audio.calls.length === n && humOn(w), 'opening the app again does not restart a hum that is already playing');
  // A new choice is heard at once.
  const t1 = w.now; w.press('HUM VOLUME'); w.run(0.3);
  const c1 = w.audio.calls.filter(x => x.t >= t1 && x.op !== 'var').map(x => x.op + (x.path ? ' ' + x.path.split('/').pop() : '') + (x.repeat ? ' repeat' : ''));
  ok(c1.join(', ') === 'stop, start HUM12.wav, stop, start HUM12.wav repeat' || c1.join(', ') === 'stop, start HUM12.wav repeat', 'a new volume plays at once with its loop, no opening', c1.join(', '));
  w.press('HUM PITCH'); w.run(0.3);
  ok(humOn(w) && /HUM22/.test(w.audio.stream.path), 'a new pitch too', w.audio.stream && w.audio.stream.path);
  // Leaving without saving goes back to the saved choice.
  w.Pip.remove(); w.run(0.5);
  ok(humOn(w) && /HUM11/.test(w.audio.stream.path), 'leaving without saving puts the saved hum back', w.audio.stream && w.audio.stream.path);
  clean(w);
  // Missing files.
  const m = withSet(HUMSET, { files: { 'USER/CRTLINE/OPEN11.wav': null } }); m.openApp(); m.run(1);
  ok(humOn(m) && m.uncaught.length === 0, 'without the opening\'s file the loop plays');
  const m2 = withSet(Object.assign({}, HUMSET, { v: 1 }), { files: { 'USER/CRTLINE/OPEN12.wav': null, 'USER/CRTLINE/HUM12.wav': null } }); m2.openApp(); m2.run(6);
  ok(!m2.audio.stream && m2.uncaught.length === 0 && typeof m2.Pip.humTick === 'function', 'a choice whose files are missing stays silent, with no error');
  // An older routine is replaced.
  const o = withSet(HUMSET); let offs = 0; o.Pip.humTick = function () {}; o.Pip.humVer = 27; o.Pip.humOff = function () { offs++; delete o.Pip.humTick; delete o.Pip.humVer; delete o.Pip.humOff; };
  o.openApp(); o.run(0.5);
  ok(offs === 1 && o.Pip.humVer === 28, 'a routine of an older version is turned off and the new one loaded');
}
sect('hum: clicks');
{
  const w = humming();
  const t0 = w.now, m0 = w.audio.mixes.length;
  w.Pip.knob1Click(); w.run(0.3);
  const mx = w.audio.mixes.slice(m0);
  ok(mx.length === 1 && mx[0].overlap && mx[0].bytes === 3264 && mx[0].flat && mx[0].fit, 'a scroll click is mixed in over the hum from one flat block, inside what is queued', JSON.stringify(mx));
  ok(starts(w, t0).length === 0 && stops(w, t0).length === 0 && humOn(w), 'and the hum is not stopped');
  // A burst: the second lands while the first still sounds.
  const m1 = w.audio.mixes.length; w.Pip.knob1Click(); w.run(0.03); w.Pip.knob1Click(); w.run(0.03); w.Pip.knob1Click(); w.run(0.3);
  ok(w.audio.mixes.length - m1 === 1 && stops(w, t0).length === 0, 'clicks that come while the last one still sounds are left out, not piled up', w.audio.mixes.length - m1);
  for (let i = 0; i < 10; i++) { w.Pip.knob1Click(); w.run(0.15); }
  ok(w.audio.mixes.length - m1 === 11 && w.audio.overruns === 0 && stops(w, t0).length === 0 && humOn(w), 'ten clicks at scrolling speed are all mixed, none past the end of the queue', (w.audio.mixes.length - m1) + ' mixed, ' + w.audio.overruns + ' overruns');
  // device (README, 1.4.0): 10 of 10 clicks mixed without stopping the hum.
  // A tab click (11 KB) goes through the firmware's reader.
  const m2 = w.audio.mixes.length; w.Pip.audioStart('UI/ROT_H_1.wav'); w.run(0.5);
  ok(w.audio.mixes.length - m2 === 1 && last(w.audio.mixes).fit && stops(w, t0).length === 0, 'a tab click is mixed in when it comes back in one flat block');
  w.audioRead = 'pieces'; const t2 = w.now; w.Pip.audioStart('UI/ROT_H_1.wav'); w.run(0.05);
  ok(stops(w, t2).length === 1 && starts(w, t2).length === 1 && /ROT_H/.test(starts(w, t2)[0].path) && w.audio.overruns === 0, 'in pieces it is not mixed: the hum stops and the click plays by itself');
  w.run(2.5);
  const back = starts(w, t2).filter(x => /HUM11/.test(x.path) && x.repeat);
  ok(back.length === 1 && back[0].t - t2 >= 0.6 && back[0].t - t2 < 1.3, 'the hum is back about 0.6 s after a click', back.map(x => (x.t - t2).toFixed(2)).join());
  ok(!starts(w, t2).some(x => /OPEN/.test(x.path)), 'with its loop, not its opening');
  w.audioRead = 'flat';
  // A click right after the hum starts, before much is queued.
  const q = withSet(HUMSET); q.slowCard = true; q.openApp(); q.run(0.03);
  const qm = q.audio.mixes.length, queued = q.audio.queued, tq = q.now;
  q.Pip.knob1Click(); q.run(0.2);
  ok(queued < 1024 + 1632 && q.audio.mixes.length === qm && stops(q, tq).length === 0 && sounding(q), 'with little queued yet (' + queued + ' samples, a slow card) a click is left out and the hum plays on');
  ok(q.audio.overruns === 0, 'nothing is mixed past the end of the queue');
  q.run(2); const qm2 = q.audio.mixes.length; q.Pip.knob1Click(); q.run(0.2);
  ok(q.audio.mixes.length === qm2 + 1 && last(q.audio.mixes).fit, 'once enough is queued (' + q.audio.queued + ') clicks are mixed again');
  // The top wheel's built-in sound and an app's sound from memory.
  const t3 = w.now, m3 = w.audio.mixes.length; w.Pip.knob2Click(); w.run(0.3);
  ok(w.audio.mixes.length === m3 + 1 && last(w.audio.mixes).overlap && stops(w, t3).length === 0, 'a sound from memory is mixed over the hum too');
  const t4 = w.now; w.Pip.audioStartVar(w.Pip.audioBuiltin('X'), { sampleRate: 22050 }); w.run(0.1);
  ok(stops(w, t4).length === 1 && !last(w.audio.mixes).overlap && last(w.audio.mixes).rate === 22050, 'one at another rate stops the hum first and plays as asked');
  w.run(3); ok(humOn(w), 'and the hum comes back after it');
  clean(w);
}
sect('hum: other sounds (CLICKS)');
{
  const w = humming();
  const t0 = w.now; w.Pip.audioStart('GAME/FX22.wav'); w.run(0.01);
  const c = w.audio.calls.filter(x => x.t >= t0).map(x => x.op + (x.path ? ' ' + x.path.split('/').pop() : ''));
  ok(c.join(', ') === 'stop, start FX22.wav', 'another app\'s sound: the hum stops first, so the sound starts at once', c.join(', '));
  ok(w.audio.rate === 22050 && w.audio.wrongRate === 0, 'and plays at its own rate');
  ok(w.Pip.streamPlaying() === 'audio', 'Pip.streamPlaying() reports that sound');
  w.run(8);
  const eof = w.audio.calls.find(x => x.op === 'eof' && /FX22/.test(x.path) && x.t >= t0);
  const back = starts(w, t0).filter(x => /HUM11/.test(x.path) && x.repeat);
  ok(back.length === 1 && back[0].t - eof.t >= 2.4 && back[0].t - eof.t < 2.8, 'the hum returns 2.5 s after that sound ends', back.map(x => (x.t - eof.t).toFixed(2)).join());
  ok(w.audio.rate === 16000 && w.audio.wrongRate === 0, 'at 16 kHz again (restarted, not queued behind at the other rate)');
  ok(!starts(w, t0).some(x => /OPEN/.test(x.path)), 'with no opening');
  ok(w.audio.mixes.filter(x => x.t >= t0).length === 0, 'nothing is mixed under the other sound with CLICKS');
  // A sound that keeps being restarted keeps the hum away.
  const t1 = w.now; for (let i = 0; i < 5; i++) { w.Pip.audioStart('GAME/FX22.wav'); w.run(2); }
  ok(!starts(w, t1).some(x => /HUM/.test(x.path)), 'while sounds keep coming the hum stays out of the way');
  w.run(6); ok(humOn(w), 'and returns once they stop');
  // The stock function's own error.
  let err = ''; try { w.Pip.audioStart('NOPE/MISSING.wav'); } catch (e) { err = String(e); }
  ok(/File not found/.test(err) && w.Pip.humErr === undefined, 'an error from the firmware\'s own audioStart reaches the caller unchanged, and is not counted against the hum', err);
  w.run(4); ok(humOn(w), 'the hum carries on after it');
  // audioStop from an app.
  const t2 = w.now; w.Pip.audioStop(); ok(!w.audio.stream && stops(w, t2).length === 1, 'an app\'s audioStop stops the hum too (the stock call is made)');
  w.run(3.5); ok(humOn(w), 'and it returns by itself');
  clean(w);
}
sect('hum: video, sleep, radio page');
{
  const w = humming();
  let t = w.now; w.Pip.videoStart('VID/SILENT.avi'); w.run(1);
  ok(stops(w, t).length === 0 && humOn(w), 'a video without sound plays over the hum');
  ok(w.Pip.streamPlaying() === 'video' && w.stock.streamPlaying() === 'both', 'and Pip.streamPlaying() says "video", not "both"');
  w.videoEnd(); w.run(1); ok(humOn(w), 'the hum plays on after it');
  t = w.now; w.Pip.videoStart('VID/SOUND.avi'); w.run(0.01);
  ok(stops(w, t).length === 1 && w.audio.calls.filter(x => x.t >= t).map(x => x.op).join() === 'stop,video', 'a video with sound (listed 5.4 KB into the file) stops the hum before it starts');
  w.run(4); ok(!starts(w, t).length, 'the hum waits while that video plays');
  w.videoEnd(); const te = w.now; w.run(5);
  const back = starts(w, te).filter(x => /HUM11/.test(x.path) && x.repeat);
  ok(back.length === 1 && back[0].t - te >= 2.4 && back[0].t - te < 2.9, 'and returns 2.5 s after it ends', back.map(x => (x.t - te).toFixed(2)).join());
  let err = ''; try { w.Pip.videoStart('VID/NOPE.avi'); } catch (e) { err = String(e); }
  ok(/File not found/.test(err), 'a missing video is the firmware\'s own error');
  w.run(4);
  // Sleep.
  t = w.now; w.Pip.sleeping = true; w.run(1);
  ok(stops(w, t).length >= 1 && !w.audio.stream, 'silent in sleep');
  w.run(5); ok(!starts(w, t).length, 'for as long as it sleeps');
  w.Pip.sleeping = false; const tw = w.now; w.run(6);
  const s = starts(w, tw).map(x => x.path.split('/').pop() + (x.repeat ? ' repeat' : ''));
  ok(s[0] === 'OPEN11.wav' && last(s) === 'HUM11.wav repeat' && starts(w, tw)[0].t - tw >= 2.4, 'after waking, 2.5 s later, it starts again with its opening', s.join(', ') + ' at ' + (starts(w, tw)[0].t - tw).toFixed(2));
  // The RADIO page.
  t = w.now; w.Pip.mode = 5; w.run(1); ok(!w.audio.stream && stops(w, t).length >= 1, 'silent on the RADIO page');
  w.Pip.mode = 2; const tr = w.now; w.run(4);
  ok(humOn(w) && starts(w, tr)[0].t - tr >= 2.4, 'back 2.5 s after leaving it', (starts(w, tr)[0].t - tr).toFixed(2));
  // The radio's own clips.
  t = w.now; w.Pip.radioKPSS = true; w.run(1); ok(!w.audio.stream, 'silent while the radio\'s clips play'); w.Pip.radioKPSS = false; w.run(4); ok(sounding(w), 'and back after');
  clean(w);
}
sect('hum: pieces under music (ALL SOUNDS)');
for (const p of [0, 1, 2]) {
  const w = humming({ a: 1, p });
  const cfg = w.Pip.humCfg, t0 = w.now, m0 = w.audio.mixes.length, s0 = w.seeks.length;
  w.Pip.audioStart('GAME/MUSIC16.wav'); w.run(0.02);
  const c = w.audio.calls.filter(x => x.t >= t0 && x.op !== 'var').map(x => x.op + (x.path ? ' ' + x.path.split('/').pop() : ''));
  ok(c.join(', ') === 'stop, start MUSIC16.wav', 'pitch ' + (p + 1) + ': the hum file stops and the music starts at once', c.join(', '));
  w.run(12);
  const eof = w.audio.calls.find(x => x.op === 'eof' && /MUSIC16/.test(x.path));
  const mx = w.audio.mixes.slice(m0), during = mx.filter(x => x.t < eof.t);
  ok(during.length >= 16 && during.every(x => x.overlap && x.enc === 'adpcm' && x.align === 20 && x.flat), 'pitch ' + (p + 1) + ': pieces of hum are mixed in from the routine\'s own flat buffer', during.length + ' pieces');
  ok(during.every(x => x.fit) && w.audio.overruns <= mx.filter(x => x.t >= eof.t).length, 'pitch ' + (p + 1) + ': every piece under the music lies inside what is queued (the music is never pushed later)', during.filter(x => !x.fit).length + ' did not fit');
  ok(w.audio.overruns <= 1, 'pitch ' + (p + 1) + ': at most the last piece, after the music has ended, runs past the end', w.audio.overruns);
  // Where each piece starts on the sample clock: the step it is mixed at,
  // plus the silent blocks still in front of it.
  const pos = mx.filter(x => x.run === mx[0].run).map(x => (x.step + 1) * 1024 + (x.bytes / 20 - 140) * 33);
  const gaps = pos.slice(1).map((v, i) => v - pos[i]);
  const worst = Math.max.apply(null, gaps.map(g => Math.abs(g - Math.round(g / cfg.H) * cfg.H)));
  ok(gaps.length >= 15 && worst <= 34, 'pitch ' + (p + 1) + ': pieces start a whole number of spacings apart, to within one 33-sample block', 'worst ' + worst.toFixed(1) + ' of ' + gaps.length);
  ok(gaps.filter(g => Math.round(g / cfg.H) === 1).length >= gaps.length - 2, 'pitch ' + (p + 1) + ': hardly a piece is skipped', gaps.map(g => Math.round(g / cfg.H)).join(''));
  const sk = w.seeks.slice(s0).filter(x => /CHK/.test(x.path)).map(x => x.pos / 2800);
  ok(sk.length >= 16 && sk.every(v => v === (v | 0) && v >= 0 && v < cfg.n), 'pitch ' + (p + 1) + ': pieces are read from whole positions in ' + cfg.k.split('/').pop(), sk.slice(0, 6).join());
  ok(mx.every(x => x.bytes >= 2800 && x.bytes <= 4620 && x.bytes % 20 === 0), 'pitch ' + (p + 1) + ': each is the piece with 0 to 91 silent blocks in front');
  const back = starts(w, eof.t).filter(x => /HUM/.test(x.path));
  ok(back.length === 1 && back[0].repeat && back[0].t - eof.t < 1.6 && !starts(w, eof.t).some(x => /OPEN/.test(x.path)), 'pitch ' + (p + 1) + ': the hum file follows straight after the music, no 2.5 s wait and no opening', back.map(x => (x.t - eof.t).toFixed(2)).join());
  ok(w.audio.dry === 0 && w.audio.wrongRate === 0 && w.opened === 0, 'pitch ' + (p + 1) + ': the queue never ran dry, and the pieces file is closed');
  clean(w);
}
for (const mode of ['late timers', 'a slow card']) {
  // The same with timers up to 90 ms late, as under a game whose frames
  // take that long (a step of the chip then goes by while a piece is being
  // read), and with a card so slow that little is queued when the music
  // starts.
  const w = humming({ a: 1 }); if (mode === 'late timers') w.jitter = 0.09; else w.slowCard = true;
  const cfg = w.Pip.humCfg, m0 = w.audio.mixes.length;
  w.Pip.audioStart('GAME/MUSIC16.wav'); w.run(12);
  const eof = w.audio.calls.find(x => x.op === 'eof' && /MUSIC16/.test(x.path)), mx = w.audio.mixes.slice(m0), during = mx.filter(x => x.t < eof.t);
  ok(during.length >= 12 && during.every(x => x.fit && x.flat), mode + ': every piece under the music still lies inside what is queued', during.length + ' pieces, ' + during.filter(x => !x.fit).length + ' past the end');
  const pos = mx.filter(x => x.run === mx[0].run).map(x => (x.step + 1) * 1024 + (x.bytes / 20 - 140) * 33), gaps = pos.slice(1).map((v, i) => v - pos[i]);
  const worst = Math.max.apply(null, gaps.map(g => Math.abs(g - Math.round(g / cfg.H) * cfg.H)));
  ok(worst <= 34, mode + ': and still starts where it is due, to within one block', 'worst ' + worst.toFixed(1) + ', gaps in spacings ' + gaps.map(g => Math.round(g / cfg.H)).join(''));
  w.jitter = 0; w.slowCard = false; w.run(3);
  ok(humOn(w) && w.uncaught.length === 0 && w.opened === 0, mode + ': the hum follows as usual');
}
{
  const w = humming({ a: 1 });
  // A sound shorter than the 2.5 s wait: the hum follows it all the same.
  w.files['GAME/FX1S.wav'] = w.adpcmWav(8, 16000);
  const ts = w.now; w.Pip.audioStart('GAME/FX1S.wav'); w.run(4);
  const fb = starts(w, ts).filter(x => /HUM/.test(x.path));
  ok(fb.length === 1 && fb[0].t - ts < 2, 'after a 1-second sound the hum file follows at once, not 2.5 s later', fb.map(x => (x.t - ts).toFixed(2)).join());
  // device (README, 1.4.0): about 15 pieces under a 3-second sound.
  w.files['GAME/FX3S.wav'] = w.adpcmWav(24, 16000);
  const m0 = w.audio.mixes.length; w.Pip.audioStart('GAME/FX3S.wav'); w.run(6);
  const n = w.audio.mixes.length - m0;
  ok(n >= 12 && n <= 16, 'about 15 pieces go in under a 3-second sound, as on the device', n);
  // Another rate: no pieces, and the usual wait.
  let t = w.now, m = w.audio.mixes.length; w.Pip.audioStart('GAME/FX22.wav'); w.run(1);
  ok(w.audio.mixes.length === m, 'nothing is mixed under a sound at another rate');
  w.run(5); ok(humOn(w), 'the hum returns after it');
  // A click during the music plays by itself and ends the pieces.
  t = w.now; w.Pip.audioStart('GAME/MUSIC16.wav'); w.run(1.5); m = w.audio.mixes.length;
  w.Pip.audioStart('UI/ROT_V_1.wav'); w.run(1);
  ok(w.opened === 0, 'a click over someone else\'s music ends the pieces (the file is closed)');
  w.run(5); ok(humOn(w), 'and the hum returns');
  // An app that mixes its own sounds over its music gets the sound to itself.
  t = w.now; w.Pip.audioStart('GAME/MUSIC16.wav'); w.run(1.5);
  const before = w.audio.mixes.length;
  w.Pip.audioStartVar(w.Pip.audioBuiltin('FX'), { overlap: true }); w.run(2.5);
  const after = w.audio.mixes.slice(before);
  ok(after.length === 1 && w.opened === 0, 'an app\'s own mixed-in sound stops the pieces for the rest of its music', after.length - 1 + ' more pieces');
  ok(after[0].overlap, 'and is passed on as it was');
  w.run(8); ok(humOn(w), 'the hum returns after that music');
  clean(w);
  // Without the pieces files.
  const x = humming({ a: 1 }, { sounds: 'nochk' });
  const m1 = x.audio.mixes.length; x.Pip.audioStart('GAME/MUSIC16.wav'); x.run(10);
  ok(x.audio.mixes.length === m1 && humOn(x) && x.uncaught.length === 0 && x.Pip.humErr === undefined, 'without the CHK files nothing is mixed, the hum waits for the music and returns');
  // A piece that cannot be read ends the pieces, not the routine.
  const y = humming({ a: 1 }); y.Pip.audioStart('GAME/MUSIC16.wav'); y.run(1);
  let thrown = 0;
  y.ctx.E.openFile = (function (of) { return function (p, m) { const f = of(p, m); if (/CHK/.test(p)) { f.read = function () { thrown++; throw new Error('out of memory'); }; } return f; }; })(y.ctx.E.openFile);
  y.Pip.audioStart('GAME/MUSIC16.wav'); y.run(9);
  ok(thrown === 1 && y.uncaught.length === 0 && humOn(y), 'an error while reading a piece ends the pieces for that sound and nothing else', thrown + ' ' + JSON.stringify(y.uncaught));
}
sect('hum: radio button');
{
  const w = humming({ r: 1 });
  ok(w.ctx.rd.enable.name !== 'enable' && w.ctx.rd.isOn.name !== 'isOn', 'LIGHT ONLY: the radio\'s enable and isOn are the routine\'s');
  let t = w.now; const mr = w.audio.mixes.length; w.radioButton(); w.run(0.5);
  ok(w.radio.chip === false && w.radio.enables.length === 0, 'the radio button does not start the FM chip');
  ok(w.audio.mixes.length === mr, 'its click is not played at all, not even mixed in');
  ok(w.Pip.radioOn === true && w.radio.led.length === 1 && Math.abs(w.radio.led[0].v - Math.pow(2, 5) / 1024) < 1e-9, 'it sets the radio flag and lights the tuning light at the screen\'s brightness');
  ok(starts(w, t).length === 0 && stops(w, t).length === 0 && humOn(w), 'the radio-on click is skipped and the hum plays on');
  ok(w.ctx.rd.isOn() === true, 'the radio counts as on, so one press turns it off');
  w.ctx.rd.seek(1); ok(w.radio.seeks.length === 0, 'the tune buttons do nothing while the light is on alone');
  t = w.now; w.Pip.audioStart('RADIO/TUNING.wav'); ok(starts(w, t).length === 0, 'and their sound is skipped');
  w.run(3); ok(humOn(w), 'the hum is still playing');
  // Power off and on with the light on alone.
  w.ctx.rd.enable(false, true);
  ok(w.radio.enables.length === 1 && w.radio.enables[0].a === false && w.radio.enables[0].b === true && w.Pip.radioOn === true, 'the firmware\'s power-off step reaches the chip and keeps the flag');
  w.Pip.sleeping = true; w.run(2); const leds = w.radio.led.length; w.Pip.sleeping = false; w.run(4);
  ok(w.radio.led.length === leds + 1, 'after waking the tuning light is lit again');
  ok(sounding(w), 'and the hum plays (the light alone does not silence it)'); w.run(4);
  t = w.now; w.radioButton(); w.run(0.5);
  ok(w.Pip.radioOn === false && last(w.radio.enables).a === false && starts(w, t).length === 0, 'a second press turns it off through the firmware, its click skipped');
  w.ctx.rd.seek(1); ok(w.radio.seeks.length === 1, 'tuning works again once the light is off');
  // The real radio: from the RADIO page, or from code with no button held.
  w.Pip.mode = 5; w.radioButton(); ok(w.radio.chip === true, 'on the RADIO page the button starts the real radio'); w.radioButton(); w.Pip.mode = 2; w.run(4);
  t = w.now; w.ctx.rd.enable(true); w.run(1);
  ok(w.radio.chip === true && !w.audio.stream, 'the radio turned on without the button (an alarm) is the real radio, and the hum waits for it');
  w.ctx.rd.enable(false); const to = w.now; w.run(6);
  ok(humOn(w) && starts(w, to)[0].t - to >= 2.4 && starts(w, to)[0].t - to < 4.1, 'the hum is back 2.5 to 4 s after the radio goes off', (starts(w, to)[0].t - to).toFixed(2));
  // device (README, 1.5.0): "came back 2.5 to 4 s after it was turned off".
  clean(w);
  // Switching back to RADIO while the light is on alone.
  w.radioButton(); w.run(0.3); w.openApp(); w.press('RADIO BUTTON'); w.run(0.5);
  ok(w.ctx.rd.enable.name !== 'enable', 'switched back to RADIO with the light on alone: the wrappers stay until the light is off');
  w.radioButton(); w.run(0.5);
  ok(w.ctx.rd.enable.name === 'enable' && w.ctx.rd.isOn.name === 'isOn' && w.ctx.rd.seek.name === 'seek', 'then the radio\'s functions are the firmware\'s again');
  w.Pip.remove(); delete w.Pip.remove; w.run(0.5);
  // The hum turned off for good with the light on alone.
  w.radioButton(); w.run(0.3);
  ok(w.Pip.radioOn === true && w.radio.chip === false, '(light on alone again)');
  const en = w.radio.enables.length; w.openApp(); w.press('FREE MEMORY AND EXIT'); w.run(0.3);
  ok(w.radio.enables.length === en + 1 && last(w.radio.enables).a === false && w.Pip.radioOn === false, 'FREE MEMORY AND EXIT with the light on alone turns the radio off properly (or the menu would start the real radio)');
  ok(w.ctx.rd.enable.name === 'enable' && !w.Pip.humTick, 'and the radio is the firmware\'s again');
  clean(w);
  // Started while the light is already on alone (a newer version loading).
  const n = withSet(Object.assign({}, HUMSET, { r: 1 })); n.Pip.radioOn = true; n.radio.chip = false; n.openApp(); n.run(5);
  ok(humOn(n) && n.radio.led.length >= 1, 'loaded with the flag set and the chip off: it carries on with the light only and plays');
  // RADIO (the default): nothing of the radio is touched.
  const d = humming(); d.radioButton(); d.run(1);
  ok(d.radio.chip === true && d.radio.led.length === 0, 'RADIO: the button starts the real radio');
  d.run(3); ok(!humOn(d), 'and the hum waits while it is on');
  d.radioButton(); d.run(6); ok(humOn(d), 'and comes back when it is turned off');
}
sect('hum: memory');
{
  const w = humming();
  w.free = 1100; w.run(1.5);
  let t = w.now, m = w.audio.mixes.length; w.Pip.knob1Click(); w.run(0.05);
  ok(w.audio.mixes.length === m && stops(w, t).length === 1, 'under 1,200 blocks free the buffer is given back: a click then stops the hum instead of being mixed');
  w.run(2); ok(humOn(w), 'the hum itself keeps playing');
  w.free = 1500; w.run(12); t = w.now; m = w.audio.mixes.length; w.Pip.knob1Click(); w.run(0.05);
  ok(w.audio.mixes.length === m, 'it is not taken back until there is plenty (1,500 free is not enough)');
  w.run(2); w.free = 2500; w.run(7); t = w.now; m = w.audio.mixes.length; w.Pip.knob1Click(); w.run(0.3);
  ok(w.audio.mixes.length === m + 1 && stops(w, t).length === 0, 'over 2,000 free it is taken again within a few seconds and clicks are mixed');
  w.memoryThrows = true; w.run(1.5); t = w.now; m = w.audio.mixes.length; w.Pip.knob1Click(); w.run(0.05);
  ok(w.audio.mixes.length === m && w.uncaught.length === 0 && w.Pip.humErr === undefined, 'memory that cannot be read counts as short');
  w.memoryThrows = false;
  clean(w);
  // Memory broken up when the routine starts.
  const f = withSet(HUMSET); f.frag = true; f.openApp(); f.run(4.5);
  ok(humOn(f) && f.defrags === 0 && f.uncaught.length === 0, 'with no flat block to be had at the start the hum still plays, and memory is not tidied');
  t = f.now; f.Pip.knob1Click(); f.run(0.05);
  ok(stops(f, t).length === 1 && f.audio.overruns === 0, 'a click then plays by itself (nothing is mixed from a buffer in pieces)');
  f.run(2); f.frag = false; f.run(7); t = f.now; const m2 = f.audio.mixes.length; f.Pip.knob1Click(); f.run(0.3);
  ok(f.audio.mixes.length === m2 + 1 && stops(f, t).length === 0, 'once memory is whole again the buffer is taken within a few seconds');
  ok(f.defrags === 0, 'E.defrag is never called');
  clean(f);
}
sect('hum: errors and taking it out');
{
  const w = humming();
  const cfg = w.Pip.humCfg; let boom = false;
  Object.defineProperty(w.Pip, 'humCfg', { configurable: true, get() { if (boom) throw new Error('inside the hum'); return cfg; }, set() {} });
  boom = true; const t = w.now;
  let err = ''; try { w.Pip.audioStart('GAME/FX22.wav'); } catch (e) { err = String(e); }
  boom = false;
  ok(err === '' && starts(w, t).some(x => /FX22/.test(x.path)), 'an error in the routine\'s own part: the firmware\'s audioStart still runs, and the caller sees no error', err);
  ok(/inside the hum/.test(w.Pip.humErr) && typeof w.Pip.humTick === 'function', 'the error is kept, and one error does not take the routine out');
  w.run(11);
  boom = true; w.run(0.35); boom = false;
  ok(w.Pip.humTick === undefined && w.Pip.humOff === undefined && w.Pip.humVer === undefined, 'three errors within 10 s: the routine takes itself out');
  ok(['audioStart', 'audioStartVar', 'audioStop', 'streamPlaying', 'videoStart'].every(k => w.Pip[k] === w.stock[k]), 'and every stock function is back');
  ok(!w.timers.some(x => x.iv === 0.1), 'its timer is gone');
  clean(w, 'none of it reached the firmware');
  delete w.Pip.humCfg; w.Pip.humCfg = undefined;
  w.Pip.remove(); delete w.Pip.remove; w.openApp();
  ok(w.has('HUM STOPPED AFTER AN ERROR') && w.Pip.humErr === undefined, 'the app says so the next time it opens');
  w.run(0.5); ok(typeof w.Pip.humTick === 'function', 'and starts the hum again (saved ON)');
  const b = withSet(Object.assign({}, HUMSET, { b: 1 })); b.Pip.humErr = 'x'; b.Pip.barErr = 'y'; b.openApp();
  ok(b.has('HUM AND LINE STOPPED AFTER AN ERROR'), 'both routines stopped: one note for both');
  // Errors more than 10 s apart never add up.
  const s = humming(); const c2 = s.Pip.humCfg; let bm = false;
  Object.defineProperty(s.Pip, 'humCfg', { configurable: true, get() { if (bm) throw new Error('rare'); return c2; }, set() {} });
  for (let i = 0; i < 4; i++) { bm = true; s.run(0.1); bm = false; s.run(10.5); }
  ok(typeof s.Pip.humTick === 'function', 'errors more than 10 s apart do not take it out');
  // Another app wraps a sound function after the hum.
  const o = humming(); const inner = o.Pip.audioStart; const outer = function (p, q) { return inner.call(o.Pip, p, q); }; o.Pip.audioStart = outer;
  o.openApp(); o.press('CRT HUM'); o.run(0.3);
  ok(o.Pip.audioStart === outer && o.Pip.audioStop === o.stock.audioStop && !o.Pip.humTick, 'turned off with another app\'s wrapper on top: that wrapper is left, the rest go back to stock');
  o.press('SAVE AND EXIT'); o.run(3);
  const tz = o.now; let e2 = ''; try { o.Pip.audioStart('UI/ROT_V_1.wav'); } catch (e) { e2 = String(e); }
  ok(e2 === '' && starts(o, tz).length === 1 && /ROT_V/.test(starts(o, tz)[0].path), 'and sounds still play through what is left');
  o.run(5);
  ok(!o.audio.stream && o.uncaught.length === 0, 'the hum stays off');
  // 1.7.1: the removed routine's own wrapper is still reached through the
  // other app's. It must do nothing but pass the call on. (Up to 1.7.0 the
  // next sound started the removed routine's timer again.)
  ok(!o.timers.some(x => x.iv === 0.1) && o.Pip.humI === undefined && o.Pip.humTick === undefined, 'a sound passing through the removed routine\'s leftover wrapper starts nothing of it');
  let e3 = ''; try { o.Pip.audioStart('NOPE/MISSING.wav'); } catch (e) { e3 = String(e); }
  ok(/File not found/.test(e3) && o.Pip.humErr === undefined, 'and the firmware\'s own error still comes through it unchanged');
  o.openApp(); o.press('CRT HUM'); o.run(0.5); o.k1(1); o.k1(0); o.run(0.3); o.press('SAVE AND EXIT'); o.run(6);
  ok(o.timers.filter(x => x.iv === 0.1).length === 1 && humOn(o), 'turned on again: one routine, one timer, and the hum plays');
  const tm = o.now, mm = o.audio.mixes.length; o.Pip.knob1Click(); o.run(0.4);
  ok(o.audio.mixes.length === mm + 1 && stops(o, tm).length === 0, 'and a click is mixed in once');
  clean(o);
  // The same with ALL SOUNDS and a routine replaced without being turned
  // off (as when a newer version loads): the old one must not mix pieces too.
  const r2 = humming({ a: 1 }); const in2 = r2.Pip.audioStart; r2.Pip.audioStart = function (p, q) { return in2.call(r2.Pip, p, q); };
  r2.Pip.humOff(); r2.ctx.setTimeout("eval(require('fs').readFile('USER/CRTLINE/HUM.js'))", 0); r2.run(5);
  ok(typeof r2.Pip.humTick === 'function' && r2.timers.filter(x => x.iv === 0.1).length === 1 && humOn(r2), 'a routine loaded over a removed one, with another app\'s wrapper between them, plays the hum');
  const m2 = r2.audio.mixes.length, s2 = r2.seeks.length; r2.Pip.audioStart('GAME/MUSIC16.wav'); r2.run(5);
  const pieces = r2.audio.mixes.length - m2;
  ok(pieces >= 14 && pieces <= 22 && r2.opened <= 1 && r2.audio.overruns === 0, 'under music the pieces come from the new routine only (about 4 a second, not 8)', pieces + ' pieces in 5 s, ' + r2.opened + ' file open');
  r2.run(8); ok(humOn(r2) && r2.timers.filter(x => x.iv === 0.1).length === 1, 'and the removed one\'s timer never comes back');
  clean(r2);
  // Its restart function, kept by whoever had it before it was removed.
  const r4 = humming(); const al = r4.Pip.humAlive; r4.Pip.humOff(true); r4.run(3); al(); r4.run(1);
  ok(!r4.timers.some(x => x.iv === 0.1) && r4.Pip.humI === undefined, 'the removed routine\'s own restart function does nothing either');
  // The radio button with LIGHT ONLY, after the same.
  const r3 = humming({ r: 1 }); const en3 = r3.ctx.rd.enable; r3.ctx.rd.enable = function (a, b) { return en3.call(r3.ctx.rd, a, b); };
  r3.openApp(); r3.press('CRT HUM'); r3.run(0.3); r3.press('SAVE AND EXIT'); r3.run(1);
  r3.radioButton(); r3.run(0.5);
  ok(r3.radio.chip === true && r3.radio.led.length === 0 && r3.Pip.radioOn === true, 'with the hum off, the radio button reaching the removed routine\'s radio wrapper starts the real radio, not the light only');
  clean(r3);
  // The tick lost: started again at the next sound.
  const a = humming(); a.Pip.audioStop(); const iv = a.timers.find(x => x.iv === 0.1); a.ctx.clearInterval(iv.id);
  a.run(5); ok(!humOn(a), '(the tick is gone: nothing brings the hum back)');
  a.Pip.knob1Click(); a.run(4);
  ok(humOn(a) && a.timers.some(x => x.iv === 0.1), 'a tick that has stopped is started again at the next sound');
  const a2 = humming(); a2.Pip.audioStop(); a2.ctx.clearInterval(a2.timers.find(x => x.iv === 0.1).id); a2.timersHidden = true; a2.run(2); a2.Pip.knob1Click(); a2.run(1);
  ok(!a2.timers.some(x => x.iv === 0.1), 'if the timers cannot be read, not before 5 s have passed');
  a2.run(3); a2.Pip.knob1Click(); a2.run(4); ok(humOn(a2), 'then it is started again');
  const a3 = humming(); const n3 = a3.timers.filter(x => x.iv === 0.1).length; a3.run(3); a3.Pip.knob1Click(); a3.run(1);
  ok(a3.timers.filter(x => x.iv === 0.1).length === n3, 'a tick that is running is never doubled');
  clean(a); clean(a3);
}
sect('free memory and exit');
{
  const w = withSet(Object.assign({}, HUMSET, { b: 1, a: 1 })); const check = w.ctx.checkMode; w.openApp(); w.run(4.5);
  const set = String(w.files[SET]), pal = w.ctx.settings.palette;
  w.press('STYLE'); w.press('FREE MEMORY AND EXIT'); w.run(0.3);
  ok(!w.Pip.humTick && !w.Pip.humWant && !w.Pip.humCfg && !w.Pip.barSend && !w.Pip.barWant && !w.Pip.barWrap, 'both routines are out of memory');
  ok(['audioStart', 'audioStartVar', 'audioStop', 'streamPlaying', 'videoStart'].every(k => w.Pip[k] === w.stock[k]) && w.ctx.checkMode === check, 'every stock function is back');
  ok(!w.audio.stream && w.opened === 0, 'the hum is silent and no file is open');
  ok(String(w.files[SET]) === set && w.ctx.settings.palette === pal && w.saves === 0, 'nothing saved is changed');
  ok(w.log.join() === 'showMainMenu,submenuApps', 'and it exits to the apps list');
  ok(w.timers.filter(t => t.f.name !== 'menuTick').length === 0, 'no timer is left but the menu\'s', w.timers.map(t => t.f.name || typeof t.f).join());
  w.page(2, 2); w.run(6); ok(w.blits.filter(b => b.t > w.now - 5).length === 0 && !w.audio.stream, 'the menu then runs as on a stock Pip-Boy');
  w.openApp(); w.run(5);
  ok(humOn(w) && typeof w.Pip.barSend === 'function', 'opening the app again brings both back');
  clean(w);
}
// How many function bodies end in the word "return" (Espruino then fails
// with "Unexpected end of Input" only when that return runs). Code kept in
// long strings (the bars routine) is looked at as code too.
function bareReturns(src) {
  let n = 0; const stack = [], parens = []; let lastOpen = -1;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1; const inner = src.slice(i + 1, j); if (inner.length > 200 && /function/.test(inner)) n += bareReturns(inner); i = j; continue; }
    if (c === '(') parens.push(i);
    else if (c === ')') lastOpen = parens.pop();
    else if (c === '{') { const before = src[i - 1] === ')' ? src.slice(Math.max(0, lastOpen - 40), lastOpen) : ''; stack.push(/function\s*[\w$]*\s*$/.test(before) || src.slice(i - 2, i) === '=>'); }
    else if (c === '}') { if (stack.pop() && /[^\w$.]return\s*;?\s*$/.test(src.slice(Math.max(0, i - 12), i))) n++; }
  }
  return n;
}
sect('nothing forbidden');
{
  ok(bareReturns('!function(){var a=function(x){if(x){b();return}c()},d=function(){e();return};f(()=>{g();return})}()') === 2, 'the bare-return check finds the two in a sample and passes the one inside a block');
  const app = fs.readFileSync(path.join(DIR, 'CRTLINE/APP.js'), 'latin1'), launch = fs.readFileSync(path.join(DIR, 'crtline.js'), 'latin1'), hum = fs.readFileSync(path.join(DIR, 'CRTLINE/HUM.js'), 'latin1');
  for (const [n, s] of [['APP.js', app], ['crtline.js', launch], ['HUM.js', hum]]) {
    ok(!/E\.defrag|require\(["']Storage["']\)|require\(["']Flash["']\)|\.bootcde|E\.setBootCode/.test(s), n + ': no memory tidy-up and nothing that touches internal flash');
    ok(!/\?\.\d/.test(s), n + ': no "?." before a digit');
    ok(bareReturns(s) === 0, n + ': no function ending in a bare return', bareReturns(s));
    ok(!/clear(Timeout|Interval)\(\)/.test(s), n + ': no clearTimeout() or clearInterval() without an argument');
  }
  ok(/humVer=28/.test(hum.replace(/\s/g, '')) && /28!==\w+\.humVer/.test(app) && /barVer=6/.test(app), 'the routines carry the versions the app expects (28 and 6)');
  ok(app.length < 10500 && hum.length < 7500, 'both files are still small enough to open (' + app.length + ' and ' + hum.length + ' bytes)');
}

for (const k of knownIssues) console.log('known issue [' + k + ']');
console.log(pass + ' passed, ' + fail + ' failed' + (knownIssues.length ? ', ' + knownIssues.length + ' known issue' + (knownIssues.length > 1 ? 's' : '') : ''));
process.exit(fail ? 1 : 0);
