// What analytical instruments read from a sample: absorbance spectra, turbidity, optical rotation,
// refractive index, conductivity. The sample is the container in an instrument's slot, or its own cell.
import { pathCm } from '../apparatus/geometry';
import { KIND } from '../apparatus/registry';
import { COMPONENTS, PHASES } from '../chem/data';
import { absorbanceRGB, liquidML, speciate, suspendedGL, type Mixture, type Spec } from '../chem/mixture';
import type { Obj, World } from './world';

export interface Reading {
  value: number | null;
  unit: string;
  text: string;
}

export const WAVE_MIN = 340;
export const WAVE_MAX = 900;
export const WAVE_DEFAULT = 520;
/** Centres of the red, green and blue bands the colour model keeps, nm. */
const BANDS = [620, 540, 450];
const BAND_W = 42;

/** The sample an instrument reads: what stands in its slot, or its own cell. */
export function sampleOf(w: World, o: Obj): { mix: Mixture; pathCm: number } | null {
  if (KIND[o.kind].cell) return o.mix ? { mix: o.mix, pathCm: o.kind === 'polarimeter' ? 10 : 1 } : null;
  const c = Object.values(w.objs).find((x) => x.on === o.id && x.mix);
  return c?.mix ? { mix: c.mix, pathCm: pathCm(c.kind, c.variant) } : null;
}

const enough = (m: Mixture, mL: number) => liquidML(m) >= mL;

/** Absorbance at a wavelength through `path` cm, against water. */
export function absorbanceAt(m: Mixture, nm: number, path: number, sp: Spec | null = speciate(m)): number {
  const rgb = absorbanceRGB(m, sp);
  let a = 0;
  for (let i = 0; i < 3; i++) a += rgb[i] * Math.exp(-(((nm - BANDS[i]) / BAND_W) ** 2));
  // bands in the near infrared, such as hydrated copper(II) at 810 nm (the free ion only)
  if (sp)
    for (const [k, comp] of Object.entries(COMPONENTS))
      if (comp.nir && m.aq[k]) a += comp.nir[1] * (sp.c[k] ?? 0) * Math.exp(-(((nm - comp.nir[0]) / comp.nir[2]) ** 2));
  // light scattered by suspended solids, more at short wavelengths
  a += 0.5 * suspendedGL(m, sp) * (500 / nm) ** 1.5;
  return a * path;
}

/** The absorbance spectrum of a sample, `step` nm apart. */
export function spectrum(m: Mixture, path: number, from = 380, to = 780, step = 5): { nm: number; A: number }[] {
  const sp = speciate(m);
  const out: { nm: number; A: number }[] = [];
  for (let nm = from; nm <= to + 1e-9; nm += step) out.push({ nm, A: absorbanceAt(m, nm, path, sp) });
  return out;
}

/** Conductivity, S/cm: limiting ionic conductivities with a simple ionic strength correction. */
const LAMBDA: Record<string, number> = {
  'H+': 349.8, 'OH-': 198.6, 'Na+': 50.1, 'K+': 73.5, 'NH4+': 73.5, 'Ag+': 61.9, 'Li+': 38.7,
  'Ca2+': 119, 'Mg2+': 106, 'Ba2+': 127.2, 'Cu2+': 107.2, 'Zn2+': 105.6, 'Fe2+': 108, 'Fe3+': 204, 'Pb2+': 139,
  'Ni2+': 99, 'Co2+': 110, 'Mn2+': 107, 'Al3+': 183,
  'Cl-': 76.3, 'Br-': 78.1, 'I-': 76.8, 'NO3-': 71.4, 'MnO4-': 61.3, 'CH3COO-': 40.9, 'HCO3-': 44.5, 'HSO4-': 52,
  'H2PO4-': 36, 'SO4 2-': 160, 'CO3 2-': 138.6, 'CrO4 2-': 170, 'HPO4 2-': 114, 'PO4 3-': 207,
};
const charge = (name: string) => {
  const m = /(\d*)([+-])$/.exec(name);
  return m ? (m[2] === '+' ? 1 : -1) * (m[1] ? +m[1] : 1) : 0;
};

export function conductivity(m: Mixture, sp: Spec | null = speciate(m)): number {
  if (!sp) return 0;
  let I = 0;
  for (const [k, c] of Object.entries(sp.c)) I += 0.5 * c * charge(k) ** 2;
  // falls with ionic strength (Onsager-like at low I), fitted to KCl standards up to 1 M
  const r = Math.sqrt(I);
  const f = 1 - (0.6 * r) / (1 + r);
  let kappa = 0;
  for (const [k, c] of Object.entries(sp.c)) {
    const z = Math.abs(charge(k));
    if (!z) continue;
    kappa += (LAMBDA[k] ?? 50 * z) * c * f ** z;
  }
  // about 2 % more per kelvin
  return (kappa / 1000) * (1 + 0.02 * (m.T - 298.15));
}

