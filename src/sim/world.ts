// The simulated bench: objects, their contents and settings, gas tubes; ops that edit it; one time step.
import {
  brimML,
  footprint,
  latheGeom,
  latheOf,
  levelRow,
  overlaps,
  radiusMM,
  rotateOffset,
  slotOf,
  Z_PER_MM,
} from '../apparatus/geometry';
import { isContainer, KIND, variantOf } from '../apparatus/registry';
import { GASES, MOLAR_GAS_ML } from '../chem/data';
import { cloneMixture, emptyMixture, liquidML, massG, solidML, speciate, T0, type Mixture } from '../chem/mixture';
import type { CustomReaction } from '../chem/custom';
import { equilibrate, filterLiquid, mixInto, pVap as pVapWater, settle, stepMixture, takeLiquid, vaporPressure } from '../chem/process';
import { REAGENT } from '../chem/reagents';
import { instrumentReading } from './instruments';

export type Rot = 0 | 1 | 2 | 3;
export const T_ROOM = T0;
export const DT = 0.25;

export interface Obj {
  id: number;
  kind: string;
  variant: string;
  /** Centre on the bench, tiles. For a stacked object, its parent's slot (kept in step). */
  x: number;
  y: number;
  rot: Rot;
  /** The device it stands on, or the container a probe is in. */
  on: number | null;
  /** Settings: heat (°C, 0 off), stir (0/1), valve (mL/s), tare (g). */
  set: Record<string, number>;
  mix: Mixture | null;
  /** Hot plate surface temperature, K. */
  plateT: number;
  /** Gas syringe: collected volume, mL. */
  gasML: number;
  /** Gas syringe: what it holds, mL by gas (adds up to gasML). */
  gasBy?: Record<string, number>;
  /** Condenser: distillate coming out, mL/s. */
  flow: number;
  /** Stoppered vessel: gas held in it over the contents, mol by gas. */
  head?: Record<string, number>;
  /** When the stopper was blown out by the pressure, s. */
  popped?: number;
  /** With a tube out: air over the contents, mol. Warmed, or pushed by vapour, it goes down the tube. */
  air?: number;
}

export interface Link {
  id: number;
  /** Gas goes from a to b. */
  a: number;
  b: number;
}

export interface World {
  t: number;
  objs: Record<number, Obj>;
  links: Record<number, Link>;
  /** Gas waiting to enter a vessel through a tube, by vessel. */
  gasIn: Record<number, Record<string, number>>;
  /** Ops that could not apply (their target was gone), by op id. */
  failed: number[];
}

export const emptyWorld = (): World => ({ t: 0, objs: {}, links: {}, gasIn: {}, failed: [] });

export function cloneWorld(w: World): World {
  const objs: Record<number, Obj> = {};
  for (const [k, o] of Object.entries(w.objs))
    objs[+k] = {
      ...o,
      set: { ...o.set },
      mix: o.mix ? cloneMixture(o.mix) : null,
      ...(o.gasBy ? { gasBy: { ...o.gasBy } } : {}),
      ...(o.head ? { head: { ...o.head } } : {}),
    };
  const gasIn: Record<number, Record<string, number>> = {};
  for (const [k, g] of Object.entries(w.gasIn)) gasIn[+k] = { ...g };
  return { t: w.t, objs, links: { ...w.links }, gasIn, failed: [...w.failed] };
}

// ---- ops ----

export type OpBody =
  | { type: 'place'; obj: number; kind: string; variant: string; x: number; y: number; rot: Rot; on: number | null }
  | { type: 'move'; obj: number; x: number; y: number; on: number | null }
  | { type: 'rotate'; obj: number; rot: Rot }
  | { type: 'remove'; obj: number }
  | { type: 'set'; obj: number; key: string; value: number }
  | { type: 'tare'; obj: number }
  | { type: 'add'; obj: number; reagent: string; amount: number }
  | { type: 'transfer'; from: number; to: number; mL: number }
  | { type: 'empty'; obj: number }
  | { type: 'link'; link: number; a: number; b: number }
  | { type: 'unlink'; link: number };

