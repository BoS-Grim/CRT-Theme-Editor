/**
 * Types for the CRT Theme Editor app (`apps/crtline`, `storage/APP.ts`).
 */

/** The theme colour as the built-in colour menu stores it in `settings`. */
interface CrtColor {
  r: number;
  g: number;
  b: number;
  scanline?: number;
  overscan?: number;
}

/**
 * The app's own saved choice: style 0-3, glow 0-2, 1 when the line is also
 * sent over the top and bottom bars (absent before 1.3.0), and CRT HUM (1.4.0):
 * h 1 when on, p the pitch 0-2, v the volume 0-4 (shown as 1-5), a the
 * sounds over it (0 clicks, 1 all).
 */
interface CrtChoice {
  s: number;
  g: number;
  b?: number;
  h?: number;
  p?: number;
  v?: number;
  a?: number;
  /** RADIO BUTTON (1.5.0): 1 light only, the radio's button only lights
   * the tuning light while the hum is on. */
  r?: number;
  /** LINE COLOUR (1.6.0): c 1 custom, cc its red, green and blue (0-255). */
  c?: number;
  cc?: number[];
}

/** What CRT HUM plays: f the loop, o the opening played once on a fresh
 * start, d the second of the opening where the loop takes over. */
interface CrtHumCfg {
  f: string;
  o: string;
  d: number;
  /** SOUNDS OVER HUM: 0 clicks, 1 all; k the ALL pieces file, n its
   * number of pieces, H how many samples apart they play. */
  a: number;
  /** RADIO BUTTON: 1 when turning the FM radio on only lights the tuning
   * light (off the RADIO page), and its on and off clicks are not played. */
  r: number;
  k: string;
  n: number;
  H: number;
}

/** The audio functions the hum routine wraps, and the radio's flags. */
interface CrtAudio {
  audioStart(path: string, options?: PipAudioStartOptions): void;
  audioStartVar(
    data: Uint8Array | ArrayBuffer | string,
    options?: PipAudioVarOptions,
  ): void;
  audioStop(): void;
  streamPlaying(): 'video' | 'audio' | 'both' | undefined;
  videoStart(path: string, options?: PipVideoOptions): void;
  radioOn?: boolean;
  radioKPSS?: boolean;
}

/** The main-menu tick wrapper the app leaves in memory, with the stock one. */
interface CrtBarWrap {
  (): void;
  stock: () => void;
}

/** What LINE OVER TOP AND BOTTOM BARS keeps on `Pip` while it is on. */
interface CrtPip {
  /** Set by the app before it starts the routine; cleared to cancel a start. */
  barWant?: boolean;
  /** Sends the header, the footer and the strips beside them when due. */
  barSend?: () => void;
  barWrap?: CrtBarWrap;
  /** Version of the routine in memory (absent on the one 1.3.0 left). */
  barVer?: number;
  /** CRT HUM: set by the app before it starts the routine. */
  humWant?: boolean;
  /** CRT HUM: the current choice, read by the routine on every tick. */
  humCfg?: CrtHumCfg;
  /** CRT HUM: the routine's tick, its interval, its version. */
  humTick?: () => void;
  humI?: number;
  humVer?: number;
  /** CRT HUM: start again now with a new choice. */
  humNew?: () => void;
  /** CRT HUM: take the routine out of memory; gone: for good (not replaced
   * by a newer version), so a light-only radio is turned off properly. */
  humOff?: (gone?: boolean) => void;
  /** CRT HUM: start the routine's tick again if it has stopped. */
  humAlive?: () => void;
  /** The last error the hum routine caught in its own code (1.6.0); the
   * routine takes itself out after three within 10 s. The app shows it. */
  humErr?: string;
  /** The same for the routine behind the line over the bars, which takes
   * itself out after three failed sends in a row. */
  barErr?: string;
}

/** The firmware's FM radio object: enable(on, keepFlag) turns the chip and
 * the tuning light on or off and, unless keepFlag, sets Pip.radioOn. */
interface CrtRadio {
  enable(on: boolean, keepFlag?: boolean): void;
  /** Reads the chip and sets Pip.radioOn to match. */
  isOn(): boolean;
  /** Reads a chip register (2: bit 0 set while the chip is on). */
  readReg(reg: number): number;
  /** Seeks the next station up (1) or down (0): the tune buttons. */
  seek(up: number): void;
}

/** `checkMode` as a property that can be replaced; the radio and its light. */
interface CrtGlobal {
  checkMode: () => void;
  rd?: CrtRadio;
  LED_TUNING?: Pin;
  BTN_PLAY?: Pin;
  /** Espruino's hidden root: its timers, each with its callback. */
  '\xff'?: CrtHidden;
}

/** One of Espruino's timers, as kept in its hidden root. */
interface CrtTimer {
  cb?: () => void;
}

/** Espruino's hidden root (global['\xff']). */
interface CrtHidden {
  timers?: Record<string, CrtTimer>;
}

/** A string timer: the code runs in the global scope. */
declare function setTimeout(code: string, delay: number): number;

/** Firmware global: writes `settings` to settings.json on the SD card. */
declare function saveSettings(): void;

/** Reads a 32-bit word of memory (here the sound DMA registers). */
declare function peek32(addr: number): number;

/** The hum routine as the launcher sees it. */
interface PipController {
  humTick?: () => void;
  humOff?: (gone?: boolean) => void;
}

/** What the launcher (`storage/LAUNCH.ts`) keeps while it loads the app: the
 * open file, bytes left, the fresh piece, where its last function ends, text
 * not yet evaluated, and the text being evaluated. */
interface CrtLoader {
  f: ReturnType<typeof E.openFile>;
  n: number;
  c: string;
  i: number;
  b: string;
  e: string;
}
declare var CRL: CrtLoader;
