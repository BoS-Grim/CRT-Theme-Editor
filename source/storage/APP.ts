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

  // The routine behind LINE OVER TOP AND BOTTOM BARS. It has to outlive this
  // app, so it is started from a string: a string timer runs in the global
  // scope and keeps nothing of this app in memory.
  // - It wraps checkMode, which the main menu calls every 50 ms and which
  //   stops when an app opens, so apps are never drawn over.
  // - The line's row comes from the clock, as in the firmware: one sweep every
  //   5.33 s, 110 rows above the screen to 530 below its top. Each bar is sent
  //   from a little before the line reaches it until about 0.7 s after it
  //   should have left (measured on firmware 1.35: stopping sooner left the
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
  const BAR_VER = 5;
  const BAR_RUN =
    'if(Pip.barWant&&!Pip.barSend){(function(){var o=checkMode,t=0,b=0,L=0,N=0,V=1,' +
    'A=Graphics.createArrayBuffer(57,1,2,{msb:true}),' +
    'B=Graphics.createArrayBuffer(80,3,2,{msb:true});' +
    'Pip.barVer=5;' +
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
    'Pip.barWrap=function(){o();if(Pip.barSend)Pip.barSend()};' +
    'Pip.barWrap.stock=o;checkMode=Pip.barWrap})()}';
  const P = Pip as CrtPip;

  let style = 3,
    glow = 1,
    // LINE OVER TOP AND BOTTOM BARS: the choice on screen, and the one saved.
    bars = 0,
    savedBars = 0,
    row = 0,
    // False once the app has closed.
    open = true,
    // True once SAVE AND EXIT has stored the tables on screen. Until then,
    // closing the app any other way puts the stored tables back.
    kept = false,
    note = '',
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
      if (!style && !col) delete settings.palette;
      else
        settings.palette = build(style, glow)
          .map((a: Uint16Array) => btoa(a.buffer as ArrayBuffer))
          .join(',');
      saveSettings();
      const fs = require('fs');
      if (!fs.statSync(DIR)) fs.mkdir(DIR);
      fs.writeFileSync(FILE, JSON.stringify({ s: style, g: glow, b: bars }));
      savedBars = bars;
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
    } catch (er) {
      print('CRT Theme Editor: saved choice not read: ' + String(er));
    }
  }

  function line(i: number, y: number, t: string): void {
    if (i === row) {
      G.setColor(1).fillRect(24, y - 10, 376, y + 10);
      G.setColor(3).drawRect(24, y - 10, 376, y + 10);
    }
    G.setColor(3).drawString(t, 200, y);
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
    line(0, 42, 'STYLE: ' + STYLES[style]);
    line(1, 63, 'GLOW ON BLACK: ' + (style ? GLOWS[glow] : '-'));
    line(2, 84, 'LINE OVER TOP AND BOTTOM BARS: ' + (bars ? 'ON' : 'OFF'));
    line(3, 105, 'SAVE AND EXIT');
    line(4, 126, 'EXIT WITHOUT SAVING');
    G.setColor(2).setFontMonofonto16();
    G.drawString(note || 'WHEELS: MOVE   PRESS LEFT WHEEL: SELECT', 200, 144);
    // Four blocks, black to bright, for watching the line cross each shade
    for (let i = 0; i < 4; i++) {
      G.setColor(i).fillRect(32 + i * 85, 155, 112 + i * 85, 189);
      G.setColor(2).drawRect(32 + i * 85, 155, 112 + i * 85, 189);
    }
    G.setColor(2).drawString('WATCH THE LINE CROSS THE BLOCKS', 200, 200);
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

  // Step the value on the current row to its next choice.
  function change(): void {
    if (row === 2) {
      bars = bars ? 0 : 1;
      if (bars) barsOn();
      else barsOff();
      note = '';
      draw();
      return;
    }
    if (row === 0) style = (style + 1) % 4;
    else if (row === 1 && style) glow = (glow + 1) % 3;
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
    if (dir) {
      Pip.knob1Click(dir);
      row = (row - dir + 5) % 5;
      draw();
    } else if (row < 3) change();
    else if (!exitTimeout) {
      if (row === 3 && !store()) {
        note = 'COULD NOT SAVE (NO SD CARD?)';
        draw();
        return;
      }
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
    row = (row + (dir > 0 ? 1 : 4)) % 5;
    draw();
  }

  function onTorch(): void {
    Pip.brightness = [1, 5, 10, 15, 20].find((v) => v > Pip.brightness) || 1;
    Pip.updateBrightness();
  }

  Pip.remove = unhook;
  load();
  apply();
  // After the Pip-Boy has been switched off and on the routine is gone:
  // start it again if the saved choice is ON.
  if (ok && bars) barsOn();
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
      G.flip();
      // The main menu is not running while the app is open, so send the
      // bars from here to show the setting at work.
      if (bars && P.barSend) P.barSend();
    }
  }, 50);
})();
