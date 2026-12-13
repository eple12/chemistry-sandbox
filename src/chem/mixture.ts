// A container's contents and everything read from them: species, pH, enthalpy, colour, volume, mass.
import { COMPONENTS, DH_OH, DH_WATER, GASES, kspFrom, M_H, M_WATER, onDataChange, PHASES, type Component, type RGB } from './data';

export const R_GAS = 8.314;
export const T0 = 298.15;
const WATER_RHO = 0.997;

export interface PhaseAmt {
  /** mol */
  n: number;
  /** Share held up in the liquid (0 = settled at the bottom). */
  sus: number;
}

export interface Mixture {
  /** mol of water (all of it is the solvent). */
  water: number;
  /** Proton excess over the reference species, mol. */
  H: number;
  /** Dissolved component totals, mol. */
  aq: Record<string, number>;
  /** Undissolved solids and pure liquids, by phase id. */
  phases: Record<string, PhaseAmt>;
  /** K */
  T: number;
  /** Enthalpy the contents had before the current step, kJ (bookkeeping for reaction heat). */
  Hprev: number;
  /** Gas given off in the last step, mol/s (for bubbles). */
  gasRate: number;
  /** Gas given off so far, mol, by gas. */
  gasTotal: Record<string, number>;
  boiling: boolean;
  /** Liquid lost over the rim so far, mL. */
  spilled: number;
  /** Cached [H+], mol/L. */
  h: number;
}

export const emptyMixture = (): Mixture => ({
  water: 0,
  H: 0,
  aq: {},
  phases: {},
  T: T0,
  Hprev: 0,
  gasRate: 0,
  gasTotal: {},
  boiling: false,
  spilled: 0,
  h: 1e-7,
});

export const cloneMixture = (m: Mixture): Mixture => ({
  ...m,
  aq: { ...m.aq },
  phases: Object.fromEntries(Object.entries(m.phases).map(([k, v]) => [k, { ...v }])),
  gasTotal: { ...m.gasTotal },
});

/** van 't Hoff: K at T from K at 25 °C and the reaction enthalpy (kJ/mol). */
export const vantHoff = (K25: number, dH: number, T: number) => K25 * Math.exp((-dH * 1000) / R_GAS * (1 / T - 1 / T0));

/** Water's ion product: its ΔH falls as it warms (ΔCp about -224 J/(mol K)), pKw 12.26 at 100 °C. */
export const Kw = (T: number) => vantHoff(1.008e-14, DH_OH - DH_WATER, T) * Math.exp((-224 / R_GAS) * (Math.log(T / T0) + T0 / T - 1));

/** Volume of the aqueous phase, L (0 when there is no water). */
export function aqueousL(m: Mixture): number {
  if (m.water <= 1e-9) return 0;
  let mL = (m.water * M_WATER) / WATER_RHO;
  for (const [k, n] of Object.entries(m.aq)) {
    const v = COMPONENTS[k]?.vol;
    if (v) mL += n * v;
  }
  return mL / 1000;
}

/** Everything that pours: aqueous phase plus undissolved liquids, mL. */
export function liquidML(m: Mixture): number {
  let mL = aqueousL(m) * 1000;
  for (const [id, p] of Object.entries(m.phases)) {
    const d = PHASES[id];
    if (d.state === 'l') mL += (p.n * d.M) / d.rho;
  }
  return mL;
}

/** Settled solid volume, mL (loose packing). */
export function solidML(m: Mixture, settledOnly = true): number {
  let mL = 0;
  for (const [id, p] of Object.entries(m.phases)) {
    const d = PHASES[id];
    if (d.state !== 's') continue;
    mL += ((p.n * d.M) / d.rho) * (settledOnly ? 1 - p.sus : 1) * 1.8;
  }
  return mL;
}

/** Mass of the contents, g. */
export function massG(m: Mixture): number {
  let g = m.water * M_WATER + m.H * M_H;
  for (const [k, n] of Object.entries(m.aq)) g += n * (COMPONENTS[k]?.M ?? 0);
  for (const [id, p] of Object.entries(m.phases)) g += p.n * PHASES[id].M;
  return Math.max(0, g);
}

