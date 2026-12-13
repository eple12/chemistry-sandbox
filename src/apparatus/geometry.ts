// Pixel geometry of apparatus: lathe rows for round glass, volume tables, footprints, slots.
import { FILTER_TIP_MM, KIND, variantOf, type LatheSpec, type Variant } from './registry';

/** Art px of ellipse half-width per mm of radius (2:1 iso circle). */
export const A_PER_MM = (16 * Math.SQRT2) / 25;
/** Art px of height per mm. */
export const Z_PER_MM = 16 / 25;
export const MM_PER_TILE = 25;

export interface LatheGeom {
  /** Rows of glass, bottom up; row i spans heights i..i+1 px above the glass bottom. */
  rows: number;
  outer: Float32Array;
  inner: Float32Array;
  floorRow: number;
  /** Lift of the glass bottom above the object's base, px. */
  lift: number;
  /** Cumulative inner volume at the top of each row, mL. */
  vol: Float64Array;
  brimML: number;
  /** Largest outer half-width, px. */
  aMax: number;
  spec: LatheSpec;
  scale: number;
  /** Rows (from the glass bottom) of graduation marks, and their labels. */
  marks: { row: number; major: boolean }[];
}

const interp = (prof: [number, number][], z: number): number => {
  if (z <= prof[0][0]) return prof[0][1];
  for (let i = 0; i + 1 < prof.length; i++) {
    const [z0, r0] = prof[i];
    const [z1, r1] = prof[i + 1];
    if (z >= z0 && z <= z1) return z1 === z0 ? r1 : r0 + ((r1 - r0) * (z - z0)) / (z1 - z0);
  }
  return -1;
};

const cache = new Map<string, LatheGeom>();

export function latheGeom(spec: LatheSpec, key: string, scale = 1): LatheGeom {
  const ck = key + '@' + scale;
  const hit = cache.get(ck);
  if (hit) return hit;
  const prof = spec.profile;
  const Hmm = prof[prof.length - 1][0];
  const zpm = Z_PER_MM * scale;
  const apm = A_PER_MM * scale;
  const rows = Math.max(1, Math.round(Hmm * zpm));
  const outer = new Float32Array(rows);
  const inner = new Float32Array(rows);
  const vol = new Float64Array(rows);
  let acc = 0;
  let aMax = 0;
  let floorRow = rows;
  for (let i = 0; i < rows; i++) {
    const z0 = i / zpm;
    const z1 = (i + 1) / zpm;
    const zc = (z0 + z1) / 2;
    const ro = interp(prof, zc);
    outer[i] = Math.max(0, ro) * apm;
    aMax = Math.max(aMax, outer[i]);
    const ri = zc > spec.floor ? Math.max(0, ro - spec.wall) : 0;
    inner[i] = ri * apm;
    if (ri > 0 && floorRow === rows) floorRow = i;
    // volume of this slice at full scale, mm³ -> mL
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const z = z0 + ((s + 0.5) / steps) * (z1 - z0);
      const r = z > spec.floor ? Math.max(0, interp(prof, z) - spec.wall) : 0;
      acc += (Math.PI * r * r * ((z1 - z0) / steps)) / 1000;
    }
    vol[i] = acc;
  }
  const marks: { row: number; major: boolean }[] = [];
  if (spec.marks) {
    for (let v = spec.marks, k = 1; v < acc * 0.97; v += spec.marks, k++) {
      const row = rowFor(vol, v);
      if (row >= 0) marks.push({ row, major: k % 2 === 0 || spec.marks >= 50 });
    }
  }
  if (spec.ring) {
    const row = rowFor(vol, spec.ring);
    if (row >= 0) marks.push({ row, major: true });
  }
  const g: LatheGeom = {
    rows,
    outer,
    inner,
    floorRow,
    lift: Math.round((spec.lift ?? 0) * zpm),
    vol,
    brimML: acc,
    aMax,
    spec,
    scale,
    marks,
  };
  cache.set(ck, g);
  return g;
}

function rowFor(vol: Float64Array, mL: number): number {
  for (let i = 0; i < vol.length; i++) if (vol[i] >= mL) return i;
  return -1;
}

