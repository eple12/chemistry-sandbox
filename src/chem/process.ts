// One time step of a container's contents: heat, evaporation, dissolution and precipitation,
// redox and decomposition kinetics, outgassing, and the heat all of it releases.
import { BUILTIN, runCustom, type CustomReaction } from './custom';
import { COMPONENTS, DH_WATER, GASES, M_WATER, onDataChange, OXIDANTS, PHASES, type GasDef, type PhaseDef } from './data';
import {
  aqueousL,
  cloneMixture,
  findRoot,
  enthalpy,
  heatCap,
  ksp,
  Kw,
  R_GAS,
  speciate,
  T0,
  type Mixture,
  type Spec,
} from './mixture';

export interface StepEnv {
  dt: number;
  /** Stoppered with no way out: the gas held over the contents (mol by gas; read, not changed: what
   *  moves between it and the liquid comes back in StepOut.gas, negative for what dissolves), the
   *  room it has, L, and the pressure inside, atm. Closed, nothing evaporates or boils away. */
  closed?: { head: Record<string, number>; L: number; P: number };
  stir: boolean;
  /** Heat put into the contents by a heater, W. */
  heatW: number;
  /** Loss to the room, W/K. */
  hA: number;
  Tamb: number;
  /** Open liquid surface, cm². */
  topArea: number;
  /** Heat capacity of the vessel, J/K. */
  Cvessel: number;
  /** Gas pushed in through a tube this step, mol by gas (bubbled through the liquid). */
  gasIn?: Record<string, number>;
  /** Reactions the user wrote, run next to the built-in ones. */
  reactions?: readonly CustomReaction[];
  /** Centrifuge: how many times faster solids settle. */
  spin?: number;
}

export interface StepOut {
  /** Gas leaving the vessel this step, mol by gas. */
  gas: Record<string, number>;
  /** Vapour leaving the vessel this step, mol (condensable). */
  vapor: { H2O: number; EtOH: number };
}

const arrhenius = (T: number, Ea = 50000) => Math.exp((-Ea / R_GAS) * (1 / T - 1 / T0));

/** Vapour pressure of water, atm (Antoine). */
export const pVap = (T: number) => 10 ** (8.07131 - 1730.63 / (233.426 + (T - 273.15))) / 760;

let kspPhases: PhaseDef[] | null = null;
onDataChange(() => (kspPhases = null));
/** Phases with a solubility product. */
const KSP = () => (kspPhases ??= Object.values(PHASES).filter((p) => p.ksp !== undefined));

/** Components a phase needs dissolved (ignoring water and protons). */
const needs = (p: PhaseDef) => Object.entries(p.comps).filter(([k, v]) => k !== 'H2O' && k !== 'H' && v > 0);

export function addComps(m: Mixture, comps: Record<string, number>, n: number) {
  for (const [k, v] of Object.entries(comps)) {
    if (k === 'H2O') m.water += v * n;
    else if (k === 'H') m.H += v * n;
    else {
      const x = (m.aq[k] ?? 0) + v * n;
      if (x <= 1e-15) delete m.aq[k];
      else m.aq[k] = x;
    }
  }
}

export function addPhase(m: Mixture, id: string, n: number, sus = 0) {
  const cur = m.phases[id];
  if (!cur) {
    if (n > 1e-15) m.phases[id] = { n, sus };
    return;
  }
  const tot = cur.n + n;
  if (tot <= 1e-15) {
    delete m.phases[id];
    return;
  }
  if (n > 0) cur.sus = (cur.sus * cur.n + sus * n) / tot;
  cur.n = tot;
}

/** Charge of a species from its name: 'Ca2+' is 2, 'SO4 2-' is -2, 'NH3' is 0. */
const zCache = new Map<string, number>();
function zOf(name: string): number {
  let z = zCache.get(name);
  if (z === undefined) {
    const m = /(\d*)([+-])$/.exec(name);
    z = m ? (m[2] === '+' ? 1 : -1) * (m[1] ? +m[1] : 1) : 0;
    zCache.set(name, z);
  }
  return z;
}

