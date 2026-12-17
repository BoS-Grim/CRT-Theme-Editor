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

| Style               | What the line does                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| ORIGINAL            | The stock line.                                                                                                |
| PURE COLOUR         | The whole picture is 15% dimmer, and the line lifts it back to full. Subtle.                                   |
| BRIGHT ROWS         | Stock brightness. Inside the line the dim rows rise to full, so the line is about a third brighter.            |
| BALANCED            | Stock brightness. Inside the line the dim rows rise halfway and every dark and middle shade goes up one step.  |

`GLOW ON BLACK` adds a faint glow of the theme colour to the black background
inside the line (off, low or high).

`LINE OVER TOP AND BOTTOM BARS` (new in 1.3.0) carries the line across the
Pip-Boy's top bar (the tabs) and bottom bar (the date and battery) as well.
On a stock Pip-Boy the line stops at both. See
[below](#line-over-the-top-and-bottom-bars) for how long it stays on.

## Install

Copy the two files in [`sdcard/`](sdcard) to the same places on the Pip-Boy's
SD card:

| File in this repository       | Goes to on the SD card |
| ----------------------------- | ---------------------- |
| `sdcard/USER/crtline.js`      | `USER/crtline.js`      |
| `sdcard/APPINFO/crtline.info` | `APPINFO/crtline.info` |

You can do that with the card in a card reader, or over USB with the file
manager on [pip-boy.com](https://www.pip-boy.com/3000-mk-v/file-manager). The
app then appears as **CRT Theme Editor** under INV > APPS.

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

It also keeps your choice of style and glow in `USER/CRTLINE/SET.JSON`.

Since 1.2.0 the menu is drawn on the firmware's own content buffer (`bC`) and
sent with the firmware's own `bC.flip()`, 20 times a second as the Pip-Boy's
own menus do. The app makes no screen buffer of its own, so it shares no memory
with the firmware's header buffer, and the Pip-Boy's header and footer stay on
screen. They are sent again each time you change a style, so the whole screen
shows the new colours. (Thanks to Darrian for the review that led to this.)

## Tested

On a Pip-Boy 3000 Mk V with firmware 1.35: the app opens from INV > APPS,
changes show at once, both wheels move between the rows, `SAVE AND EXIT` stores
the style, and a saved style is still in force after a restart. An unsaved
style is undone by `EXIT WITHOUT SAVING` and by the call the Pip-Boy makes when
you leave with the mode dial. The power button and sleep close the app through
the same code; those two have been tested in a simulator only.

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
It has not been tested through sleep, or on firmware other than 1.35.

Version 1.3.2: during a whole sweep of the line nothing extra is sent on
STAT, MAP, INV > AID, INV > ID, DATA > STATS or DATA > FEEDS, and on INV > APPS
and DATA > CLOCK the counts are as above. Opening 1.3.2 replaced the routine
an older version had left in memory.

Version 1.3.3: with the setting on, free memory after leaving INV > APPS is
4760 blocks (4070 with 1.3.2), the routine itself is 58 blocks, and in six
seconds the bars are sent 52 to 64 times on INV > APPS and APPAREL and not at
all on INV > AID.

## Patch notes

Current version: **1.3.3**. The moving line can cross the Pip-Boy's top and
bottom bars too (a setting), on the screens where the bars are not drawn over
by video or pictures. Every version's changes are in
[PATCH_NOTES.md](PATCH_NOTES.md).

## Source

[`source/`](source) holds the TypeScript source in the layout of the community
repository,
[CodyTolene/pip-boy-3000-mk-v-apps](https://github.com/CodyTolene/pip-boy-3000-mk-v-apps).
`sdcard/USER/crtline.js` is the file that repository's build makes from it.

## License

MIT. See [LICENSE](LICENSE).

Written with Claude's help. Not affiliated with Bethesda or The Wand Company.
