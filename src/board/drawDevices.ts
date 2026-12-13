// Drawing the baths, centrifuge, filter stands, calorimeter and analytical instruments.
// Devices that things stand down inside (a bath, a centrifuge well, a cuvette holder) return an `over`
// pass that paints their surface and front walls back over the part of what stands in them that is below it.
import { mixHex, rampAt, rampFrom, rgbHex, shade, type Hex, type Ramp } from '../art/color';
import { ACCENT, GLASS, HOUSING, INK, METAL, PANEL } from '../art/palette';
import type { Pt, Raster } from '../art/raster';
import { A_PER_MM, latheGeom, latheOf, MM_PER_TILE, rotateOffset, slotOf, Z_PER_MM } from '../apparatus/geometry';
import { KIND, variantOf } from '../apparatus/registry';
import { liquidColor, liquidML, solidML, speciate, type Mixture } from '../chem/mixture';
import { drawBox, drawCylinder, drawLatheGlass, ellipse, STEP_LEFT, STEP_RIGHT, STEP_TOP, type Contents, type DrawInput, type Drawn } from './draw';
import { project } from './iso';

const WATER: Hex = 0x86bcdc;
const ICE: Hex = 0xe4f1f8;

/** The colour a mixture shows (for small views: a cell window, a drop). */
export function mixColour(m: Mixture | null): Hex | null {
  if (!m || liquidML(m) < 0.05) return null;
  const col = liquidColor(m, speciate(m));
  let c = rgbHex(col.rgb[0], col.rgb[1], col.rgb[2]);
  if (col.cloud > 0.02) c = mixHex(c, rgbHex(col.cloudRGB[0], col.cloudRGB[1], col.cloudRGB[2]), Math.min(0.92, col.cloud));
  return mixHex(c, WATER, 0.15);
}

/** Visible light colour of a wavelength, for the spectrophotometer display. */
export function waveColour(nm: number): Hex {
  const stops: [number, number][] = [
    [380, 0x6a2ca0],
    [440, 0x3040e0],
    [490, 0x20b0d8],
    [530, 0x40c040],
    [580, 0xe8e030],
    [620, 0xf08020],
    [700, 0xd02020],
    [780, 0x701010],
  ];
  if (nm <= stops[0][0]) return mixHex(0x2a1a40, stops[0][1], 0.6);
  if (nm >= 780) return 0x501010;
  for (let i = 0; i + 1 < stops.length; i++) {
    const [a, ca] = stops[i];
    const [b, cb] = stops[i + 1];
    if (nm <= b) return mixHex(ca, cb, (nm - a) / (b - a));
  }
  return 0x501010;
}

interface Box {
  /** Board centre and size, tiles (scaled). */
  x: number;
  y: number;
  w: number;
  d: number;
  /** Height, px. */
  h: number;
  /** Top face corners. */
  t: Pt[];
}

function box(r: Raster, o: DrawInput, s: number, ramp: Ramp, z0 = 0): Box {
  const b = variantOf(o.kind, o.variant).box!;
  const w = ((o.rot % 2 ? b.d : b.w) / MM_PER_TILE) * s;
  const d = ((o.rot % 2 ? b.w : b.d) / MM_PER_TILE) * s;
  const h = Math.max(1, Math.round(b.h * Z_PER_MM * s));
  const x = o.x * s;
  const y = o.y * s;
  const t = drawBox(r, x, y, w, d, z0, h, ramp, o.id);
  return { x, y, w, d, h, t };
}

/** The two faces of a box that face the viewer (+y on the left, +x on the right), redrawn. */
function faces(r: Raster, b: Box, ramp: Ramp, id: number) {
  const x0 = b.x - b.w / 2;
  const y0 = b.y - b.d / 2;
  const g2 = project(x0 + b.w, y0 + b.d, 0);
  const g3 = project(x0, y0 + b.d, 0);
  const g1 = project(x0 + b.w, y0, 0);
  r.poly([b.t[3], b.t[2], g2, g3], rampAt(ramp, STEP_LEFT), id);
  r.poly([b.t[1], b.t[2], g2, g1], rampAt(ramp, STEP_RIGHT), id);
}

/** A quad on the +y (front left) face of a box, from along-x fractions and heights in px. */
function onFront(b: Box, fa: number, fb: number, za: number, zb: number): Pt[] {
  const x0 = b.x - b.w / 2;
  const yF = b.y + b.d / 2;
  return [project(x0 + b.w * fa, yF, zb), project(x0 + b.w * fb, yF, zb), project(x0 + b.w * fb, yF, za), project(x0 + b.w * fa, yF, za)];
}

