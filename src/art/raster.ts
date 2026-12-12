// A frame at art resolution: one art pixel = one entry. Everything is drawn with hard edges, no blending.
import { word, type Hex } from './color';

export type Pt = readonly [number, number];

export class Raster {
  w = 0;
  h = 0;
  data = new Uint32Array(0);
  /** Object id per pixel, 0 = nothing. Used for hit tests, outlines and selection rings. */
  id = new Int32Array(0);
  /** Offset of this frame's top-left in art space (the camera). */
  ox = 0;
  oy = 0;

  constructor(w = 1, h = 1) {
    this.resize(w, h);
  }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.data = new Uint32Array(this.w * this.h);
    this.id = new Int32Array(this.w * this.h);
  }

  clear(hex: Hex) {
    this.data.fill(word(hex));
    this.id.fill(0);
  }

  /** Set one pixel, given in art space. */
  set(x: number, y: number, hex: Hex, id = -1) {
    const px = x - this.ox;
    const py = y - this.oy;
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const i = py * this.w + px;
    this.data[i] = word(hex);
    if (id >= 0) this.id[i] = id;
  }

  /** Read a pixel as hex (art space), or -1 outside. */
  get(x: number, y: number): number {
    const px = x - this.ox;
    const py = y - this.oy;
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return -1;
    const v = this.data[py * this.w + px];
    return ((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255);
  }

  /** Mix a colour over a pixel. Shares are quantised to eighths so tints stay flat. */
  blend(x: number, y: number, hex: Hex, a: number, id = -1) {
    const px = x - this.ox;
    const py = y - this.oy;
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const i = py * this.w + px;
    const q = Math.round(a * 8) / 8;
    const v = this.data[i];
    if (v >>> 24 === 0) {
      // over a clear pixel (thumbnails): keep the share as alpha
      const al = Math.round(q * 255);
      this.data[i] = ((al << 24) | ((hex & 255) << 16) | (hex & 0xff00) | ((hex >> 16) & 255)) >>> 0;
      if (id >= 0) this.id[i] = id;
      return;
    }
    const r0 = v & 255;
    const g0 = (v >> 8) & 255;
    const b0 = (v >> 16) & 255;
    const r = Math.round(r0 + (((hex >> 16) & 255) - r0) * q);
    const g = Math.round(g0 + (((hex >> 8) & 255) - g0) * q);
    const b = Math.round(b0 + ((hex & 255) - b0) * q);
    this.data[i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
    if (id >= 0) this.id[i] = id;
  }

  /** Thick pixel line between two points (art space). */
  line(x0: number, y0: number, x1: number, y1: number, hex: Hex, w = 1, id = -1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) this.set(x + a - (w >> 1), y + b - (w >> 1), hex, id);
    }
  }

  /** Fill a convex or concave polygon (art space). A pixel is in when its centre is in. */
  poly(pts: readonly Pt[], hex: Hex, id = -1) {
    const c = word(hex);
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    const y0 = Math.max(this.oy, Math.floor(minY));
    const y1 = Math.min(this.oy + this.h, Math.ceil(maxY));
    const xs: number[] = [];
    for (let y = y0; y < y1; y++) {
      const yc = y + 0.5;
      xs.length = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
          xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      }
      xs.sort((p, q) => p - q);
      const row = (y - this.oy) * this.w;
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(this.ox, Math.ceil(xs[k] - 0.5));
        const xb = Math.min(this.ox + this.w, Math.ceil(xs[k + 1] - 0.5));
        for (let x = xa; x < xb; x++) {
          const i = row + x - this.ox;
          this.data[i] = c;
          if (id >= 0) this.id[i] = id;
        }
      }
    }
  }

  /** Axis-aligned rectangle outline, 1 px, art space. */
  rectLine(x0: number, y0: number, x1: number, y1: number, hex: Hex) {
    for (let x = x0; x <= x1; x++) {
      this.set(x, y0, hex);
      this.set(x, y1, hex);
    }
    for (let y = y0; y <= y1; y++) {
      this.set(x0, y, hex);
      this.set(x1, y, hex);
    }
  }
}

/** Convex hull (monotone chain), for cast shadows. */
export function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}
