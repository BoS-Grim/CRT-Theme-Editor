// =============================================================================
//  Name: CRT Theme Editor (launcher)
//  Author: BoS-Grim
//  License: MIT
//  Repository: https://github.com/CodyTolene/pip-boy-3000-mk-v-apps
// =============================================================================
//  Loads the app (USER/CRTLINE/APP.js) a few functions at a time. Read in one
//  go it needed about twice its size while it loaded, and with the hum and the
//  bars already running that no longer fitted: the Pip-Boy stayed on its
//  loading screen (up to 1.7.1).
//
//  The pieces are evaluated in this function's scope, so it has no variables
//  of its own: the app's short names would overwrite them. Everything is kept
//  on one global, CRL, which is deleted when the app is up.

// If the app isn't up after three seconds, bring the menu back.
setTimeout(
  "if(global.CRL||!(Pip.remove||Pip.removeSubmenu)){try{CRL.f.close()}catch(e){}delete global.CRL;print('CRT Theme Editor: not loaded');if(!Pip.sleeping){try{if(Pip.remove)Pip.remove()}catch(e){}delete Pip.remove;showMainMenu()}}",
  3000,
);

(function (): void {
  if (Pip.removeSubmenu) Pip.removeSubmenu();
  delete Pip.removeSubmenu;
  if (Pip.remove) Pip.remove();
  delete Pip.remove;

  // Very little left even so: let the hum go. The app starts it again.
  if (process.memory().free < 2200 && Pip.humTick && Pip.humOff) Pip.humOff();

  // The file is !function(){ ... }(); and only what's inside is wanted.
  global.CRL = {
    f: E.openFile('USER/CRTLINE/APP.js', 'r'),
    n: (require('fs').statSync('USER/CRTLINE/APP.js') || { size: 0 }).size - 16,
    c: '',
    i: 0,
    b: '',
    e: '',
  };
  CRL.f.skip(12);
  while (CRL.n > 0) {
    CRL.c = CRL.f.read(CRL.n > 1024 ? 1024 : CRL.n) as string;
    CRL.n -= CRL.c.length;
    // Look in the fresh piece only: searching a joined string is slow.
    CRL.i = CRL.n > 0 ? CRL.c.lastIndexOf('}function ') : -1;
    if (CRL.i < 0) CRL.b += CRL.c;
    else {
      CRL.e = CRL.b + CRL.c.slice(0, CRL.i + 1);
      CRL.b = CRL.c.slice(CRL.i + 1);
      eval(CRL.e);
    }
  }
  CRL.f.close();
  CRL.e = CRL.b;
  CRL.b = CRL.c = '';
  eval(CRL.e);
  delete global.CRL;
})();
