// =============================================================================
//  Name: CRT Theme Editor
//  Author: BoS-Grim
//  License: MIT
//  Repository: https://github.com/CodyTolene/pip-boy-3000-mk-v-apps
// =============================================================================
//  Picks how the moving scan line looks. The Pip-Boy draws every screen
//  through four tables of 16 colours: normal rows, the dimmer rows in between,
//  and the same two again for rows inside the moving line. The stock line adds
//  an equal amount of red, green and blue, so on a theme whose main colour is
//  already at full it can only turn whiter. The styles here brighten the line
//  along the theme's own colour instead.
//
//  The tables are set with Pip.setPalette and, on SAVE, stored in the OS
//  settings (settings.palette) exactly as the built-in colour menu stores
//  them, so the Pip-Boy loads them at start-up. Choosing "Set to default" in
//  the built-in colour menu puts the stock tables back.
//
//  The menu is drawn on bC, the firmware's own 400 x 210 content buffer, and
//  sent with the firmware's own bC.flip(), so the app makes no screen buffer
//  of its own and the header and footer stay as the Pip-Boy drew them.
//
//  LINE OVER TOP AND BOTTOM BARS: the firmware sends its header and footer
//  only when they change, with the scan effect off, so the line never crosses
//  them. With this setting on, a small routine sends them again, with the
//  effect on, while the line is near them, on the main-menu screens that
//  draw only in the content area (lists, the clock, the radio).
//  It lives in memory until the Pip-Boy is switched off: open this app once
//  after switching on to start it again. Nothing is written to the Pip-Boy's
//  internal flash.
//
//  CRT HUM (1.4.0, optional files OPEN11-35.WAV and HUM11-35.WAV: pitch
//  1-3, volume 1-5): a CRT hum that loops wherever you are, whenever nothing
//  else is making a sound. Its opening (start-up and click) plays once when
//  it starts; after that only the steady hum loops. SOUNDS OVER HUM: CLICKS
//  mixes clicks in over it; ALL SOUNDS also keeps it going under other
//  sounds (optional files CHK11-35.BIN). Five volumes (one file each, 6 dB
//  apart: the Pip-Boy has one volume for every sound) and three pitches.
//  Like the bars, it lives in memory until the Pip-Boy is switched off.
//  Setting it ON asks first (1.7.0), with what it costs in memory: YES or NO.

