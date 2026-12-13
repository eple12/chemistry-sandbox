// Editing the bench: every change becomes ops at the playhead.
import { did } from './tour';
import { brimML, footprint, rotateOffset, slotOf } from '../apparatus/geometry';
import { isContainer, KIND, variantOf } from '../apparatus/registry';
import { liquidML } from '../chem/mixture';
import { DROP_ML, REAGENT } from '../chem/reagents';
import { accepts, benchFree, type OpBody, type Rot, type World } from '../sim/world';
import { store, type Target } from './store';

const roleOf = (kind: string) => KIND[kind]?.role;
/** Vessels, pipettes, burettes, filter funnels and instrument sample cells. */
export const holdsLiquid = (kind: string) => isContainer(kind);

/** Top-level members of the selection (not resting on another selected object). */
function roots(w: World, sel: readonly number[]): number[] {
  const s = new Set(sel);
  return sel.filter((id) => {
    const o = w.objs[id];
    if (!o) return false;
    let p = o.on;
    while (p !== null) {
      if (s.has(p)) return false;
      p = w.objs[p]?.on ?? null;
    }
    return true;
  });
}

/** What dropping `kind` on object `hit` would do. `upper` = pointer is on the upper half of it. */
export function targetFor(w: World, kind: string, variant: string, hit: number, upper: boolean, ignore: Set<number>, moving?: number): Target | null {
  const t = w.objs[hit];
  if (!t || ignore.has(hit)) return null;
  const role = roleOf(kind);
  const trole = roleOf(t.kind);
  if (role === 'probe') return accepts(w, t, kind, variant, ignore) ? { id: hit, mode: 'insert' } : null;
  if (role === 'pipette' && holdsLiquid(t.kind) && trole !== 'pipette') {
    const pip = moving !== undefined ? w.objs[moving] : null;
    const full = pip?.mix ? liquidML(pip.mix) > 0.01 : false;
    return { id: hit, mode: full ? 'dispense' : 'draw' };
  }
  if (role === 'container') {
    if (trole === 'burette' || trole === 'filter') {
      if (upper && moving !== undefined) return { id: hit, mode: 'pour' };
      return accepts(w, t, kind, variant, ignore) ? { id: hit, mode: 'stack' } : null;
    }
    if (trole === 'balance' || trole === 'hotplate' || trole === 'condenser' || trole === 'centrifuge' || (trole === 'instrument' && slotOf(t.kind)))
      return accepts(w, t, kind, variant, ignore) ? { id: hit, mode: 'stack' } : null;
    if (moving !== undefined && holdsLiquid(t.kind)) return { id: hit, mode: 'pour' };
  }
  return null;
}

export function reagentTarget(w: World, hit: number): Target | null {
  const t = w.objs[hit];
  return t?.mix && holdsLiquid(t.kind) ? { id: hit, mode: 'add' } : null;
}

/** Can the selection move by (dx, dy) tiles onto the bench? */
export function canMove(w: World, sel: readonly number[], dx: number, dy: number): boolean {
  const rs = roots(w, sel);
  if (!rs.length) return false;
  const ignore = new Set<number>();
  const add = (id: number) => {
    ignore.add(id);
    for (const o of Object.values(w.objs)) if (o.on === id) add(o.id);
  };
  rs.forEach(add);
  for (const id of rs) {
    const o = w.objs[id];
    if (o.on !== null && roleOf(o.kind) === 'probe') continue;
    if (!benchFree(w, o.kind, o.variant, o.rot, o.x + dx, o.y + dy, ignore)) return false;
  }
  return true;
}

export function moveSelection(w: World, dx: number, dy: number) {
  const { selection } = store.get();
  if (!canMove(w, selection, dx, dy)) return;
  // a probe stays in its vessel; nudge the vessel to move it
  const ids = roots(w, selection).filter((id) => !(w.objs[id].on !== null && roleOf(w.objs[id].kind) === 'probe'));
  if (!ids.length) return;
  const ops: OpBody[] = ids.map((id) => {
    const o = w.objs[id];
    return { type: 'move', obj: id, x: o.x + dx, y: o.y + dy, on: null };
  });
  store.record(ops);
}

export function dropOn(w: World, id: number, target: Target) {
  const o = w.objs[id];
  const host = w.objs[target.id];
  if (!o || !host) return;
  if (target.mode === 'stack') {
    const sl = slotOf(host.kind)!;
    const so = rotateOffset(sl.dx, sl.dy, host.rot);
    store.record([{ type: 'move', obj: id, x: host.x + so.dx, y: host.y + so.dy, on: host.id }]);
  } else if (target.mode === 'insert') {
    store.record([{ type: 'move', obj: id, x: host.x, y: host.y, on: host.id }]);
  }
}

