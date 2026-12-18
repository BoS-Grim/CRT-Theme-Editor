# CRT Theme Editor

An app for the Pip-Boy 3000 Mk V (The Wand Company) that changes how the moving
scan line looks.

> **Mk V only, for now.** It will not run on the Pip-Boy 3000 (3000a) yet. A
> version for that model is planned.

![CRT Theme Editor on the Pip-Boy](screenshot.png)

The stock scan line adds an equal amount of red, green and blue to whatever it
passes over. On a theme whose main colour is already at full brightness, that
can only make the line whiter. This app brightens the line along your theme's
own colour instead.

| Style       | What the line does                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| ORIGINAL    | The stock line.                                                                                               |
| PURE COLOUR | The whole picture is 15% dimmer, and the line lifts it back to full. Subtle.                                  |
| BRIGHT ROWS | Stock brightness. Inside the line the dim rows rise to full, so the line is about a third brighter.           |
| BALANCED    | Stock brightness. Inside the line the dim rows rise halfway and every dark and middle shade goes up one step. |

`GLOW ON BLACK` adds a faint glow of the theme colour to the black background
inside the line (off, low or high).

`LINE OVER TOP AND BOTTOM BARS` (new in 1.3.0) carries the line across the
Pip-Boy's top bar (the tabs) and bottom bar (the date and battery) as well.
On a stock Pip-Boy the line stops at both. See
[below](#line-over-the-top-and-bottom-bars) for how long it stays on.

`CRT HUM` (new in 1.4.0, optional) plays the hum of an old CRT screen
wherever you are on the Pip-Boy. See [below](#crt-hum).

## Install

Copy the three files in [`sdcard/`](sdcard) to the same places on the
Pip-Boy's SD card:

| File in this repository       | Goes to on the SD card |
| ----------------------------- | ---------------------- |
| `sdcard/USER/crtline.js`      | `USER/crtline.js`      |
| `sdcard/USER/CRTLINE/HUM.js`  | `USER/CRTLINE/HUM.js`  |
| `sdcard/APPINFO/crtline.info` | `APPINFO/crtline.info` |

You can do that with the card in a card reader, or over USB with the file
manager on [pip-boy.com](https://www.pip-boy.com/3000-mk-v/file-manager). The
app then appears as **CRT Theme Editor** under INV > APPS.

**The hum (optional, 3.4 MB).** To add `CRT HUM`, also copy the 45 files in
[`optional-sounds/USER/CRTLINE/`](optional-sounds/USER/CRTLINE) into
`USER/CRTLINE/` on the card. Without them the app works as before and its
hum rows stay hidden. The `CHK` files (1.8 MB) are only needed for
`SOUNDS OVER HUM: ALL SOUNDS`; without them that choice works like `CLICKS`.

## Using it

| Input                   | Action                                  |
| ----------------------- | --------------------------------------- |
| Top-left knob (rotate)  | Move between the rows                   |
| Top-right knob (rotate) | Move between the rows                   |
| Top-left knob (press)   | Change the value, or choose an exit row |
| Top-right torch button  | Cycle screen brightness                 |
| Power button            | Sleep (the app closes itself)           |

Changes show at once. `SAVE AND EXIT` keeps the style: the Pip-Boy loads it
every time it starts. `EXIT WITHOUT SAVING` puts back what was saved before,
and so does leaving the app any other way (the mode dial, the power button,
sleep): a style you only tried never stays on screen.

## Where it applies

The style shows wherever the Pip-Boy draws its moving scan line.

The STAT and MAP screens are videos, and the firmware draws video without the
moving line, so there is no line to change there. The stock line is absent
there too. With `PURE COLOUR` saved, video on those screens is about 15%
dimmer, because that style dims the whole picture and the line that lifts it
back never crosses video.

## Line over the top and bottom bars

The firmware sends its top and bottom bars to the screen only when they
change, and with the scan effect switched off, so the moving line never
crosses them. With this setting `ON`, a small routine sends both bars again
with the effect on while the line is near them, plus the black rows between
the bars and the middle of the screen, so the line and its glow run the full
height.

- It works on these main-menu screens, not only in this app: INV >
  ATTACHMENTS, APPAREL, APPS and SERIAL; DATA > CLOCK, LISTS and MAINTENANCE;
  and RADIO.
- **Every other screen is left exactly as the Pip-Boy draws it:** STAT, MAP,
  INV > AID and ID, DATA > STATS and FEEDS. Those play video or show pictures
  that are drawn over part of the bars, so the line stops at the bars there,
  as on a stock Pip-Boy. A screen the app does not know is left alone too.
- It stops while any app is open, so it never draws over an app.
- **It lives in memory, so it is gone when the Pip-Boy is switched off.** Open
  CRT Theme Editor once after switching on and it starts again (no need to
  save again). The saved colours do not need this; the Pip-Boy loads those by
  itself.
- Nothing is written to the Pip-Boy's internal flash. Running code at every
  start would need that, and this app does not do it.
- Cost, measured on a Mk V: about 4.5 ms of each 50 ms menu update on average,
  and about 70 blocks of memory while it is on.
- To turn it off, set it to `OFF` and choose `SAVE AND EXIT`, or switch the
  Pip-Boy off and do not open the app.

## CRT hum

New in 1.4.0, with the optional files installed. Five more rows appear in the
app (`RADIO BUTTON` since 1.5.0):

![The CRT hum rows in CRT Theme Editor](screenshot-hum.png)

| Row               | Values                                                            |
| ----------------- | ----------------------------------------------------------------- |
| `CRT HUM`         | `ON` or `OFF`                                                     |
| `HUM VOLUME`      | 1 to 5, each step 6 dB (the Pip-Boy has one volume for all sound) |
| `HUM PITCH`       | `ORIGINAL`, `LOWER` or `HIGHER`                                   |
| `SOUNDS OVER HUM` | `CLICKS` or `ALL SOUNDS`                                          |
| `RADIO BUTTON`    | `RADIO` or `LIGHT ONLY`                                           |

- When the hum starts it plays the recording's opening (a start-up and a
  click) once, then loops the steady hum. A change in the app is heard at
  once.
- `CLICKS`: the Pip-Boy's clicks play over the hum (a tab's longer click may
  stop it for a moment when memory is short). Any other sound (an app's
  music, a video with sound) stops it, and it comes back 2.5 s after that
  sound ends (0.6 s after a click).
- `ALL SOUNDS`: the hum also carries on under other apps' sounds and music,
  6 dB quieter. It is mixed in a quarter of a second at a time, each piece
  placed exactly where it is due and only where it fits, so the other sound
  is never delayed.
- A game that mixes its own effects over its music (Nuka Pour on
  `MUSIC + EFFECTS`) gets the sound to itself once it starts doing so, until
  its sound stops. Running both at once cost Nuka Pour a quarter of its frame
  rate and most of its effects.
- Silent for a video with sound, while the FM radio or the radio's clips
  play, on the RADIO page and in sleep.
- `RADIO BUTTON: LIGHT ONLY` (1.5.0): while the hum is on, the radio button
  (play held with a press of the left wheel) only lights the tuning light.
  The FM radio stays off and silent, its on and off clicks are skipped, and
  the hum keeps playing. The tune buttons do nothing while the light is on
  alone, and it stays that way through powering the Pip-Boy off and on: the
  light comes back on with the screen and the hum plays on (since 1.5.2).
  Press the radio button again to turn the light off. On the RADIO
  page the radio works as normal, and an alarm set to the radio still plays
  it. `RADIO` (the default) leaves the button as it was: the radio plays and
  the hum waits for it.
- If the hum's timer ever stops (it happened once during testing, cause not
  found), the hum starts it again at the next sound or when the app opens
  (since 1.5.0).
