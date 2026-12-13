// Reactions the user writes: reactants -> products with a rate law. Heat follows from ΔHf of the species,
// through the same enthalpy bookkeeping as the built-in chemistry.
import { COMPONENTS, DH_OH, DH_WATER, GASES, M_WATER, onDataChange, PHASES } from './data';
import { aqueousL, speciate, type Mixture } from './mixture';
import { addComps, addPhase } from './process';

/**
 * A species in a reaction:
 *  'H+', 'OH-', 'H2O', a dissolved component id ('Cu2+', 'NH3', 'EtOH'), 'ph:' + phase id, 'g:' + gas id.
 */
export interface Term {
  sp: string;
  n: number;
  /** Order in the rate law; the coefficient when left out. For a solid it weighs its surface. */
  o?: number;
}

export interface CustomReaction {
  id: number;
  name: string;
  on: boolean;
  left: Term[];
  right: Term[];
  /** Rate constant at 25 °C: mol/(L s) divided by the concentration product. */
  k: number;
  /** Activation energy, kJ/mol. */
  Ea: number;
  /**
   * Standard Gibbs energy of reaction at 25 °C, kJ/mol. Optional: given, the reaction also runs back and
   * settles where Q = K, K = exp(-ΔG°/RT) at 25 °C and moving with temperature by van 't Hoff (ΔH from ΔHf).
   * The way back has rate constant k/K and the product coefficients as orders. Left out: forward only.
   */
  dG?: number;
}

/** Whether a reaction runs back as well: a ΔG° given, and no gas among the products (gas leaves). */
export const reversible = (r: CustomReaction) => r.dG !== undefined && Number.isFinite(r.dG) && !r.right.some((t) => kindOf(t.sp) === 'gas');

/** K at 25 °C from ΔG° in kJ/mol. */
export const kOf = (dG: number) => Math.exp((-dG * 1000) / (8.314 * 298.15));

export type Kind = 'aq' | 'phase' | 'gas' | 'proton' | 'hydroxide' | 'water';

export function kindOf(sp: string): Kind {
  if (sp === 'H+') return 'proton';
  if (sp === 'OH-') return 'hydroxide';
  if (sp === 'H2O') return 'water';
  if (sp.startsWith('ph:')) return 'phase';
  if (sp.startsWith('g:')) return 'gas';
  return 'aq';
}

/** Everything a term can name, for pickers. */
type Entry = { sp: string; label: string; group: string; name?: string };
let LIST: Entry[] | null = null;
export function speciesList(): Entry[] {
  if (LIST) return LIST;
  const out: Entry[] = [
    { sp: 'H+', label: 'H+', group: 'Dissolved' },
    { sp: 'OH-', label: 'OH-', group: 'Dissolved' },
    { sp: 'H2O', label: 'H2O', group: 'Dissolved' },
  ];
  // the user's substances: dissolved, and as the pure solid or liquid
  for (const p of Object.values(PHASES)) {
    if (!p.id.startsWith('my:')) continue;
    const c = p.id.slice(0, -2);
    if (COMPONENTS[c]) out.push({ sp: c, label: p.formula, group: 'My substances', name: p.name });
    out.push({ sp: 'ph:' + p.id, label: `${p.formula}(${p.state})`, group: 'My substances', name: p.name });
  }
  // and the user's gases: dissolved, and as the gas that leaves
  for (const g of Object.values(GASES)) {
    if (!g.id.startsWith('my:')) continue;
    if (g.comp && COMPONENTS[g.comp]) out.push({ sp: g.comp, label: g.label ?? g.id, group: 'My substances', name: g.name });
    out.push({ sp: 'g:' + g.id, label: `${g.label ?? g.id}(g)`, group: 'My substances', name: g.name });
  }
  for (const c of Object.values(COMPONENTS)) {
    if (c.indicator || c.id.startsWith('my:')) continue;
    const ref = c.label ?? (c.weak ? c.weak.species.find((s) => s.p === 0)?.name ?? c.id : c.id);
    out.push({ sp: c.id, label: ref, group: 'Dissolved' });
  }
  for (const p of Object.values(PHASES)) if (!p.as && !p.id.startsWith('my:')) out.push({ sp: 'ph:' + p.id, label: p.formula, group: p.state === 's' ? 'Solids' : 'Liquids' });
  for (const g of Object.keys(GASES)) if (!g.startsWith('my:')) out.push({ sp: 'g:' + g, label: g, group: 'Gases' });
  LIST = out;
  return out;
}