/** Davies term per unit z squared, log10, for the ionic strength of this solution. */
const daviesCache = new WeakMap<Spec, number>();
function davies(sp: Spec): number {
  let d = daviesCache.get(sp);
  if (d === undefined) {
    let I = 0;
    for (const [k, c] of Object.entries(sp.c)) {
      const z = zOf(k);
      if (z) I += c * z * z;
    }
    I = Math.min(I / 2, 1);
    const r = Math.sqrt(I);
    d = -0.509 * (r / (1 + r) - 0.3 * I);
    daviesCache.set(sp, d);
  }
  return d;
}

/**
 * log10 of the ion activity product. Sparingly soluble salts use Davies activity coefficients
 * against their thermodynamic Ksp; very soluble ones have Ksp fitted to molar solubility.
 */
function logIP(sp: Spec, p: PhaseDef): number {
  const lg = p.molarKsp ? 0 : davies(sp);
  let s = 0;
  for (const [ion, nu] of p.ions!) {
    const c = sp.c[ion] ?? 0;
    if (c <= 0) return -Infinity;
    const z = zOf(ion);
    s += nu * (Math.log10(c) + lg * z * z);
  }
  return s;
}

const touchesH = (p: PhaseDef) =>
  'H' in p.comps || p.ions!.some(([i]) => i === 'OH-') || needs(p).some(([k]) => COMPONENTS[k]?.weak || COMPONENTS[k]?.ammine);

/** Most of phase p that can form from what is dissolved. */
function maxForm(m: Mixture, p: PhaseDef): number {
  let lim = Infinity;
  for (const [k, v] of needs(p)) lim = Math.min(lim, (m.aq[k] ?? 0) / v);
  const w = p.comps.H2O ?? 0;
  if (w > 0) lim = Math.min(lim, m.water / w);
  return Math.max(0, lim);
}

/** With the water gone, what was dissolved comes out as solid. */
function crystallise(m: Mixture) {
  if (!Object.keys(m.aq).length) return;
  for (const p of KSP()) {
    if (p.noForm) continue;
    const n = maxForm(m, p);
    if (n <= 1e-12) continue;
    addComps(m, p.comps, -n);
    addPhase(m, p.id, n, 0);
  }
  for (const [k, v] of Object.entries(m.aq)) if (Math.abs(v) < 1e-12) delete m.aq[k];
}

/** Bring each sparingly or highly soluble phase toward its solubility product. */
function solubility(m: Mixture, dt: number, stir: boolean) {
  if (aqueousL(m) <= 0) {
    crystallise(m);
    return;
  }
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    let sp = speciate(m);
    if (!sp) return;
    for (const p of KSP()) {
      const have = m.phases[p.id]?.n ?? 0;
      const req = needs(p);
      if (!have && !req.every(([k]) => (m.aq[k] ?? 0) > 0)) continue;
      const lk = Math.log10(ksp(p.id, m.T));
      const f0 = logIP(sp, p) - lk;
      // within 0.5 % of saturation counts as saturated
      if (Math.abs(f0) < 2e-3 || (f0 < 0 && !have)) continue;
      if (f0 > 0 && p.noForm) continue;
      if (f0 < 0 && dt === 0) continue; // dissolving takes time
      const solveH = touchesH(p);
      const f = (d: number) => {
        const t = cloneMixture(m);
        addComps(t, p.comps, -d);
        const s = speciate(t, solveH ? undefined : sp!.h);
        return s ? logIP(s, p) - lk : -Infinity;
      };
      let lo: number;
      let hi: number;
      if (f0 > 0) {
        lo = 0;
        hi = maxForm(m, p);
        if (hi <= 0) continue;
      } else {
        lo = -have;
        hi = 0;
        if (f(lo) <= 0) {
          hi = lo; // all of it can dissolve
        }
      }
      let d: number;
      if (hi === lo) d = lo;
      else {
        // dissolving only takes a share of this per step, so it need not be exact
        const tol = (f0 > 0 ? 1e-8 : 3e-3) * Math.max(Math.abs(lo), Math.abs(hi)) + 1e-16;
        const flo = lo === 0 ? f0 : f(lo);
        const fhi = hi === 0 ? f0 : f(hi);
        if (flo <= 0) d = lo;
        else if (fhi >= 0) d = hi;
        else {
          d = findRoot(f, lo, hi, flo, fhi, tol);
          // stay on the saturated side, as the halving did
          if (f0 > 0 && f(d) < 0) d = Math.max(lo, d - tol);
        }
      }
      if (d < 0) {
        const tau = (p.tau ?? 12) / (stir ? 5 : 1) / Math.sqrt(p.surface ?? 1);
        d *= 1 - Math.exp(-dt / tau);
      }
      if (Math.abs(d) < 1e-15) continue;
      addComps(m, p.comps, -d);
      addPhase(m, p.id, d, d > 0 ? 1 : 0);
      changed = true;
      sp = speciate(m);
      if (!sp) return;
    }
    if (!changed) break;
  }
}