- **It lives in memory, like the line over the bars.** Open CRT Theme Editor
  once after switching the Pip-Boy on and it starts again.
- Memory: about 800 blocks while it is on, about half of that a sound buffer
  it keeps so that clicks and game music can be mixed over it even when
  memory is broken up. It takes that buffer when it starts; if memory is
  already too broken up then, the app tidies it once first (since 1.4.1:
  about 3 seconds in which the app does not respond). Its code is its own
  file, `USER/CRTLINE/HUM.js`, so the app needs about 1,800 blocks at most to
  open.
- The hum was made with ElevenLabs ([elevenlabs.io](https://elevenlabs.io)).

### If the hum is quiet

- **The FM radio is on.** The hum waits while the real radio is on (the
  tuning light is lit and the radio plays). Press the radio button once to
  turn the radio off: the hum is back within about 3 seconds. With
  `RADIO BUTTON: LIGHT ONLY`, pressing it again lights only the tuning light
  and the hum keeps playing.
- **The Pip-Boy was switched off.** Sleep keeps the hum: it is silent while
  the Pip-Boy sleeps and comes back after it wakes. Switching the Pip-Boy
  fully off (the power-off animation plays) clears the hum from memory, the
  same as the line over the bars: open CRT Theme Editor once after switching
  it on again and both start again, with your saved settings.

## Going back to the stock line

Save `ORIGINAL` in the app, or choose `Set to default` in the Pip-Boy's own
colour menu. Changing the theme colour in that menu also brings back the stock
line; open the app again to re-apply a style in the new colour.

## How it works

The Pip-Boy draws every screen through four tables of 16 colours: bright rows,
dark rows, and the same two again for rows inside the moving line. The app only
rewrites those tables (`Pip.setPalette`) and stores them in the OS settings
(`settings.palette` in `settings.json`), the same place the built-in colour menu
stores its palette. Nothing else on the Pip-Boy is changed.

It also keeps your choices in `USER/CRTLINE/SET.JSON`.

Since 1.2.0 the menu is drawn on the firmware's own content buffer (`bC`) and
sent with the firmware's own `bC.flip()`, 20 times a second as the Pip-Boy's
own menus do. The app makes no screen buffer of its own, so it shares no memory
with the firmware's header buffer, and the Pip-Boy's header and footer stay on
screen. They are sent again each time you change a style, so the whole screen
shows the new colours. (Thanks to Darrian for the review that led to this.)

## Memory and other apps

The line over the bars and the hum stay in memory after you exit the app
(about 70 and 800 blocks), so that they work on every screen. Other apps that
keep running in the background do the same, for example the light effects of
HAMCo LED (about 1,300 blocks). They all share the memory that games need:
with the hum and HAMCo LED both loaded, about 1,600 blocks were left at the
apps list, too little for the bigger games, and in that test the Pip-Boy's
own menu stopped working (the top and bottom bars went missing and turning
the dial did nothing).

If a game will not start or the menus act up, switch the Pip-Boy fully off
(the power-off animation plays) and on again, then open CRT Theme Editor once
to bring the line and the hum back. Setting `CRT HUM` to `OFF` frees most of
this app's share for a big game.

## Tested

On a Pip-Boy 3000 Mk V with firmware 2.04 (Espruino 2v29.402): the app opens
from INV > APPS, changes show at once, both wheels move between the rows,
`SAVE AND EXIT` stores the style, and a saved style is still in force after a
restart. An unsaved style is undone by `EXIT WITHOUT SAVING` and by the call
the Pip-Boy makes when you leave with the mode dial. The power button and
sleep close the app through the same code; those two have been tested in a
simulator only.

Version 1.2.0, measured on the same unit: while the app is open the content is
sent 20 times a second by the app and not at all by the firmware, the header
and footer are sent once on opening and once for each style change.
`settings.json` is untouched unless you choose `SAVE AND EXIT`, which writes
the style and returns to the apps list with no error.

Version 1.3.0, on the same unit, with `LINE OVER TOP AND BOTTOM BARS` on: in
one sweep of the line (5.3 s) the top bar is sent about 50 times and the
bottom bar about 48, in the app and on the main menu alike, and nothing is
sent once the main menu is taken down for an app. The menu keeps its 20
updates a second. Turning it off puts the firmware's own function back, and
memory at the apps list is the same after opening and closing the app three
times. How it looks was checked by eye on the real screen: the line crosses
both bars and the black rows beside them, and nothing stays lit afterwards.
It has not been tested through sleep, or on firmware other than 2.04.

Version 1.3.2: during a whole sweep of the line nothing extra is sent on
STAT, MAP, INV > AID, INV > ID, DATA > STATS or DATA > FEEDS, and on INV > APPS
and DATA > CLOCK the counts are as above. Opening 1.3.2 replaced the routine
an older version had left in memory.

Version 1.3.3: with the setting on, free memory after leaving INV > APPS is
4760 blocks (4070 with 1.3.2), the routine itself is 58 blocks, and in six
seconds the bars are sent 52 to 64 times on INV > APPS and APPAREL and not at
all on INV > AID.

Version 1.4.0, on the same unit with `CRT HUM` on: in INV > APPS, 10 of 10
scroll and dial clicks were mixed over the hum without stopping it. Under a
3-second sound effect played twice, 15 pieces of hum went in each time, every
one inside what was queued, and the effect finished within 0.05 s of its time
without the hum. Behind Zion Trail's music the hum kept going (32 pieces in
9 s). In Nuka Pour on `MUSIC + EFFECTS` the hum played under the title music
and stepped aside once pouring started; the game kept 14 frames a second and
every effect (19 to 20 in 5 s). Opening the app from INV > APPS and starting
the hum took at most about 1,800 blocks of memory. Where the firmware's 44
videos list their sound was read from the card; how the app finds it was
tested in a simulator against that layout, with 230 checks in all.

Version 1.4.1, on the same unit: after a session of tests had broken memory
up, the 1.4.0 hum had no buffer and every scroll click stopped it (the stream
was empty 0.6 s after a click), and no 4,620-byte block was free in one
piece. Tidying memory with `E.defrag()` took 3.1 s at INV > APPS and left a
6,000-byte block free; the hum took its buffer at the next click and mixed
every click after that. Opening 1.4.1 replaced the 1.4.0 routine, and two
clicks in a row then played over the hum without stopping it. That the
routine tidies memory itself when its buffer is missing at the start was
tested in the simulator (237 checks), not yet on the device.

Version 1.5.0, on the same unit: with `RADIO BUTTON: LIGHT ONLY` saved, the
radio button left the radio flag on and the chip off while the hum kept
playing. Turning the radio on from code without the button (as the alarm
does) started the real radio, the hum stopped for it and came back 2.5 to 4 s
after it was turned off. Opening a newer version of the app while the light
was on alone left the hum quiet until 1.5.0's last fix, which the simulator
covers (266 checks) along with the tune buttons and the restart of a stopped
timer; those three were not yet tried on the device.

Version 1.5.1, on the same unit: in the state the Pip-Boy wakes in with the
light on alone (radio flag set, chip off), 1.5.0 kept the hum quiet; 1.5.1,
opened then, played it, and the firmware's power-off step (radio off, flag
kept) left the light only and the hum playing (274 checks in the simulator).

