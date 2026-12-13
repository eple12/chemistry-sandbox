// Drawing apparatus into the board frame: round glass with its contents, devices, probes, tubes, readouts.
import { mixHex, rampAt, rgbHex, shade, type Hex, type Ramp } from '../art/color';
import { CORK, GLASS, HOUSING, METAL, PANEL, PLASTIC_DARK, RUBBER, TAG } from '../art/palette';
import type { Pt, Raster } from '../art/raster';
import { drawTag } from '../art/text';
import {
  A_PER_MM,
  buretteLathe,
  heightMM,
  latheGeom,
  levelRow,
  MM_PER_TILE,
  CONDENSER,
  rotateOffset,
  slotOf,
  Z_PER_MM,
  type LatheGeom,
} from '../apparatus/geometry';
import { KIND, variantOf } from '../apparatus/registry';
import { PHASES } from '../chem/data';
import { liquidColor, liquidML, solidML, speciate, type Mixture } from '../chem/mixture';
import { drawBath, drawCalorimeter, drawCentrifuge, drawFilter, drawInstrument, drawShield } from './drawDevices';
import { lit, project } from './iso';

const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ---- boxes ----

const BODY = 4;
const stepFor = (l: number) => BODY + Math.round((l - 0.62) * 8);
export const STEP_TOP = stepFor(lit(0, 0, 1));
export const STEP_LEFT = stepFor(lit(0, 1, 0));
export const STEP_RIGHT = stepFor(lit(1, 0, 0));

/** An axis-aligned box centred at (x, y) tiles, from z0 to z1 px. Returns the top face corners. */
export function drawBox(r: Raster, x: number, y: number, w: number, d: number, z0: number, z1: number, ramp: Ramp, id: number, body = BODY): Pt[] {
  const x0 = x - w / 2;
  const y0 = y - d / 2;
  const g = [project(x0, y0, z0), project(x0 + w, y0, z0), project(x0 + w, y0 + d, z0), project(x0, y0 + d, z0)];
  const t = [project(x0, y0, z1), project(x0 + w, y0, z1), project(x0 + w, y0 + d, z1), project(x0, y0 + d, z1)];
  const o = body - BODY;
  r.poly([t[3], t[2], g[2], g[3]], rampAt(ramp, STEP_LEFT + o), id);
  r.poly([t[1], t[2], g[2], g[1]], rampAt(ramp, STEP_RIGHT + o), id);
  r.poly(t, rampAt(ramp, STEP_TOP + o), id);
  return t;
}

/** A vertical cylinder (solid, opaque) centred at screen (cx, by), radius a px, height h px. */
export function drawCylinder(r: Raster, cx: number, by: number, a: number, h: number, ramp: Ramp, id: number) {
  const b = a / 2;
  for (let X = Math.floor(cx - a); X <= Math.ceil(cx + a); X++) {
    const u = X + 0.5 - cx;
    if (Math.abs(u) >= a) continue;
    const dy = b * Math.sqrt(1 - (u / a) ** 2);
    const top = by - h - dy;
    const bot = by + dy;
    const nu = u / a;
    const side = rampAt(ramp, nu < -0.45 ? STEP_LEFT : nu > 0.35 ? STEP_RIGHT : STEP_LEFT - 1);
    for (let Y = Math.ceil(top - 0.5); Y <= Math.floor(bot - 0.5); Y++) {
      const onTop = Y + 0.5 < by - h + dy;
      r.set(X, Y, onTop ? rampAt(ramp, STEP_TOP) : side, id);
    }
  }
}

/** Ellipse fill centred at (cx, cy), half axes a, a/2. */
function ellipse(r: Raster, cx: number, cy: number, a: number, color: Hex, id = -1, alpha = 1) {
  const b = a / 2;
  for (let Y = Math.floor(cy - b); Y <= Math.ceil(cy + b); Y++)
    for (let X = Math.floor(cx - a); X <= Math.ceil(cx + a); X++) {
      const u = (X + 0.5 - cx) / a;
      const v = (Y + 0.5 - cy) / b;
      if (u * u + v * v > 1) continue;
      if (alpha >= 1) r.set(X, Y, color, id);
      else r.blend(X, Y, color, alpha, id);
    }
}

// ---- round glass ----

interface Span {
  top: number;
  bot: number;
}