/** What happens the moment things are mixed: precipitates form at once (heat follows next step). */
export function equilibrate(m: Mixture) {
  solubility(m, 0, false);
  m.h = speciate(m)?.h ?? m.h;
}

/** Pure liquids that mix with water. */
function mixLiquids(m: Mixture, dt: number, stir: boolean) {
  if (m.water <= 0) return;
  for (const [id, a] of Object.entries(m.phases)) {
    const p = PHASES[id];
    if (!p.miscible) continue;
    const d = a.n * (1 - Math.exp(-dt / ((p.tau ?? 1) / (stir ? 4 : 1))));
    addComps(m, p.comps, d);
    addPhase(m, id, -d);
  }
}

/** Metals reduced by ions of nobler couples (incl. H+), H2O2 decomposition. */
function kinetics(m: Mixture, dt: number, stir: boolean, gas: Record<string, number>): boolean {
  const sp = speciate(m);
  if (!sp) return false;
  let changed = false;
  const arr = arrhenius(m.T);
  const stirF = stir ? 2 : 1;
  for (const [id, a] of Object.entries(m.phases)) {
    const p = PHASES[id];
    const mt = p.metal;
    if (!mt || a.n <= 0) continue;
    const area = (a.n * p.M) ** (2 / 3) * (p.surface ?? 1);
    for (const ox of OXIDANTS) {
      if (ox.ion === mt.ion || ox.E < mt.E + 0.05) continue;
      const c = sp.c[ox.ion] ?? 0;
      if (c <= 1e-12) continue;
      let r = mt.k * ox.beta * area * c * stirF * arr * dt; // mol of metal
      // do not take more oxidant than a fraction of what is free
      const oxAvail = (c * sp.V * ox.n) / mt.z;
      r = Math.min(r, a.n, oxAvail * 0.5);
      if (r <= 1e-15) continue;
      changed = true;
      const e = r * mt.z; // electrons
      addPhase(m, id, -r);
      addComps(m, { [mt.ion]: 1 }, r);
      if (ox.ion === 'H+') {
        m.H -= e;
        gas.H2 = (gas.H2 ?? 0) + e / 2;
      } else {
        addComps(m, { [ox.ion]: 1 }, -e / ox.n);
        if (ox.to.phase) addPhase(m, ox.to.phase, e / ox.n, 0);
        if (ox.to.comp) addComps(m, { [ox.to.comp]: 1 }, e / ox.n);
      }
    }
  }
  // H2O2 -> H2O + 1/2 O2, catalysed by MnO2 and iodide
  const per = m.aq.H2O2 ?? 0;
  if (per > 0) {
    // a solid catalyst works at its surface, which stirring feeds; iodide works in solution
    let k = 1e-6;
    for (const [id, a] of Object.entries(m.phases)) {
      const p = PHASES[id];
      if (p.catalyst === 'H2O2') k += 0.04 * (a.n * p.M) ** (2 / 3) * ((p.surface ?? 1) / 10) * stirF;
    }
    k += 0.02 * (sp.c['I-'] ?? 0);
    const r = per * (1 - Math.exp(-k * arr * dt));
    addComps(m, { H2O2: -1, H2O: 1 }, r);
    gas.O2 = (gas.O2 ?? 0) + r / 2;
    changed = true;
  }
  return changed;
}