/** An inset rectangle on the top of a box, px height z. */
function inset(b: Box, m: number, z: number, fx0 = 0, fx1 = 1, fy0 = 0, fy1 = 1): Pt[] {
  const x0 = b.x - b.w / 2;
  const y0 = b.y - b.d / 2;
  const xa = x0 + b.w * fx0 + m;
  const xb = x0 + b.w * fx1 - m;
  const ya = y0 + b.d * fy0 + m;
  const yb = y0 + b.d * fy1 - m;
  return [project(xa, ya, z), project(xb, ya, z), project(xb, yb, z), project(xa, yb, z)];
}

const inPoly = (pts: readonly Pt[], X: number, Y: number) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > Y !== yj > Y && X < ((xj - xi) * (Y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** Outer radius of a kind at a height above its base, mm. */
function radiusAt(kind: string, variant: string, zmm: number): number {
  const L = latheOf(kind, variant);
  if (!L) return 10;
  const p = L.profile;
  const z = zmm - (L.lift ?? 0);
  if (z <= p[0][0]) return p[0][1];
  for (let i = 0; i + 1 < p.length; i++) {
    const [za, ra] = p[i];
    const [zb, rb] = p[i + 1];
    if (z <= zb) return ra + ((rb - ra) * (z - za)) / Math.max(1e-6, zb - za);
  }
  return 0;
}

interface Opening {
  inside: (X: number, Y: number) => boolean;
  /** Colour at a pixel of the opening; `over` tells whether something stands there (water tints it). */
  color: (X: number, Y: number) => Hex;
  /** See-through, 0 to 1 (water). Opaque by default. */
  alpha?: number;
}

/**
 * Paint a device's top surface (px height zTop above the bench) back over what stands below it:
 * every pixel of the top polygon that is in front of where a standing vessel meets the surface.
 */
function surfaceOver(r: Raster, o: DrawInput, s: number, top: readonly Pt[], zTopPx: number, topColor: Hex, open: Opening | null, kids: DrawInput[]) {
  const zTopMM = zTopPx / (Z_PER_MM * s);
  const rings = kids
    .filter((k) => KIND[k.kind].role !== 'probe')
    .map((k) => {
      const [cx, cy] = project(k.x * s, k.y * s, zTopPx);
      const a = radiusAt(k.kind, k.variant, zTopMM - (k.zmm - o.zmm)) * A_PER_MM * s;
      return { cx, cy, a };
    })
    .filter((g) => g.a > 0.5);
  if (!rings.length) return;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [x, y] of top) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  for (const g of rings) {
    for (let X = Math.floor(g.cx - g.a - 1); X <= Math.ceil(g.cx + g.a + 1); X++) {
      if (X < x0 || X > x1) continue;
      const u = (X + 0.5 - g.cx) / g.a;
      const front = Math.abs(u) < 1 ? g.cy + (g.a / 2) * Math.sqrt(1 - u * u) : g.cy;
      for (let Y = Math.ceil(front - 0.5); Y <= y1; Y++) {
        if (Y < y0 || !inPoly(top, X + 0.5, Y + 0.5)) continue;
        if (open?.inside(X + 0.5, Y + 0.5)) {
          const a = open.alpha ?? 1;
          if (a >= 1) r.set(X, Y, open.color(X, Y), o.id);
          else r.blend(X, Y, open.color(X, Y), a);
        } else r.set(X, Y, topColor, o.id);
      }
    }
  }
}

const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const slotPt = (o: DrawInput, s: number, zpx: number): Pt => {
  const sl = slotOf(o.kind)!;
  const so = rotateOffset(sl.dx, sl.dy, o.rot);
  return project((o.x + so.dx) * s, (o.y + so.dy) * s, zpx);
};

const frontTag = (b: Box, f = 0.4): Pt => {
  const [fx, fy] = project(b.x + b.w / 2, b.y + b.d / 2, 0);
  return [fx - 4, fy - Math.round(b.h * f)];
};

// ---- baths ----

export function drawBath(r: Raster, o: DrawInput, s: number): Drawn {
  const ice = o.kind === 'icebath';
  const ramp = ice ? ICE_TUB : HOUSING;
  const tub = rampAt(ramp, STEP_TOP);
  const b = box(r, o, s, ramp);
  const rim = Math.max(2, 10 * s) / MM_PER_TILE;
  const zIn = b.h - Math.round(6 * Z_PER_MM * s);
  // inner walls, then the water or ice a little below the rim
  r.poly(inset(b, rim, b.h), rampAt(ice ? ICE_TUB : PANEL, ice ? 3 : 2), o.id);
  const surf = inset(b, rim, zIn);
  const warm = Math.max(0, Math.min(1, (o.plateT - 300) / 70));
  const water = ice ? ICE : mixHex(WATER, 0xa6d4ea, warm);
  r.poly(surf, water, o.id);
  const ripple = (X: number, Y: number): Hex => {
    if (ice) return hash(X >> 2, Y >> 1) > 0.62 ? 0xffffff : hash(X >> 1, Y) > 0.85 ? 0xbad8e8 : ICE;
    return (Y + Math.round(o.t * 2)) % 7 === 0 && hash(X >> 3, Y) > 0.5 ? shade(water, 0.12) : water;
  };
  for (let Y = Math.floor(Math.min(...surf.map((p) => p[1]))); Y <= Math.max(...surf.map((p) => p[1])); Y++)
    for (let X = Math.floor(Math.min(...surf.map((p) => p[0]))); X <= Math.max(...surf.map((p) => p[0])); X++)
      if (inPoly(surf, X + 0.5, Y + 0.5)) r.set(X, Y, ripple(X, Y), o.id);
  const details = () => {
    if (ice) return;
    // control panel with a small display on the front face
    r.poly(onFront(b, 0.62, 0.92, b.h * 0.35, b.h * 0.75), rampAt(PANEL, 1), o.id);
    r.poly(onFront(b, 0.66, 0.84, b.h * 0.5, b.h * 0.68), (o.set.heat ?? 0) > 0 ? 0x5a7a3a : rampAt(PANEL, 2), o.id);
  };
  details();
  const over = (kids: DrawInput[]) => {
    surfaceOver(r, o, s, b.t, zIn, tub, { inside: (X, Y) => inPoly(surf, X, Y), color: ripple, alpha: ice ? 0.9 : 0.7 }, kids);
    faces(r, b, ramp, o.id);
    details();
  };
  return { tagAt: frontTag(b, 0.25), over };
}

/** Blue plastic of the ice bath tub. */
const ICE_TUB: Ramp = rampFrom([INK, 0x2f5a80, 0x6c9cc4, 0xc6deee], 9);

// ---- centrifuge ----

export function drawCentrifuge(r: Raster, o: DrawInput, s: number): Drawn {
  const b = box(r, o, s, HOUSING);
  const lid = inset(b, (12 / MM_PER_TILE) * s, b.h, 0, 1, 0, 0.78);
  r.poly(lid, rampAt(HOUSING, STEP_TOP - 1), o.id);
  const [hx, hy] = slotPt(o, s, b.h);
  const ha = 9 * A_PER_MM * s;
  ellipse(r, hx, hy, ha + 1, rampAt(PANEL, 2), o.id);
  ellipse(r, hx, hy, ha, rampAt(PANEL, 0), o.id);
  const rpm = o.set.spin ?? 0;
  // turning marks round the well while it spins
  if (rpm > 0) {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + o.t * (rpm / 600);
      const ax = hx + Math.cos(ang) * (ha + 6 * s);
      const ay = hy + Math.sin(ang) * (ha + 6 * s) * 0.5;
      r.set(Math.round(ax), Math.round(ay), ACCENT[1], o.id);
    }
  }
  const details = () => {
    r.poly(onFront(b, 0.3, 0.7, b.h * 0.45, b.h * 0.8), rampAt(PANEL, 1), o.id);
    r.poly(onFront(b, 0.36, 0.64, b.h * 0.55, b.h * 0.72), rpm > 0 ? 0x5a7a3a : rampAt(PANEL, 2), o.id);
  };
  details();
  const over = (kids: DrawInput[]) => {
    surfaceOver(r, o, s, b.t, b.h, rampAt(HOUSING, STEP_TOP), { inside: (X, Y) => ((X - hx) / ha) ** 2 + ((Y - hy) / (ha / 2)) ** 2 < 1, color: () => rampAt(PANEL, 0) }, kids);
    // the lid colour where the well is not
    faces(r, b, HOUSING, o.id);
    details();
  };
  return { tagAt: frontTag(b, 0.2), over };
}


