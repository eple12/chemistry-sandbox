// Substances the user defines: molecular compounds that dissolve without splitting into ions
// (glucose, urea, glycerol) or do not dissolve at all. Saved with the experiment and put into
// the data tables while it is simulated.
import { COMPONENTS, dataChanged, GASES, MOLAR_GAS_ML, PHASES, type Component, type GasDef, type PhaseDef } from './data';
import { emptyMixture } from './mixture';
import { liquidOf, REAGENT, solidOf, type Reagent } from './reagents';
import type { Experiment } from '../sim/timeline';

export interface CustomSubstance {
  /** Unique within the experiment. */
  id: number;
  name: string;
  formula: string;
  /** g/mol. */
  M: number;
  /** Solid, liquid, or a gas at room temperature (it bubbles through water and leaves, what does not dissolve). */
  state: 's' | 'l' | 'g';
  /** Density of the pure substance, g/mL (a gas: at 25 °C and 1 atm). */
  rho: number;
  /** g per 100 g water at 25 °C; null: does not dissolve. Ignored for a liquid that mixes in any ratio. */
  solubility: number | null;
  /** Liquids: mixes with water in any ratio. */
  miscible: boolean;
  /** ΔHf° of the pure substance, kJ/mol. */
  dHf: number;
  /** Heat taken in when 1 mol dissolves, kJ/mol (negative: the solution warms). */
  dHsol: number;
  /** Specific rotation [α]D, degrees per dm per g/mL, when dissolved (optically active substances). */
  rotation?: number;
  color: number;
}

export const compId = (id: number) => `my:${id}`;
export const phaseId = (id: number) => `my:${id}:p`;
export const reagentId = compId;
/** A gas of the user's, as it leaves the vessel. */
export const gasId = compId;

/** Density of a gas at 25 °C and 1 atm, g/mL. */
export const gasRho = (M: number) => Math.round((M / MOLAR_GAS_ML) * 1e7) / 1e7;

// ---- molar mass from a formula ----

const ATOMIC: Record<string, number> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18,
  Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078,
  Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38,
  Ga: 69.723, Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224,
  Nb: 92.906, Mo: 95.95, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71, Sb: 121.76,
  Te: 127.6, I: 126.9, Xe: 131.29, Cs: 132.91, Ba: 137.33, La: 138.91, Ce: 140.12, W: 183.84, Pt: 195.08, Au: 196.97,
  Hg: 200.59, Tl: 204.38, Pb: 207.2, Bi: 208.98, U: 238.03,
};

/** Molar mass of a formula such as C6H12O6, Ca(OH)2 or CuSO4.5H2O; null when it cannot be read. */
export function molarMass(formula: string): number | null {
  const parts = formula.replace(/\s+/g, '').split(/[.·*]/);
  let total = 0;
  for (const raw of parts) {
    if (!raw) return null;
    const lead = /^(\d+)(.*)$/.exec(raw);
    const k = lead ? +lead[1] : 1;
    const s = lead ? lead[2] : raw;
    let i = 0;
    const group = (): number | null => {
      let m = 0;
      while (i < s.length && s[i] !== ')') {
        let v: number | null;
        if (s[i] === '(') {
          i++;
          v = group();
          if (v === null || s[i] !== ')') return null;
          i++;
        } else {
          const el = /^[A-Z][a-z]?/.exec(s.slice(i));
          if (!el || ATOMIC[el[0]] === undefined) return null;
          v = ATOMIC[el[0]];
          i += el[0].length;
        }
        const n = /^\d+/.exec(s.slice(i));
        if (n) i += n[0].length;
        m += v * (n ? +n[0] : 1);
      }
      return m;
    };
    const m = group();
    if (m === null || i !== s.length || m === 0) return null;
    total += k * m;
  }
  return Math.round(total * 100) / 100;
}

