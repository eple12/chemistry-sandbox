// Board frame: paper, dot grid, shadows, apparatus back to front, outlines, rings, tubes, readouts.
import { word } from '../art/color';
import { ACCENT, BOARD_BG, GLASS, GRID_DOT, HOUSING, PANEL, SHADOW, UI, WARN } from '../art/palette';
import { drawBubble, drawNameTag, drawRowsBox, wrapText } from '../art/text';
import { describeText, opTarget } from '../model/describe';
import { contentLines } from '../model/contentLines';
import { labelOf } from '../model/labels';
import { Raster, hull, type Pt } from '../art/raster';
import { bounds, footprint, drawnMM, heightMM, rotateOffset, slotOf, type Footprint } from '../apparatus/geometry';
import { KIND } from '../apparatus/registry';
import type { State } from '../model/store';
import { liquidML } from '../chem/mixture';
import { balanceText, baseZ, buretteReading, probeReading, type World } from '../sim/world';
import { instrumentReading } from '../sim/instruments';
import { drawCylinder, drawObject, drawProbe, drawTube, tag, type DrawInput, type Drawn } from './draw';
import { HALF_H, HALF_W, project, shadowOffset } from './iso';
import { Z_PER_MM } from '../apparatus/geometry';

export const GHOST_ID = 1 << 30;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What the last frame drew, for hit tests. */
export const frame = {
  boxes: new Map<number, Box>(),
  order: new Map<number, number>(),
  mouths: new Map<number, Pt>(),
};

interface Item {
  d: DrawInput;
  f: Footprint;
  hmm: number;
  top: boolean;
  kids: Item[];
}

export function boxOf(f: Footprint, x: number, y: number, z0: number, z1: number): Box {
  const b = bounds(f, x, y);
  const pts = [
    project(b.x0, b.y0, z0),
    project(b.x1, b.y0, z0),
    project(b.x1, b.y1, z0),
    project(b.x0, b.y1, z0),
    project(b.x0, b.y0, z1),
    project(b.x1, b.y0, z1),
    project(b.x1, b.y1, z1),
    project(b.x0, b.y1, z1),
  ];
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

function shadow(r: Raster, it: Item) {
  const { f } = it;
  const { x, y } = it.d;
  const s = shadowOffset(it.hmm * Z_PER_MM * 0.6);
  const pts: Pt[] = [];
  if (f.r !== undefined) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const cx = x + Math.cos(a) * f.r;
      const cy = y + Math.sin(a) * f.r;
      pts.push(project(cx, cy), project(cx + s.dx, cy + s.dy));
    }
  } else {
    const b = bounds(f, x, y);
    for (const [cx, cy] of [
      [b.x0, b.y0],
      [b.x1, b.y0],
      [b.x1, b.y1],
      [b.x0, b.y1],
    ])
      pts.push(project(cx, cy), project(cx + s.dx, cy + s.dy));
  }
  r.poly(hull(pts), SHADOW);
}

/** Back-to-front: a is behind b when its bounds end before b's begin along x or y. */
function sortItems(list: Item[]): Item[] {
  const n = list.length;
  const B = list.map((it) => bounds(it.f, it.d.x, it.d.y));
  const eps = 0.01;
  const behind = (i: number, j: number) => B[i].x1 <= B[j].x0 + eps || B[i].y1 <= B[j].y0 + eps;
  const indeg = new Array(n).fill(0);
  const out: number[][] = list.map(() => []);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (behind(i, j) && !behind(j, i)) {
        out[i].push(j);
        indeg[j]++;
      }
    }
  const key = (i: number) => list[i].d.x + list[i].d.y;
  const ready = list.map((_, i) => i).filter((i) => indeg[i] === 0);
  const res: Item[] = [];
  const done = new Array(n).fill(false);
  while (res.length < n) {
    if (!ready.length) {
      const rest = list.map((_, i) => i).filter((i) => !done[i]);
      rest.sort((i, j) => key(i) - key(j));
      ready.push(rest[0]);
    }
    ready.sort((i, j) => key(j) - key(i));
    const i = ready.pop()!;
    if (done[i]) continue;
    done[i] = true;
    res.push(list[i]);
    for (const j of out[i]) if (--indeg[j] === 0) ready.push(j);
  }
  return res;
}