export type Op = OpBody & { id: number; t: number };

export const vesselC = (o: Obj) => (variantOf(o.kind, o.variant).glass ?? 0) * 0.84;

/** Objects resting on o (stacked containers and inserted probes), recursively. */
export function children(w: World, id: number): Obj[] {
  const out: Obj[] = [];
  for (const o of Object.values(w.objs))
    if (o.on === id) {
      out.push(o);
      out.push(...children(w, o.id));
    }
  return out;
}

/** Height of an object's base above the bench, mm. */
export function baseZ(w: World, o: Obj): number {
  if (o.on === null) return 0;
  const p = w.objs[o.on];
  if (!p) return 0;
  const s = slotOf(p.kind);
  return s ? baseZ(w, p) + s.z : baseZ(w, p);
}

/** Put stacked objects where their parent's slot is. */
export function placeChildren(w: World, id: number) {
  const p = w.objs[id];
  if (!p) return;
  const s = slotOf(p.kind);
  for (const c of Object.values(w.objs)) {
    if (c.on !== id) continue;
    if (s) {
      const r = rotateOffset(s.dx, s.dy, p.rot);
      c.x = p.x + r.dx;
      c.y = p.y + r.dy;
    } else {
      c.x = p.x;
      c.y = p.y;
    }
    placeChildren(w, c.id);
  }
}

/** Free bench space for an object at (x, y), ignoring the given ids. */
export function benchFree(w: World, kind: string, variant: string, rot: number, x: number, y: number, ignore: Set<number>): boolean {
  if (KIND[kind]?.role === 'probe') return true;
  const f = footprint(kind, variant, rot);
  for (const o of Object.values(w.objs)) {
    if (o.on !== null || ignore.has(o.id) || KIND[o.kind].role === 'probe') continue;
    if (overlaps(f, x, y, footprint(o.kind, o.variant, o.rot), o.x, o.y)) return false;
  }
  return true;
}

/** Can `kind` stand in the slot of `target` (or go into it, for probes)? */
export function accepts(w: World, target: Obj, kind: string, variant: string, ignore: Set<number> = new Set()): boolean {
  const role = KIND[kind]?.role;
  const trole = KIND[target.kind]?.role;
  if (role === 'probe') {
    if (trole !== 'container' || !target.mix) return false;
    return !Object.values(w.objs).some((o) => o.on === target.id && o.kind === kind && !ignore.has(o.id));
  }
  const s = slotOf(target.kind);
  if (!s || target.on !== null || role !== 'container') return false;
  if (s.only && !s.only.includes(kind)) return false;
  if (radiusMM(kind, variant) > s.maxR) return false;
  return !Object.values(w.objs).some((o) => o.on === target.id && KIND[o.kind].role !== 'probe' && !ignore.has(o.id));
}

export function applyOp(w: World, op: Op): boolean {
  const ok = applyBody(w, op);
  if (!ok) w.failed.push(op.id);
  return ok;
}