/** Heat capacity of the contents, J/K. */
export function heatCap(m: Mixture): number {
  let c = m.water * 75.3;
  for (const [id, p] of Object.entries(m.phases)) {
    const d = PHASES[id];
    c += p.n * d.M * (d.state === 'l' ? 1.8 : d.metal ? 0.4 : 0.8);
  }
  return c;
}

// ---- speciation ----

export interface Spec {
  /** L */
  V: number;
  h: number;
  pH: number;
  /** Free species concentrations, mol/L, by species name. */
  c: Record<string, number>;
}

interface WeakRun {
  comp: Component;
  C: number;
  K: number[];
}

/** Fractions of each species of a weak system at [H+] = h (most protonated first). */
function fractions(K: number[], h: number): number[] {
  // a_k proportional to prod_{i<k} K_i / h^k, computed in a stable way
  const n = K.length + 1;
  const w = new Array(n);
  w[0] = 1;
  for (let k = 1; k < n; k++) w[k] = (w[k - 1] * K[k - 1]) / h;
  let s = 0;
  for (const x of w) s += x;
  if (!Number.isFinite(s)) {
    // h tiny: everything sits in the last forms; renormalise from the top
    const out = new Array(n).fill(0);
    out[n - 1] = 1;
    return out;
  }
  return w.map((x) => x / s);
}

const weakK = (c: Component, T: number) =>
  c.weak!.pKa.map((pKa, i) => vantHoff(10 ** -pKa, c.weak!.species[i + 1].dHf - c.weak!.species[i].dHf, T));

/** Free metal ion from its total C, when C = M d + 2 D M^2 (d: 1 and the single-ion complexes over M,
 *  D: the dimer over M^2). */
function freeIon(C: number, d: number, D: number): number {
  if (D <= 0) return C / d;
  return (2 * C) / (d + Math.sqrt(d * d + 8 * D * C));
}

/** Solve the proton balance for [H+]. */
export function solveH(m: Mixture, V: number, T: number): number {
  const kw = Kw(T);
  const Hc = m.H / V;
  const runs: WeakRun[] = [];
  const hyd: { C: number; n: number; beta: number; K: number; K22: number; amm: number }[] = [];
  for (const [k, n] of Object.entries(m.aq)) {
    const comp = COMPONENTS[k];
    if (comp?.weak && n > 0) runs.push({ comp, C: n / V, K: weakK(comp, T) });
  }
  // free NH3 hardly moves the pH of a metal ion's equilibria, so take it once at the current pH
  let nh3 = 0;
  for (const [k, n] of Object.entries(m.aq)) {
    const comp = COMPONENTS[k];
    if (!(comp?.hydroxo || comp?.hydrolysis) || n <= 0) continue;
    if (!nh3 && m.aq.NH3) nh3 = speciateNH3(m, V, T, m.h || 1e-7);
    hyd.push({
      C: n / V,
      n: comp.hydroxo?.n ?? 0,
      beta: comp.hydroxo?.beta ?? 0,
      K: comp.hydrolysis ? 10 ** -comp.hydrolysis.pK : 0,
      K22: comp.hydrolysis?.dimer ? 10 ** -comp.hydrolysis.dimer.pK : 0,
      amm: comp.ammine ? comp.ammine.beta * nh3 ** comp.ammine.n : 0,
    });
  }
  const g = (h: number) => {
    let s = h - kw / h - Hc;
    // each hydroxo complex holds n OH-, the hydrolysed aqua ion one, the dimer two
    if (hyd.length) {
      const oh = kw / h;
      for (const x of hyd) {
        const b = x.n ? x.beta * oh ** x.n : 0;
        const q = x.K / h;
        const D = x.K22 / (h * h);
        const M = freeIon(x.C, 1 + b + q + x.amm, D);
        s -= M * (x.n * b + q) + 2 * D * M * M;
      }
    }
    for (const r of runs) {
      const a = fractions(r.K, h);
      let p = 0;
      for (let i = 0; i < a.length; i++) p += a[i] * r.comp.weak!.species[i].p;
      s += r.C * p;
    }
    return s;
  };
  // g rises with h: bracket around the last answer, widen if needed, then close in
  const G = (x: number) => g(10 ** x);
  const x0 = Math.log10(Math.min(30, Math.max(1e-16, m.h || 1e-7)));
  let a = Math.max(-16, x0 - 0.4);
  let b = Math.min(1.5, x0 + 0.4);
  let fa = G(a);
  let fb = G(b);
  while (fa > 0 && a > -16) {
    b = a;
    fb = fa;
    a = Math.max(-16, a - 3);
    fa = G(a);
  }
  while (fb < 0 && b < 1.5) {
    a = b;
    fa = fb;
    b = Math.min(1.5, b + 3);
    fb = G(b);
  }
  if (fa >= 0) return 10 ** a;
  if (fb <= 0) return 10 ** b;
  return 10 ** findRoot(G, a, b, fa, fb, 1e-9);
}

