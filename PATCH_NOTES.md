# Patch notes

Newest first. To update, copy the files in [`sdcard/`](sdcard) over the old
ones on the Pip-Boy's SD card (four since 1.7.2). Your saved style is kept.

## 1.7.2 (24 December 2026)

- The app opens again with the hum and the bars already running. It loaded
  all of its code in one go, which needed about twice its size in memory for
  a moment. With both running and many apps installed that no longer fitted,
  and the Pip-Boy stayed on its loading screen. A small launcher now loads
  the app in pieces. If it still can't load, the menu comes back after three
  seconds. Copy `USER/crtline.js`, `USER/CRTLINE/APP.js` (new) and
  `APPINFO/crtline.info`: all three are needed.

## 1.7.1 (20 December 2026)

- Once the hum is turned off, nothing of it runs any more. If another app
  had hooked the Pip-Boy's sound function while the hum was on, the hum's own
  hook stayed reachable underneath that app's after the hum was turned off,
  and the next sound started the removed hum's timer again. It played
  nothing, but stayed until the Pip-Boy was restarted, and with the hum
  turned on again two copies ran. Found by the new simulator test in
  [`test/`](test). Copy `USER/CRTLINE/HUM.js`, `USER/crtline.js` and
  `APPINFO/crtline.info`.

## 1.7.0 (19 December 2026)

- Setting `CRT HUM` to `ON` now asks first. A warning says that the hum
  stays loaded in every app and game (about 800 blocks of memory) and that
  big games may run slower or fail to start with it on. Choose `NO` or `YES`
  with either wheel and press the left wheel; `NO` is lit when it opens.
  Setting it `OFF` does not ask, and neither does a hum that was saved `ON`
  starting when you open the app. Copy `USER/crtline.js` and
  `APPINFO/crtline.info`.

## 1.6.1 (18 December 2026)

- Fixed a freeze when the hum starts (switching `CRT HUM` on, or opening the
  app after switching the Pip-Boy on) while memory is broken up. 1.4.1 to
  1.6.0 then tidied memory (`E.defrag()`), which could move the code that was
  running and freeze the Pip-Boy (only the top bar left, the wheels dead)
  until it was switched off. Memory is no longer tidied; the hum's sound
  buffer is tried again every 5 seconds instead. Copy `USER/CRTLINE/HUM.js`,
  `USER/crtline.js` and `APPINFO/crtline.info`.

## 1.6.0 (18 December 2026)