function applyBody(w: World, op: OpBody): boolean {
  switch (op.type) {
    case 'place': {
      if (w.objs[op.obj]) return false;
      const k = KIND[op.kind];
      if (!k) return false;
      const isVessel = isContainer(k.id);
      w.objs[op.obj] = {
        id: op.obj,
        kind: op.kind,
        variant: op.variant,
        x: op.x,
        y: op.y,
        rot: op.rot,
        on: op.on !== null && w.objs[op.on] ? op.on : null,
        set: {},
        mix: isVessel ? emptyMixture() : null,
        plateT: T_ROOM,
        gasML: 0,
        flow: 0,
      };
      if (op.on !== null) placeChildren(w, op.on);
      return true;
    }
    case 'move': {
      const o = w.objs[op.obj];
      if (!o) return false;
      o.x = op.x;
      o.y = op.y;
      o.on = op.on !== null && w.objs[op.on] ? op.on : null;
      if (o.on !== null) placeChildren(w, o.on);
      placeChildren(w, o.id);
      return true;
    }
    case 'rotate': {
      const o = w.objs[op.obj];
      if (!o) return false;
      o.rot = op.rot;
      placeChildren(w, o.id);
      return true;
    }
    case 'remove': {
      const o = w.objs[op.obj];
      if (!o) return false;
      for (const c of children(w, o.id)) {
        // stacked things go back on the bench where they were; probes go with their vessel
        if (KIND[c.kind].role === 'probe' && c.on === o.id) delete w.objs[c.id];
        else if (c.on === o.id) c.on = null;
      }
      delete w.objs[o.id];
      for (const [k, l] of Object.entries(w.links)) if (l.a === o.id || l.b === o.id) delete w.links[+k];
      return true;
    }
    case 'set': {
      const o = w.objs[op.obj];
      if (!o) return false;
      o.set[op.key] = op.value;
      return true;
    }
    case 'tare': {
      const o = w.objs[op.obj];
      if (!o) return false;
      o.set.tare = 0;
      // a spectrophotometer takes the sample in it as the blank
      o.set.tare = o.kind === 'spectro' ? (instrumentReading(w, o)?.value ?? 0) : balanceReading(w, o);
      return true;
    }
    case 'add': {
      const o = w.objs[op.obj];
      const r = REAGENT[op.reagent];
      if (!o?.mix || !r || !(op.amount > 0)) return false;
      if (r.gas && holds(w, o)) {
        // a shut vessel holds it at once over the contents; it dissolves from there as it would
        const head = (o.head ??= {});
        head[r.gas] = (head[r.gas] ?? 0) + op.amount / MOLAR_GAS_ML;
        return true;
      }
      if (r.gas) {
        // bubbled through the contents over the next step: some dissolves, the rest goes on
        // through any tube, or out into the room
        const into = (w.gasIn[o.id] ??= {});
        into[r.gas] = (into[r.gas] ?? 0) + op.amount / MOLAR_GAS_ML;
        return true;
      }
      const add = r.make(op.amount);
      add.T = T_ROOM;
      mixInto(o.mix, add, vesselC(o));
      equilibrate(o.mix);
      return true;
    }
    case 'transfer': {
      const a = w.objs[op.from];
      const b = w.objs[op.to];
      if (!a?.mix || !b?.mix) return false;
      const have = liquidML(a.mix);
      // pouring everything out takes loose solids with it, even from a dry vessel
      if (have <= 0 && !(op.mL < 0 && Object.keys(a.mix.phases).length)) return false;
      const share = op.mL < 0 ? 1 : Math.min(1, op.mL / have);
      const moved = takeLiquid(a.mix, share, op.mL < 0);
      mixInto(b.mix, moved, vesselC(b));
      equilibrate(b.mix);
      return true;
    }
    case 'empty': {
      const o = w.objs[op.obj];
      if (o && KIND[o.kind].role === 'syringe') {
        o.gasML = 0;
        delete o.gasBy;
        return true;
      }
      if (!o?.mix) return false;
      const T = o.mix.T;
      delete o.head;
      o.mix = emptyMixture();
      o.mix.T = T;
      return true;
    }
    case 'link': {
      if (!w.objs[op.a] || !w.objs[op.b] || op.a === op.b) return false;
      // one tube between the same two vessels is enough
      for (const l of Object.values(w.links)) if ((l.a === op.a && l.b === op.b) || (l.a === op.b && l.b === op.a)) return false;
      w.links[op.link] = { id: op.link, a: op.a, b: op.b };
      return true;
    }
    case 'unlink': {
      if (!w.links[op.link]) return false;
      delete w.links[op.link];
      return true;
    }
  }
}