let KNOWN: Set<string> | null = null;
onDataChange(() => {
  LIST = null;
  KNOWN = null;
});
/** Whether a reaction can run: both sides filled with known species, no gas taken in, k set. */
export function reactionReady(r: CustomReaction, extra?: ReadonlySet<string>): boolean {
  KNOWN ??= new Set(speciesList().map((x) => x.sp));
  const ok = (t: Term) => (KNOWN!.has(t.sp) || !!extra?.has(t.sp)) && Number.isFinite(t.n) && t.n > 0;
  return (
    r.left.length > 0 &&
    r.right.length > 0 &&
    r.left.every((t) => ok(t) && kindOf(t.sp) !== 'gas') &&
    r.right.every(ok) &&
    Number.isFinite(r.k) &&
    r.k > 0 &&
    Number.isFinite(r.Ea)
  );
}

const chargeOf = (sp: string): number => {
  const k = kindOf(sp);
  if (k === 'proton') return 1;
  if (k === 'hydroxide') return -1;
  if (k !== 'aq') return 0;
  const c = COMPONENTS[sp];
  // weak systems are named by their reference species
  const name = c?.weak ? c.weak.species.find((s) => s.p === 0)?.name ?? sp : sp;
  const sign = (c: string) => (c === '+' ? 1 : -1);
  let m = /^[A-Z][a-z]?(\d)([+-])$/.exec(name);
  if (m) return sign(m[2]) * +m[1];
  m = / (\d*)([+-])$/.exec(name);
  if (m) return sign(m[2]) * (m[1] ? +m[1] : 1);
  m = /([+-])$/.exec(name);
  return m ? sign(m[1]) : 0;
};

export const massOf = (sp: string): number => {
  switch (kindOf(sp)) {
    case 'proton':
      return 1.008;
    case 'hydroxide':
      return 17.007;
    case 'water':
      return M_WATER;
    case 'phase':
      return PHASES[sp.slice(3)]?.M ?? 0;
    case 'gas':
      return GASES[sp.slice(2)]?.M ?? 0;
    default:
      return COMPONENTS[sp]?.M ?? 0;
  }
};

/** ΔHf of a term, kJ/mol. */
export const dHfOf = (sp: string): number => {
  switch (kindOf(sp)) {
    case 'proton':
      return 0;
    case 'hydroxide':
      return DH_OH;
    case 'water':
      return DH_WATER;
    case 'phase':
      return PHASES[sp.slice(3)]?.dHf ?? 0;
    case 'gas':
      return GASES[sp.slice(2)]?.dHf ?? 0;
    default:
      return COMPONENTS[sp]?.dHf ?? 0;
  }
};

/** Reaction enthalpy from the formation enthalpies, kJ per mol of reaction. */
export const deltaH = (r: Pick<CustomReaction, 'left' | 'right'>) =>
  r.right.reduce((a, t) => a + t.n * dHfOf(t.sp), 0) - r.left.reduce((a, t) => a + t.n * dHfOf(t.sp), 0);

export const labelOfSp = (sp: string) => speciesList().find((x) => x.sp === sp)?.label ?? sp;

/** Mass and charge balance, for the editor. */
export function balance(r: Pick<CustomReaction, 'left' | 'right'>) {
  let dm = 0;
  let dq = 0;
  let ml = 0;
  for (const t of r.left) {
    dm -= t.n * massOf(t.sp);
    ml += t.n * massOf(t.sp);
    dq -= t.n * chargeOf(t.sp);
  }
  for (const t of r.right) {
    dm += t.n * massOf(t.sp);
    dq += t.n * chargeOf(t.sp);
  }
  return { mass: ml > 0 ? Math.abs(dm) / ml < 0.003 : false, charge: Math.abs(dq) < 1e-6, dm, dq };
}