// ---- filter funnel on a stand ----

export function drawFilter(r: Raster, o: DrawInput, s: number, c: Contents): Drawn {
  const v = variantOf(o.kind, o.variant);
  const b = v.box!;
  const w = ((o.rot % 2 ? b.d : b.w) / MM_PER_TILE) * s;
  const d = ((o.rot % 2 ? b.w : b.d) / MM_PER_TILE) * s;
  const h = Math.max(1, Math.round(b.h * Z_PER_MM * s));
  drawBox(r, o.x * s, o.y * s, w, d, 0, h, PANEL, o.id);
  const L = v.lathe!;
  const g = latheGeom(L, o.kind + ':' + o.variant, s);
  const back = rotateOffset(0, -1.6, o.rot);
  const [rx, ry] = project((o.x + back.dx) * s, (o.y + back.dy) * s, h);
  drawCylinder(r, rx, ry, 2.2 * s + 0.6, g.lift + g.rows + 8 - h, METAL, o.id);
  const [tx, ty] = slotPt(o, s, 0);
  const by = ty - g.lift;
  // ring clamp at the top of the cone
  const zRing = g.lift + Math.round(g.rows * 0.75);
  const [ax0, ay0] = project((o.x + back.dx) * s, (o.y + back.dy) * s, zRing);
  r.line(ax0, ay0, tx, ty - zRing, rampAt(METAL, 2), 2, o.id);
  const buchner = o.variant === 'buchner';
  if (buchner) {
    // porcelain: an opaque white funnel; the liquid and the cake show from above
    const top = g.rows;
    const stemRows = Math.round(30 * Z_PER_MM * s);
    drawCylinder(r, tx, by, 4 * A_PER_MM * s, stemRows, HOUSING, o.id);
    const a = g.aMax;
    drawCylinder(r, tx, by - stemRows, a, top - stemRows, HOUSING, o.id);
    ellipse(r, tx, by - top, a - 1.5, rampAt(HOUSING, 3), o.id);
    const m = c.mix;
    const col = mixColour(m);
    const cake = m ? solidML(m, false) : 0;
    if (cake > 0.01) ellipse(r, tx, by - top + 1, a - 3, solidTone(m!), o.id);
    if (col) ellipse(r, tx, by - top + 1, a - 3, col, o.id, cake > 0.01 ? 0.55 : 0.85);
    // perforated plate
    if (!col && cake <= 0.01) for (let k = -2; k <= 2; k++) for (let j = -1; j <= 1; j++) r.set(Math.round(tx + k * 3 * s), Math.round(by - top + 1 + j * 2 * s), rampAt(HOUSING, 1), o.id);
  } else {
    drawLatheGlass(r, g, tx, by, c);
    // the paper cone's rim inside the glass
    const a = g.inner[g.rows - 2] * 0.9;
    const cy = by - g.rows + 3;
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2;
      r.blend(Math.round(tx + Math.cos(ang) * a), Math.round(cy + Math.sin(ang) * a * 0.5), 0xffffff, 0.8, o.id);
    }
  }
  const m = c.mix;
  if (m && liquidML(m) > 0.02) {
    const col = mixColour(m) ?? 0x9ccbe8;
    for (let k = 0; k < 3; k++) {
      const f = (o.t * (buchner ? 3 : 1.2) + k / 3) % 1;
      r.blend(tx, by + 2 + Math.round(f * 14), col, 0.85);
    }
  }
  return { mouth: [tx, by - g.rows], floor: [tx, by - Math.round(g.rows * 0.5)], mouthA: g.inner[g.rows - 1], tagAt: [tx, by - g.rows - 2] };
}