/** An id no step or reaction has used, so deleting one never hands its steps to another. */
export function freshSubstanceId(exp: Pick<Experiment, 'scenes' | 'substances' | 'reactions'>): number {
  let max = 0;
  for (const s of exp.substances ?? []) max = Math.max(max, s.id);
  for (const sc of exp.scenes) for (const o of sc.ops) if (o.type === 'add' && o.reagent.startsWith('my:')) max = Math.max(max, parseInt(o.reagent.slice(3)) || 0);
  for (const r of exp.reactions ?? []) for (const tm of [...r.left, ...r.right]) {
    const m = /my:(\d+)/.exec(tm.sp);
    if (m) max = Math.max(max, +m[1]);
  }
  return max + 1;
}

// ---- starting points ----

type Preset = Omit<CustomSubstance, 'id'>;
export const PRESETS: { key: string; make: () => Preset }[] = [
  { key: 'Glucose', make: () => ({ name: 'Glucose', formula: 'C6H12O6', M: 180.16, state: 's', rho: 1.54, solubility: 91, miscible: false, dHf: -1273.3, dHsol: 11, rotation: 52.7, color: 0xf6f4ee }) },
  { key: 'Fructose', make: () => ({ name: 'Fructose', formula: 'C6H12O6', M: 180.16, state: 's', rho: 1.69, solubility: 375, miscible: false, dHf: -1265.6, dHsol: 8.4, rotation: -92.4, color: 0xf6f4ee }) },
  { key: 'Urea', make: () => ({ name: 'Urea', formula: 'CO(NH2)2', M: 60.06, state: 's', rho: 1.32, solubility: 108, miscible: false, dHf: -333.1, dHsol: 15.4, color: 0xf6f6f2 }) },
  { key: 'Glycerol', make: () => ({ name: 'Glycerol', formula: 'C3H8O3', M: 92.09, state: 'l', rho: 1.26, solubility: null, miscible: true, dHf: -668.5, dHsol: -5.8, color: 0xf6f6f2 }) },
  { key: 'Sulfur dioxide', make: () => ({ name: 'Sulfur dioxide', formula: 'SO2', M: 64.07, state: 'g', rho: gasRho(64.07), solubility: 9.4, miscible: false, dHf: -296.8, dHsol: -26.9, color: 0xf4f4f0 }) },
  { key: 'Chlorine', make: () => ({ name: 'Chlorine', formula: 'Cl2', M: 70.9, state: 'g', rho: gasRho(70.9), solubility: 0.7, miscible: false, dHf: 0, dHsol: -23.4, color: 0xc8d870 }) },
  { key: 'Methane', make: () => ({ name: 'Methane', formula: 'CH4', M: 16.04, state: 'g', rho: gasRho(16.04), solubility: null, miscible: false, dHf: -74.8, dHsol: 0, color: 0xf4f4f0 }) },
  { key: 'Naphthalene', make: () => ({ name: 'Naphthalene', formula: 'C10H8', M: 128.17, state: 's', rho: 1.14, solubility: null, miscible: false, dHf: 78.5, dHsol: 0, color: 0xf4f4f0 }) },
];

export const blankSubstance = (): Preset => ({
  name: '',
  formula: '',
  M: 100,
  state: 's',
  rho: 1.5,
  solubility: 10,
  miscible: false,
  dHf: 0,
  dHsol: 0,
  color: 0xf4f4f0,
});

// ---- into the tables ----

function gasDefs(s: CustomSubstance): { comp?: Component; gas: GasDef; reagent: Reagent } {
  const c = compId(s.id);
  const dissolves = s.solubility !== null && s.solubility > 0;
  const gas: GasDef = { id: gasId(s.id), M: s.M, dHf: s.dHf, name: s.name, label: s.formula || s.name };
  let comp: Component | undefined;
  if (dissolves) {
    // a dissolved gas takes up about as much room as the liquid would
    comp = { id: c, M: s.M, dHf: s.dHf + s.dHsol, vol: s.M, label: s.formula || s.name, ...(s.rotation ? { rot: s.rotation } : {}) };
    gas.comp = c;
    gas.sat = (s.solubility! * 10) / s.M;
  }
  const reagent: Reagent = {
    id: reagentId(s.id),
    name: s.name,
    label: s.formula || s.name,
    group: 'Mine',
    unit: 'mL',
    amount: 100,
    swatch: s.color,
    gas: gasId(s.id),
    make: () => emptyMixture(),
  };
  return { comp, gas, reagent };
}