export function place(w: World, kind: string, variant: string, x: number, y: number, target: Target | null) {
  const id = store.reserve();
  let on: number | null = null;
  if (target) {
    const host = w.objs[target.id];
    if (target.mode === 'stack') {
      const sl = slotOf(host.kind)!;
      const so = rotateOffset(sl.dx, sl.dy, host.rot);
      x = host.x + so.dx;
      y = host.y + so.dy;
    } else {
      x = host.x;
      y = host.y;
    }
    on = host.id;
  }
  store.record([{ type: 'place', obj: id, kind, variant, x, y, rot: 0, on }], { selection: [id] });
}

export function rotateSelection(w: World, dir: 1 | -1) {
  const ops: OpBody[] = [];
  for (const id of roots(w, store.get().selection)) {
    const o = w.objs[id];
    if (!variantOf(o.kind, o.variant).box) continue;
    const rot = (((o.rot + dir) % 4) + 4) % 4 as Rot;
    // keep it only if it still fits
    const ignore = new Set([id]);
    for (const c of Object.values(w.objs)) if (c.on === id) ignore.add(c.id);
    if (!benchFree(w, o.kind, o.variant, rot, o.x, o.y, ignore)) continue;
    ops.push({ type: 'rotate', obj: id, rot });
  }
  if (!ops.length) return;
  did('rotate');
  store.record(ops);
}

export function deleteSelection(w: World) {
  const ids = store.get().selection.filter((id) => w.objs[id]);
  if (!ids.length) return;
  did('remove');
  store.record(
    ids.map((id) => ({ type: 'remove', obj: id })),
    { selection: [] },
  );
}

export function duplicateSelection(w: World) {
  const rs = roots(w, store.get().selection).filter((id) => w.objs[id].on === null);
  if (!rs.length) return;
  did('duplicate');
  const ops: OpBody[] = [];
  const made: number[] = [];
  const taken: { kind: string; variant: string; rot: number; x: number; y: number }[] = [];
  for (const id of rs) {
    const o = w.objs[id];
    const f = footprint(o.kind, o.variant, o.rot);
    const step = Math.ceil(((f.r ?? 0) * 2 || f.w || 1) * 2) / 2;
    for (let k = 1; k < 40; k++) {
      const x = o.x + step * k;
      if (!benchFree(w, o.kind, o.variant, o.rot, x, o.y, new Set())) continue;
      if (taken.some((t) => Math.abs(t.x - x) < step && Math.abs(t.y - o.y) < step)) continue;
      const nid = store.reserve();
      ops.push({ type: 'place', obj: nid, kind: o.kind, variant: o.variant, x, y: o.y, rot: o.rot, on: null });
      taken.push({ kind: o.kind, variant: o.variant, rot: o.rot, x, y: o.y });
      made.push(nid);
      break;
    }
  }
  if (ops.length) store.record(ops, { selection: made });
}

export const setValue = (obj: number, key: string, value: number) => store.record([{ type: 'set', obj, key, value }]);

// ---- popovers ----

/** The amount a popover starts with, and its largest value. */
export function popoverFor(w: World, mode: 'add' | 'pour' | 'draw' | 'dispense', to: number, from?: number, reagent?: string) {
  const dst = w.objs[to];
  const free = dst?.mix ? Math.max(0, brimML(dst.kind, dst.variant) - liquidML(dst.mix)) : 0;
  if (mode === 'add') {
    const r = REAGENT[reagent!];
    // gas goes through the liquid, so the room left does not limit it
    if (r.gas) return { amount: r.amount, max: 2000 };
    const max = r.unit === 'g' ? 500 : r.unit === 'drops' ? 200 : Math.floor(free * 10) / 10;
    return { amount: r.unit === 'mL' ? Math.min(r.amount, max) : r.amount, max };
  }
  const src = from !== undefined ? w.objs[from] : null;
  const have = src?.mix ? liquidML(src.mix) : 0;
  if (mode === 'draw') {
    const cap = variantOf(src!.kind, src!.variant).nominal ?? brimML(src!.kind, src!.variant);
    const can = Math.min(cap, liquidML(dst.mix!));
    return { amount: round1(can), max: round1(can) };
  }
  // pour, dispense: from src into dst
  const max = round1(Math.min(have, free));
  return { amount: max, max };
}

const round1 = (v: number) => Math.floor(v * 10) / 10;

export function confirmPopover(amount: number) {
  const p = store.get().popover;
  if (!p || !(amount > 0)) {
    store.set({ popover: null });
    return;
  }
  const ops: OpBody[] = [];
  if (p.mode === 'add') {
    const r = REAGENT[p.reagent!];
    const amt = r.unit === 'drops' ? Math.round(amount) : amount;
    ops.push({ type: 'add', obj: p.to, reagent: r.id, amount: amt });
  } else if (p.mode === 'draw') {
    ops.push({ type: 'transfer', from: p.to, to: p.from!, mL: amount });
  } else {
    // pouring out (nearly) everything takes all of it, loose solids too
    const src = store.world().objs[p.from!];
    const have = src?.mix ? liquidML(src.mix) : 0;
    ops.push({ type: 'transfer', from: p.from!, to: p.to, mL: amount >= have - 0.1 ? -1 : amount });
  }
  store.record(ops, { popover: null });
}

export const dropsToML = (n: number) => n * DROP_ML;