/** Liquid surface height for a volume, in rows above the glass bottom (fractional). */
export function levelRow(g: LatheGeom, mL: number): number {
  if (mL <= 0) return g.floorRow;
  for (let i = g.floorRow; i < g.rows; i++) {
    if (g.vol[i] >= mL) {
      const prev = i > 0 ? g.vol[i - 1] : 0;
      return i + (mL - prev) / Math.max(1e-9, g.vol[i] - prev);
    }
  }
  return g.rows;
}

// ---- burette ----

export function buretteLathe(v: Variant): LatheSpec {
  const nominal = v.nominal ?? 50;
  const ri = nominal <= 25 ? 5 : 6.5;
  const len = (nominal * 1000) / (Math.PI * ri * ri) + 40;
  return {
    profile: [
      [0, 1],
      [14, 2.2],
      [22, 3],
      [30, ri + 1.3],
      [len, ri + 1.3],
      [len + 2, ri + 2.2],
    ],
    wall: 1.3,
    floor: 28,
    lift: BURETTE_TIP_MM,
    marks: nominal <= 25 ? 1 : 2,
  };
}

export const BURETTE_TIP_MM = 175;

// ---- footprints ----

export interface Footprint {
  /** Circle radius in tiles, or a box (w, d tiles) after rotation. */
  r?: number;
  w?: number;
  d?: number;
}

export function footprint(kind: string, variant: string, rot = 0): Footprint {
  const k = KIND[kind];
  const v = variantOf(kind, variant);
  if (k.role === 'probe') return { r: 0.3 };
  if (v.box) {
    const w = v.box.w / MM_PER_TILE;
    const d = v.box.d / MM_PER_TILE;
    return rot % 2 ? { w: d, d: w } : { w, d };
  }
  if (v.lathe) {
    let r = 0;
    for (const [, rr] of v.lathe.profile) r = Math.max(r, rr);
    if (v.lathe.foot) r = Math.max(r, v.lathe.foot.r);
    return { r: r / MM_PER_TILE };
  }
  return { r: 0.5 };
}

/** Axis-aligned bounds of a footprint centred at (x, y), tiles. */
export function bounds(f: Footprint, x: number, y: number) {
  const hw = f.r ?? (f.w ?? 1) / 2;
  const hd = f.r ?? (f.d ?? 1) / 2;
  return { x0: x - hw, x1: x + hw, y0: y - hd, y1: y + hd };
}

export function overlaps(a: Footprint, ax: number, ay: number, b: Footprint, bx: number, by: number): boolean {
  const eps = 0.02;
  if (a.r !== undefined && b.r !== undefined) return Math.hypot(ax - bx, ay - by) < a.r + b.r - eps;
  const A = bounds(a, ax, ay);
  const B = bounds(b, bx, by);
  if (a.r === undefined && b.r === undefined) return A.x0 < B.x1 - eps && B.x0 < A.x1 - eps && A.y0 < B.y1 - eps && B.y0 < A.y1 - eps;
  // circle vs box
  const [c, cx, cy, box] = a.r !== undefined ? [a, ax, ay, B] : [b, bx, by, A];
  const nx = Math.max(box.x0, Math.min(cx, box.x1));
  const ny = Math.max(box.y0, Math.min(cy, box.y1));
  return Math.hypot(cx - nx, cy - ny) < c.r! - eps;
}

// ---- slots: where something stands on a device ----

export interface Slot {
  /** Offset of the slot centre from the device centre, tiles (before rotation). */
  dx: number;
  dy: number;
  /** Height of the slot surface above the bench, mm. */
  z: number;
  /** Largest radius it takes, mm. */
  maxR: number;
  /** Only these kinds go in. */
  only?: string[];
  /** Sunk into the device: its front walls are drawn again over this much of what stands in it, mm. */
  sunk?: number;
}