/**
 * Root of f between a and b (f(a), f(b) of opposite signs): false position with the Illinois
 * correction, falling back to halving when the bracket stops shrinking.
 */
export function findRoot(f: (x: number) => number, a: number, b: number, fa: number, fb: number, tol: number, maxIt = 80): number {
  const finite = (v: number) => (v === Infinity ? 1e6 : v === -Infinity ? -1e6 : v);
  fa = finite(fa);
  fb = finite(fb);
  let side = 0;
  let width = Math.abs(b - a);
  for (let i = 0; i < maxIt && Math.abs(b - a) > tol; i++) {
    let c = (a * fb - b * fa) / (fb - fa);
    // every third step, make sure the bracket has at least halved
    if (i % 3 === 2) {
      if (Math.abs(b - a) > width / 2) c = (a + b) / 2;
      width = Math.abs(b - a);
    }
    if (!Number.isFinite(c) || c <= Math.min(a, b) || c >= Math.max(a, b)) c = (a + b) / 2;
    const fc = finite(f(c));
    if (fc === 0) return c;
    if (fc * fb > 0) {
      b = c;
      fb = fc;
      if (side === -1) fa /= 2;
      side = -1;
    } else {
      a = c;
      fa = fc;
      if (side === 1) fb /= 2;
      side = 1;
    }
  }
  return (a + b) / 2;
}

/** Free NH3, mol/L, at a given [H+]. */
function speciateNH3(m: Mixture, V: number, T: number, h: number): number {
  const comp = COMPONENTS.NH3;
  if (!comp?.weak) return 0;
  const a = fractions(weakK(comp, T), h);
  const i = comp.weak.species.findIndex((s) => s.name === 'NH3');
  return i < 0 ? 0 : (a[i] * (m.aq.NH3 ?? 0)) / V;
}

/** Free species of the aqueous phase. With h given, the proton balance is not solved again. */
export function speciate(m: Mixture, hGiven?: number): Spec | null {
  const V = aqueousL(m);
  if (V <= 0) return null;
  const T = m.T;
  const h = hGiven ?? solveH(m, V, T);
  const c: Record<string, number> = { 'H+': h, 'OH-': Kw(T) / h };
  // weak systems first: free NH3 is needed for the ammine complexes
  for (const [k, n] of Object.entries(m.aq)) {
    const comp = COMPONENTS[k];
    if (!comp?.weak) continue;
    const a = fractions(weakK(comp, T), h);
    comp.weak.species.forEach((s, i) => (c[s.name] = (a[i] * n) / V));
  }
  const nh3 = c['NH3'] ?? 0;
  const oh = c['OH-'];
  for (const [k, n] of Object.entries(m.aq)) {
    const comp = COMPONENTS[k];
    if (!comp || comp.weak) continue;
    const tot = n / V;
    const a = comp.ammine && nh3 > 0 ? comp.ammine.beta * nh3 ** comp.ammine.n : 0;
    const b = comp.hydroxo ? comp.hydroxo.beta * oh ** comp.hydroxo.n : 0;
    const q = comp.hydrolysis ? 10 ** -comp.hydrolysis.pK / h : 0;
    const dim = comp.hydrolysis?.dimer;
    const D = dim ? 10 ** -dim.pK / (h * h) : 0;
    if (a + b + q > 0) {
      const M = freeIon(tot, 1 + a + b + q, D);
      c[k] = M;
      if (a) c[comp.ammine!.name] = M * a;
      if (b) c[comp.hydroxo!.name] = M * b;
      if (q) c[comp.hydrolysis!.name] = M * q;
      if (D) c[dim!.name] = D * M * M;
    } else c[k] = tot;
  }
  return { V, h, pH: -Math.log10(h), c };
}