// ---- readouts ----

export function objMass(w: World, o: Obj): number {
  let g = variantOf(o.kind, o.variant).glass ?? 0;
  if (o.mix) g += massG(o.mix);
  for (const c of Object.values(w.objs)) if (c.on === o.id && KIND[c.kind].role !== 'probe') g += objMass(w, c);
  return g;
}

/** Decimals a balance shows: 0.1 mg on the analytical balance, 0.01 g otherwise. */
export const balanceDecimals = (bal: Obj) => (bal.variant === 'analytical' ? 4 : 2);
/** What the balance display shows. */
export function balanceText(w: World, bal: Obj): string {
  const g = balanceReading(w, bal);
  if (bal.variant === 'analytical' && g > 220) return 'Over';
  return g.toFixed(balanceDecimals(bal)) + ' g';
}

export function balanceReading(w: World, bal: Obj): number {
  let g = 0;
  for (const c of Object.values(w.objs)) if (c.on === bal.id) g += objMass(w, c);
  return g - (bal.set.tare ?? 0);
}

export function probeReading(w: World, p: Obj): string {
  if (p.kind === 'condmeter') return instrumentReading(w, p)!.text;
  const host = p.on !== null ? w.objs[p.on] : null;
  const mix = host?.mix;
  if (p.kind === 'thermometer') {
    // a thermometer in a vessel reads the vessel, wet or dry; on the bench it reads the room
    const T = mix ? mix.T : T_ROOM;
    return (T - 273.15).toFixed(1) + ' °C';
  }
  const sp = mix && liquidML(mix) > 0.5 ? speciate(mix) : null;
  return sp ? 'pH ' + Math.max(-1, Math.min(15, sp.pH)).toFixed(2) : 'pH --';
}

/** Burette scale reading: 0 at the top mark, mL. */
export function buretteReading(o: Obj): number {
  const nominal = variantOf(o.kind, o.variant).nominal ?? 50;
  return Math.max(0, nominal - (o.mix ? liquidML(o.mix) : 0));
}

// ---- stoppers ----

/** Whether a stopper of its own closes the vessel (a tube's bored stopper aside). */
export const sealed = (o: Obj) => !!o.set.stopper && !!KIND[o.kind].stoppable;

/** Whether a tube leads gas out of the vessel: through a bored stopper, so it is closed but not shut. */
export const tubeOut = (w: World, o: Obj) => Object.values(w.links).some((l) => l.a === o.id && w.objs[l.b]);

/** Stoppered with no way out: what leaves the contents stays in the vessel. */
export const holds = (w: World, o: Obj) => sealed(o) && !tubeOut(w, o);

/** Pressure a stopper holds before it is blown out, atm: set per vessel, 2.5 if not. */
export const POP_ATM = 2.5;
export const POP_RANGE: [number, number] = [1.2, 10];
export const popAtm = (o: Obj) => o.set.popAtm || POP_ATM;

/** Room over the contents of a vessel, mL. */
export function headSpaceML(o: Obj): number {
  const m = o.mix;
  return Math.max(0.5, brimML(o.kind, o.variant) - (m ? liquidML(m) + solidML(m) : 0));
}

/** Pressure in a vessel, atm. Shut, it is the air closed in at room temperature (less its moisture),
 *  warmed or cooled with the contents, the gas held over them, and the vapour of the liquid.
 *  Open, or with a tube out, it is the room's 1 atm. */
export function pressureAtm(w: World, o: Obj): number {
  if (!holds(w, o)) return 1;
  const m = o.mix;
  const T = m?.T ?? T_ROOM;
  const wet = !!m && liquidML(m) > 0.01;
  const air = (1 - (wet ? pVapWater(T_ROOM) : 0)) * (T / T_ROOM);
  let n = 0;
  for (const v of Object.values(o.head ?? {})) n += v;
  return air + (n * 0.082057 * T) / (headSpaceML(o) / 1000) + (wet ? vaporPressure(m!) : 0);
}