/** Light path of a sample in a cuvette or tube, cm. */
export function pathCm(kind: string, variant: string): number {
  const v = variantOf(kind, variant);
  if (!v.lathe) return 1;
  let r = 0;
  for (const [, rr] of v.lathe.profile) r = Math.max(r, rr);
  return Math.max(0.1, ((r - v.lathe.wall) * 2) / 10);
}

export function slotOf(kind: string): Slot | null {
  switch (kind) {
    case 'mantle':
      return { dx: 0, dy: 0, z: 40, maxR: 70 };
    case 'bath':
      return { dx: 0, dy: 0, z: 60, maxR: 62, sunk: 50 };
    case 'icebath':
      return { dx: 0, dy: 0, z: 30, maxR: 62, sunk: 50 };
    case 'centrifuge':
      return { dx: 0, dy: -0.4, z: 60, maxR: 14, only: ['testtube'], sunk: 50 };
    case 'spectro':
      return { dx: 1.6, dy: -0.3, z: 60, maxR: 14, only: ['cuvette', 'testtube'], sunk: 30 };
    case 'turbidimeter':
      return { dx: 0, dy: -0.5, z: 40, maxR: 14, only: ['cuvette', 'testtube'], sunk: 30 };
  }
  switch (KIND[kind]?.role) {
    case 'condenser':
      return { dx: 0, dy: CONDENSER.outlet.dy, z: 12, maxR: 60 };
    case 'balance':
      return { dx: 0, dy: -0.3, z: 36, maxR: 70 };
    case 'hotplate':
      return { dx: 0, dy: -0.35, z: 55, maxR: 80 };
    case 'burette':
    case 'filter':
      return { dx: 0, dy: 1.0, z: 12, maxR: 60 };
    default:
      return null;
  }
}

export const rotateOffset = (dx: number, dy: number, rot: number) => {
  switch (rot % 4) {
    case 1:
      return { dx: -dy, dy: dx };
    case 2:
      return { dx: -dx, dy: -dy };
    case 3:
      return { dx: dy, dy: -dx };
    default:
      return { dx, dy };
  }
};

/** Outer radius of a lathe variant, mm. */
export function radiusMM(kind: string, variant: string): number {
  const v = variantOf(kind, variant);
  let r = 0;
  for (const [, rr] of v.lathe?.profile ?? []) r = Math.max(r, rr);
  if (v.lathe?.foot) r = Math.max(r, v.lathe.foot.r);
  return r;
}

/** Condenser geometry: inlet at the back top, outlet over the receiver at the front (tiles from centre, mm up). */
export const CONDENSER = {
  inlet: { dy: -3.6, z: 270 },
  outlet: { dy: 3.1, z: 165 },
  rod: { dy: -4.4 },
};

/** Height of the top of an object above its base, mm. */
/** How tall an object looks, mm: its height, and a draft shield on top (for framing pictures). */
export const drawnMM = (kind: string, variant: string) => heightMM(kind, variant) + (variantOf(kind, variant).shield ?? 0);

export function heightMM(kind: string, variant: string): number {
  const v = variantOf(kind, variant);
  const k = KIND[kind];
  if (k.role === 'condenser') return CONDENSER.inlet.z + 20;
  if (k.role === 'filter') return FILTER_TIP_MM + v.lathe!.profile[v.lathe!.profile.length - 1][0];
  if (k.role === 'burette') {
    const l = buretteLathe(v);
    return BURETTE_TIP_MM + l.profile[l.profile.length - 1][0];
  }
  if (v.box) return v.box.h;
  if (v.lathe) return v.lathe.profile[v.lathe.profile.length - 1][0] + (v.lathe.lift ?? 0) + (v.lathe.bulb?.h ?? 0);
  return 40;
}

/** The lathe a container uses (burettes have theirs built). */
export function latheOf(kind: string, variant: string): LatheSpec | null {
  const v = variantOf(kind, variant);
  if (KIND[kind]?.role === 'burette') return buretteLathe(v);
  return v.lathe ?? null;
}

export const brimML = (kind: string, variant: string) => {
  const cell = KIND[kind]?.cell;
  if (cell) return cell;
  const l = latheOf(kind, variant);
  return l ? latheGeom(l, kind + ':' + variant).brimML : 0;
};
