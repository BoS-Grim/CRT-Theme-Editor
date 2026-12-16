# Patch notes

Newest first. To update, copy the two files in [`sdcard/`](sdcard) over the
old ones on the Pip-Boy's SD card. Your saved style is kept.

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