function solidTone(m: Mixture): Hex {
  const col = liquidColor(m, speciate(m));
  return mixHex(rgbHex(col.cloudRGB[0], col.cloudRGB[1], col.cloudRGB[2]), 0xffffff, 0.15);
}

// ---- calorimeter (foam cups with a lid) ----

export function drawCalorimeter(r: Raster, o: DrawInput, sx: number, sy: number, s: number): Drawn {
  const v = variantOf(o.kind, o.variant);
  const p = v.lathe!.profile;
  const hmm = p[p.length - 1][0];
  const rows = Math.round(hmm * Z_PER_MM * s);
  const a0 = p[0][1] * A_PER_MM * s;
  const a1 = p[p.length - 1][1] * A_PER_MM * s;
  // frustum: per row a ring, back to front, of the white foam
  for (let i = 0; i <= rows; i++) {
    const a = a0 + ((a1 - a0) * i) / rows;
    const cy = sy - i;
    for (let X = Math.floor(sx - a); X <= Math.ceil(sx + a); X++) {
      const u = (X + 0.5 - sx) / a;
      if (Math.abs(u) >= 1) continue;
      const dy = (a / 2) * Math.sqrt(1 - u * u);
      const tone = rampAt(HOUSING, u < -0.45 ? STEP_LEFT : u > 0.35 ? STEP_RIGHT : STEP_LEFT - 1);
      r.set(X, Math.floor(cy + dy - 0.5), (i % 18 === 9 ? shade(tone, -0.04) : tone), o.id);
    }
  }
  const ty = sy - rows;
  ellipse(r, sx, ty, a1, rampAt(HOUSING, STEP_TOP), o.id);
  ellipse(r, sx, ty, a1 - 2, rampAt(HOUSING, STEP_TOP - 1), o.id);
  // the hole in the lid shows the liquid
  const ha = Math.max(2, 7 * A_PER_MM * s);
  const hx = sx - Math.round(a1 * 0.3);
  ellipse(r, hx, ty, ha, rampAt(PANEL, 1), o.id);
  const col = mixColour(o.mix);
  if (col) ellipse(r, hx, ty + 0.5, ha - 1, col, o.id);
  return { mouth: [hx, ty], floor: [hx, ty + 2], mouthA: ha * 1.6, tagAt: [sx, ty - 2] };
}

