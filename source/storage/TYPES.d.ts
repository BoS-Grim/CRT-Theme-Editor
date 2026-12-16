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
 * The app's own saved choice: style 0-3, glow 0-2, and 1 when the line is
 * also sent over the top and bottom bars (absent in files saved before 1.3.0).
 */
interface CrtChoice {
  s: number;
  g: number;
  b?: number;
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
}

/** `checkMode` as a property that can be replaced. */
interface CrtGlobal {
  checkMode: () => void;
}

/** A string timer: the code runs in the global scope. */
declare function setTimeout(code: string, delay: number): number;

/** Firmware global: writes `settings` to settings.json on the SD card. */
declare function saveSettings(): void;