/** Per-column spans of the union of ellipses for rows [r0, r1) of radii, bottom of glass at by. */
function spans(radii: Float32Array, r0: number, r1: number, cx: number, by: number, aMax: number, topLevel?: number): Map<number, Span> {
  const out = new Map<number, Span>();
  for (let X = Math.floor(cx - aMax); X <= Math.ceil(cx + aMax); X++) {
    const u = X + 0.5 - cx;
    let top = Infinity;
    let bot = -Infinity;
    for (let i = r0; i < r1; i++) {
      const a = radii[i];
      if (a <= Math.abs(u)) continue;
      const hgt = topLevel !== undefined && i === r1 - 1 ? topLevel : i + 0.5;
      const dy = (a / 2) * Math.sqrt(1 - (u / a) ** 2);
      const yc = by - hgt;
      if (yc - dy < top) top = yc - dy;
      if (yc + dy > bot) bot = yc + dy;
    }
    if (top < bot) out.set(X, { top, bot });
  }
  return out;
}

const rows = (s: Span) => [Math.ceil(s.top - 0.5), Math.floor(s.bot - 0.5)] as const;

export interface Contents {
  mix: Mixture | null;
  t: number;
  /** Something sits in the mouth (a tube's stopper). */
  stopper?: boolean;
  /** Probe ids are drawn separately. */
  id: number;
  stir?: boolean;
}