/** How much of a term is there, mol. */
function available(m: Mixture, t: Term, freeH: number, freeOH: number): number {
  switch (kindOf(t.sp)) {
    case 'proton':
      return freeH;
    case 'hydroxide':
      return freeOH;
    case 'water':
      return m.water;
    case 'phase':
      return m.phases[t.sp.slice(3)]?.n ?? 0;
    case 'gas':
      return 0;
    default:
      return m.aq[t.sp] ?? 0;
  }
}

function apply(m: Mixture, t: Term, sign: number, x: number, gas: Record<string, number>) {
  const n = sign * t.n * x;
  switch (kindOf(t.sp)) {
    case 'proton':
      m.H += n;
      break;
    case 'hydroxide':
      m.H -= n;
      m.water += n;
      break;
    case 'water':
      m.water += n;
      break;
    case 'phase':
      addPhase(m, t.sp.slice(3), n, n > 0 ? 1 : 0);
      break;
    case 'gas':
      if (n > 0) gas[t.sp.slice(2)] = (gas[t.sp.slice(2)] ?? 0) + n;
      break;
    default:
      addComps(m, { [t.sp]: 1 }, n);
  }
}

/** Cheap test before speciating: is every reactant there at all? */
function present(m: Mixture, t: Term): boolean {
  switch (kindOf(t.sp)) {
    case 'proton':
    case 'hydroxide':
      return m.water > 0;
    case 'water':
      return m.water > 0;
    case 'phase':
      return (m.phases[t.sp.slice(3)]?.n ?? 0) > 0;
    case 'gas':
      return false;
    default:
      return (m.aq[t.sp] ?? 0) > 0;
  }
}

export function runCustom(
  m: Mixture,
  list: readonly CustomReaction[],
  dt: number,
  stir: boolean,
  gas: Record<string, number>,
  arrhenius: (T: number, Ea?: number) => number,
  checked = false,
): boolean {
  let changed = false;
  let sp: ReturnType<typeof speciate> | undefined;
  for (const r of list) {
    if (!r.on || (!checked && !reactionReady(r))) continue;
    if (reversible(r) && aqueousL(m) > 0) {
      if (!r.left.every((t) => present(m, t)) && !r.right.every((t) => present(m, t))) continue;
      if (sp === undefined) sp = speciate(m);
      if (sp && runBothWays(m, r, sp, dt, stir, gas, arrhenius)) {
        changed = true;
        sp = undefined;
      }
      continue;
    }
    if (!r.left.every((t) => present(m, t))) continue;
    const V = aqueousL(m);
    if (sp === undefined) sp = V > 0 ? speciate(m) : null;
    const freeH = sp ? sp.c['H+'] * sp.V : 0;
    const freeOH = sp ? sp.c['OH-'] * sp.V : 0;
    // stirring speeds a reaction at a solid's surface, not one in solution
    const hetero = r.left.some((t) => kindOf(t.sp) === 'phase');
    let rate = r.k * arrhenius(m.T, r.Ea * 1000) * (stir && hetero ? 1.5 : 1);
    let cap = Infinity;
    for (const t of r.left) {
      const have = available(m, t, freeH, freeOH);
      if (have <= 0) {
        rate = 0;
        break;
      }
      const kind = kindOf(t.sp);
      const o = t.o ?? t.n;
      if (kind === 'aq' || kind === 'proton' || kind === 'hydroxide') {
        if (!sp) {
          rate = 0;
          break;
        }
        const free = kind === 'aq' ? sp.c[t.sp] ?? have / sp.V : have / sp.V;
        rate *= free ** o;
        cap = Math.min(cap, (have * 0.5) / t.n);
      } else {
        if (kind === 'phase' && t.o !== undefined) {
          const p = PHASES[t.sp.slice(3)];
          rate *= ((have * p.M) ** (2 / 3) * (p.surface ?? 1)) ** t.o;
        }
        cap = Math.min(cap, have / t.n);
      }
    }
    if (rate <= 0) continue;
    // mol/(L s) times the volume, or a solid-only reaction per mol of solid present
    const x = Math.min(cap, rate * (V > 0 ? V : 1) * dt);
    if (!(x > 1e-15)) continue;
    for (const t of r.left) apply(m, t, -1, x, gas);
    for (const t of r.right) apply(m, t, 1, x, gas);
    changed = true;
    sp = undefined;
  }
  return changed;
}