// ---- enthalpy ----

/** ΔHf of a named free species, kJ/mol. */
export function speciesDHf(name: string): number {
  if (name === 'H+') return 0;
  if (name === 'OH-') return DH_OH;
  const comp = COMPONENTS[name];
  if (comp) return comp.dHf;
  for (const c of Object.values(COMPONENTS)) {
    const s = c.weak?.species.find((q) => q.name === name);
    if (s) return s.dHf;
  }
  return 0;
}

/** Total enthalpy of the contents relative to the elements, kJ. Reaction heat is the drop in this. */
export function enthalpy(m: Mixture, sp?: Spec | null): number {
  let H = m.water * DH_WATER;
  for (const [id, p] of Object.entries(m.phases)) H += p.n * PHASES[id].dHf;
  const s = sp === undefined ? speciate(m) : sp;
  for (const [k, n] of Object.entries(m.aq)) {
    const comp = COMPONENTS[k];
    if (!comp) continue;
    if (comp.weak && s) {
      for (const q of comp.weak.species) H += (s.c[q.name] ?? 0) * s.V * q.dHf;
    } else H += n * comp.dHf;
  }
  // OH- is water less a proton: its formation from water costs the neutralisation enthalpy
  if (s) H += (s.c['OH-'] ?? 0) * s.V * (DH_OH - DH_WATER);
  // ethanol gives off its full heat of solution only when dilute; in a strong mixture much less.
  // Fits the measured heat of mixing with water to within about 1 kJ per mol of ethanol at any ratio.
  const e = m.aq.EtOH ?? 0;
  if (e > 0 && PHASES['EtOH(l)'] && COMPONENTS.EtOH) {
    const x = e / (e + m.water);
    H += e * (PHASES['EtOH(l)'].dHf - COMPONENTS.EtOH.dHf) * (1 - (1 - x) ** 4.5);
  }
  return H;
}

/** ΔH of dissolving one formula unit of a phase into its free ions, kJ/mol. */
export function dissolutionDH(id: string): number {
  const d = PHASES[id];
  if (!d.ions) return 0;
  let h = -d.dHf;
  let oh = 0;
  for (const [ion, nu] of d.ions) {
    h += nu * speciesDHf(ion);
    if (ion === 'OH-') oh += nu;
  }
  h += ((d.comps.H2O ?? 0) - oh) * DH_WATER;
  return h;
}

const kspCache = new Map<string, number>();
onDataChange(() => kspCache.clear());
/** Solubility at t °C from a table: straight between points, carried on along the end segments. */
function solAt(c: readonly [number, number][], t: number): number {
  let i = 0;
  while (i < c.length - 2 && t > c[i + 1][0]) i++;
  const [t0, g0] = c[i];
  const [t1, g1] = c[i + 1];
  return Math.max(0.05 * c[0][1], g0 + ((g1 - g0) * (t - t0)) / (t1 - t0));
}

export function ksp(id: string, T: number): number {
  const d = PHASES[id];
  if (!d.ksp) return Infinity;
  if (d.solCurve && d.solM && d.ions) return kspFrom(solAt(d.solCurve, T - 273.15), d.solM, d.ions.map((i) => i[1]));
  let dH = kspCache.get(id);
  if (dH === undefined) {
    dH = dissolutionDH(id);
    kspCache.set(id, dH);
  }
  return vantHoff(d.ksp, dH, T);
}

// ---- colour ----

const PATH_CM = 2;
const WATER_TINT: RGB = [206, 229, 246];