- `LINE COLOUR`: give the scan line a colour of its own. `CUSTOM` shows
  `LINE RED`, `LINE GREEN` and `LINE BLUE` (0 to 255 in 16 steps, starting at
  the theme's colour); black and white are allowed. Saved with
  `SAVE AND EXIT`.
- `FREE MEMORY AND EXIT` (last row): leave without saving and take the line
  over the bars and the hum out of memory until the app is opened again.
- Safety: the app's own part of the menu tick and of the sound and radio
  functions it stands in for now catches its errors, so it can never stop the
  Pip-Boy's menu, sound or radio. After repeated errors it takes itself out
  and the app says so the next time it opens.
- The radio's functions are only replaced with `RADIO BUTTON: LIGHT ONLY`.
- The hum gives back its sound buffer when memory runs short (under 1,200
  blocks free) and takes it again only with plenty (over 2,000).
- Turning a `LINE` colour row fast no longer lags or goes on changing after
  the wheel stops: the colour is applied about ten times a second.
- Clicking fast no longer pushes the hum back: a click that arrives while the
  last one is still sounding, or that would not fit over what is queued, is
  skipped and the hum plays on.
- With the tuning light on alone, turning `CRT HUM` off or
  `FREE MEMORY AND EXIT` turns the light off properly instead of leaving the
  Pip-Boy to switch the real FM radio on.
- Copy `USER/crtline.js`, `USER/CRTLINE/HUM.js` and `APPINFO/crtline.info`
  over the old ones, then open the app once.

## 1.5.2 (18 December 2026)

- Fix: with `RADIO BUTTON: LIGHT ONLY`, the tuning light stayed dark after
  powering the Pip-Boy off and on, so the first press only flashed it off.
  It now comes back on with the screen.
- Copy `USER/crtline.js`, `USER/CRTLINE/HUM.js` and `APPINFO/crtline.info`
  over the old ones, then open the app once.

## 1.5.1 (18 December 2026)

- Fix: with `RADIO BUTTON: LIGHT ONLY`, powering the Pip-Boy off and on with
  the light on left the light on but the hum quiet until the button was
  pressed off and on. The hum now plays on after waking.
- Copy `USER/crtline.js`, `USER/CRTLINE/HUM.js` and `APPINFO/crtline.info`
  over the old ones, then open the app once.

## 1.5.0 (18 December 2026)

- New: `RADIO BUTTON` (with the hum files). `LIGHT ONLY` makes the radio
  button (play held with a press of the left wheel) light only the tuning
  light while the hum is on: the FM radio stays silent, its clicks are
  skipped, the tune buttons do nothing and the hum keeps playing. Press it
  again to turn the light off. The RADIO page and an alarm set to the radio
  still use the real radio. `RADIO` is the default and changes nothing.
- The hum starts its timer again if it ever stops (seen once in testing),
  at the next sound or when the app opens.
- Copy `USER/crtline.js`, `USER/CRTLINE/HUM.js` and `APPINFO/crtline.info`
  over the old ones, then open the app once.

## 1.4.1 (18 December 2026)

- Fix: with `CRT HUM` on, clicks and other sounds could stop the hum instead
  of playing over it, until the Pip-Boy was switched off. The hum keeps a
  4.6 KB buffer for mixing, taken when it starts; if memory was too broken up
  at that moment it never got one. Now the app tidies memory once when that
  happens (about 3 seconds in which the app does not respond), and the hum
  also tries again every 5 seconds when there is room.
- Copy `USER/crtline.js`, `USER/CRTLINE/HUM.js` and `APPINFO/crtline.info`
  over the old ones, then open the app once: it replaces the 1.4.0 hum in
  memory.

## 1.4.0 (18 December 2026)

- New, optional: `CRT HUM`, the hum of an old CRT screen, wherever you are on
  the Pip-Boy. Copy the files in `optional-sounds/` to get it; four rows
  appear in the app: `CRT HUM`, `HUM VOLUME` (1 to 5), `HUM PITCH` (original,
  lower, higher) and `SOUNDS OVER HUM`.
- `SOUNDS OVER HUM: CLICKS` plays the Pip-Boy's clicks over the hum and stops
  it for any other sound. `ALL SOUNDS` also keeps it going, quieter, under
  other apps' sounds and music, mixed in so that the other sound is never
  delayed. A game that mixes its own effects over its music gets the sound to
  itself.
- The hum stops for a video with sound, the FM radio, the RADIO page and
  sleep. Like the line over the bars it lives in memory: open the app once
  after switching on.
- The hum's code is a new file, `USER/CRTLINE/HUM.js`. It costs about 800
  blocks of memory while the hum is on, and nothing while it is off.
- The hum was made with ElevenLabs (elevenlabs.io).

## 1.3.3 (16 December 2026)

- Fix: with `LINE OVER TOP AND BOTTOM BARS` on, apps opened from INV > APPS
  had less memory than they should. The routine remembered the last screen it
  had seen, and for the apps list that kept the whole list in memory while
  the app ran: about 420 blocks with 26 apps installed (7% of the Pip-Boy's
  memory), and about 700 for an app that starts itself from a timer. A large
  game could run out. The routine now keeps nothing of the screen.
- Opening 1.3.3 replaces the routine an older version left in memory.

## 1.3.2 (16 December 2026)

- Fix: with `LINE OVER TOP AND BOTTOM BARS` on, screens that play video or
  show pictures were spoilt (STAT, MAP, INV > AID and ID, DATA > STATS and
  FEEDS), because those are drawn over part of the bars. The line now crosses
  the bars only on INV > ATTACHMENTS, APPAREL, APPS and SERIAL, DATA > CLOCK,
  LISTS and MAINTENANCE, and RADIO. Every other screen is left exactly as the
  Pip-Boy draws it.
- Opening 1.3.2 replaces the routine 1.3.0 left in memory, so there is no
  need to switch the Pip-Boy off first.
- 1.3.1 was a step towards this fix and was not released.

## 1.3.0 (16 December 2026)

- New setting, `LINE OVER TOP AND BOTTOM BARS`. On a stock Pip-Boy the moving
  line stops at the top bar and the bottom bar. With this on, it crosses both,
  and the black rows next to them, on every screen of the main menu.
- It lives in memory: after the Pip-Boy has been switched off and on, open the
  app once to start it again. Nothing is written to the internal flash.
- It stops while an app is open, so it never draws over one.
- The menu has five rows now and is spaced to fit.
- Saved choices from 1.2.0 are read as before, with the new setting off.

## 1.2.0 (16 December 2026)

- The Pip-Boy's own header and footer (the tab bar, the date and the battery)
  now stay on screen while the app is open, and take on a new style the moment
  you change it.
- The menu is laid out again to fit the space between them.
- The app no longer makes a screen buffer of its own. It draws on the
  firmware's content buffer (`bC`) and sends it with the firmware's own
  `bC.flip()`. The old buffer shared memory with the firmware's header buffer.
  Thanks to Darrian for the review that led to this.
- If saving fails, or the saved choice cannot be read, the reason is printed
  on the console instead of being hidden.

## 1.1.0 (15 December 2026)

- A style you only tried no longer stays on screen after the app closes.
  Leaving by the mode dial, the power button or sleep now puts back what was
  saved, the same as `EXIT WITHOUT SAVING`.
- The styles have plain names: `PURE COLOUR`, `BRIGHT ROWS` and `BALANCED`
  (they were `TRIAL 1`, `TRIAL 4` and `TRIAL 5`).
- Both wheels now move between the rows. A press of the left wheel changes the
  value. (The top wheel used to change values.)
- The theme colour is read once, when the app opens.

## 1.0.0 (15 December 2026)

- First version: the stock scan line plus three styles that brighten the line
  along the theme's own colour, and a `GLOW ON BLACK` setting.
- The chosen style is saved in the Pip-Boy's own settings, the same place the
  built-in colour menu saves its palette, so it is still there after a
  restart.