function drawDots(r: Raster) {
  const y0 = Math.floor(r.oy / HALF_H) * HALF_H;
  for (let sy = y0; sy < r.oy + r.h; sy += HALF_H) {
    const k = sy / HALF_H;
    const off = (((k % 2) + 2) % 2) * HALF_W;
    let sx = Math.floor((r.ox - off) / (2 * HALF_W)) * 2 * HALF_W + off;
    for (; sx <= r.ox + r.w; sx += 2 * HALF_W) {
      r.set(sx - 1, sy, GRID_DOT);
      r.set(sx, sy, GRID_DOT);
    }
  }
}

/** Pixels of an object that border something behind it (or the paper) take its ink. */
function outlinePass(r: Raster, order: Map<number, number>, inkOf: Map<number, number>) {
  const { w, h, id, data } = r;
  const ord = (v: number) => (v === 0 ? -1 : order.get(v) ?? -1);
  const marks: [number, number][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const k = id[i];
      if (!k) continue;
      const ok = ord(k);
      if (
        (x > 0 && ord(id[i - 1]) < ok) ||
        (x < w - 1 && ord(id[i + 1]) < ok) ||
        (y > 0 && ord(id[i - w]) < ok) ||
        (y < h - 1 && ord(id[i + w]) < ok)
      )
        marks.push([i, inkOf.get(k) ?? 0xff000000]);
    }
  for (const [i, c] of marks) data[i] = c;
}

/** A 1 px ring just outside the objects in `ids`, only where nothing nearer covers it. */
function ringPass(r: Raster, ids: Set<number>, order: Map<number, number>, color: number) {
  if (!ids.size) return;
  const { w, h, id, data } = r;
  const ord = (v: number) => (v === 0 ? -1 : order.get(v) ?? -1);
  const marks: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const k = id[i];
      if (ids.has(k)) continue;
      const ok = ord(k);
      const n = [x > 0 ? id[i - 1] : 0, x < w - 1 ? id[i + 1] : 0, y > 0 ? id[i - w] : 0, y < h - 1 ? id[i + w] : 0];
      for (const q of n)
        if (ids.has(q) && ord(q) > ok) {
          marks.push(i);
          break;
        }
    }
  for (const i of marks) data[i] = color;
}

const inkFor = (kind: string) => {
  const role = KIND[kind]?.role;
  if (KIND[kind]?.insulated) return word(HOUSING[1]);
  if (role === 'balance' || role === 'hotplate' || role === 'centrifuge' || role === 'instrument') return word(HOUSING[1]);
  if (role === 'burette' || role === 'syringe' || role === 'probe' || role === 'filter') return word(PANEL[0]);
  return word(GLASS.edge);
};

/** Ids moved by a drag: the selection and what rests on it. */
export function draggedIds(w: World, sel: readonly number[]): Set<number> {
  const out = new Set<number>();
  const add = (id: number) => {
    if (out.has(id)) return;
    out.add(id);
    for (const o of Object.values(w.objs)) if (o.on === id) add(o.id);
  };
  for (const id of sel) if (w.objs[id]) add(id);
  return out;
}