const hexRGB = (hex: number): RGB => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

function univAbs(table: readonly [number, number][], pH: number): RGB {
  let a = table[0];
  let b = table[table.length - 1];
  if (pH <= a[0]) b = a;
  else if (pH >= b[0]) a = b;
  else
    for (let i = 0; i + 1 < table.length; i++)
      if (pH >= table[i][0] && pH <= table[i + 1][0]) {
        a = table[i];
        b = table[i + 1];
        break;
      }
  const f = b[0] === a[0] ? 0 : (pH - a[0]) / (b[0] - a[0]);
  const ca = hexRGB(a[1]);
  const cb = hexRGB(b[1]);
  return [0, 1, 2].map((i) => -Math.log10(Math.max(0.03, (ca[i] + (cb[i] - ca[i]) * f) / 255))) as unknown as RGB;
}

/** What the liquid looks like, 0..255 per channel, and how cloudy it is (0..1). */
/** Absorbance per cm of light path in the red, green and blue, from what is dissolved. */
export function absorbanceRGB(m: Mixture, sp: Spec | null): [number, number, number] {
  const A: [number, number, number] = [0, 0, 0];
  if (sp) {
    for (const [k, comp] of Object.entries(COMPONENTS)) {
      const n = m.aq[k];
      if (!n) continue;
      if (comp.eps) for (let i = 0; i < 3; i++) A[i] += comp.eps[i] * (sp.c[k] ?? 0);
      if (comp.ammine?.eps) for (let i = 0; i < 3; i++) A[i] += comp.ammine.eps[i] * (sp.c[comp.ammine.name] ?? 0);
      const ind = comp.indicator;
      if (ind) {
        const c = n / sp.V;
        if ('table' in ind) {
          const a = univAbs(ind.table, sp.pH);
          for (let i = 0; i < 3; i++) A[i] += (a[i] * (c / 5e-6) * 0.6) / PATH_CM;
        } else {
          const f = 1 / (1 + 10 ** (ind.pKa - sp.pH));
          for (let i = 0; i < 3; i++) A[i] += (ind.acid[i] * (1 - f) + ind.base[i] * f) * c;
        }
      }
    }
  }
  return A;
}

/** Suspended solids, g per litre of liquid. */
export function suspendedGL(m: Mixture, sp: Spec | null): number {
  let g = 0;
  for (const [id, p] of Object.entries(m.phases)) {
    const d = PHASES[id];
    if (d.state === 's' && p.sus > 0) g += p.n * d.M * p.sus;
  }
  const V = sp?.V ?? liquidML(m) / 1000;
  return V > 0 ? g / V : 0;
}

export function liquidColor(m: Mixture, sp: Spec | null): { rgb: RGB; cloud: number; cloudRGB: RGB } {
  const A = absorbanceRGB(m, sp).map((a) => a * PATH_CM);
  let rgb = [0, 1, 2].map((i) => WATER_TINT[i] * 10 ** -Math.min(4, A[i])) as unknown as RGB;
  // undissolved liquids alone (no water): their own colour
  if (!sp) {
    const liq = Object.entries(m.phases).find(([id]) => PHASES[id].state === 'l');
    if (liq) rgb = hexRGB(PHASES[liq[0]].color);
  }
  // suspended solids
  let gL = 0;
  const mix = [0, 0, 0];
  const V = sp?.V ?? liquidML(m) / 1000;
  for (const [id, p] of Object.entries(m.phases)) {
    const d = PHASES[id];
    if (d.state !== 's' || p.sus <= 0) continue;
    const g = p.n * d.M * p.sus;
    gL += g;
    const c = hexRGB(d.color);
    for (let i = 0; i < 3; i++) mix[i] += c[i] * g;
  }
  const cloudRGB = (gL > 0 ? mix.map((x) => x / gL) : [255, 255, 255]) as unknown as RGB;
  const cloud = V > 0 ? 1 - Math.exp(-2.5 * (gL / V)) : 0;
  return { rgb, cloud, cloudRGB };
}

export const gasMolarMass = (g: string) => GASES[g]?.M ?? 0;