// ---- analytical balance draft shield ----

/** A line blended over what is there, each pixel once: a glass edge. */
function glassLine(r: Raster, a: Pt, c: Pt, color: number, alpha: number) {
  const n = Math.max(1, Math.round(Math.max(Math.abs(c[0] - a[0]), Math.abs(c[1] - a[1]))));
  const seen = new Set<number>();
  for (let i = 0; i <= n; i++) {
    const X = Math.round(a[0] + ((c[0] - a[0]) * i) / n);
    const Y = Math.round(a[1] + ((c[1] - a[1]) * i) / n);
    const k = Y * 100000 + X;
    if (seen.has(k)) continue;
    seen.add(k);
    r.blend(X, Y, color, alpha);
  }
}

export function drawShield(r: Raster, o: DrawInput, s: number): () => void {
  const v = variantOf(o.kind, o.variant);
  const sl = slotOf(o.kind)!;
  const so = rotateOffset(sl.dx, sl.dy, o.rot);
  const cx = (o.x + so.dx) * s;
  const cy = (o.y + so.dy) * s;
  const w = (125 / MM_PER_TILE) * s;
  const d = (125 / MM_PER_TILE) * s;
  // standing on the housing's top
  const z0 = Math.round(v.box!.h * Z_PER_MM * s);
  const z1 = z0 + Math.round((v.shield ?? 150) * Z_PER_MM * s);
  const x0 = cx - w / 2;
  const y0 = cy - d / 2;
  const P = (x: number, y: number, z: number) => project(x, y, z);
  const b = [P(x0, y0, z0), P(x0 + w, y0, z0), P(x0 + w, y0 + d, z0), P(x0, y0 + d, z0)];
  const t = [P(x0, y0, z1), P(x0 + w, y0, z1), P(x0 + w, y0 + d, z1), P(x0, y0 + d, z1)];
  // back walls behind the pan
  r.poly([t[0], t[1], b[1], b[0]], mixHex(GLASS.tint, 0xffffff, 0.3), o.id);
  r.poly([t[0], t[3], b[3], b[0]], mixHex(GLASS.tint, 0xffffff, 0.15), o.id);
  return () => {
    // front walls and the top: see-through
    for (const q of [
      [t[3], t[2], b[2], b[3]],
      [t[1], t[2], b[2], b[1]],
      t,
    ] as Pt[][]) {
      let ya = Infinity;
      let yb = -Infinity;
      let xa = Infinity;
      let xb = -Infinity;
      for (const [x, y] of q) {
        xa = Math.min(xa, x);
        xb = Math.max(xb, x);
        ya = Math.min(ya, y);
        yb = Math.max(yb, y);
      }
      for (let Y = Math.floor(ya); Y <= yb; Y++) for (let X = Math.floor(xa); X <= xb; X++) if (inPoly(q, X + 0.5, Y + 0.5)) r.blend(X, Y, GLASS.rim, 0.22);
    }
    // a metal frame round the top and down the outer corners; where the front panes meet,
    // only a faint glass edge, so nothing seems to cut across the pan
    const frame = rampAt(METAL, 2);
    const L = (a: Pt, c: Pt) => r.line(a[0], a[1], c[0], c[1], frame, 1);
    L(t[0], t[1]);
    L(t[1], t[2]);
    L(t[2], t[3]);
    L(t[3], t[0]);
    L(t[1], b[1]);
    L(t[3], b[3]);
    glassLine(r, t[2], b[2], GLASS.edge, 0.3);
    glassLine(r, b[3], b[2], GLASS.edge, 0.3);
    glassLine(r, b[2], b[1], GLASS.edge, 0.3);
  };
}