export function renderBoard(r: Raster, s: State, w: World) {
  r.ox = s.cam.x;
  r.oy = s.cam.y;
  r.clear(BOARD_BG);
  drawDots(r);

  const drag = s.drag;
  const moved = drag ? draggedIds(w, s.selection) : new Set<number>();
  const t = s.playhead;

  // build items
  const items = new Map<number, Item>();
  for (const o of Object.values(w.objs)) {
    const off = moved.has(o.id) && drag ? { dx: drag.dx, dy: drag.dy } : { dx: 0, dy: 0 };
    const linkedOut = Object.values(w.links).some((l) => l.a === o.id || l.b === o.id);
    const d: DrawInput = {
      id: o.id,
      kind: o.kind,
      variant: o.variant,
      x: o.x + off.dx,
      y: o.y + off.dy,
      zmm: baseZ(w, o),
      rot: o.rot,
      mix: o.mix,
      set: o.set,
      plateT: o.plateT,
      gasML: o.gasML,
      linkedOut: linkedOut && KIND[o.kind].role === 'container',
      t,
      flow: o.flow,
      stir: (() => {
        const p = o.on !== null ? w.objs[o.on] : null;
        return !!p && p.kind === 'hotplate' && (p.set.stir ?? 0) > 0;
      })(),
    };
    items.set(o.id, { d, f: footprint(o.kind, o.variant, o.rot), hmm: heightMM(o.kind, o.variant), top: o.on === null, kids: [] });
  }
  for (const o of Object.values(w.objs)) if (o.on !== null && items.has(o.on)) items.get(o.on)!.kids.push(items.get(o.id)!);

  // ghost from the library
  let ghost: Item | null = null;
  const sp = s.spawn;
  if (sp?.at && sp.item.type === 'apparatus') {
    const { kind, variant } = sp.item;
    let x = sp.at.x;
    let y = sp.at.y;
    let zmm = 0;
    const host = sp.target?.mode === 'stack' ? w.objs[sp.target.id] : null;
    if (host) {
      const sl = slotOf(host.kind)!;
      const so = rotateOffset(sl.dx, sl.dy, host.rot);
      x = host.x + so.dx;
      y = host.y + so.dy;
      zmm = baseZ(w, host) + sl.z;
    }
    const isProbe = KIND[kind].role === 'probe';
    if (!isProbe) {
      ghost = {
        d: { id: GHOST_ID, kind, variant, x, y, zmm, rot: 0, mix: null, set: {}, plateT: 298, gasML: 0, linkedOut: false, t },
        f: footprint(kind, variant, 0),
        hmm: heightMM(kind, variant),
        top: !host,
        kids: [],
      };
      if (host) items.get(host.id)?.kids.push(ghost);
    }
  }

  const tops = [...items.values()].filter((it) => it.top);
  if (ghost && ghost.top) tops.push(ghost);
  for (const it of tops) shadow(r, it);

  const order = new Map<number, number>();
  const inkOf = new Map<number, number>();
  const drawn = new Map<number, Drawn>();
  /** Where each object stands, on screen: name tags hang there. */
  const bases = new Map<number, Pt>();
  frame.boxes.clear();
  frame.mouths.clear();
  let n = 0;
  const probes: Item[] = [];
  const visit = (it: Item) => {
    if (KIND[it.d.kind].role === 'probe') {
      if (w.objs[it.d.id]?.on !== null) {
        probes.push(it);
        return;
      }
      // standing on the bench in a small foot
      order.set(it.d.id, n++);
      inkOf.set(it.d.id, inkFor(it.d.kind));
      const [sx, sy] = project(it.d.x, it.d.y, 0);
      drawCylinder(r, sx, sy, 5, 3, PANEL, it.d.id);
      const at = drawProbe(r, it.d.kind, [sx, sy - 34], [sx, sy - 1], 0, it.d.id);
      frame.boxes.set(it.d.id, { x0: sx - 6, y0: at[1], x1: sx + 6, y1: sy + 3 });
      bases.set(it.d.id, [sx, sy]);
      return;
    }
    order.set(it.d.id, n++);
    inkOf.set(it.d.id, inkFor(it.d.kind));
    const dr = drawObject(r, it.d);
    drawn.set(it.d.id, dr);
    if (dr.mouth) frame.mouths.set(it.d.id, dr.mouth);
    frame.boxes.set(it.d.id, boxOf(it.f, it.d.x, it.d.y, it.d.zmm * Z_PER_MM, (it.d.zmm + it.hmm) * Z_PER_MM));
    bases.set(it.d.id, project(it.d.x, it.d.y, it.d.zmm * Z_PER_MM));
    // things standing on it come right after, back to front
    for (const k of sortItems(it.kids)) visit(k);
    dr.over?.(it.kids.map((k) => k.d));
    // probes in this vessel go in front of it
    for (const p of probes.splice(0)) drawProbeItem(p);
  };
  const probeTag: { at: Pt; text: string; host: number }[] = [];
  const drawProbeItem = (p: Item) => {
    const host = w.objs[p.d.id]?.on;
    const hd = host !== undefined && host !== null ? drawn.get(host) : undefined;
    if (!hd?.mouth || !hd.floor) return;
    order.set(p.d.id, n++);
    inkOf.set(p.d.id, inkFor(p.d.kind));
    const at = drawProbe(r, p.d.kind, hd.mouth, hd.floor, hd.mouthA ?? 4, p.d.id);
    frame.boxes.set(p.d.id, { x0: at[0] - 3, y0: at[1], x1: at[0] + 3, y1: hd.floor[1] });
    probeTag.push({ at, text: probeReading(w, w.objs[p.d.id]), host: host! });
  };
  for (const it of sortItems(tops)) visit(it);
  frame.order = order;
  outlinePass(r, order, inkOf);

  // tubes
  for (const l of Object.values(w.links)) {
    const a = drawn.get(l.a);
    const b = drawn.get(l.b);
    if (a?.mouth && b?.mouth) drawTube(r, a.mouth, b.mouth, KIND[w.objs[l.b].kind].role === 'syringe' ? null : b.floor ?? null);
  }

  // rings
  const sel = new Set(s.selection);
  const bad = !!drag && !drag.valid;
  if (s.hover && !sel.has(s.hover)) ringPass(r, new Set([s.hover]), order, word(ACCENT[4]));
  if (s.linkFrom) ringPass(r, new Set([s.linkFrom]), order, word(ACCENT[1]));
  ringPass(r, sel, order, word(bad ? WARN[1] : ACCENT[2]));
  const target = drag?.target ?? sp?.target;
  if (target) ringPass(r, new Set([target.id]), order, word(ACCENT[1]));
  if (ghost) ringPass(r, new Set([GHOST_ID]), order, word(sp!.valid ? ACCENT[2] : WARN[1]));

  // readouts
  for (const o of Object.values(w.objs)) {
    const dr = drawn.get(o.id);
    if (!dr?.tagAt) continue;
    const role = KIND[o.kind].role;
    const ins = role === 'instrument' ? instrumentReading(w, o) : null;
    if (ins) tag(r, dr.tagAt, ins.text);
    else if (role === 'balance') tag(r, dr.tagAt, balanceText(w, o));
    else if (role === 'centrifuge' && (o.set.spin ?? 0) > 0) tag(r, dr.tagAt, `${o.set.spin} rpm`, true);
    else if (o.kind === 'bath' && ((o.set.heat ?? 0) > 0 || Math.abs(o.plateT - 293.15) > 2)) tag(r, dr.tagAt, (o.plateT - 273.15).toFixed(1) + ' °C', (o.set.heat ?? 0) > 0);
    else if (role === 'hotplate' && o.kind !== 'bath' && o.kind !== 'icebath' && ((o.set.heat ?? 0) > 0 || o.plateT > 310)) tag(r, dr.tagAt, Math.round(o.plateT - 273.15) + ' °C', (o.set.heat ?? 0) > 0);
    else if (role === 'syringe') tag(r, dr.tagAt, o.gasML.toFixed(1) + ' mL');
    else if (role === 'burette') tag(r, dr.tagAt, buretteReading(o).toFixed(2) + ' mL');
    else if (role === 'condenser' && o.flow > 0) tag(r, dr.tagAt, (o.flow * 60).toFixed(1) + ' mL/min');
    else if (o.kind === 'cylinder' && o.mix && liquidML(o.mix) > 0.2) tag(r, dr.tagAt, liquidML(o.mix).toFixed(1) + ' mL');
  }
  // names the user chose to show, under each object
  for (const id of s.exp.nameTags ?? []) {
    const b = frame.boxes.get(id);
    const at = bases.get(id);
    if (!b || !at || !w.objs[id]) continue;
    // just in front of where it stands; a long thing gets it over its front face, not far off its corner
    drawNameTag(r, at[0], Math.min(b.y1, at[1] + 10) + 3, labelOf(s.exp, id), UI.text, UI.panelHi, UI.line);
  }

  // what a vessel holds, listed to its right, for the vessels the user chose
  for (const id of s.exp.contentTags ?? []) {
    const b = frame.boxes.get(id);
    const o = w.objs[id];
    if (!b || !o?.mix) continue;
    drawRowsBox(r, b.x1 + 7, b.y0 + 2, contentLines(o.mix, o.head), UI.text, UI.text, UI.panelHi, UI.line);
  }

  // played through: each step speaks from the object it acts on, for a few seconds of watching
  if (s.whole) {
    const scene = s.exp.scenes[s.scene];
    const shown = Math.max(3, 3 * s.speed);
    const latest = new Map<number, string>();
    for (const op of scene?.ops ?? []) {
      if (op.t > s.playhead + 1e-6 || s.playhead - op.t > shown) continue;
      const id = opTarget(op);
      if (id !== null && w.objs[id]) latest.set(id, describeText(op, s.exp));
    }
    for (const [id, text] of latest) {
      const b = frame.boxes.get(id);
      if (!b) continue;
      drawBubble(r, (b.x0 + b.x1) / 2, b.y0 - 2, wrapText(text, 110), UI.text, UI.panelHi, UI.accent);
    }
  }

  // several probes in one vessel: stack their tags instead of overlapping them
  const perHost = new Map<number, number>();
  for (const p of probeTag) {
    const k = perHost.get(p.host) ?? 0;
    perHost.set(p.host, k + 1);
    tag(r, [p.at[0], p.at[1] - k * 11], p.text);
  }

  if (s.marquee) {
    const m = s.marquee;
    r.rectLine(Math.min(m.x0, m.x1), Math.min(m.y0, m.y1), Math.max(m.x0, m.x1), Math.max(m.y0, m.y1), ACCENT[2]);
  }
}