/** Glass of a lathe at screen (cx, by) = centre of the glass bottom. */
export function drawLatheGlass(r: Raster, g: LatheGeom, cx: number, by: number, c: Contents, scaleOne = true) {
  const { id } = c;
  const outer = spans(g.outer, 0, g.rows, cx, by, g.aMax);
  // back glass: a tint over what is behind
  for (const [X, s] of outer) {
    const [y0, y1] = rows(s);
    for (let Y = y0; Y <= y1; Y++) r.blend(X, Y, GLASS.tint, 0.5, id);
  }

  // liquid
  const mix = c.mix;
  const mL = mix ? liquidML(mix) : 0;
  let level = g.floorRow;
  if (mix && mL > 0.2) {
    level = Math.min(g.rows - 0.5, levelRow(g, mL));
    const sp = speciate(mix);
    const col = liquidColor(mix, sp);
    let base = rgbHex(col.rgb[0], col.rgb[1], col.rgb[2]);
    if (col.cloud > 0.02) base = mixHex(base, rgbHex(col.cloudRGB[0], col.cloudRGB[1], col.cloudRGB[2]), Math.min(0.92, col.cloud));
    const top = Math.max(g.floorRow + 1, Math.ceil(level));
    const liq = spans(g.inner, g.floorRow, top, cx, by, g.aMax, level);
    const surf = g.inner[Math.max(g.floorRow, Math.min(g.rows - 1, Math.floor(level)))];
    const sy = by - level;
    for (const [X, s] of liq) {
      const u = (X + 0.5 - cx) / Math.max(1, g.aMax);
      const body = shade(base, -0.08);
      const tone = u < -0.5 ? shade(body, 0.14) : u > 0.45 ? shade(body, -0.12) : body;
      const [y0, y1] = rows(s);
      for (let Y = y0; Y <= y1; Y++) {
        const uu = (X + 0.5 - cx) / surf;
        const vv = (Y + 0.5 - sy) / (surf / 2);
        const d2 = uu * uu + vv * vv;
        const onSurface = surf > 0 && d2 <= 1;
        // the front edge of the surface reads as the liquid line
        const line = onSurface && vv > 0 && d2 > 0.55;
        r.set(X, Y, line ? shade(base, -0.28) : onSurface ? shade(base, 0.3) : tone, id);
      }
    }
    // bubbles
    const rate = mix.gasRate;
    // slow loss from an open solution shows nothing; real fizz does
    const n = mix.boiling ? 14 : Math.min(16, Math.floor(rate * 8e4));
    if (n > 0 && level - g.floorRow > 3) {
      for (let i = 0; i < n; i++) {
        const ph = hash(id, i);
        const period = mix.boiling ? 0.7 : 1.1;
        const f = (c.t / period + ph) % 1;
        const hgt = g.floorRow + 1 + f * (level - g.floorRow - 2);
        const a = g.inner[Math.min(g.rows - 1, Math.floor(hgt))] * 0.8;
        const bx = Math.round(cx + (hash(i, id + 7) * 2 - 1) * a);
        const byy = Math.round(by - hgt + (hash(id + 3, i) - 0.5) * a * 0.6);
        r.blend(bx, byy, 0xffffff, 0.75);
        r.blend(bx + 1, byy, 0xffffff, 0.75);
        r.blend(bx, byy - 1, 0xffffff, 0.5);
      }
    }
  }

  // settled solids
  if (mix) {
    const vS = solidML(mix);
    if (vS > 0.005) {
      const pile = levelRow(g, vS);
      let best = '';
      let bestV = 0;
      for (const [pid, p] of Object.entries(mix.phases)) {
        const d = PHASES[pid];
        if (d.state !== 's') continue;
        const v = ((p.n * d.M) / d.rho) * (1 - p.sus);
        if (v > bestV) {
          bestV = v;
          best = pid;
        }
      }
      const colr = PHASES[best]?.color ?? 0xeeeeee;
      const top = Math.max(g.floorRow + 1, Math.ceil(pile));
      const sol = spans(g.inner, g.floorRow, top, cx, by, g.aMax, Math.max(g.floorRow + 0.8, pile));
      for (const [X, s] of sol) {
        const [y0, y1] = rows(s);
        for (let Y = y0; Y <= y1; Y++) {
          const k = hash(X >> 1, Y);
          r.set(X, Y, k < 0.18 ? shade(colr, -0.22) : k > 0.86 ? shade(colr, 0.25) : colr, id);
        }
      }
    }
  }

  // stir bar spinning on the floor
  if (c.stir && mix && liquidML(mix) > 1) {
    const fa = g.inner[Math.min(g.rows - 1, g.floorRow + 1)] * 0.45;
    const ang = c.t * 14;
    const fy = by - g.floorRow - 1.5;
    const ex = Math.cos(ang) * fa;
    const ey = (Math.sin(ang) * fa) / 2;
    r.line(cx - ex, fy - ey, cx + ex, fy + ey, 0xf4f4f0, 2, id);
  }

  // front glass: highlight stripe, marks, rim
  for (let i = g.floorRow; i < g.rows - 1; i++) {
    const a = g.outer[i];
    if (a < 3) continue;
    const yc = by - i - 0.5;
    const u = -0.62;
    const X = Math.round(cx + u * a);
    const Y = Math.round(yc + (a / 2) * Math.sqrt(1 - u * u));
    r.blend(X, Y, GLASS.hi, 0.7);
    if (a > 9) r.blend(X + 1, Y, GLASS.hi, 0.45);
  }
  for (const m of g.marks) {
    const a = g.outer[m.row];
    if (a < 4) continue;
    const yc = by - m.row - 0.5;
    const len = m.major ? 0.5 : 0.3;
    for (let u = 0.15; u <= 0.15 + len; u += 1 / a) {
      const X = Math.round(cx + u * a);
      const Y = Math.round(yc + (a / 2) * Math.sqrt(Math.max(0, 1 - u * u)));
      r.set(X, Y, GLASS.mark);
    }
    if (g.spec.ring) {
      for (let u = -0.9; u <= 0.9; u += 1 / a) {
        const X = Math.round(cx + u * a);
        const Y = Math.round(yc + (a / 2) * Math.sqrt(Math.max(0, 1 - u * u)));
        r.set(X, Y, GLASS.mark);
      }
    }
  }
  // rim: the mouth ellipse
  const ta = g.outer[g.rows - 1];
  const ia = g.inner[g.rows - 1];
  const ty = by - g.rows + 0.5;
  for (let Y = Math.floor(ty - ta / 2) - 1; Y <= Math.ceil(ty + ta / 2) + 1; Y++)
    for (let X = Math.floor(cx - ta) - 1; X <= Math.ceil(cx + ta) + 1; X++) {
      const uo = (X + 0.5 - cx) / ta;
      const vo = (Y + 0.5 - ty) / (ta / 2);
      if (uo * uo + vo * vo > 1) continue;
      const ui = ia > 0 ? (X + 0.5 - cx) / ia : 9;
      const vi = ia > 0 ? (Y + 0.5 - ty) / (ia / 2) : 9;
      const inside = ui * ui + vi * vi <= 1;
      if (!inside) r.set(X, Y, GLASS.rim, id);
      else if (c.stopper) r.set(X, Y, rampAt(RUBBER, 2), id);
      else if (ui * ui + vi * vi > 0.6 && vi < 0) r.blend(X, Y, GLASS.inner, 0.6, id);
    }
  void scaleOne;
}

// ---- whole objects ----