type Sp = NonNullable<ReturnType<typeof speciate>>;

/** What one side brings to its rate: a factor for solids, the dissolved concentrations and orders, how much can go. */
function sideOf(m: Mixture, terms: readonly Term[], sp: Sp, orders: boolean) {
  const freeH = sp.c['H+'] * sp.V;
  const freeOH = sp.c['OH-'] * sp.V;
  let k = 1;
  let cap = Infinity;
  const aq: { sp: string; o: number }[] = [];
  for (const t of terms) {
    const have = available(m, t, freeH, freeOH);
    const kind = kindOf(t.sp);
    if (kind === 'aq' || kind === 'proton' || kind === 'hydroxide') {
      aq.push({ sp: t.sp, o: orders ? (t.o ?? t.n) : t.n });
      cap = Math.min(cap, (have * 0.5) / t.n);
    } else {
      // a solid or water: there or not; a solid with an order set weighs its surface
      if (have <= 0) k = 0;
      else if (orders && kind === 'phase' && t.o !== undefined) {
        const p = PHASES[t.sp.slice(3)];
        k *= ((have * p.M) ** (2 / 3) * (p.surface ?? 1)) ** t.o;
      }
      cap = Math.min(cap, have / t.n);
    }
  }
  return { k, cap, aq };
}

const concOf = (sp: Sp, m: Mixture, s: string) => (s === 'H+' || s === 'OH-' ? sp.c[s] : (sp.c[s] ?? (m.aq[s] ?? 0) / sp.V));

/**
 * A reaction with a ΔG°: forward at k, back at k/K. One step moves it by the net rate, but never past the
 * point where the two rates meet, so it settles at Q = K instead of swinging round it.
 */