/** After a step: a shut vessel keeps what left its contents (and gives back what dissolved); with a
 *  tube out, what it held goes on through the tube; opened, into the room. Past its limit the
 *  stopper is blown out. */
function trap(w: World, o: Obj, gasOut: Record<number, Record<string, number>>) {
  if (!sealed(o) && !tubeOut(w, o)) {
    delete o.head;
    return;
  }
  if (tubeOut(w, o)) {
    const g = (gasOut[o.id] ??= {});
    for (const [k, v] of Object.entries(o.head ?? {})) g[k] = (g[k] ?? 0) + v;
    delete o.head;
    // the air over the contents at 1 atm, less the vapour of the liquid: what it cannot hold goes on
    // down the tube (steam drives it all out), and room air comes back in as it cools
    const m = o.mix;
    const T = m?.T ?? T_ROOM;
    const pv = m && liquidML(m) > 0.01 ? Math.min(1, vaporPressure(m)) : 0;
    const fits = ((1 - pv) * (headSpaceML(o) / 1000)) / (0.082057 * T);
    const out = (o.air ?? fits) - fits;
    if (out > 0) {
      g.N2 = (g.N2 ?? 0) + out * 0.79;
      g.O2 = (g.O2 ?? 0) + out * 0.21;
    }
    o.air = fits;
    return;
  }
  delete o.air;
  const g = gasOut[o.id];
  if (g)
    for (const [k, v] of Object.entries(g)) {
      if (!v) continue;
      o.head ??= {};
      const n = (o.head[k] ?? 0) + v;
      if (n > 1e-15) o.head[k] = n;
      else delete o.head[k];
    }
  delete gasOut[o.id];
  if (pressureAtm(w, o) > popAtm(o)) {
    o.set.stopper = 0;
    o.popped = w.t;
    delete o.head;
  }
}

// ---- time step ----

const H_AIR = 0.0015; // W/(cm² K)

const isRound = (kind: string) => kind === 'roundflask' || kind === 'testtube';

/** Heat conductance from a heater to a vessel on it, W/K. */
export function heaterG(heater: Obj, vessel: Obj): number {
  // a bath touches the vessel all round
  if (heater.kind === 'bath') return 6;
  if (heater.kind === 'icebath') return 5;
  if (heater.kind === 'mantle') return isRound(vessel.kind) ? 3.2 : 1.2;
  return isRound(vessel.kind) ? 0.8 : 2.2;
}

/** Heater power and heat capacity of the hot surface. */
const HEATER = { hotplate: { W: 800, C: 600, loss: 1.2 }, mantle: { W: 300, C: 350, loss: 0.6 }, bath: { W: 1000, C: 9000, loss: 2.5 } };

/** Filter speed with the funnel full, mL/s. */
const FILTER_RATE: Record<string, number> = { paper: 0.25, buchner: 2.5 };