export interface DrawInput {
  id: number;
  kind: string;
  variant: string;
  /** Centre on the board, tiles. */
  x: number;
  y: number;
  /** Base height above the bench, mm. */
  zmm: number;
  rot: number;
  mix: Mixture | null;
  set: Record<string, number>;
  plateT: number;
  gasML: number;
  linkedOut: boolean;
  t: number;
  /** Condenser: distillate flow, mL/s. */
  flow?: number;
  /** A stir bar spins in it. */
  stir?: boolean;
  /** Scale for thumbnails. */
  scale?: number;
}

export interface Drawn {
  /** Screen point to hang a readout tag on. */
  tagAt?: Pt;
  tag?: string;
  /** Mouth of a vessel, screen (for tubes and probes). */
  mouth?: Pt;
  /** Inner floor of a vessel, screen. */
  floor?: Pt;
  /** Mouth radius px. */
  mouthA?: number;
  /** Drawn after what stands on the object (the front lip of a heating mantle), given what stands on it. */
  over?: (kids: DrawInput[]) => void;
}

export function drawObject(r: Raster, o: DrawInput): Drawn {
  const k = KIND[o.kind];
  const v = variantOf(o.kind, o.variant);
  const s = o.scale ?? 1;
  const zpx = Math.round(o.zmm * Z_PER_MM * s);
  const [sx, sy0] = project(o.x * s, o.y * s, 0);
  const sy = sy0 - zpx;
  const contents: Contents = { mix: o.mix, t: o.t, stopper: o.linkedOut, id: o.id, stir: o.stir };

  if (k.insulated) return drawCalorimeter(r, o, sx, sy, s);
  if (v.lathe && (k.role === 'container' || k.role === 'pipette')) {
    const L = v.lathe;
    const g = latheGeom(L, o.kind + ':' + o.variant, s);
    if (L.foot) {
      const fa = L.foot.r * A_PER_MM * s;
      const fh = Math.max(1, Math.round(L.foot.h * Z_PER_MM * s));
      if (L.foot.color === 'glass') {
        drawGlassDisc(r, sx, sy, fa, fh, o.id);
      } else {
        drawCylinder(r, sx, sy, fa, fh, L.foot.color === 'cork' ? CORK : PLASTIC_DARK, o.id);
      }
    }
    const by = sy - g.lift;
    drawLatheGlass(r, g, sx, by, contents);
    if (L.bulb) {
      const ba = L.bulb.r * A_PER_MM * s;
      const bh = Math.round(L.bulb.h * Z_PER_MM * s);
      drawCylinder(r, sx, by - g.rows + 2, ba, bh, RUBBER, o.id);
      ellipse(r, sx, by - g.rows + 2 - bh, ba, rampAt(RUBBER, 3), o.id);
    }
    let mouthY = by - g.rows;
    if (o.set.stopper && k.stoppable) {
      // a rubber stopper: pushed into the mouth, its top standing proud of the rim
      const ia = g.inner[g.rows - 1];
      const h = Math.max(3, Math.round(Math.min(ia * 0.55, 9 * s)));
      drawCylinder(r, sx, mouthY + 1, ia + 0.8, h, RUBBER, o.id);
      mouthY -= h;
    }
    const out: Drawn = {
      mouth: [sx, mouthY],
      floor: [sx, by - g.floorRow - 1],
      mouthA: g.inner[g.rows - 1],
      tagAt: [sx, mouthY - (L.bulb ? Math.round(L.bulb.h * Z_PER_MM * s) : 0) - 2],
    };
    return out;
  }

  switch (k.role) {
    case 'balance': {
      const b = v.box!;
      const rw = o.rot % 2 ? b.d : b.w;
      const rd = o.rot % 2 ? b.w : b.d;
      const w = (rw / MM_PER_TILE) * s;
      const d = (rd / MM_PER_TILE) * s;
      const h = Math.round(b.h * Z_PER_MM * s);
      drawBox(r, o.x * s, o.y * s, w, d, 0, h, HOUSING, o.id);
      // display panel on the front edge of the top
      const sl = slotOf(o.kind)!;
      const so = rotateOffset(sl.dx, sl.dy, o.rot);
      const [px, py] = project((o.x + so.dx) * s, (o.y + so.dy) * s, h);
      const pa = 52 * A_PER_MM * s;
      drawCylinder(r, px, py, pa * 0.55, Math.max(1, Math.round(3 * s)), METAL, o.id);
      ellipse(r, px, py - Math.round(4 * s), pa, rampAt(METAL, 5), o.id);
      ellipse(r, px, py - Math.round(4 * s), pa - 2, rampAt(METAL, 4), o.id);
      const [fx, fy] = project(o.x * s + w / 2, o.y * s + d / 2, 0);
      if (o.variant === 'analytical') {
        const over = drawShield(r, o, s);
        return { tagAt: [fx - 4, fy - Math.round(h * 0.4)], over: () => over() };
      }
      return { tagAt: [fx - 4, fy - Math.round(h * 0.4)] };
    }
    case 'hotplate': {
      if (o.kind === 'mantle') return drawMantle(r, o, sx, sy, s);
      if (o.kind === 'bath' || o.kind === 'icebath') return drawBath(r, o, s);
      const b = v.box!;
      const w = ((o.rot % 2 ? b.d : b.w) / MM_PER_TILE) * s;
      const d = ((o.rot % 2 ? b.w : b.d) / MM_PER_TILE) * s;
      const h = Math.round(b.h * Z_PER_MM * s);
      drawBox(r, o.x * s, o.y * s, w, d, 0, h, HOUSING, o.id);
      const sl = slotOf(o.kind)!;
      const so = rotateOffset(sl.dx, sl.dy, o.rot);
      const pw = (130 / MM_PER_TILE) * s;
      const cxp = (o.x + so.dx) * s;
      const cyp = (o.y + so.dy) * s;
      const heat = Math.max(0, Math.min(1, (o.plateT - 330) / 300));
      const plate = mixHex(rampAt(PANEL, 3), 0xe0522a, heat);
      r.poly(
        [project(cxp - pw / 2, cyp - pw / 2, h), project(cxp + pw / 2, cyp - pw / 2, h), project(cxp + pw / 2, cyp + pw / 2, h), project(cxp - pw / 2, cyp + pw / 2, h)],
        plate,
        o.id,
      );
      // knobs on the front face
      const front = rotateOffset(0, (rd2(b, o.rot) / MM_PER_TILE) / 2, o.rot);
      for (const off of [-0.9, 0.9]) {
        const along = rotateOffset(off, 0, o.rot);
        const [kx, ky] = project((o.x + front.dx + along.dx) * s, (o.y + front.dy + along.dy) * s, h * 0.45);
        ellipse(r, kx, ky, 3 * s + 1, rampAt(PANEL, 1), o.id);
      }
      const [fx, fy] = project(o.x * s + w / 2, o.y * s + d / 2, 0);
      return { tagAt: [fx - 4, fy - Math.round(h * 0.5)] };
    }
    case 'burette': {
      const b = v.box!;
      const w = ((o.rot % 2 ? b.d : b.w) / MM_PER_TILE) * s;
      const d = ((o.rot % 2 ? b.w : b.d) / MM_PER_TILE) * s;
      const h = Math.max(1, Math.round(b.h * Z_PER_MM * s));
      drawBox(r, o.x * s, o.y * s, w, d, 0, h, PANEL, o.id, BODY + 1);
      // rod at the back
      const back = rotateOffset(0, -1.6, o.rot);
      const [rx, ry] = project((o.x + back.dx) * s, (o.y + back.dy) * s, h);
      const top = Math.round(heightMM(o.kind, o.variant) * Z_PER_MM * s) + 8;
      drawCylinder(r, rx, ry, 2.2 * s + 0.6, top - h, METAL, o.id);
      // burette tube over the slot
      const sl = slotOf(o.kind)!;
      const so = rotateOffset(sl.dx, sl.dy, o.rot);
      const [tx, ty] = project((o.x + so.dx) * s, (o.y + so.dy) * s, 0);
      const L = buretteLathe(v);
      const g = latheGeom(L, o.kind + ':' + o.variant, s);
      const by = ty - g.lift;
      // clamp arm from rod to tube
      const zArm = g.lift + Math.round(g.rows * 0.6);
      const [ax0, ay0] = project((o.x + back.dx) * s, (o.y + back.dy) * s, zArm);
      const [ax1, ay1] = project((o.x + so.dx) * s, (o.y + so.dy) * s, zArm);
      r.line(ax0, ay0, ax1, ay1, rampAt(METAL, 2), 2, o.id);
      drawLatheGlass(r, g, tx, by, contents);
      // stopcock
      const sc = by - Math.round(24 * Z_PER_MM * s);
      const open = (o.set.valve ?? 0) > 0;
      r.line(tx - 4, sc, tx + 4, open ? sc : sc - 3, rampAt(PANEL, 2), 2, o.id);
      // a falling drop stream
      if (open && o.mix && liquidML(o.mix) > 0) {
        for (let k2 = 0; k2 < 4; k2++) {
          const f = (o.t * 2 + k2 / 4) % 1;
          r.blend(tx, by + 2 + Math.round(f * 14), 0x9ccbe8, 0.8);
        }
      }
      return { mouth: [tx, by - g.rows], floor: [tx, by], mouthA: g.inner[g.rows - 1], tagAt: [tx, by - g.rows - 2] };
    }
    case 'syringe': {
      const b = v.box!;
      const along = o.rot % 2 === 0;
      const w = ((along ? b.w : b.d) / MM_PER_TILE) * s;
      const d = ((along ? b.d : b.w) / MM_PER_TILE) * s;
      const h = Math.round(b.h * Z_PER_MM * s);
      // two small stands and a glass barrel
      const x0 = o.x * s;
      const y0 = o.y * s;
      drawBox(r, x0, y0, w, d, 0, Math.round(h * 0.25), PANEL, o.id);
      const t = drawBox(r, x0, y0, w * 0.92, d * 0.7, Math.round(h * 0.25), h, HOUSING, o.id, BODY + 2);
      void t;
      // plunger position
      const cap = v.nominal ?? 100;
      const f = Math.min(1, o.gasML / cap);
      const pxu = along ? { dx: (-0.46 + f * 0.8) * w, dy: 0 } : { dx: 0, dy: (-0.46 + f * 0.8) * d };
      const [ppx, ppy] = project(x0 + pxu.dx, y0 + pxu.dy, h + 1);
      r.line(ppx, ppy - 1, ppx, ppy + Math.round(h * 0.7), rampAt(PANEL, 1), 2, o.id);
      const [nx, ny] = project(x0 + (along ? -w / 2 : 0), y0 + (along ? 0 : -d / 2), h * 0.6);
      const [fx, fy] = project(x0, y0, h);
      return { mouth: [nx, ny], tagAt: [fx, fy - 2] };
    }
    case 'condenser':
      return drawCondenser(r, o, s);
    case 'filter':
      return drawFilter(r, o, s, contents);
    case 'centrifuge':
      return drawCentrifuge(r, o, s);
    case 'instrument':
      return drawInstrument(r, o, s);
    case 'probe': {
      return {};
    }
  }
  return {};
}

