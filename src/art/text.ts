// Bitmap text on the board (Galmuri7 glyphs), and small screen-aligned tags for readouts.
import type { Hex } from './color';
import { FONT7 } from './font7';
import type { Raster } from './raster';

type Glyph = { a: number; x: number; y: number; w: number; h: number; b: string };
const G = FONT7.glyphs as unknown as Record<string, Glyph>;
const LINE = FONT7.ascent + FONT7.descent;

export function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += (G[ch] ?? G['?']).a;
  return w;
}

/** Draw text with its top-left at (x, y), art space. */
export function drawText(r: Raster, x: number, y: number, s: string, color: Hex) {
  let cx = x;
  const base = y + FONT7.ascent;
  for (const ch of s) {
    const g = G[ch] ?? G['?'];
    const rows = g.b.split('/');
    const top = base - g.y - g.h;
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === '#') r.set(cx + g.x + i, top + j, color);
    cx += g.a;
  }
}

/** A readout tag centred above (x, y): dark plate, light text, 1 px tail. */
export function drawTag(r: Raster, x: number, y: number, s: string, fg: Hex, bg: Hex) {
  const w = textWidth(s) + 4;
  const h = LINE + 2;
  const x0 = Math.round(x - w / 2);
  const y0 = Math.round(y - h - 2);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      // clipped corners
      if ((i === 0 || i === w - 1) && (j === 0 || j === h - 1)) continue;
      r.set(x0 + i, y0 + j, bg);
    }
  r.set(Math.round(x), y0 + h, bg);
  r.set(Math.round(x) - 1, y0 + h, bg);
  drawText(r, x0 + 2, y0 + 1, s, fg);
}

export const TAG_H = LINE + 4;