/** CO2 above saturation leaves as bubbles; dissolved gases slowly escape to the air. */
function outgas(m: Mixture, dt: number, stir: boolean, gas: Record<string, number>) {
  // the user's gases: what is over saturation bubbles out, as from warmed soda water
  const V = aqueousL(m);
  for (const def of Object.values(GASES)) {
    const have = def.comp ? (m.aq[def.comp] ?? 0) : 0;
    if (have <= 0) continue;
    const over = have - gasSat(def, m.T) * V;
    if (over <= 1e-12) continue;
    const d = Math.min(have, over * (1 - Math.exp(-dt / (stir ? 0.8 : 1.5))));
    addComps(m, { [def.comp!]: -1 }, d);
    gas[def.id] = (gas[def.id] ?? 0) + d;
  }
  const sp = speciate(m);
  if (!sp) return;
  const co2 = sp.c['H2CO3'] ?? 0;
  if (co2 > 0) {
    const sat = 0.034 * Math.exp(2400 * (1 / m.T - 1 / T0));
    let d = 0;
    if (co2 > sat) d += (co2 - sat) * sp.V * (1 - Math.exp(-dt / 1.5));
    d += Math.min(co2, sat) * sp.V * (1 - Math.exp(-dt / (2400 / (stir ? 3 : 1))));
    d = Math.min(d, m.aq.CO3 ?? 0);
    if (d > 0) {
      addComps(m, { CO3: -1, H2O: 1 }, d);
      gas.CO2 = (gas.CO2 ?? 0) + d;
    }
  }
  const nh3 = sp.c['NH3'] ?? 0;
  if (nh3 > 0) {
    const tau = (4000 * Math.exp(-(m.T - T0) / 12)) / (stir ? 2 : 1);
    const d = Math.min(nh3 * sp.V * (1 - Math.exp(-dt / tau)), m.aq.NH3 ?? 0);
    if (d > 0) {
      addComps(m, { NH3: -1 }, d);
      gas.NH3 = (gas.NH3 ?? 0) + d;
    }
  }
}

/** Gas bubbled in through a tube or from a cylinder: CO2, NH3 and soluble gases of the user's
 *  dissolve, the rest passes through. */
function absorb(m: Mixture, gasIn: Record<string, number>, gas: Record<string, number>, thru: Record<string, number>) {
  const V = aqueousL(m);
  for (const [g, n] of Object.entries(gasIn)) {
    const def = GASES[g];
    if (n <= 0 || !def) continue;
    // all of it enters at its own enthalpy; what bubbles through leaves the same way, so only
    // the dissolved part gives heat
    m.Hprev += n * def.dHf;
    let take = 0;
    if (V > 0 && (g === 'CO2' || g === 'NH3')) {
      // a bubble column takes up most of a soluble gas
      take = n * (g === 'NH3' ? 0.95 : 0.7);
      if (g === 'CO2') addComps(m, { CO3: 1, H2O: -1 }, take);
      else addComps(m, { NH3: 1 }, take);
    } else if (V > 0 && def.comp && def.sat && COMPONENTS[def.comp]) {
      // up to what the water holds at this temperature
      const room = gasSat(def, m.T) * V - (m.aq[def.comp] ?? 0);
      take = Math.max(0, Math.min(n * 0.9, room));
      if (take > 0) addComps(m, { [def.comp]: 1 }, take);
    }
    if (n - take > 0) {
      gas[g] = (gas[g] ?? 0) + n - take;
      thru[g] = (thru[g] ?? 0) + n - take;
    }
  }
}