/** A round heating mantle: housing, dark bowl, and a front lip that hides the bottom of the flask. */
function drawMantle(r: Raster, o: DrawInput, sx: number, sy: number, s: number): Drawn {
  const v = variantOf(o.kind, o.variant);
  const a = (v.box!.w / 2) * A_PER_MM * s;
  const h = Math.round(v.box!.h * Z_PER_MM * s);
  drawCylinder(r, sx, sy, a, h, HOUSING, o.id);
  const ty = sy - h;
  const heat = Math.max(0, Math.min(1, (o.plateT - 330) / 300));
  const bowl = mixHex(rampAt(PANEL, 1), 0xb03a1a, heat * 0.8);
  ellipse(r, sx, ty, a * 0.8, bowl, o.id);
  ellipse(r, sx, ty + 1, a * 0.62, mixHex(rampAt(PANEL, 0), 0xe0522a, heat), o.id);
  // a knob on the front
  ellipse(r, sx + Math.round(a * 0.55), sy - Math.round(h * 0.35), 3 * s + 1, rampAt(PANEL, 1), o.id);
  const over = () => {
    // housing in front of the bowl: the lower half of the top ring and the side face below it
    const b = a / 2;
    for (let X = Math.floor(sx - a); X <= Math.ceil(sx + a); X++) {
      const u = X + 0.5 - sx;
      if (Math.abs(u) >= a) continue;
      const nu = u / a;
      const dyO = b * Math.sqrt(1 - nu * nu);
      const ai = a * 0.8;
      const dyI = Math.abs(u) < ai ? (ai / 2) * Math.sqrt(1 - (u / ai) ** 2) : 0;
      const side = rampAt(HOUSING, nu < -0.45 ? STEP_LEFT : nu > 0.35 ? STEP_RIGHT : STEP_LEFT - 1);
      for (let Y = Math.ceil(ty + dyI - 0.5); Y <= Math.floor(ty + dyO - 0.5); Y++) r.set(X, Y, rampAt(HOUSING, STEP_TOP), o.id);
      for (let Y = Math.ceil(ty + dyO - 0.5); Y <= Math.floor(sy - h * 0.55 + dyO - 0.5); Y++) r.set(X, Y, side, o.id);
    }
  };
  return { tagAt: [sx + Math.round(a * 0.7), sy - Math.round(h * 0.2)], over };
}