function defs(s: CustomSubstance): { comp?: Component; phase?: PhaseDef; gas?: GasDef; reagent: Reagent } {
  if (s.state === 'g') return gasDefs(s);
  const c = compId(s.id);
  const p = phaseId(s.id);
  const dissolves = s.state === 'l' && s.miscible ? true : s.solubility !== null && s.solubility > 0;
  const phase: PhaseDef = {
    id: p,
    name: s.name,
    formula: s.formula || s.name,
    M: s.M,
    dHf: s.dHf,
    rho: s.rho,
    state: s.state,
    color: s.color,
    comps: dissolves ? { [c]: 1 } : {},
    tau: s.state === 'l' ? 1 : 12,
  };
  if (s.state === 'l' && s.miscible) phase.miscible = true;
  else if (dissolves) {
    // a molecular solute: Ksp is its concentration when saturated, in mol per litre of the
    // solution, which grows by the solute's own volume
    const n = (s.solubility! * 10) / s.M;
    const mL = 1000 / 0.997 + (s.solubility! * 10) / s.rho;
    phase.ions = [[c, 1]];
    phase.ksp = n / (mL / 1000);
    phase.molarKsp = true;
  }
  const comp: Component = { id: c, M: s.M, dHf: s.dHf + s.dHsol, vol: s.M / s.rho, label: s.formula || s.name, ...(s.rotation ? { rot: s.rotation } : {}) };
  const reagent: Reagent = {
    id: reagentId(s.id),
    name: s.name,
    label: s.formula || s.name,
    group: 'Mine',
    unit: s.state === 'l' ? 'mL' : 'g',
    amount: s.state === 'l' ? 10 : 1,
    swatch: s.color,
    make: s.state === 'l' ? liquidOf(p) : solidOf(p),
  };
  return { comp, phase, reagent };
}

let current: readonly CustomSubstance[] | undefined;

/** Put an experiment's substances into the tables, replacing the last set. Cheap when unchanged. */
export function applySubstances(list: readonly CustomSubstance[] | undefined) {
  if (list === current) return;
  current = list;
  for (const k of Object.keys(COMPONENTS)) if (k.startsWith('my:')) delete COMPONENTS[k];
  for (const k of Object.keys(PHASES)) if (k.startsWith('my:')) delete PHASES[k];
  for (const k of Object.keys(REAGENT)) if (k.startsWith('my:')) delete REAGENT[k];
  for (const k of Object.keys(GASES)) if (k.startsWith('my:')) delete GASES[k];
  for (const s of list ?? []) {
    const d = defs(s);
    if (d.comp) COMPONENTS[d.comp.id] = d.comp;
    if (d.phase) PHASES[d.phase.id] = d.phase;
    if (d.gas) GASES[d.gas.id] = d.gas;
    REAGENT[d.reagent.id] = d.reagent;
  }
  dataChanged();
}

/** Whether the values can be simulated. */
export function substanceOk(s: CustomSubstance): boolean {
  const pos = (v: number) => Number.isFinite(v) && v > 0;
  return (
    !!s.name.trim() &&
    pos(s.M) &&
    s.M < 1e5 &&
    pos(s.rho) &&
    s.rho < 25 &&
    (s.solubility === null || (Number.isFinite(s.solubility) && s.solubility >= 0 && s.solubility < 1e4)) &&
    Number.isFinite(s.dHf) &&
    Number.isFinite(s.dHsol) &&
    (s.rotation === undefined || (Number.isFinite(s.rotation) && Math.abs(s.rotation) < 1e4)) &&
    (s.state === 's' || s.state === 'l' || s.state === 'g')
  );
}