/** Optical rotation through a 1 dm cell, degrees. */
export function rotation(m: Mixture, sp: Spec | null = speciate(m)): number {
  if (!sp) return 0;
  let a = 0;
  for (const [k, n] of Object.entries(m.aq)) {
    const c = COMPONENTS[k];
    if (c?.rot) a += c.rot * ((n * c.M) / (sp.V * 1000));
  }
  return a;
}

/** Refractive index nD: water corrected for temperature, plus what is dissolved. */
const PURE_N: Record<string, number> = { 'EtOH(l)': 1.361, 'AcOH(l)': 1.372, 'H2SO4(l)': 1.427 };
export function refractiveIndex(m: Mixture, sp: Spec | null = speciate(m)): number {
  if (!sp || m.water <= 0) {
    const liq = Object.keys(m.phases).find((id) => PHASES[id].state === 'l');
    return liq ? (PURE_N[liq] ?? 1.45) : 0;
  }
  let n = 1.333 - 1e-4 * (m.T - 293.15);
  for (const [k, amt] of Object.entries(m.aq)) {
    const c = COMPONENTS[k];
    if (!c || c.indicator) continue;
    n += (c.dndc ?? 0.17) * ((amt * c.M) / (sp.V * 1000));
  }
  return n;
}

/** Degrees Brix (sucrose equivalent, % by mass) from a refractive index at 20 °C. */
export const brix = (n: number) => Math.max(0, (n - 1.333) / 0.00144);

/** Nephelometric turbidity units from suspended solids. */
export const ntu = (m: Mixture, sp: Spec | null = speciate(m)) => Math.min(4000, suspendedGL(m, sp) * 1000);

/** What an instrument's display shows, or null for other kinds. */
export function instrumentReading(w: World, o: Obj): Reading | null {
  const s = sampleOf(w, o);
  switch (o.kind) {
    case 'spectro': {
      const nm = o.set.wavelength ?? WAVE_DEFAULT;
      if (!s || !enough(s.mix, 0.5)) return { value: null, unit: 'A', text: `${nm} nm  --` };
      const A = absorbanceAt(s.mix, nm, s.pathCm) - (o.set.tare ?? 0);
      const shown = Math.max(-0.1, Math.min(4, A));
      return { value: Math.round(shown * 1000) / 1000, unit: 'A', text: A > 4 ? `${nm} nm  A over` : `${nm} nm  A ${shown.toFixed(3)}` };
    }
    case 'turbidimeter': {
      if (!s || !enough(s.mix, 0.5)) return { value: null, unit: 'NTU', text: '-- NTU' };
      const v = ntu(s.mix);
      return { value: Math.round(v * 10) / 10, unit: 'NTU', text: `${v < 100 ? v.toFixed(1) : v.toFixed(0)} NTU` };
    }
    case 'polarimeter': {
      if (!s || !enough(s.mix, (KIND.polarimeter.cell ?? 10) * 0.9)) return { value: null, unit: '°', text: s && liquidML(s.mix) > 0 ? 'Fill the cell' : '-- °' };
      const a = rotation(s.mix);
      return { value: Math.round(a * 1000) / 1000, unit: '°', text: `${a >= 0 ? '+' : ''}${a.toFixed(3)} °` };
    }
    case 'refractometer': {
      if (!s || !enough(s.mix, 0.1)) return { value: null, unit: 'nD', text: 'nD --' };
      const n = refractiveIndex(s.mix);
      return { value: Math.round(n * 1e4) / 1e4, unit: 'nD', text: `nD ${n.toFixed(4)}` };
    }
    case 'condmeter': {
      const host = o.on !== null ? w.objs[o.on] : null;
      if (!host?.mix || !enough(host.mix, 0.5)) return { value: null, unit: 'mS/cm', text: '-- mS/cm' };
      const k = conductivity(host.mix) * 1000;
      return k < 1 ? { value: Math.round(k * 1e4) / 1e4, unit: 'mS/cm', text: `${(k * 1000).toFixed(1)} µS/cm` } : { value: Math.round(k * 1000) / 1000, unit: 'mS/cm', text: `${k.toFixed(2)} mS/cm` };
    }
  }
  return null;
}