(function (): void {
  if (Pip.removeSubmenu) Pip.removeSubmenu();
  delete Pip.removeSubmenu;
  if (Pip.remove) Pip.remove();
  delete Pip.remove;

  // The firmware's content buffer. Until 1.1.0 the app made a 400 x 300
  // buffer of its own at the same address, which also covered most of the
  // header buffer (bH) in memory.
  const G = bC;

  const DIR = 'USER/CRTLINE';
  const FILE = 'USER/CRTLINE/SET.JSON';
  const STYLES = ['ORIGINAL', 'PURE COLOUR', 'BRIGHT ROWS', 'BALANCED'];
  const GLOWS = ['OFF', 'LOW', 'HIGH'];
  // Per style, in percent: how bright the normal picture is (the rest is
  // headroom for the line), and how far the dim rows rise inside the line.
  const KEEP = [100, 85, 100, 100];
  const LIFT = [0, 0, 100, 50];
  // CRT HUM: the recording as sent, a lower and a higher one (4 semitones),
  // each at five volumes.
  const PITCHES = ['ORIGINAL', 'LOWER', 'HIGHER'];
  const VOLUMES = 5;
  // Seconds into each pitch's opening where its loop begins: the first
  // 3-second cycle after the click (the lower and higher pitches are the
  // recording played slower and faster, so their cycles are longer and
  // shorter).
  const OPEN_AT = [3, 3.7797, 2.3811];
  // ALL SOUNDS: per pitch, the pieces in CHK<pitch><volume>.bin and how many
  // samples apart they play (the loop's length over the number of pieces).
  const CHK_N = [24, 74, 28];
  const CHK_H = [3996.9583, 4082, 4082];
  // SOUNDS OVER HUM: which sounds play over the hum (the rest stop it).
  const OVERS = ['CLICKS', 'ALL SOUNDS'];
  // The menu's rows, by what they do: style, glow, bars, hum, volume, pitch,
  // sounds over hum, radio button (id 9, new in 1.5.0), save, exit. Without
  // the hum files the five hum rows are left out.
  const ROW_NAMES = [
    'STYLE',
    'GLOW ON BLACK',
    'LINE OVER TOP AND BOTTOM BARS',
    'CRT HUM',
    'HUM VOLUME',
    'HUM PITCH',
    'SOUNDS OVER HUM',
    '',
    '',
    'RADIO BUTTON',
  ];
  const RBTN = ['RADIO', 'LIGHT ONLY'];
  // The hum routine's version, as HUM.ts sets it in Pip.humVer (it runs in
  // the global scope, so it cannot read this). A routine of another version
  // is replaced when the app opens.
  const HUM_VER = 28;

  // The routine behind LINE OVER TOP AND BOTTOM BARS. It has to outlive this
  // app, so it is started from a string: a string timer runs in the global
  // scope and keeps nothing of this app in memory.
  // - It wraps checkMode, which the main menu calls every 50 ms and which
  //   stops when an app opens, so apps are never drawn over.
  // - The line's row comes from the clock, as in the firmware: one sweep every
  //   5.33 s, 110 rows above the screen to 530 below its top. Each bar is sent
  //   from a little before the line reaches it until about 0.7 s after it
  //   should have left (measured on firmware 2.04: stopping sooner left the
  //   lower rows of the header lit until the next sweep).
  // - A and B are black strips, scaled up, for the unused rows between the
  //   bars and the content (58-64 and 275-289), so the glow on black has no
  //   gap.
  // - It only runs on pages known to draw through the content buffer alone:
  //   INV > ATTACHMENTS, APPAREL, APPS, SERIAL; DATA > CLOCK, LISTS,
  //   MAINTENANCE; and RADIO. Every other page is left exactly as the firmware
  //   draws it. STAT, MAP, AID and STATS play video, and ID and FEEDS show
  //   pictures, over part of the bars and the rows beside them (feeds start
  //   at row 40), and re-sending the bars there spoilt the picture. A page
  //   this firmware does not have, or one a later firmware adds, is left
  //   alone too.
  // - On an allowed page it still stops the moment a video stream is seen or
  //   the firmware hides its footer (Pip.hideFooter: full-screen pictures and
  //   the user's videos under MAINTENANCE), and stays stopped until the page
  //   changes. Pip.removeSubmenu is a new function for every page.
  // - A new page is told by a number (bV) the routine leaves on that function,
  //   never by keeping the function itself. Up to 1.3.2 it kept the last one
  //   it saw in a variable. checkMode stops while an app runs, so the APPS
  //   list's function, and through it the whole list (about 420 blocks with
  //   26 apps), stayed in memory for as long as any app opened from the
  //   list was running. N is the number given to the current page, so a
  //   function the firmware uses again later still counts as a new page; L
  //   only says whether the current page has no function.
  // - The page name is looked up in an object, not with String.indexOf. On
  //   this firmware (Espruino 2v29.402) indexOf reports a match when the END
  //   of the string equals the START of the text looked for:
  //   " A B ".indexOf(" C ") is 4, not -1. A list in a string therefore let
  //   every page through.
  // BAR_VER changes whenever this text does, so a newer app replaces a
  // routine an older version left in memory.
  const BAR_VER = 6;
  const BAR_RUN =
    'if(Pip.barWant&&!Pip.barSend){(function(){var o=checkMode,t=0,b=0,L=0,N=0,V=1,X=0,' +
    'A=Graphics.createArrayBuffer(57,1,2,{msb:true}),' +
    'B=Graphics.createArrayBuffer(80,3,2,{msb:true});' +
    'Pip.barVer=6;' +
    'Pip.barSend=function(){if(Pip.sleeping)return;' +
    'var s=Pip.removeSubmenu;' +
    'if(s?s.bV!==N:!L){L=!s;N++;if(s)s.bV=N;V=1;try{s=MODEINFO[Pip.mode];' +
    's=s.submenu?Object.keys(s.submenu)[sm0]:"M"+Pip.mode;' +
    'if({ATTACHMENTS:1,APPAREL:1,APPS:1,SERIAL:1,CLOCK:1,LISTS:1,' +
    'MAINTENANCE:1,M5:1}[s])V=0}catch(e){}}' +
    's=Pip.streamPlaying();if((s&&s!="audio")||Pip.hideFooter)V=1;' +
    'if(V){if(b){b=0;bF.flip()}t=0;return}' +
    'var p=(getTime()*120)%640-110;' +
    'if(p>-82&&p<216)t=2;' +
    'if(t){t--;Pip.blitImage(bH,53,7);Pip.blitImage(A,40,58,{scale:7})}' +
    'if(p>189&&p<467)b=2;' +
    'if(b){b--;Pip.blitImage(B,40,275,{scale:5});Pip.blitImage(bF,52,290)}};' +
    // (1.6.0) The stock checkMode runs as before; an error in the send is
    // caught, kept in Pip.barErr for the app to show, and after three in a
    // row the routine takes itself out, so the menu's interval (which a
    // throw would remove) always survives.
    'Pip.barWrap=function(){o();var s=Pip.barSend;if(s)try{s();X=0}catch(e){' +
    'Pip.barErr=""+e;if(++X>2){if(checkMode===Pip.barWrap)checkMode=o;' +
    'delete Pip.barSend;delete Pip.barVer}}};' +
    'Pip.barWrap.stock=o;checkMode=Pip.barWrap})()}';
  const P = Pip as CrtPip;

  // The routine behind CRT HUM lives in its own file, HUM.js (from HUM.ts),
  // which the app starts with a string timer (see humOn).

  let style = 3,
    glow = 1,
    // LINE COLOUR (1.6.0): 0 the theme's, 1 custom; the custom red, green
    // and blue (0-255, black allowed; -1 until first chosen); adj the colour
    // row being changed with the wheels (-1 for none).
    lc = 0,
    lr = -1,
    lg = 0,
    lb = 0,
    adj = -1,
    // pend: a colour row was turned since the tables were last set. The
    // tables are rebuilt and set at most once a tick (1.6.0: rebuilding them
    // on every wheel click lagged and went on changing after the wheel had
    // stopped, while the clicks were worked through).
    pend = false,
    // LINE OVER TOP AND BOTTOM BARS: the choice on screen, and the one saved.
    bars = 0,
    savedBars = 0,
    // CRT HUM: on, pitch (0-2), volume (0-4, shown as 1-5), sounds over it
    // (0 clicks, 1 all), RADIO BUTTON (0 radio; 1 light only: while the hum
    // is on, the button that turns the FM radio on only lights the tuning
    // light, so the hum keeps playing); the saved ones as "h,p,v,a,r"; humOk
    // when the hum files are on the card.
    hum = 0,
    pitch = 0,
    vol = 2,
    over = 0,
    rbtn = 0,
    savedHum = '0,0,2,0,0',
    humOk = false,
    // The row lit in the menu, as an index into rows().
    row = 0,
    // False once the app has closed.
    open = true,
    // True once SAVE AND EXIT has stored the tables on screen. Until then,
    // closing the app any other way puts the stored tables back.
    kept = false,
    // FREE MEMORY AND EXIT (1.6.0): take both routines out of memory as the
    // app closes, without changing what is saved.
    unload = false,
    note = '',
    // CRT HUM's warning (1.7.0): 1 while it is up, and which answer is lit
    // (0 NO, 1 YES). askAt is when it starts taking a press.
    ask = 0,
    yes = 0,
    askAt = 0,
    lastKnob = 0,
    flipInterval: number | undefined,
    exitTimeout: number | undefined;

  const ok = typeof Pip.setPalette === 'function';
  // The theme colour the built-in colour menu saved, if it ever saved one.
  // Read once: it cannot change while this app is open.
  const col = settings.color as CrtColor | undefined;

  // The four colour tables for a style and glow strength.
  function build(s: number, gl: number): Uint16Array[] {
    const top = !!col && Math.max(col.r || 0, col.g || 0, col.b || 0) >= 64;
    const q = col && top ? [col.r / 255, col.g / 255, col.b / 255] : [0, 1, 0];
    const d =
      1 - (!col || col.scanline === undefined ? 128 : col.scanline) / 255;
    const e = (!col || col.overscan === undefined ? 128 : col.overscan) / 1275;
    const k = KEEP[s] / 100;
    const lift = LIFT[s] / 100;
    const fl = gl / 20;
    // LINE COLOUR: the custom colour (0-1 each), and how much of it shows
    // on black: the glow, or the stock line's own amount.
    const LC = [lr / 255, lg / 255, lb / 255];
    const g0 = s ? fl : e;
    const p = [
      new Uint16Array(16),
      new Uint16Array(16),
      new Uint16Array(16),
      new Uint16Array(16),
    ];
    const v = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let b = 0; b < 16; b++) {
      const n = b / 15;
      // The top three shades carry a little white, as in the stock tables
      const c = Math.max(0, (b - 12) / 30);
      // Extra brightness inside the line: the headroom, one shade up for
      // the balanced style, and the glow on black
      let x = (1 - k) * n;
      if (s === 3) x += b === 0 ? fl : 1 / 15;
      else x += fl * (1 - n);
      for (let ch = 0; ch < 3; ch++) {
        const base = Math.min(1, c + q[ch] * n);
        const dim = Math.min(1, c + d * q[ch] * n);
        if (s) {
          v[ch] = k * base;
          v[3 + ch] = k * dim;
          v[6 + ch] = k * base + x * q[ch];
          v[9 + ch] = k * (dim + lift * (base - dim)) + x * q[ch];
        } else {
          // Stock formula, as in the built-in colour menu
          v[ch] = c + q[ch] * n;
          v[3 + ch] = c + d * q[ch] * n;
          v[6 + ch] = c + (e + q[ch]) * n;
          v[9 + ch] = c + (e + d * q[ch]) * n;
        }
        // LINE COLOUR: CUSTOM. Inside the line every shade moves 60% of the
        // way to the same shade in the chosen colour (a little of it on
        // black, as much as the glow): white turns the line pale, black
        // darkens it, a colour tints it.
        if (lc) {
          const t = LC[ch] * (g0 + (1 - g0) * n);
          v[6 + ch] = 0.4 * v[6 + ch] + 0.6 * t;
          v[9 + ch] = 0.4 * v[9 + ch] + 0.6 * t * (d + lift * (1 - d));
        }
      }
      for (let t = 0; t < 4; t++)
        p[t][b] = g.toColor(v[t * 3], v[t * 3 + 1], v[t * 3 + 2]);
    }
    return p;
  }

  // The header and footer are only sent when the Pip-Boy redraws them, so
  // send them again whenever the tables change; otherwise they would keep
  // the old colours until the app closes.
  function chrome(): void {
    if (typeof bH !== 'undefined' && bH.flip) bH.flip();
    if (typeof bF !== 'undefined' && bF.flip) bF.flip();
  }

  function apply(): void {
    if (!ok) return;
    Pip.setPalette(build(style, glow));
    chrome();
  }

  // Take the routine out of memory.
  function barsDrop(): void {
    const w = P.barWrap;
    const gl = global as CrtGlobal;
    // Take the wrapper off if it is still the outermost one; if something
    // else has wrapped it since, it stays in place and does nothing.
    if (w && gl.checkMode === w) gl.checkMode = w.stock;
    delete P.barSend;
    delete P.barWrap;
    delete P.barVer;
  }

  function barsOn(): void {
    P.barWant = true;
    // A routine left by an older version of this app is replaced.
    if (P.barSend && P.barVer !== BAR_VER) barsDrop();
    if (!P.barSend) setTimeout(BAR_RUN, 0);
  }

  function barsOff(): void {
    // A start still waiting in the timer queue does nothing without this.
    delete P.barWant;
    barsDrop();
    // Leave no lit rows behind.
    chrome();
    g.setColor(0).fillRect(40, 58, 439, 64).fillRect(40, 275, 439, 289);
    g.reset();
  }

  // Start the hum, or tell a running one about a new choice.
  function humOn(): void {
    P.humWant = true;
    const n = '' + (pitch + 1) + (vol + 1) + '.wav';
    const f = DIR + '/HUM' + n;
    // The same choice already playing (the app opened again): leave it.
    const same = P.humTick && P.humCfg && P.humCfg.f === f;
    P.humCfg = {
      f: f,
      o: DIR + '/OPEN' + n,
      d: OPEN_AT[pitch],
      a: over,
      r: rbtn,
      k: DIR + '/CHK' + (pitch + 1) + (vol + 1) + '.bin',
      n: CHK_N[pitch],
      H: CHK_H[pitch],
    };
    // A routine left by an older version of this app is replaced.
    if (P.humTick && P.humVer !== HUM_VER && P.humOff) P.humOff();
    // (its own file: the app holds none of its code, see HUM.ts)
    if (!P.humTick)
      setTimeout("eval(require('fs').readFile('" + DIR + "/HUM.js'))", 0);
    else if (!same && P.humNew) P.humNew();
    // (a routine whose tick has stopped is started again)
    if (P.humAlive) P.humAlive();
  }

  function humOffNow(): void {
    // A start still waiting in the timer queue does nothing without this.
    delete P.humWant;
    delete P.humCfg;
    if (P.humOff) P.humOff(true);
  }

  function humApply(): void {
    if (hum && humOk) humOn();
    else humOffNow();
  }

  // The rows the menu shows.
  // By id: style 0, glow 1, line colour 10 (1.6.0) with its red, green and
  // blue 11-13 when it is CUSTOM, bars 2, the hum's 3-6 and 9 (with its
  // files), save 7, exit 8, free memory and exit 14 (1.6.0).
  function rows(): number[] {
    const r = [0, 1, 10];
    if (lc) r.push(11, 12, 13);
    r.push(2);
    if (humOk) r.push(3, 4, 5, 6, 9);
    r.push(7, 8, 14);
    return r;
  }

  // Put back what the Pip-Boy would load at start-up.
  function revert(): void {
    if (!ok) return;
    const sp = settings.palette as string | undefined;
    if (sp) {
      const a = sp
        .split(',')
        .map((t: string) => new Uint16Array(E.toArrayBuffer(atob(t))));
      if (a.length === 4 && a[0].length === 16) {
        Pip.setPalette(a);
        return;
      }
    }
    Pip.setPalette(build(0, 0));
  }

  function store(): boolean {
    try {
      if (!style && !col && !lc) delete settings.palette;
      else
        settings.palette = build(style, glow)
          .map((a: Uint16Array) => btoa(a.buffer as ArrayBuffer))
          .join(',');
      saveSettings();
      const fs = require('fs');
      if (!fs.statSync(DIR)) fs.mkdir(DIR);
      const o: CrtChoice = {
        s: style,
        g: glow,
        b: bars,
        h: hum,
        p: pitch,
        v: vol,
        a: over,
        r: rbtn,
      };
      // LINE COLOUR only once a custom colour has been chosen
      if (lr >= 0) {
        o.c = lc;
        o.cc = [lr, lg, lb];
      }
      fs.writeFileSync(FILE, JSON.stringify(o));
      savedBars = bars;
      savedHum = humNow();
      kept = true;
      return true;
    } catch (er) {
      // The screen says it could not save; the console says why.
      print('CRT Theme Editor: save failed: ' + String(er));
      return false;
    }
  }

  function load(): void {
    try {
      const fs = require('fs');
      // No choice saved yet: start on the balanced style.
      if (!fs.statSync(FILE)) return;
      const o = JSON.parse(fs.readFileSync(FILE)) as CrtChoice;
      if (o.s >= 0 && o.s < 4) style = o.s;
      if (o.g >= 0 && o.g < 3) glow = o.g;
      bars = savedBars = o.b ? 1 : 0;
      hum = o.h ? 1 : 0;
      if (o.p && o.p > 0 && o.p < 3) pitch = o.p;
      if (o.v !== undefined && o.v >= 0 && o.v < VOLUMES) vol = o.v;
      over = o.a ? 1 : 0;
      rbtn = o.r ? 1 : 0;
      // LINE COLOUR: kept when the saved colour is three shades 0-255
      const cc = o.cc;
      if (
        cc &&
        cc.length === 3 &&
        cc.every((x: number) => x >= 0 && x <= 255 && x === (x | 0))
      ) {
        lr = cc[0];
        lg = cc[1];
        lb = cc[2];
        lc = o.c ? 1 : 0;
      }
      savedHum = humNow();
    } catch (er) {
      print('CRT Theme Editor: saved choice not read: ' + String(er));
    }
  }

  // The hum choice as one string, to compare with the saved one.
  function humNow(): string {
    return hum + ',' + pitch + ',' + vol + ',' + over + ',' + rbtn;
  }

  // What a row says, by its id.
  function label(id: number): string {
    if (id === 7) return 'SAVE AND EXIT';
    if (id === 8) return 'EXIT WITHOUT SAVING';
    if (id === 14) return 'FREE MEMORY AND EXIT';
    if (id === 10)
      return (
        'LINE COLOUR: ' +
        (!lc
          ? 'THEME'
          : !(lr + lg + lb)
            ? 'BLACK'
            : (lr & lg & lb) === 255
              ? 'WHITE'
              : 'CUSTOM')
      );
    if (id > 10 && id < 14) {
      const t =
        ['LINE RED', 'LINE GREEN', 'LINE BLUE'][id - 11] +
        ': ' +
        [lr, lg, lb][id - 11];
      return adj === id ? '< ' + t + ' >' : t;
    }
    return (
      ROW_NAMES[id] +
      ': ' +
      (id === 0
        ? STYLES[style]
        : id === 1
          ? style
            ? GLOWS[glow]
            : '-'
          : id === 2
            ? bars
              ? 'ON'
              : 'OFF'
            : id === 3
              ? hum
                ? 'ON'
                : 'OFF'
              : id === 4
                ? vol + 1 + ' OF ' + VOLUMES
                : id === 5
                  ? PITCHES[pitch]
                  : id === 9
                    ? RBTN[rbtn]
                    : OVERS[over])
    );
  }

  // The menu as a wheel, as in Dust & Rads: the lit row in the middle, two
  // rows either side of it (as many as fit above the blocks), wrapping round,
  // and a slim scroll marker on the right (arrows, a rail and a thumb for the
  // place in the list). Rows are 21 px apart, centred at y 40 to 124.
  function wheel(): void {
    const ids = rows();
    const n = ids.length;
    G.setColor(3).fillRect(24, 72, 360, 92);
    for (let r = -2; r < 3; r++) {
      // With fewer than five rows in the list, none is shown twice.
      if (r && (r + n) % n === 0) continue;
      const s = label(ids[(row + r + n) % n]);
      G.setColor(r ? 2 : 0);
      if (r) G.setFontMonofonto16();
      else G.setFontMonofonto18();
      G.drawString(s, 192, 82 + r * 21);
    }
    const h = Math.floor(86 / n);
    G.setColor(2)
      .fillPoly([372, 30, 367, 36, 377, 36])
      .fillPoly([372, 134, 367, 128, 377, 128]);
    G.setColor(1).drawLine(372, 39, 372, 125);
    G.setColor(3).fillRect(371, 39 + row * h, 373, 39 + row * h + h);
  }

  // The content buffer is 210 rows high.
  function draw(): void {
    if (!open) return;
    G.clear().setFontAlign(0, 0).setColor(3).setFontMonofonto18();
    G.drawString('CRT THEME EDITOR', 200, 13);
    G.setColor(2).drawLine(24, 26, 376, 26);
    if (!ok) {
      G.setColor(3).drawString('THIS FIRMWARE CANNOT', 200, 80);
      G.drawString('CHANGE THE SCAN LINE', 200, 104);
      G.setColor(2).drawString('PRESS LEFT WHEEL TO EXIT', 200, 160);
      return;
    }
    if (ask) {
      // CRT HUM: ON asks first, because the hum stays in memory in every
      // app and game. NO is lit when it opens.
      G.drawString('CRT HUM USES MEMORY', 200, 44);
      G.setColor(2).setFontMonofonto16();
      G.drawString('IT STAYS LOADED IN EVERY APP AND GAME', 200, 68);
      G.drawString('(ABOUT 800 BLOCKS). BIG GAMES MAY RUN', 200, 86);
      G.drawString('SLOWER OR FAIL TO START WITH IT ON.', 200, 104);
      G.setColor(3)
        .setFontMonofonto18()
        .drawString('TURN THE HUM ON?', 200, 132);
      for (let i = 0; i < 2; i++) {
        const x = 100 + i * 120;
        if (i === yes)
          G.setColor(3)
            .fillRect(x, 150, x + 80, 176)
            .setColor(0);
        else G.setColor(2).drawRect(x, 150, x + 80, 176);
        G.drawString(i ? 'YES' : 'NO', x + 40, 164);
      }
      G.setColor(2).setFontMonofonto16();
      G.drawString('WHEELS: CHOOSE   PRESS LEFT WHEEL: OK', 200, 198);
      return;
    }
    wheel();
    G.setColor(2).setFontMonofonto16();
    G.drawString(note || 'WHEELS: MOVE   PRESS LEFT WHEEL: SELECT', 200, 151);
    // Four blocks, black to bright, for watching the line cross each shade
    for (let i = 0; i < 4; i++) {
      G.setColor(i).fillRect(32 + i * 85, 161, 112 + i * 85, 186);
      G.setColor(2).drawRect(32 + i * 85, 161, 112 + i * 85, 186);
    }
    G.setColor(2).drawString('WATCH THE LINE CROSS THE BLOCKS', 200, 198);
  }

  function unhook(): void {
    if (flipInterval) clearInterval(flipInterval);
    flipInterval = undefined;
    if (exitTimeout) clearTimeout(exitTimeout);
    exitTimeout = undefined;
    Pip.removeListener('knob1', onKnob1);
    Pip.removeListener('knob2', onKnob2);
    Pip.removeListener('torch', onTorch);
    // An unsaved preview does not outlive the app, whichever way it closes:
    // an exit row, the mode dial, the power button or sleep.
    if (open && !kept) {
      revert();
      if (ok && bars !== savedBars) {
        bars = savedBars;
        if (bars) barsOn();
        else barsOff();
      }
      if (ok && humNow() !== savedHum) {
        const v = savedHum.split(',');
        hum = +v[0];
        pitch = +v[1];
        vol = +v[2];
        over = +v[3];
        rbtn = +v[4];
        humApply();
      }
    }
    // FREE MEMORY AND EXIT: the line over the bars and the hum leave memory
    // (and give back what they hold) until the app is next opened. A start
    // still waiting in the timer queue does nothing without the Want flags.
    if (unload) {
      delete P.barWant;
      barsDrop();
      delete P.humWant;
      delete P.humCfg;
      if (P.humOff) P.humOff(true);
    }
    open = false;
    g.clear();
  }

  function exit(): void {
    exitTimeout = undefined;
    if (Pip.remove) Pip.remove();
    delete Pip.remove;
    if (typeof submenuApps === 'function') {
      showMainMenu();
      submenuApps();
    } else E.reboot();
  }

  // The theme colour as the built-in colour menu keeps it (stock green if
  // it never saved one), each shade rounded to the 17 steps here.
  function themeRGB(): number[] {
    const top = !!col && Math.max(col.r || 0, col.g || 0, col.b || 0) >= 64;
    const q = col && top ? [col.r, col.g, col.b] : [0, 255, 0];
    return q.map((x: number) => Math.round(x / 17) * 17);
  }

  // A colour row being changed: one step of 17 (16 steps, 0 to 255).
  function shade(id: number, dir: number): void {
    const cc = [lr, lg, lb];
    const i = id - 11;
    cc[i] = Math.max(0, Math.min(255, cc[i] + (dir > 0 ? 17 : -17)));
    lr = cc[0];
    lg = cc[1];
    lb = cc[2];
    pend = true;
  }

  // Step the value on the current row to its next choice.
  function change(): void {
    const id = rows()[row];
    if (id === 10) {
      lc = lc ? 0 : 1;
      // First time: start from the theme's colour, so nothing jumps
      if (lc && lr < 0) {
        const q = themeRGB();
        lr = q[0];
        lg = q[1];
        lb = q[2];
      }
      adj = -1;
      note = '';
      apply();
      draw();
      return;
    }
    // A colour row: a press starts or ends changing it with the wheels
    if (id > 10) {
      adj = adj === id ? -1 : id;
      note = adj < 0 ? '' : 'WHEELS: CHANGE   PRESS LEFT WHEEL: DONE';
      draw();
      return;
    }
    if (id > 2) {
      if (id === 3 && !hum) {
        // Turning the hum on: the warning answers it (see onKnob1).
        ask = 1;
        yes = 0;
        askAt = getTime() + 0.35;
        draw();
        return;
      }
      if (id === 3) hum = 0;
      else if (id === 4) vol = (vol + 1) % VOLUMES;
      else if (id === 5) pitch = (pitch + 1) % 3;
      else if (id === 9) rbtn = rbtn ? 0 : 1;
      else over = over ? 0 : 1;
      humApply();
      note = '';
      draw();
      return;
    }
    if (id === 2) {
      bars = bars ? 0 : 1;
      if (bars) barsOn();
      else barsOff();
      note = '';
      draw();
      return;
    }
    if (id === 0) style = (style + 1) % 4;
    else if (id === 1 && style) glow = (glow + 1) % 3;
    else return;
    note = '';
    apply();
    draw();
  }

  // Left wheel: positive = up, 0 = press.
  function onKnob1(dir: KnobDirection): void {
    const t = getTime();
    if (t - lastKnob < 0.03) return;
    lastKnob = t;
    if (!ok) {
      if (!dir && !exitTimeout) exitTimeout = setTimeout(exit, 10);
      return;
    }
    const n = rows().length;
    const id = rows()[row];
    if (ask) {
      // The warning: a turn of either wheel moves between NO and YES, a
      // press takes the lit one. The press that opened it can't also answer.
      if (dir) {
        Pip.knob1Click(dir);
        yes = yes ? 0 : 1;
      } else if (t >= askAt) {
        ask = 0;
        if (yes) {
          hum = 1;
          humApply();
        }
        note = '';
      }
      draw();
    } else if (dir && adj >= 0) {
      Pip.knob1Click(dir);
      shade(adj, dir);
    } else if (dir) {
      Pip.knob1Click(dir);
      row = (row - dir + n) % n;
      draw();
    } else if ((id < 7 || id > 8) && id !== 14) change();
    else if (!exitTimeout) {
      if (id === 7 && !store()) {
        note = 'COULD NOT SAVE (NO SD CARD?)';
        draw();
        return;
      }
      // FREE MEMORY AND EXIT: as EXIT WITHOUT SAVING, then the routines go.
      if (id === 14) unload = true;
      // EXIT WITHOUT SAVING needs nothing more: closing puts the stored
      // tables back.
      exitTimeout = setTimeout(exit, 10);
    }
  }

  // Top wheel: moves between the rows like the left wheel (positive = next).
  // Values change only on a left-wheel press.
  function onKnob2(dir: KnobDirection): void {
    if (!dir || !ok) return;
    Pip.knob2Click(dir);
    if (ask) {
      yes = yes ? 0 : 1;
      draw();
      return;
    }
    if (adj >= 0) {
      shade(adj, dir);
      return;
    }
    const n = rows().length;
    row = (row + (dir > 0 ? 1 : n - 1)) % n;
    draw();
  }

  function onTorch(): void {
    Pip.brightness = [1, 5, 10, 15, 20].find((v) => v > Pip.brightness) || 1;
    Pip.updateBrightness();
  }

  Pip.remove = unhook;
  // A routine that took itself out after errors (1.6.0) says so here once
  // (it is started again below if its choice is ON). Errors it caught and
  // carried on from only go to the console.
  const hs = !!P.humErr && !P.humTick;
  const bs = !!P.barErr && !P.barSend;
  if (hs || bs)
    note =
      (hs ? (bs ? 'HUM AND LINE' : 'HUM') : 'LINE OVER BARS') +
      ' STOPPED AFTER AN ERROR';
  if (P.humErr || P.barErr)
    print('CRT Theme Editor: ' + (P.humErr || '') + ' ' + (P.barErr || ''));
  delete P.humErr;
  delete P.barErr;
  load();
  // The hum is optional: its rows show only when its files are on the card
  // (checked by the first one; a choice whose file is missing stays silent).
  try {
    humOk = !!require('fs').statSync(DIR + '/HUM11.wav');
  } catch (er) {
    humOk = false;
  }
  apply();
  // After the Pip-Boy has been switched off and on the routines are gone:
  // start them again if the saved choice is ON.
  if (ok && bars) barsOn();
  if (ok && hum && humOk) humOn();
  draw();
  Pip.on('knob1', onKnob1);
  Pip.on('knob2', onKnob2);
  Pip.on('torch', onTorch);
  // The line is drawn each time the content is sent, so keep sending it, as
  // the Pip-Boy's own menus do. Nothing else sends it while the app is open:
  // the firmware's 20 sends a second stop when its submenu is removed.
  flipInterval = setInterval(() => {
    if (Pip.sleeping || (global.BTN_POWER && BTN_POWER.read())) unhook();
    else if (open) {
      if (pend) {
        pend = false;
        apply();
        draw();
      }
      G.flip();
      // The main menu is not running while the app is open, so send the
      // bars from here to show the setting at work.
      if (bars && P.barSend)
        try {
          P.barSend();
        } catch (er) {
          // (the menu's wrapper counts errors and takes the routine out)
        }
    }
  }, 50);
})();
