// Checks the test: each entry breaks the built app or hum routine in one
// deliberate way, and crt_test.cjs must then fail. The patterns are text from
// the 1.7.1 build. A break that passes
// ("SURVIVED") is a gap in the test.
//   node crt_mutants.cjs [folder with crtline.js and CRTLINE/HUM.js] [sounds folder]
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const pick = (a, l) => a || l.find(p => fs.existsSync(p)) || l[0];
const DIR = pick(process.argv[2], [path.join(ROOT, 'sdcard/USER'), path.join(ROOT, 'repo/sdcard/USER')]);
const SND = pick(process.argv[3], [path.join(ROOT, 'optional-sounds/USER/CRTLINE'), path.join(ROOT, 'repo/optional-sounds/USER/CRTLINE')]);
const A = 'CRTLINE/APP.js', H = 'CRTLINE/HUM.js';
const M = [
  [A, 'N=[100,85,100,100]', 'N=[100,100,100,100]', 'PURE COLOUR no longer dims the picture'],
  [A, 'L=[0,0,100,50]', 'L=[0,0,100,100]', 'BALANCED lifts the dim rows all the way'],
  [A, 'd+=3===e?0===t?f:1/15:f*(1-r)', 'd+=3===e?0===t?f:0:f*(1-r)', 'BALANCED no longer goes up one shade in the line'],
  [A, '.4*E[6+t]+.6*e', '.9*E[6+t]+.1*e', 'a custom line colour only tints 10%'],
  [A, 're&&!ne&&(', 're&&ne&&(', 'an unsaved look is not undone on the way out'],
  [A, 'fe=getTime()+.35', 'fe=getTime()+0', 'the press that opens the hum warning can also answer it'],
  [A, 'se=1,ae=0,', 'se=1,ae=1,', 'the hum warning opens with YES lit'],
  [A, '3!==e||J?(', '3!==e?(', 'turning the hum on does not ask'],
  [A, '6!==w.barVer', '7!==w.barVer', 'the app thinks its own bars routine is an old one'],
  [A, '28!==w.humVer', '29!==w.humVer', 'the app thinks its own hum routine is an old one'],
  [A, 'APPS:1,SERIAL:1', 'APPS:1,AID:1,SERIAL:1', 'the bars are sent on INV > AID'],
  [A, 'MAINTENANCE:1,M5:1', 'MAINTENANCE:1', 'the bars are not sent on RADIO'],
  [A, '++X>2', '++X>200', 'the bars routine never takes itself out'],
  [A, 'p>-82&&p<216', 'p>-82&&p<116', 'the header is sent for less of the sweep'],
  [A, 'if(s?s.bV!==N:!L)', 'if(s?!s.bV:!L)', 'a page function used again is not seen as a new page'],
  [A, '||Pip.hideFooter)V=1', ')V=1', 'a hidden footer does not stop the bars'],
  [A, 'e&&t.checkMode===e&&(t.checkMode=e.stock),', 't.checkMode=e&&e.stock,', 'turning the bars off undoes another app\'s wrapper'],
  [A, 'G>=0&&(r.c=D,r.cc=[G,K,Y])', 'G>=1e9&&(r.c=D,r.cc=[G,K,Y])', 'the line colour is not saved'],
  [A, 'B||le||D?settings.palette=', '1?settings.palette=', 'the stored palette is never removed'],
  [A, 'delete w.humCfg,w.humOff&&w.humOff(!0)),re=!1', 'delete w.humCfg),re=!1', 'FREE MEMORY AND EXIT leaves the hum loaded'],
  [A, 'ie&&(delete w.barWant,n(),', 'ie&&(', 'FREE MEMORY AND EXIT leaves the bars routine loaded'],
  [A, 'O.flip(),x&&w.barSend', 'x&&w.barSend', 'the content is no longer sent 20 times a second'],
  [A, 'r-ce<.03', 'r-ce<0', 'the left wheel has no debounce'],
  [A, 'I=[24,74,28]', 'I=[24,70,28]', 'the app names the wrong number of pieces for the lower pitch'],
  [A, 'M=[3,3.7797,2.3811]', 'M=[3,3.7797,9]', 'the wrong opening length for the higher pitch'],
  [A, 'q&&(q=!1,r(),l())', '0', 'a turned colour row never reaches the screen'],
  [A, 'Y=r[2],q=!0}', 'Y=r[2],q=!0,Pip.setPalette(e(B,V))}', 'the tables are rebuilt on every wheel click'],
  [A, 'Pip.brightness=[1,5,10,15,20]', 'Pip.brightness=[1,5,10]', 'brightness stops at 10'],
  [H, '13568', '16384', 'the hum counts on a queue of 16,384 samples', 2],
  [H, 'p?6:25', 'p?6:5', 'the hum returns 0.5 s after another sound'],
  [H, 'p?6:25', 'p?25:25', 'the hum waits 2.5 s after a click'],
  [H, 'e.a&&!A?0:', 'e.a&&!A?25:', 'ALL SOUNDS waits 2.5 s after music'],
  [H, '"UI/RADIO_ON.wav"===e', '"UI/RADIO_ONX.wav"===e', 'LIGHT ONLY plays the radio-on click'],
  [H, 'h&&t<1200', 'h&&t<12', 'the buffer is not given back when memory is short'],
  [H, 't>2e3&&(_=!1)', 't>1300&&(_=!1)', 'the buffer is taken back with only 1,500 free'],
  [H, 'R>2&&t.humOff', 'R>200&&t.humOff', 'the hum never takes itself out after errors'],
  [H, 'i-D>10&&(R=0)', 'i-D>1e9&&(R=0)', 'errors far apart add up'],
  [H, 'if(L||getTime()-U<1.5)return;', 'return;', 'a stopped tick is never started again'],
  [H, 'r=n.indexOf("auds")', 'r=n.indexOf("audz")', 'a video\'s sound is not found'],
  [H, 'for(let t=0;t<4;t++){const t=e.read(4096)', 'for(let t=0;t<1;t++){const t=e.read(4096)', 'only the first 4 KB of a video are read'],
  [H, 'peek32(1073897588)>c&&(u-=31)', '0', 'a step that passes during the read is not allowed for'],
  [H, 'let u=l/33+.5|0', 'let u=l/33+40.5|0', 'pieces are placed 40 blocks late'],
  [H, 'if(!f&&!I)return 30;', '', 'a piece is mixed even when it does not fit'],
  [H, 'return!j(o/2)||(', 'return(', 'a click is mixed even when it does not fit'],
  [H, 'if(e<x)return!0;', '', 'clicks pile up while one still sounds'],
  [H, '!E.getAddressOf(c,!0))return!1', '0)return!1', 'a click in pieces is mixed anyway'],
  [H, 'K(),t.humI=setInterval(at,100)}', 'K(),h||E.defrag(),t.humI=setInterval(at,100)}', 'memory is tidied when the buffer is missing'],
  [H, 'e.audioStart===z&&(e.audioStart=i)', 'e.audioStart=i', 'turning the hum off undoes another app\'s wrapper'],
  [H, 'A&&(i.call(Pip,t),r.call(Pip),A=!1)', 'A=!1', 'the hum is not restarted to get its own rate'],
  [H, 'if(!g||"audio"!==t)return g&&"both"===t?"video":t', 'return t', 'Pip.streamPlaying() counts the hum'],
  [H, 'if(1===o)throw t;q(String(t)),o||i.call(Pip,e,r)', 'q(String(t))', 'after an error in the hum the firmware\'s audioStart is not called'],
  [H, 'W(),a&&N&&u&&l){', 'W(),0){', 'the radio is not turned off when the hum leaves with the light on alone'],
  [H, '!i&&n&&N||(N=!1)', 'N=!1', 'the power-off step ends the light only'],
  [H, 'F&&!r&&N&&e.radioOn&&$()', '0', 'the tuning light is not lit again after waking'],
  [H, 'et=function(t){(L||!N)&&d&&l&&d.call(l,t)}', 'et=function(t){d&&l&&d.call(l,t)}', 'tuning works with the light on alone'],
  [H, 'i&&i.r||N?nt():rt()', 'nt()', 'the radio is wrapped even with RADIO BUTTON: RADIO'],
  [H, '5!==Pip.mode&&(P=!0)', 'P=!1', 'no opening after sleep'],
  [H, 'g||W();const r={overlap:!0}', 'const r={overlap:!0}', 'the pieces carry on under an app that mixes its own sounds'],
  [H, '16e3===function(t){try{const e=E.openFile(t,"r"),i=e.read(28)', '0!==function(t){try{const e=E.openFile(t,"r"),i=e.read(28)', 'pieces are mixed under a sound at any rate'],
  [H, 't.humVer=28', 't.humVer=27', 'the routine carries an old version number'],
  [H, 'if(L=!0,', 'if(', 'a removed routine is never marked as gone (the 1.7.0 fault)'],
  [H, 'if(L)return void i.call(Pip,e,r);', '', 'a removed routine\'s audioStart wrapper still does its work'],
  [H, 'if(L||getTime()-U<1.5)return;', 'if(getTime()-U<1.5)return;', 'a removed routine can start its timer again'],
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crtmut-'));
let survived = 0, n = 0;
for (const [file, from, to, what, count] of M) {
  const src = fs.readFileSync(path.join(DIR, file), 'latin1');
  const found = src.split(from).length - 1;
  if (found !== (count || 1)) { console.log('PATTERN NOT FOUND (' + found + '): ' + what + '   [' + from + ']'); survived++; continue; }
  const d = path.join(tmp, 'm' + n++); fs.mkdirSync(path.join(d, 'CRTLINE'), { recursive: true });
  for (const f of [A, H]) fs.writeFileSync(path.join(d, f), f === file ? src.split(from).join(to) : fs.readFileSync(path.join(DIR, f), 'latin1'), 'latin1');
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'crt_test.cjs'), d, SND], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = (r.stdout || '') + (r.stderr || ''), fails = out.split('\n').filter(l => /^FAIL/.test(l));
  if (r.status === 0) { survived++; console.log('SURVIVED: ' + what); }
  else console.log('caught (' + (fails.length || 'crash') + '): ' + what + (fails[0] ? '   e.g. ' + fails[0].slice(0, 110) : '   ' + out.trim().split('\n').slice(-1)[0].slice(0, 110)));
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log((M.length - survived) + ' of ' + M.length + ' breaks caught' + (survived ? ', ' + survived + ' NOT caught' : ''));
process.exit(survived ? 1 : 0);