/** Saturated concentration of a dissolved gas of the user's, mol/L: less in warm water. */
const gasSat = (def: GasDef, T: number) => (def.sat ?? 0) * Math.exp(2400 * (1 / T - 1 / T0));

/** Vapour pressure of ethanol, atm (Antoine, 20 to 93 °C). */
export const pEtOH = (T: number) => 10 ** (8.04494 - 1554.3 / (222.65 + (T - 273.15))) / 760;

const latent = (T: number) => 44.0 - 0.0436 * (T - T0); // water, kJ/mol
const L_ETOH = 38.6;

/** Mol of water, ethanol and other dissolved particles (Raoult's law). */
function volatiles(m: Mixture) {
  const ne = (m.aq.EtOH ?? 0) + (m.phases['EtOH(l)']?.n ?? 0);
  let ns = 0;
  for (const [k, v] of Object.entries(m.aq)) if (k !== 'EtOH') ns += v;
  // free H+ and OH- are kept apart from the components (in m.H), but count as particles
  const V = aqueousL(m);
  if (V > 0 && m.h > 0) ns += (m.h + Kw(m.T) / m.h) * V;
  return { nw: m.water, ne, ns: Math.min(ns, 20 * m.water) };
}

/** Activity coefficients of ethanol and water in each other (Van Laar, A12 = 1.6798, A21 = 0.9227). */
function gammas(nw: number, ne: number) {
  if (nw <= 0 || ne <= 0) return { gw: 1, ge: 1 };
  const xe = ne / (nw + ne);
  const xw = 1 - xe;
  const A12 = 1.6798;
  const A21 = 0.9227;
  const d = A12 * xe + A21 * xw;
  return { ge: Math.exp(A12 * ((A21 * xw) / d) ** 2), gw: Math.exp(A21 * ((A12 * xe) / d) ** 2) };
}

function partials(m: Mixture, T: number) {
  const { nw, ne, ns } = volatiles(m);
  const tot = nw + ne + ns;
  if (tot <= 0) return { pw: 0, pe: 0 };
  const { gw, ge } = gammas(nw, ne);
  return { pw: (nw / tot) * gw * pVap(T), pe: (ne / tot) * ge * pEtOH(T) };
}

/** Vapour pressure of the liquid (water and ethanol over it), atm. */
export function vaporPressure(m: Mixture, T = m.T): number {
  const { pw, pe } = partials(m, T);
  return pw + pe;
}

/** Henry's law constants at 25 °C, mol/(L atm), and how fast they fall with warming (K). */
const HENRY: Record<string, { k: number; dT: number }> = { CO2: { k: 0.034, dT: 2400 }, NH3: { k: 59, dT: 4100 } };

/** A closed vessel: the soluble gases move between the liquid and the gas over it toward Henry's law,
 *  [X] = kH pX. Over the total pressure they bubble out; otherwise they cross the surface slowly,
 *  faster stirred. Hydrogen, oxygen and nitrogen hardly dissolve and stay where they are. */