// ---- instruments ----

export function drawInstrument(r: Raster, o: DrawInput, s: number): Drawn {
  switch (o.kind) {
    case 'spectro':
      return drawSpectro(r, o, s);
    case 'turbidimeter':
      return drawTurbidimeter(r, o, s);
    case 'polarimeter':
      return drawPolarimeter(r, o, s);
    case 'refractometer':
      return drawRefractometer(r, o, s);
  }
  const b = box(r, o, s, HOUSING);
  return { tagAt: frontTag(b) };
}

function holeOver(r: Raster, o: DrawInput, s: number, b: Box, hx: number, hy: number, ha: number, details: () => void) {
  return (kids: DrawInput[]) => {
    surfaceOver(r, o, s, b.t, b.h, rampAt(HOUSING, STEP_TOP), { inside: (X, Y) => ((X - hx) / ha) ** 2 + ((Y - hy) / (ha / 2)) ** 2 < 1, color: () => rampAt(PANEL, 0) }, kids);
    faces(r, b, HOUSING, o.id);
    details();
  };
}

function drawSpectro(r: Raster, o: DrawInput, s: number): Drawn {
  const b = box(r, o, s, HOUSING);
  // sample compartment lid on the right, display and keys on the left
  r.poly(inset(b, (8 / MM_PER_TILE) * s, b.h, 0.55, 1, 0, 1), rampAt(HOUSING, STEP_TOP - 1), o.id);
  const [hx, hy] = slotPt(o, s, b.h);
  const ha = 9 * A_PER_MM * s;
  ellipse(r, hx, hy, ha + 1.5, rampAt(PANEL, 2), o.id);
  ellipse(r, hx, hy, ha, rampAt(PANEL, 0), o.id);
  const scr = inset(b, (12 / MM_PER_TILE) * s, b.h, 0.05, 0.5, 0.1, 0.55);
  r.poly(scr, rampAt(PANEL, 1), o.id);
  // a strip in the colour of the wavelength set
  const nm = o.set.wavelength ?? 520;
  r.poly(inset(b, (16 / MM_PER_TILE) * s, b.h, 0.08, 0.3, 0.15, 0.3), waveColour(nm), o.id);
  for (let k = 0; k < 4; k++) {
    const key = inset(b, (3 / MM_PER_TILE) * s, b.h, 0.08 + k * 0.1, 0.16 + k * 0.1, 0.66, 0.82);
    r.poly(key, rampAt(PANEL, 2), o.id);
  }
  const details = () => {
    r.poly(onFront(b, 0.06, 0.5, b.h * 0.3, b.h * 0.45), rampAt(HOUSING, STEP_LEFT - 1), o.id);
  };
  details();
  return { tagAt: frontTag(b, 0.3), over: holeOver(r, o, s, b, hx, hy, ha, details) };
}

function drawTurbidimeter(r: Raster, o: DrawInput, s: number): Drawn {
  const b = box(r, o, s, PANEL);
  const [hx, hy] = slotPt(o, s, b.h);
  const ha = 9 * A_PER_MM * s;
  ellipse(r, hx, hy, ha + 2, rampAt(PANEL, 3), o.id);
  ellipse(r, hx, hy, ha, rampAt(PANEL, 0), o.id);
  r.poly(inset(b, (14 / MM_PER_TILE) * s, b.h, 0, 1, 0.62, 1), 0x2c3a2a, o.id);
  r.poly(inset(b, (20 / MM_PER_TILE) * s, b.h, 0.1, 0.9, 0.66, 0.96), 0x5a7a3a, o.id);
  const details = () => {};
  return {
    tagAt: frontTag(b, 0.3),
    over: (kids: DrawInput[]) => {
      surfaceOver(r, o, s, b.t, b.h, rampAt(PANEL, STEP_TOP), { inside: (X, Y) => ((X - hx) / ha) ** 2 + ((Y - hy) / (ha / 2)) ** 2 < 1, color: () => rampAt(PANEL, 0) }, kids);
      faces(r, b, PANEL, o.id);
      details();
    },
  };
}