export function stepWorld(w: World, dt = DT, reactions?: readonly CustomReaction[]) {
  const objs = Object.values(w.objs);
  const gasOut: Record<number, Record<string, number>> = {};
  const vaporOut: Record<number, { H2O: number; EtOH: number }> = {};
  for (const o of objs) if (KIND[o.kind].role === 'condenser') o.flow = 0;

  for (const o of objs) {
    if (!o.mix) continue;
    const lat = latheOf(o.kind, o.variant);
    const g = lat ? latheGeom(lat, o.kind + ':' + o.variant) : null;
    const mL = liquidML(o.mix);
    const parent = o.on !== null ? w.objs[o.on] : null;
    const plate = parent && KIND[parent.kind].role === 'hotplate' ? parent : null;
    const rmm = radiusMM(o.kind, o.variant);
    const lvlMM = g ? Math.max(0, levelRow(g, mL) - g.floorRow) / Z_PER_MM : 0;
    const rIn = g ? g.inner[Math.max(g.floorRow, Math.min(g.rows - 1, Math.floor(levelRow(g, mL))))] / (16 * Math.SQRT2 / 25) : 0;
    // a sample cell sits in the instrument's metal body: it comes to room temperature in minutes
    // (about 10 for the 10 mL polarimeter tube, 1 for the refractometer's prism)
    const areaCm2 = KIND[o.kind].cell ? 45 : (2 * Math.PI * rmm * Math.max(10, lvlMM) + Math.PI * rmm * rmm) / 100;
    const G = plate ? heaterG(plate, o) : 0;
    const empty = !o.mix.water && !Object.keys(o.mix.phases).length && !Object.keys(o.mix.aq).length;
    if (empty) {
      const C = vesselC(o) + 1;
      o.mix.T += ((G * ((plate?.plateT ?? o.mix.T) - o.mix.T) + 0.3 * (T_ROOM - o.mix.T)) * dt) / C;
      // gas piped into an empty vessel goes on through it, or out into the room
      if (w.gasIn[o.id]) gasOut[o.id] = w.gasIn[o.id];
      delete w.gasIn[o.id];
      trap(w, o, gasOut);
      continue;
    }
    const insulated = !!KIND[o.kind].insulated;
    const spinner = parent && KIND[parent.kind].role === 'centrifuge' ? parent : null;
    const rpm = spinner?.set.spin ?? 0;
    const out = stepMixture(o.mix, {
      dt,
      stir: plate?.kind === 'hotplate' && (plate.set.stir ?? 0) > 0,
      heatW: plate ? G * (plate.plateT - o.mix.T) : 0,
      hA: H_AIR * areaCm2 * (insulated ? 0.04 : 1),
      Tamb: T_ROOM,
      topArea: insulated || KIND[o.kind].cell || sealed(o) ? 0 : (Math.PI * rIn * rIn) / 100,
      closed: holds(w, o) ? { head: o.head ?? {}, L: headSpaceML(o) / 1000, P: pressureAtm(w, o) } : undefined,
      Cvessel: vesselC(o),
      gasIn: w.gasIn[o.id],
      reactions,
      // settling speeds up with the square of the speed
      spin: rpm > 0 ? (rpm / 400) ** 2 : 0,
    });
    vaporOut[o.id] = out.vapor;
    delete w.gasIn[o.id];
    gasOut[o.id] = out.gas;
    trap(w, o, gasOut);
    // overflow
    const brim = brimML(o.kind, o.variant);
    const now = liquidML(o.mix);
    if (brim > 0 && now > brim) {
      takeLiquid(o.mix, (now - brim) / now);
      o.mix.spilled += now - brim;
      settle(o.mix);
    }
  }

  // gas through tubes (arrives next step); a vessel with several tubes shares its gas between them
  const tubes: Record<number, number> = {};
  for (const l of Object.values(w.links)) if (w.objs[l.b]) tubes[l.a] = (tubes[l.a] ?? 0) + 1;
  for (const l of Object.values(w.links)) {
    const g0 = gasOut[l.a];
    const b = w.objs[l.b];
    if (!g0 || !b) continue;
    const share = 1 / tubes[l.a];
    const g: Record<string, number> = {};
    for (const [k, v] of Object.entries(g0)) g[k] = v * share;
    if (KIND[b.kind].role === 'condenser') {
      // vapour condenses and runs into whatever stands at the outlet; gases pass on to the air
      const v = vaporOut[l.a];
      if (!v || v.H2O + v.EtOH <= 0) continue;
      const cond = emptyMixture();
      cond.water = v.H2O * share;
      if (v.EtOH > 0) cond.aq.EtOH = v.EtOH * share;
      cond.T = T_ROOM + 5;
      settle(cond);
      b.flow += liquidML(cond) / dt;
      const under = Object.values(w.objs).find((c) => c.on === b.id && c.mix);
      if (under?.mix) mixInto(under.mix, cond, vesselC(under));
    } else if (KIND[b.kind].role === 'syringe') {
      let n = 0;
      for (const v of Object.values(g)) n += v;
      const cap = variantOf(b.kind, b.variant).nominal ?? 100;
      // once the plunger is out, the rest escapes past it
      const take = Math.min(n * MOLAR_GAS_ML, Math.max(0, cap - b.gasML));
      if (take > 0) {
        b.gasBy ??= {};
        for (const [k, v] of Object.entries(g)) if (v > 0) b.gasBy[k] = (b.gasBy[k] ?? 0) + (take * v) / n;
      }
      b.gasML += take;
    } else if (b.mix) {
      const into = (w.gasIn[b.id] ??= {});
      for (const [k, v] of Object.entries(g)) into[k] = (into[k] ?? 0) + v;
    }
  }

  // hot plates and heating mantles
  for (const o of objs) {
    if (KIND[o.kind].role !== 'hotplate') continue;
    if (o.kind === 'icebath') {
      // melting ice holds it at 0 °C
      o.plateT = 273.15;
      continue;
    }
    if (o.kind === 'bath') {
      // heats or cools the water towards the set point; off, it drifts to the room
      const H = HEATER.bath;
      const set = o.set.heat ?? 0;
      let q = set > 0 ? Math.max(-H.W, Math.min(H.W, (set + 273.15 - o.plateT) * 400)) : 0;
      q -= H.loss * (o.plateT - T_ROOM);
      for (const c of Object.values(w.objs)) if (c.on === o.id && c.mix) q -= heaterG(o, c) * (o.plateT - c.mix.T);
      o.plateT += (q * dt) / H.C;
      continue;
    }
    const H = o.kind === 'mantle' ? HEATER.mantle : HEATER.hotplate;
    const target = (o.set.heat ?? 0) > 0 ? (o.set.heat ?? 0) + 273.15 : 0;
    let q = target && o.plateT < target ? H.W : 0;
    q -= H.loss * (o.plateT - T_ROOM);
    for (const c of Object.values(w.objs)) {
      if (c.on !== o.id || !c.mix) continue;
      q -= heaterG(o, c) * (o.plateT - c.mix.T);
    }
    o.plateT += (q * dt) / H.C;
  }

  // burettes drain into whatever stands under them
  for (const o of objs) {
    if (KIND[o.kind].role !== 'burette' || !o.mix) continue;
    const rate = o.set.valve ?? 0;
    const have = liquidML(o.mix);
    if (rate <= 0 || have <= 0) continue;
    const mL = Math.min(have, rate * dt);
    const under = Object.values(w.objs).find((c) => c.on === o.id && c.mix);
    const moved = takeLiquid(o.mix, mL / have);
    if (under?.mix) mixInto(under.mix, moved, vesselC(under));
  }

  // filter funnels run into whatever stands under them; solids stay on the paper
  for (const o of objs) {
    if (KIND[o.kind].role !== 'filter' || !o.mix) continue;
    const have = liquidML(o.mix);
    if (have <= 1e-4) continue;
    const brim = brimML(o.kind, o.variant) || 100;
    // faster when full (more head), slower as the cake builds up
    const cake = solidML(o.mix, false);
    const rate = (FILTER_RATE[o.variant] ?? 0.25) * (0.25 + 0.75 * Math.min(1, have / brim)) / (1 + cake / 5);
    const mL = Math.min(have, rate * dt);
    const moved = filterLiquid(o.mix, mL / have);
    const under = Object.values(w.objs).find((c) => c.on === o.id && c.mix);
    if (under?.mix) mixInto(under.mix, moved, vesselC(under));
  }

  w.t += dt;
}

export const gasNames = Object.keys(GASES);