/** Liebig condenser: base plate, rod, clamp, a cooling jacket sloping down to the outlet. */
function drawCondenser(r: Raster, o: DrawInput, s: number): Drawn {
  const v = variantOf(o.kind, o.variant);
  const b = v.box!;
  const w = ((o.rot % 2 ? b.d : b.w) / MM_PER_TILE) * s;
  const d = ((o.rot % 2 ? b.w : b.d) / MM_PER_TILE) * s;
  const h = Math.max(1, Math.round(b.h * Z_PER_MM * s));
  drawBox(r, o.x * s, o.y * s, w, d, 0, h, PANEL, o.id, BODY + 1);
  const at = (dy: number, zmm: number) => {
    const q = rotateOffset(0, dy, o.rot);
    return project((o.x + q.dx) * s, (o.y + q.dy) * s, zmm * Z_PER_MM * s);
  };
  const [rx, ry] = at(CONDENSER.rod.dy, 0);
  const top = Math.round((CONDENSER.inlet.z + 30) * Z_PER_MM * s);
  drawCylinder(r, rx, ry - h, 2.2 * s + 0.6, top - h, METAL, o.id);
  const P0 = at(CONDENSER.inlet.dy, CONDENSER.inlet.z);
  const P1 = at(CONDENSER.outlet.dy, CONDENSER.outlet.z);
  // jacket ends a little inside the inner tube
  const t0 = 0.08;
  const t1 = 0.9;
  const lerp = (t: number): Pt => [P0[0] + (P1[0] - P0[0]) * t, P0[1] + (P1[1] - P0[1]) * t];
  const J0 = lerp(t0);
  const J1 = lerp(t1);
  const dx = P1[0] - P0[0];
  const dy = P1[1] - P0[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const rj = Math.max(2, 7 * s);
  r.poly(
    [
      [J0[0] + nx * rj, J0[1] + ny * rj],
      [J1[0] + nx * rj, J1[1] + ny * rj],
      [J1[0] - nx * rj, J1[1] - ny * rj],
      [J0[0] - nx * rj, J0[1] - ny * rj],
    ],
    0xc9e3f0,
    o.id,
  );
  r.line(J0[0] + nx * rj, J0[1] + ny * rj, J1[0] + nx * rj, J1[1] + ny * rj, GLASS.edge, 1, o.id);
  r.line(J0[0] - nx * rj, J0[1] - ny * rj, J1[0] - nx * rj, J1[1] - ny * rj, GLASS.edge, 1, o.id);
  r.line(J0[0] - nx * (rj - 2), J0[1] - ny * (rj - 2), J1[0] - nx * (rj - 2), J1[1] - ny * (rj - 2), GLASS.hi, 1, o.id);
  // inner tube through the jacket and out both ends
  r.line(P0[0], P0[1], P1[0], P1[1], GLASS.rim, 3, o.id);
  r.line(P0[0], P0[1] - 1, P1[0], P1[1] - 1, GLASS.edge, 1, o.id);
  // coolant hoses: in at the low end, out at the high end
  const hoseIn = lerp(t1 - 0.06);
  const hoseOut = lerp(t0 + 0.06);
  r.line(hoseIn[0] - nx * rj, hoseIn[1] - ny * rj, hoseIn[0] - nx * rj, hoseIn[1] + 14, rampAt(RUBBER, 2), 2, o.id);
  r.line(hoseOut[0] + nx * rj, hoseOut[1] + ny * rj, hoseOut[0] + nx * rj - 3, hoseOut[1] + ny * rj - 10, rampAt(RUBBER, 2), 2, o.id);
  // clamp from the rod
  const C = lerp(0.35);
  const [cx0, cy0] = at(CONDENSER.rod.dy, CONDENSER.inlet.z * 0.82);
  r.line(cx0, cy0, C[0], C[1], rampAt(METAL, 2), 2, o.id);
  // outlet drip tip and drops
  const tip: Pt = [Math.round(P1[0]), Math.round(P1[1]) + 6];
  r.line(P1[0], P1[1], tip[0], tip[1], GLASS.edge, 2, o.id);
  if ((o.flow ?? 0) > 0) {
    for (let k = 0; k < 3; k++) {
      const f = (o.t * 1.5 + k / 3) % 1;
      const p = lerp(t0 + f * (1 - t0));
      r.blend(Math.round(p[0]), Math.round(p[1]), 0x7fb6d8, 0.9);
    }
    const f = (o.t * 2) % 1;
    r.blend(tip[0], tip[1] + 2 + Math.round(f * 10), 0x7fb6d8, 0.9);
  }
  return { mouth: [Math.round(P0[0]), Math.round(P0[1])], tagAt: [Math.round(C[0]), Math.round(C[1]) - rj - 2] };
}

function rd2(b: { w: number; d: number }, rot: number) {
  return rot % 2 ? b.w : b.d;
}

function drawGlassDisc(r: Raster, cx: number, by: number, a: number, h: number, id: number) {
  for (let X = Math.floor(cx - a); X <= Math.ceil(cx + a); X++) {
    const u = X + 0.5 - cx;
    if (Math.abs(u) >= a) continue;
    const dy = (a / 2) * Math.sqrt(1 - (u / a) ** 2);
    for (let Y = Math.ceil(by - h - dy - 0.5); Y <= Math.floor(by + dy - 0.5); Y++) r.blend(X, Y, GLASS.tint, 0.65, id);
  }
}

/** A probe dipped into a vessel: a rod from above the mouth down toward the floor. */
export function drawProbe(r: Raster, kind: string, mouth: Pt, floor: Pt, mouthA: number, id: number): Pt {
  const x = Math.round(mouth[0] - mouthA * 0.35) + (kind === 'phmeter' ? Math.round(mouthA * 0.6) : kind === 'condmeter' ? Math.round(mouthA * 0.3) : 0);
  const y0 = mouth[1] - 22;
  const y1 = floor[1] - 3;
  if (kind === 'thermometer') {
    r.line(x, y0, x, y1, rampAt(METAL, 3), 2, id);
    r.line(x, y0 - 6, x, y0, rampAt(PANEL, 2), 3, id);
  } else if (kind === 'condmeter') {
    // dark body with a cell of two metal plates at the end
    r.line(x, y0, x, y1 - 4, rampAt(PANEL, 1), 3, id);
    r.line(x - 1, y1 - 4, x - 1, y1, rampAt(METAL, 3), 1, id);
    r.line(x + 1, y1 - 4, x + 1, y1, rampAt(METAL, 3), 1, id);
    r.line(x - 1, y0 - 3, x + 1, y0 - 3, rampAt(PANEL, 3), 1, id);
  } else {
    r.line(x, y0, x, y1 - 3, rampAt(PANEL, 2), 3, id);
    ellipse(r, x + 0.5, y1 - 1, 2.6, 0xd8e8f0, id);
  }
  return [x, y0 - 8];
}

/** A rubber tube from one mouth to another (sagging), ending inside the second vessel. */
export function drawTube(r: Raster, a: Pt, b: Pt, bFloor: Pt | null) {
  const [x0, y0] = a;
  const [x3, y3] = b;
  const lift = 16;
  const p1: Pt = [x0, y0 - lift];
  const p2: Pt = [x3, y3 - lift];
  const sag = Math.max(10, Math.abs(x3 - x0) * 0.25);
  const pts: Pt[] = [];
  pts.push([x0, y0 + 2], p1);
  for (let i = 1; i < 16; i++) {
    const t = i / 16;
    const x = p1[0] + (p2[0] - p1[0]) * t;
    const y = p1[1] + (p2[1] - p1[1]) * t - Math.sin(Math.PI * t) * -sag * 0.4 - Math.sin(Math.PI * t) * 6;
    pts.push([x, y]);
  }
  pts.push(p2, [x3, y3 + 2]);
  for (let i = 0; i + 1 < pts.length; i++) r.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], rampAt(RUBBER, 2), 2);
  if (bFloor) r.line(x3, y3 + 2, x3, bFloor[1] - 2, GLASS.edge, 1);
}

export function tag(r: Raster, at: Pt, text: string, warn = false) {
  drawTag(r, at[0], at[1], text, warn ? TAG.warn : TAG.fg, TAG.bg);
}

export { ellipse };