function drawPolarimeter(r: Raster, o: DrawInput, s: number): Drawn {
  const b = box(r, o, s, PANEL);
  const along = o.rot % 2 === 0;
  const half = (along ? b.w : b.d) / 2;
  const at = (f: number, zmm: number): Pt =>
    project(b.x + (along ? f * half : 0), b.y + (along ? 0 : f * half), b.h + Math.round(zmm * Z_PER_MM * s));
  // light housing at one end, eyepiece and dial at the other
  const [lx, ly] = at(-0.82, 0);
  drawCylinder(r, lx, ly, 14 * A_PER_MM * s, Math.round(40 * Z_PER_MM * s), HOUSING, o.id);
  const [ex, ey] = at(0.8, 0);
  drawCylinder(r, ex, ey, 18 * A_PER_MM * s, Math.round(26 * Z_PER_MM * s), HOUSING, o.id);
  ellipse(r, ex, ey - Math.round(26 * Z_PER_MM * s), 14 * A_PER_MM * s, rampAt(METAL, 4), o.id);
  // the 1 dm cell lying in its trough, with its contents
  const c0 = at(-0.55, 16);
  const c1 = at(0.55, 16);
  const tw = Math.max(3, Math.round(12 * A_PER_MM * s));
  r.line(c0[0], c0[1], c1[0], c1[1], GLASS.edge, tw + 2, o.id);
  r.line(c0[0], c0[1], c1[0], c1[1], GLASS.tint, tw, o.id);
  const col = mixColour(o.mix);
  if (col) {
    const full = Math.min(1, liquidML(o.mix!) / (KIND.polarimeter.cell ?? 10));
    const m1: Pt = [c0[0] + (c1[0] - c0[0]) * full, c0[1] + (c1[1] - c0[1]) * full];
    r.line(c0[0], c0[1] + 1, m1[0], m1[1] + 1, col, Math.max(1, tw - 2), o.id);
  }
  r.line(c0[0], c0[1] - Math.floor(tw / 2) + 1, c1[0], c1[1] - Math.floor(tw / 2) + 1, GLASS.rim, 1, o.id);
  for (const e of [c0, c1]) ellipse(r, e[0], e[1], tw / 2 + 1.5, rampAt(METAL, 3), o.id);
  const [tx, ty] = at(0, 30);
  return { mouth: [tx, ty], tagAt: [tx, ty - 4] };
}

function drawRefractometer(r: Raster, o: DrawInput, s: number): Drawn {
  const b = box(r, o, s, HOUSING);
  // prism block with the sample on it, and the eyepiece slanting back
  const prism = inset(b, (14 / MM_PER_TILE) * s, b.h, 0.1, 0.9, 0.45, 0.95);
  r.poly(prism, rampAt(PANEL, 2), o.id);
  const col = mixColour(o.mix);
  const [px, py] = project(b.x, b.y + b.d * 0.2, b.h);
  ellipse(r, px, py, 14 * A_PER_MM * s, col ?? rampAt(PANEL, 1), o.id);
  if (col) ellipse(r, px - 2, py - 1, 4 * A_PER_MM * s, shade(col, 0.2), o.id);
  const [e0x, e0y] = project(b.x, b.y - b.d * 0.15, b.h);
  const [e1x, e1y] = project(b.x, b.y - b.d * 0.42, b.h + Math.round(90 * Z_PER_MM * s));
  r.line(e0x, e0y, e1x, e1y, rampAt(PANEL, 1), Math.max(3, Math.round(6 * s)), o.id);
  r.line(e0x, e0y, e1x, e1y, rampAt(PANEL, 3), 1, o.id);
  ellipse(r, e1x, e1y, 6 * A_PER_MM * s + 1, rampAt(METAL, 3), o.id);
  return { mouth: [px, py], tagAt: frontTag(b, 0.4) };
}