/** A small standalone frame of one apparatus, for the library list. */
/** Opaque pixels' bounds in a raster, or null when it is empty. */
function inkBounds(r: Raster): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++)
      if (r.data[y * r.w + x] >>> 24) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

/** One drawing of the object, on a canvas `room` times the picture's size so nothing is cut. */
function thumbPass(kind: string, variant: string, size: number, s: number, room: number, cut = 0): Raster {
  const big = size * room;
  const r = new Raster(big, big);
  r.data.fill(0);
  r.ox = -big / 2;
  r.oy = -big / 2;
  if (KIND[kind].role === 'probe') {
    // a probe is drawn at one size; a shorter stem makes it fit
    drawProbe(r, kind, [0, -size / 2 + 26 + cut], [0, size / 2 - 2], 8, 1);
    outlinePass(r, new Map([[1, 0]]), new Map([[1, inkFor(kind)]]));
    return r;
  }
  const f = footprint(kind, variant, 0);
  const b = boxOf({ r: f.r !== undefined ? f.r * s : undefined, w: f.w !== undefined ? f.w * s : undefined, d: f.d !== undefined ? f.d * s : undefined }, 0, 0, 0, drawnMM(kind, variant) * Z_PER_MM * s);
  r.ox = Math.round((b.x0 + b.x1) / 2 - big / 2);
  r.oy = Math.round((b.y0 + b.y1) / 2 - big / 2);
  // transparent background: blend glass onto a clear pixel looks like the tint itself
  drawObject(r, { id: 1, kind, variant, x: 0, y: 0, zmm: 0, rot: 0, mix: null, set: {}, plateT: 298, gasML: 0, linkedOut: false, t: 0, scale: s });
  outlinePass(r, new Map([[1, 0]]), new Map([[1, inkFor(kind)]]));
  return r;
}