function runBothWays(
  m: Mixture,
  r: CustomReaction,
  sp: Sp,
  dt: number,
  stir: boolean,
  gas: Record<string, number>,
  arrhenius: (T: number, Ea?: number) => number,
): boolean {
  const V = sp.V;
  const hetero = [...r.left, ...r.right].some((t) => kindOf(t.sp) === 'phase');
  const kf = r.k * arrhenius(m.T, r.Ea * 1000) * (stir && hetero ? 1.5 : 1);
  const K = kOf(r.dG!) * arrhenius(m.T, deltaH(r) * 1000);
  const kr = K > 0 ? kf / K : Infinity;
  const F = sideOf(m, r.left, sp, true);
  const B = sideOf(m, r.right, sp, false);
  // concentrations now, and how each moves per mol/L the reaction goes forward
  const c: Record<string, number> = {};
  const nu: Record<string, number> = {};
  for (const t of r.left) if (kindOf(t.sp) !== 'phase' && kindOf(t.sp) !== 'water') (c[t.sp] = concOf(sp, m, t.sp)), (nu[t.sp] = (nu[t.sp] ?? 0) - t.n);
  for (const t of r.right) if (kindOf(t.sp) !== 'phase' && kindOf(t.sp) !== 'water') (c[t.sp] = concOf(sp, m, t.sp)), (nu[t.sp] = (nu[t.sp] ?? 0) + t.n);
  const at = (s: string, x: number) => Math.max(0, c[s] + nu[s] * x);
  // orders set on the left away from their coefficients: the back rate takes [R]^(o - n) as well
  const extra: { sp: string; o: number }[] = [];
  for (const t of r.left) {
    const k = kindOf(t.sp);
    if ((k === 'aq' || k === 'proton' || k === 'hydroxide') && t.o !== undefined && t.o !== t.n) extra.push({ sp: t.sp, o: t.o - t.n });
  }
  const net = (x: number) => {
    let f = kf * F.k;
    for (const a of F.aq) f *= at(a.sp, x) ** a.o;
    let b = Number.isFinite(kr) ? kr * B.k : 0;
    for (const a of B.aq) b *= at(a.sp, x) ** a.o;
    for (const a of extra) b *= Math.max(at(a.sp, x), 1e-30) ** a.o;
    return f - b;
  };
  const r0 = net(0);
  if (!(Math.abs(r0) > 0)) return false;
  // mol/L, forward positive; held to what either side has to give
  let x = r0 * dt;
  x = x > 0 ? Math.min(x, F.cap / V) : Math.max(x, -B.cap / V);
  if (Math.sign(net(x)) === -Math.sign(r0)) {
    let lo = 0;
    let hi = x;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (Math.sign(net(mid)) === Math.sign(r0)) lo = mid;
      else hi = mid;
    }
    x = lo;
  }
  const mol = x * V;
  if (!(Math.abs(mol) > 1e-15)) return false;
  const sign = mol > 0 ? 1 : -1;
  for (const t of r.left) apply(m, t, -sign, Math.abs(mol), gas);
  for (const t of r.right) apply(m, t, sign, Math.abs(mol), gas);
  return true;
}

/** Redox the built-in chemistry runs everywhere, written as reactions with their own rate laws. */
export const BUILTIN: readonly CustomReaction[] = [
  {
    id: -1,
    name: 'Copper in dilute nitric acid',
    on: true,
    left: [{ sp: 'ph:Cu', n: 3, o: 1 }, { sp: 'H+', n: 8, o: 1 }, { sp: 'NO3-', n: 2, o: 1 }],
    right: [{ sp: 'Cu2+', n: 3 }, { sp: 'g:NO', n: 2 }, { sp: 'H2O', n: 4 }],
    k: 1.5e-4,
    Ea: 40,
  },
  {
    id: -2,
    name: 'Permanganate and iron(II)',
    on: true,
    left: [{ sp: 'MnO4-', n: 1, o: 1 }, { sp: 'Fe2+', n: 5, o: 1 }, { sp: 'H+', n: 8, o: 0 }],
    right: [{ sp: 'Mn2+', n: 1 }, { sp: 'Fe3+', n: 5 }, { sp: 'H2O', n: 4 }],
    k: 2e4,
    Ea: 30,
  },
  {
    id: -3,
    name: 'Permanganate and peroxide',
    on: true,
    left: [{ sp: 'MnO4-', n: 2, o: 1 }, { sp: 'H2O2', n: 5, o: 1 }, { sp: 'H+', n: 6, o: 0 }],
    right: [{ sp: 'Mn2+', n: 2 }, { sp: 'g:O2', n: 5 }, { sp: 'H2O', n: 8 }],
    k: 200,
    Ea: 40,
  },
  {
    id: -4,
    name: 'Peroxide and iodide in acid',
    on: true,
    left: [{ sp: 'H2O2', n: 1, o: 1 }, { sp: 'I-', n: 2, o: 1 }, { sp: 'H+', n: 2, o: 1 }],
    right: [{ sp: 'I2', n: 1 }, { sp: 'H2O', n: 2 }],
    k: 1,
    Ea: 56,
  },
  {
    id: -5,
    name: 'Iron(III) and iodide',
    on: true,
    left: [{ sp: 'Fe3+', n: 2, o: 1 }, { sp: 'I-', n: 2, o: 1 }],
    right: [{ sp: 'Fe2+', n: 2 }, { sp: 'I2', n: 1 }],
    k: 20,
    Ea: 40,
  },
];