function exchange(m: Mixture, closed: NonNullable<StepEnv['closed']>, dt: number, stir: boolean, gas: Record<string, number>) {
  const V = aqueousL(m);
  if (V <= 0) return;
  const sp = speciate(m);
  if (!sp) return;
  const RT = 0.082057 * m.T;
  const warm = (dT: number) => Math.exp(dT * (1 / m.T - 1 / T0));
  const moves: { g: string; c: number; kH: number; max: number; apply: (d: number) => void }[] = [];
  moves.push({ g: 'CO2', c: sp.c['H2CO3'] ?? 0, kH: HENRY.CO2.k * warm(HENRY.CO2.dT), max: m.aq.CO3 ?? 0, apply: (d) => addComps(m, { CO3: -1, H2O: 1 }, d) });
  moves.push({ g: 'NH3', c: sp.c['NH3'] ?? 0, kH: HENRY.NH3.k * warm(HENRY.NH3.dT), max: m.aq.NH3 ?? 0, apply: (d) => addComps(m, { NH3: -1 }, d) });
  for (const def of Object.values(GASES)) {
    if (!def.comp || !def.sat || !COMPONENTS[def.comp] || HENRY[def.id]) continue;
    const comp = def.comp;
    moves.push({ g: def.id, c: m.aq[comp] ?? 0, kH: gasSat(def, m.T), max: m.aq[comp] ?? 0, apply: (d) => addComps(m, { [comp]: -1 }, d) });
  }
  for (const { g, c, kH, max, apply } of moves) {
    const nh = closed.head[g] ?? 0;
    if (c <= 0 && nh <= 0) continue;
    // where the two would settle: the molecule shared between the liquid and the gas over it
    const ceq = (c * V + nh) / (V + closed.L / (RT * kH));
    // two films: the liquid side (tL, faster stirred) and the gas side (tG); a very soluble gas is
    // held back only by the gas getting to the surface, so it goes in within a minute
    const H = RT * kH;
    const tL = stir ? 200 : 1200;
    const tG = 30;
    const tau = c > kH * closed.P ? 1.5 : (tL / V + (H * tG) / closed.L) / (1 / V + H / closed.L);
    let d = (c - ceq) * V * (1 - Math.exp(-dt / tau));
    d = Math.max(-nh, Math.min(max, d));
    if (Math.abs(d) <= 1e-15) continue;
    apply(d);
    gas[g] = (gas[g] ?? 0) + d;
  }
}

