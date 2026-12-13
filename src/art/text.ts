// Bitmap text on the board (Galmuri7 glyphs), and small screen-aligned tags for readouts.
import type { Hex } from './color';
import { FONT7 } from './font7';
import { FONT7KO } from './font7ko';
import type { Raster } from './raster';

type Glyph = { a: number; x: number; y: number; w: number; h: number; b: string };
// Korean: only the letters of the apparatus names, for name tags
const G = { ...FONT7.glyphs, ...FONT7KO.glyphs } as unknown as Record<string, Glyph>;
const LINE = FONT7.ascent + FONT7.descent;

/** Digits share one advance, so a changing readout keeps its width; a narrow digit sits in the middle of its cell. */
const DIGIT_A = Math.max(...'0123456789'.split('').map((d) => G[d].a));
const isDigit = (ch: string) => ch >= '0' && ch <= '9';

/**
 * A letter the bitmap tables lack (any name a person types) is read off the Galmuri7 web font:
 * at 8 px it lands on the same pixels as the bitmap font. Until the font has loaded, '?' stands in
 * and the board is drawn again once it arrives.
 */
const BASE_ROW = 12;
let fontReady = false;
let fontWaiting = false;
const onFont: (() => void)[] = [];
export const whenGlyphsLoad = (f: () => void) => onFont.push(f);
function glyphOf(ch: string): Glyph {
  const g = G[ch];
  if (g) return g;
  if (typeof document === 'undefined') return G['?'];
  if (!fontReady) {
    fontReady = document.fonts.check('8px Galmuri7', ch);
    if (!fontReady) {
      if (!fontWaiting) {
        fontWaiting = true;
        document.fonts.load('8px Galmuri7', ch).then(() => {
          fontReady = true;
          onFont.forEach((f) => f());
        });
      }
      return G['?'];
    }
  }
  const S = 24;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.font = '8px Galmuri7';
  x.fillStyle = '#000';
  x.fillText(ch, 2, BASE_ROW);
  const d = x.getImageData(0, 0, S, S).data;
  let x0 = S, x1 = -1, y0 = S, y1 = -1;
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++)
      if (d[(j * S + i) * 4 + 3] > 127) {
        x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j);
      }
  const a = Math.round(x.measureText(ch).width);
  let made: Glyph;
  if (x1 < 0) made = { a, x: 0, y: 0, w: 0, h: 0, b: '' };
  else {
    const rows: string[] = [];
    for (let j = y0; j <= y1; j++) {
      let r = '';
      for (let i = x0; i <= x1; i++) r += d[(j * S + i) * 4 + 3] > 127 ? '#' : '.';
      rows.push(r);
    }
    made = { a, x: x0 - 2, y: BASE_ROW - 1 - y1, w: x1 - x0 + 1, h: y1 - y0 + 1, b: rows.join('/') };
  }
  G[ch] = made;
  return made;
}
const advance = (ch: string) => (isDigit(ch) ? DIGIT_A : glyphOf(ch).a);

export function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += advance(ch);
  return w;
}

/** Draw text with its top-left at (x, y), art space. */
export function drawText(r: Raster, x: number, y: number, s: string, color: Hex) {
  let cx = x;
  const base = y + FONT7.ascent;
  for (const ch of s) {
    const g = glyphOf(ch);
    const rows = g.b ? g.b.split('/') : [];
    const top = base - g.y - g.h;
    const pad = isDigit(ch) ? Math.floor((DIGIT_A - g.a) / 2) : 0;
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === '#') r.set(cx + pad + g.x + i, top + j, color);
    cx += advance(ch);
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

/** A name tag centred below (x, y): light plate with a dark edge, dark text. */
export function drawNameTag(r: Raster, x: number, y: number, s: string, fg: Hex, bg: Hex, edge: Hex) {
  const w = textWidth(s) + 4;
  const h = LINE + 2;
  const x0 = Math.round(x - w / 2);
  const y0 = Math.round(y);
  for (let j = -1; j <= h; j++)
    for (let i = -1; i <= w; i++) {
      const rim = i === -1 || i === w || j === -1 || j === h;
      // clipped corners
      if ((i === -1 || i === w) && (j === -1 || j === h)) continue;
      r.set(x0 + i, y0 + j, rim ? edge : bg);
    }
  drawText(r, x0 + 2, y0 + 1, s, fg);
}

/** A small panel of [name, value] rows, its top left at (x, y), with a tail on its left edge pointing at (x - 4, y + 6). */
export function drawRowsBox(r: Raster, x: number, y: number, rows: [string, string][], fg: Hex, dim: Hex, bg: Hex, edge: Hex) {
  if (!rows.length) return;
  const nameW = Math.max(...rows.map(([n]) => textWidth(n)));
  const valW = Math.max(...rows.map(([, v]) => textWidth(v)));
  const w = 3 + nameW + 8 + valW + 3;
  const h = 2 + rows.length * (LINE + 1) + 1;
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  for (let j = -1; j <= h; j++)
    for (let i = -1; i <= w; i++) {
      if ((i === -1 || i === w) && (j === -1 || j === h)) continue;
      const rim = i === -1 || i === w || j === -1 || j === h;
      r.set(x0 + i, y0 + j, rim ? edge : bg);
    }
  // the tail, pointing left at the vessel
  const ty = y0 + 6;
  for (let k = 1; k <= 4; k++) {
    const half = 4 - k;
    for (let d = -half; d <= half; d++) r.set(x0 - 1 - k, ty + d, Math.abs(d) === half ? edge : bg);
  }
  for (let d = -3; d <= 3; d++) r.set(x0 - 1, ty + d, bg);
  rows.forEach(([n, v], i) => {
    const ry = y0 + 2 + i * (LINE + 1);
    drawText(r, x0 + 3, ry, n, fg);
    drawText(r, x0 + w - 3 - textWidth(v), ry, v, dim);
  });
}

/** Words broken into lines no wider than `max`. */
export function wrapText(s: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && textWidth(next) > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** A speech bubble whose tail points down at (x, y): light plate, dark edge, lines of text. */
export function drawBubble(r: Raster, x: number, y: number, lines: string[], fg: Hex, bg: Hex, edge: Hex) {
  if (!lines.length) return;
  const w = 3 + Math.max(...lines.map(textWidth)) + 3;
  const h = 2 + lines.length * (LINE + 1) + 1;
  const tip = 4;
  const x0 = Math.round(x - w / 2);
  const y0 = Math.round(y - tip - 1 - h);
  for (let j = -1; j <= h; j++)
    for (let i = -1; i <= w; i++) {
      if ((i === -1 || i === w) && (j === -1 || j === h)) continue;
      const rim = i === -1 || i === w || j === -1 || j === h;
      r.set(x0 + i, y0 + j, rim ? edge : bg);
    }
  // the tail, pointing down
  const cx = Math.round(x);
  for (let k = 0; k < tip; k++) {
    const half = tip - 1 - k;
    for (let d = -half; d <= half; d++) r.set(cx + d, y0 + h + k, bg);
    r.set(cx - half - 1, y0 + h + k, edge);
    r.set(cx + half + 1, y0 + h + k, edge);
  }
  r.set(cx, y0 + h + tip, edge);
  lines.forEach((l, i) => drawText(r, x0 + 3, y0 + 2 + i * (LINE + 1), l, fg));
}
