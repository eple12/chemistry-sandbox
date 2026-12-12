// The one palette of the app. Board art and UI draw only from these tones.
import { rampFrom, type Hex } from './color';

/** Shared near-black every ramp ends in. */
export const INK: Hex = 0x1e1d26;

/** Whiteboard: paper ramp, dark to light. Step 7 is the board, lower steps are shade and marks. */
export const PAPER = rampFrom([0x3a3844, 0x9d9aa3, 0xdcdad6, 0xf7f6f2], 8);

/** Neutral block material (placeholder solid): cool grey that warms as it lightens. */
export const BLOCK = rampFrom([INK, 0x4d5263, 0x8d93a3, 0xc9ccd1, 0xf3f1ea], 9);

/** Accent for focus and selection. Used sparingly. */
export const ACCENT = rampFrom([0x10204a, 0x2f5fc4, 0x6f9cf0, 0xd3e1fb], 6);

/** Invalid placement. */
export const WARN = rampFrom([0x3a0d12, 0xc43b3b, 0xf09a8a], 4);

/** Device housings: warm white plastic, and a dark grey for panels. */
export const HOUSING = rampFrom([INK, 0x6c6e78, 0xb9bbc0, 0xe9e8e3, 0xfbfaf5], 9);
export const PANEL = rampFrom([INK, 0x33353e, 0x5a5d68, 0x8a8e9a], 6);
/** Metal (stand rods, balance pan). */
export const PLASTIC_DARK = rampFrom([INK, 0x2e3038, 0x585b66, 0x8c909c], 7);
export const METAL = rampFrom([INK, 0x5d636e, 0xa4aab3, 0xe2e5e8], 7);
export const CORK = rampFrom([0x2a1a14, 0x7a4f30, 0xb7865a, 0xdcb48a], 6);
export const RUBBER = rampFrom([0x1a1214, 0x4a2a28, 0x8a4a3c], 5);

/** Glass: edge, tint, light rim, highlight, marks. */
export const GLASS = {
  edge: 0x6f8797,
  tint: 0xc4dce8,
  rim: 0xeef6fa,
  hi: 0xffffff,
  mark: 0x7c93a2,
  inner: 0xa9c4d2,
};

/** Readout tags. */
export const TAG = { bg: 0x23252d, fg: 0xe9f2c8, dim: 0x9aa088, warn: 0xf0a090 };

export const BOARD_BG = PAPER[7];
export const GRID_DOT = PAPER[5];
export const SHADOW = PAPER[6];

/** UI tones (hex). */
export const UI = {
  bg: PAPER[7],
  panel: 0xefeeea,
  panelHi: 0xf9f8f5,
  line: PAPER[4],
  lineSoft: PAPER[5],
  text: INK,
  textDim: PAPER[3],
  textOff: PAPER[4],
  accent: ACCENT[1],
  accentSoft: ACCENT[4],
  warn: WARN[1],
} as const;