/** Where the vapour pressure of the liquid reaches 1 atm. */
export function boilingPoint(m: Mixture): number {
  const { nw, ne } = volatiles(m);
  if (nw + ne <= 0) return Infinity;
  let lo = 250;
  let hi = 520;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    const p = partials(m, mid);
    if (p.pw + p.pe > 1) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

function removeEtOH(m: Mixture, n: number) {
  const aq = Math.min(n, m.aq.EtOH ?? 0);
  if (aq > 0) {
    m.aq.EtOH -= aq;
    if (m.aq.EtOH <= 1e-15) delete m.aq.EtOH;
    m.Hprev -= aq * COMPONENTS.EtOH.dHf;
  }
  const rest = n - aq;
  if (rest > 0) {
    addPhase(m, 'EtOH(l)', -rest);
    m.Hprev -= rest * PHASES['EtOH(l)'].dHf;
  }
}

/** Take vapour off the liquid: dw mol water, de mol ethanol. */
function vaporise(m: Mixture, dw: number, de: number, vapor: StepOut['vapor']) {
  const { nw, ne } = volatiles(m);
  dw = Math.max(0, Math.min(dw, nw));
  de = Math.max(0, Math.min(de, ne));
  m.water -= dw;
  m.Hprev -= dw * DH_WATER;
  if (m.water < 1e-9) m.water = 0;
  if (de > 0) removeEtOH(m, de);
  vapor.H2O += dw;
  vapor.EtOH += de;
}

/** Above the boiling point the extra heat boils liquid off at the vapour composition. */
function boilOff(m: Mixture, C: number, vapor: StepOut['vapor']): boolean {
  const p0 = partials(m, m.T);
  if (p0.pw + p0.pe < 1) return false;
  const Tb = boilingPoint(m);
  if (!(m.T > Tb)) return false;
  const { pw, pe } = partials(m, Tb);
  const P = pw + pe;
  if (P <= 0) return false;
  const yw = pw / P;
  const ye = pe / P;
  const L = yw * latent(Tb) + ye * L_ETOH;
  const n = ((m.T - Tb) * C) / (L * 1000);
  const { nw, ne } = volatiles(m);
  // what boils off is capped by what is there; the heat left over stays in the residue
  const f = Math.min(1, yw > 0 ? nw / (n * yw) : Infinity, ye > 0 ? ne / (n * ye) : Infinity);
  vaporise(m, n * yw * f, n * ye * f, vapor);
  m.T = f < 1 ? Tb + (m.T - Tb) * (1 - f) : Tb;
  return true;
}

/** Thermal decompositions of solids (e.g. Cu(OH)2 -> CuO + H2O). */
function decompose(m: Mixture, dt: number, gas: Record<string, number>): boolean {
  let changed = false;
  for (const [id, a] of Object.entries(m.phases)) {
    const d = PHASES[id].decomp;
    if (!d || a.n <= 0) continue;
    const k = d.k25 * arrhenius(m.T, d.Ea * 1000);
    // slower than a part in ten million per step: nothing to see within an experiment
    if (k * dt < 1e-7) continue;
    const r = a.n * (1 - Math.exp(-k * dt));
    if (r <= 1e-15) continue;
    addPhase(m, id, -r);
    addPhase(m, d.to, r * d.ratio, a.sus);
    m.water += r * d.water;
    for (const [g, n] of Object.entries(d.gas ?? {})) gas[g] = (gas[g] ?? 0) + r * n;
    changed = true;
  }
  return changed;
}

export function stepMixture(m: Mixture, env: StepEnv): StepOut {
  const { dt, stir } = env;
  const gas: Record<string, number> = {};
  const C = () => heatCap(m) + env.Cvessel;

  // heat in and out
  m.T += ((env.heatW + env.hA * (env.Tamb - m.T)) * dt) / C();

  // evaporation below the boiling point, boiling above it
  const vapor = { H2O: 0, EtOH: 0 };
  m.boiling = false;
  if (!env.closed) {
    const { pw, pe } = partials(m, m.T);
    const P = pw + pe;
    if (P > 0) {
      const s = P > 1 ? 1 / P : 1;
      const kf = (3e-4 * env.topArea * dt) / M_WATER;
      const before = { ...vapor };
      vaporise(m, kf * pw * s, kf * pe * s, vapor);
      const L = (vapor.H2O - before.H2O) * latent(m.T) + (vapor.EtOH - before.EtOH) * L_ETOH;
      m.T -= (L * 1000) / Math.max(1, C());
    }
    if (boilOff(m, C(), vapor)) m.boiling = true;
  }

  // gas bubbled in that goes on through: it leaves with the rest, but was not given off here
  const thru: Record<string, number> = {};
  if (env.gasIn) absorb(m, env.gasIn, gas, thru);
  mixLiquids(m, dt, stir);
  solubility(m, dt, stir);
  let reacted = kinetics(m, dt, stir, gas);
  if (decompose(m, dt, gas)) reacted = true;
  if (runCustom(m, BUILTIN, dt, stir, gas, arrhenius, true)) reacted = true;
  if (env.reactions?.length && runCustom(m, env.reactions, dt, stir, gas, arrhenius)) reacted = true;
  // what reacted may now come out of solution or let more dissolve
  if (reacted) solubility(m, dt, stir);
  if (env.closed) exchange(m, env.closed, dt, stir, gas);
  else outgas(m, dt, stir, gas);

  // settle or stir up
  for (const [id, a] of Object.entries(m.phases)) {
    const p = PHASES[id];
    if (p.state !== 's') continue;
    if (p.metal || p.catalyst) a.sus = 0;
    else if (stir && m.water > 0) a.sus += (1 - a.sus) * (1 - Math.exp(-dt / 2));
    else a.sus *= Math.exp((-dt * (1 + (env.spin ?? 0))) / (p.settle ?? 120 / p.rho));
  }

  // reaction heat: what the enthalpy dropped by, with escaping gas counted at its own ΔHf
  const sp = speciate(m);
  m.h = sp?.h ?? m.h;
  let Hgas = 0;
  for (const [g, n] of Object.entries(gas)) Hgas += n * (GASES[g]?.dHf ?? 0);
  const Hnow = enthalpy(m, sp);
  const q = m.Hprev - (Hnow + Hgas);
  m.T += (q * 1000) / Math.max(1, C());
  m.Hprev = Hnow;

  // a hot reaction can push past boiling
  if (!env.closed && boilOff(m, C(), vapor)) m.boiling = true;

  let total = 0;
  for (const [g, n] of Object.entries(gas)) {
    const made = n - (thru[g] ?? 0);
    if (made > 1e-15) m.gasTotal[g] = (m.gasTotal[g] ?? 0) + made;
    total += Math.max(0, n);
  }
  m.gasRate = total / dt;
  return { gas, vapor };
}

// ---- moving matter between containers ----

/** Add one mixture to another (sensible heat mixes; reaction heat comes in the next step). */
export function mixInto(dst: Mixture, src: Mixture, CvesselDst = 0) {
  const c1 = heatCap(dst) + CvesselDst;
  const c2 = heatCap(src);
  if (c1 + c2 > 0) dst.T = (dst.T * c1 + src.T * c2) / (c1 + c2);
  dst.Hprev += enthalpy(src);
  dst.water += src.water;
  dst.H += src.H;
  for (const [k, n] of Object.entries(src.aq)) dst.aq[k] = (dst.aq[k] ?? 0) + n;
  for (const [id, p] of Object.entries(src.phases)) addPhase(dst, id, p.n, p.sus);
}

/**
 * Take a share of the pourable contents: the aqueous phase, undissolved liquids and suspended solids.
 * Settled solids stay unless `withSettled`.
 */
export function takeLiquid(m: Mixture, share: number, withSettled = false): Mixture {
  const f = Math.max(0, Math.min(1, share));
  const out: Mixture = { ...cloneMixture(m), water: m.water * f, H: m.H * f, aq: {}, phases: {}, gasTotal: {}, spilled: 0, gasRate: 0 };
  for (const [k, n] of Object.entries(m.aq)) {
    out.aq[k] = n * f;
    m.aq[k] = n * (1 - f);
  }
  m.water *= 1 - f;
  m.H *= 1 - f;
  for (const [id, p] of Object.entries(m.phases)) {
    const d = PHASES[id];
    const movable = d.state === 'l' ? p.n : p.n * (withSettled ? 1 : p.sus);
    const n = movable * f;
    if (n <= 0) continue;
    out.phases[id] = { n, sus: d.state === 'l' ? 1 : 1 };
    p.n -= n;
    if (d.state === 's' && !withSettled && p.n > 0) p.sus = Math.max(0, (p.sus * (p.n + n) - n) / p.n);
    if (p.n <= 1e-15) delete m.phases[id];
  }
  out.Hprev = enthalpy(out);
  m.Hprev = enthalpy(m);
  return out;
}

/** Reset the heat bookkeeping after an edit that is not a reaction. */
export const settle = (m: Mixture) => {
  m.Hprev = enthalpy(m);
};

export const waterML = (m: Mixture) => (m.water * M_WATER) / 0.997;

/**
 * Liquid running through a filter: a share of the liquid (dissolved matter and pure liquids) leaves,
 * every solid stays behind on the paper.
 */
export function filterLiquid(m: Mixture, share: number): Mixture {
  const solids: Mixture['phases'] = {};
  for (const [id, p] of Object.entries(m.phases)) if (PHASES[id]?.state === 's') {
    solids[id] = p;
    delete m.phases[id];
  }
  const out = takeLiquid(m, share);
  for (const [id, p] of Object.entries(solids)) {
    p.sus = 0;
    m.phases[id] = p;
  }
  m.Hprev = enthalpy(m);
  return out;
}