/** The apparatus list's picture: the whole object, centred, as large as fits. */
export function renderThumb(kind: string, variant: string, size: number): Raster {
  const f = footprint(kind, variant, 0);
  const b0 = boxOf(f, 0, 0, 0, drawnMM(kind, variant) * Z_PER_MM);
  let s = Math.min(1, (size - 4) / Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0));
  let big = thumbPass(kind, variant, size, s, 3);
  let ink = inkBounds(big);
  // stands, rods and caps can reach past the box: draw smaller until all of it fits
  let cut = 0;
  for (let i = 0; i < 3 && ink; i++) {
    const span = Math.max(ink.x1 - ink.x0 + 1, ink.y1 - ink.y0 + 1);
    if (span <= size - 2) break;
    if (KIND[kind].role === 'probe') {
      cut += span - (size - 2);
      big = thumbPass(kind, variant, size, s, 3, cut);
    }
    else {
      s *= (size - 3) / span;
      big = thumbPass(kind, variant, size, s, 3);
    }
    ink = inkBounds(big);
  }
  const out = new Raster(size, size);
  out.data.fill(0);
  if (!ink) return out;
  // centred on what was drawn
  const sx = Math.round((ink.x0 + ink.x1 + 1) / 2 - size / 2);
  const sy = Math.round((ink.y0 + ink.y1 + 1) / 2 - size / 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const X = x + sx;
      const Y = y + sy;
      if (X >= 0 && Y >= 0 && X < big.w && Y < big.h) out.data[y * size + x] = big.data[Y * big.w + X];
    }
  return out;
}