Version 1.5.2, on the same unit: with the light on alone, the Pip-Boy was
powered off and on; the hum kept playing, the tuning light came back on with
the screen, and one press turned it off (checked by hand). 277 checks in the
simulator.

## Patch notes

Current version: **1.5.2**. A fix for `RADIO BUTTON: LIGHT ONLY`: after
powering the Pip-Boy off and on with the light on, the light comes back on.
Every version's changes are in
[PATCH_NOTES.md](PATCH_NOTES.md).

## Source

[`source/`](source) holds the TypeScript source in the layout of the community
repository,
[CodyTolene/pip-boy-3000-mk-v-apps](https://github.com/CodyTolene/pip-boy-3000-mk-v-apps).
`sdcard/USER/crtline.js` and `sdcard/USER/CRTLINE/HUM.js` are the files that
repository's build makes from `APP.ts` and `HUM.ts`. The optional files its
`metadata.json` lists under `optional/` are the ones in
[`optional-sounds/USER/CRTLINE/`](optional-sounds/USER/CRTLINE).
[`tools/`](tools) has the script that builds the hum in pieces.

## License

The app is MIT. See [LICENSE](LICENSE). The hum's sound files in
`optional-sounds/` were made with ElevenLabs and are credited to
elevenlabs.io, as ElevenLabs asks; they keep ElevenLabs' terms and are not
covered by the MIT License.

Written with Claude's help. Not affiliated with Bethesda or The Wand Company.
