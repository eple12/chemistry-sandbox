// The reagent shelf: what can be added to a container, and what one unit of it contains.
import { COMPONENTS, M_WATER, PHASES } from './data';
import { aqueousL, emptyMixture, type Mixture } from './mixture';

export type Unit = 'g' | 'mL' | 'drops';

export interface Reagent {
  id: string;
  name: string;
  /** Short formula label for the list. */
  label: string;
  group: 'Solids' | 'Solutions' | 'Liquids' | 'Gases' | 'Indicators' | 'Mine';
  /** A gas, bubbled into the vessel through a tube from a cylinder; the amount is mL at 25 °C. */
  gas?: string;
  unit: Unit;
  /** Default amount offered when adding. */
  amount: number;
  /** Colour of the swatch in the list. */
  swatch: number;
  make: (amount: number) => Mixture;
}

const WATER_RHO = 0.997;
export const DROP_ML = 0.05;

/** Dissolved formula units in components: what 1 mol of the solute adds. */
const SOLUTE: Record<string, Record<string, number>> = {
  HCl: { 'Cl-': 1, H: 1 },
  HNO3: { 'NO3-': 1, H: 1 },
  H2SO4: { SO4: 1, H: 2 },
  AcOH: { Ac: 1 },
  NaOH: { 'Na+': 1, H2O: 1, H: -1 },
  NH3: { NH3: 1 },
  'Ca(OH)2': { 'Ca2+': 1, H2O: 2, H: -2 },
  H2O2: { H2O2: 1 },
};

const addComps = (m: Mixture, comps: Record<string, number>, n: number) => {
  for (const [k, v] of Object.entries(comps)) {
    if (k === 'H2O') m.water += v * n;
    else if (k === 'H') m.H += v * n;
    else m.aq[k] = (m.aq[k] ?? 0) + v * n;
  }
};

/** Solution of one or more solutes, given as [solute or phase id, mol/L]. */
const solution = (parts: [string, number][]) => (mL: number) => {
  const m = emptyMixture();
  m.water = (mL * WATER_RHO) / M_WATER;
  for (const [s, c] of parts) {
    const n = (c * mL) / 1000;
    const comps = SOLUTE[s] ?? withoutHydrate(PHASES[s].comps);
    addComps(m, comps, n);
  }
  // solutes take up room and some bring water: trim the solvent so the volume is what was asked
  m.water = Math.max(0, m.water - ((aqueousL(m) * 1000 - mL) * WATER_RHO) / M_WATER);
  return m;
};

const withoutHydrate = (c: Record<string, number>) => {
  const { H2O, ...rest } = c;
  void H2O;
  return rest;
};

export const solidOf = (phase: string) => (g: number) => {
  const m = emptyMixture();
  m.phases[phase] = { n: g / PHASES[phase].M, sus: 0 };
  return m;
};

export const liquidOf = (phase: string) => (mL: number) => {
  const p = PHASES[phase];
  const m = emptyMixture();
  m.phases[phase] = { n: (mL * p.rho) / p.M, sus: 1 };
  return m;
};

const indicator = (comp: string, molar: number) => (drops: number) => {
  const mL = drops * DROP_ML;
  const m = emptyMixture();
  // indicators come in dilute ethanol/water; count it as water
  m.water = (mL * WATER_RHO) / M_WATER;
  m.aq[comp] = (molar * mL) / 1000;
  return m;
};

const R = (r: Reagent) => r;
const sw = (id: string) => PHASES[id]?.color ?? 0xf2f2ee;

export const REAGENTS: Reagent[] = [
  // solutions
  R({ id: 'water', name: 'Distilled water', label: 'H2O', group: 'Liquids', unit: 'mL', amount: 50, swatch: 0xdcecf6, make: solution([]) }),
  R({ id: 'HCl-0.1', name: 'Hydrochloric acid 0.1 M', label: 'HCl 0.1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['HCl', 0.1]]) }),
  R({ id: 'HCl-1', name: 'Hydrochloric acid 1 M', label: 'HCl 1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['HCl', 1]]) }),
  R({ id: 'HCl-6', name: 'Hydrochloric acid 6 M', label: 'HCl 6 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['HCl', 6]]) }),
  R({ id: 'H2SO4-1', name: 'Sulfuric acid 1 M', label: 'H2SO4 1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['H2SO4', 1]]) }),
  R({ id: 'HNO3-1', name: 'Nitric acid 1 M', label: 'HNO3 1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['HNO3', 1]]) }),
  R({ id: 'AcOH-1', name: 'Acetic acid 1 M', label: 'CH3COOH 1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['AcOH', 1]]) }),
  R({ id: 'NaOH-0.1', name: 'Sodium hydroxide 0.1 M', label: 'NaOH 0.1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['NaOH', 0.1]]) }),
  R({ id: 'NaOH-1', name: 'Sodium hydroxide 1 M', label: 'NaOH 1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['NaOH', 1]]) }),
  R({ id: 'NH3-1', name: 'Ammonia solution 1 M', label: 'NH3 1 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xe6f0f6, make: solution([['NH3', 1]]) }),
  R({ id: 'NH3-6', name: 'Ammonia solution 6 M', label: 'NH3 6 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['NH3', 6]]) }),
  R({ id: 'limewater', name: 'Limewater (saturated)', label: 'Ca(OH)2 0.015 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xeef2f4, make: solution([['Ca(OH)2', 0.015]]) }),
  R({ id: 'H2O2-3', name: 'Hydrogen peroxide 3%', label: 'H2O2 0.88 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0xeef2f6, make: solution([['H2O2', 0.88]]) }),
  R({ id: 'NaCl-0.1', name: 'Sodium chloride 0.1 M', label: 'NaCl 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['NaCl', 0.1]]) }),
  R({ id: 'AgNO3-0.1', name: 'Silver nitrate 0.1 M', label: 'AgNO3 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['AgNO3', 0.1]]) }),
  R({ id: 'CuSO4-0.5', name: 'Copper(II) sulfate 0.5 M', label: 'CuSO4 0.5 M', group: 'Solutions', unit: 'mL', amount: 25, swatch: 0x7ab4e8, make: solution([['CuSO4.5H2O', 0.5]]) }),
  R({ id: 'BaCl2-0.1', name: 'Barium chloride 0.1 M', label: 'BaCl2 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['BaCl2.2H2O', 0.1]]) }),
  R({ id: 'PbNO3-0.1', name: 'Lead(II) nitrate 0.1 M', label: 'Pb(NO3)2 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['Pb(NO3)2', 0.1]]) }),
  R({ id: 'KI-0.1', name: 'Potassium iodide 0.1 M', label: 'KI 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['KI', 0.1]]) }),
  R({ id: 'FeCl3-0.1', name: 'Iron(III) chloride 0.1 M', label: 'FeCl3 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe8c060, make: solution([['FeCl3.6H2O', 0.1]]) }),
  R({ id: 'FeSO4-0.1', name: 'Iron(II) sulfate 0.1 M', label: 'FeSO4 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xd8ecd0, make: solution([['FeSO4.7H2O', 0.1]]) }),
  R({ id: 'Na2CO3-0.5', name: 'Sodium carbonate 0.5 M', label: 'Na2CO3 0.5 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['Na2CO3', 0.5]]) }),
  R({ id: 'Na2SO4-0.1', name: 'Sodium sulfate 0.1 M', label: 'Na2SO4 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['Na2SO4', 0.1]]) }),
  R({ id: 'K2CrO4-0.1', name: 'Potassium chromate 0.1 M', label: 'K2CrO4 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xf0e060, make: solution([['K2CrO4', 0.1]]) }),
  R({ id: 'KMnO4-0.01', name: 'Potassium permanganate 0.01 M', label: 'KMnO4 0.01 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0x8a2a90, make: solution([['KMnO4', 0.01]]) }),
  R({ id: 'NiSO4-0.1', name: 'Nickel(II) sulfate 0.1 M', label: 'NiSO4 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0x9ad0a0, make: solution([['NiSO4.6H2O', 0.1]]) }),
  R({ id: 'CoCl2-0.1', name: 'Cobalt(II) chloride 0.1 M', label: 'CoCl2 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe8a0b8, make: solution([['CoCl2.6H2O', 0.1]]) }),
  R({ id: 'ZnSO4-0.5', name: 'Zinc sulfate 0.5 M', label: 'ZnSO4 0.5 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['ZnSO4.7H2O', 0.5]]) }),
  R({ id: 'CaCl2-0.1', name: 'Calcium chloride 0.1 M', label: 'CaCl2 0.1 M', group: 'Solutions', unit: 'mL', amount: 10, swatch: 0xe6f0f6, make: solution([['CaCl2', 0.1]]) }),
  // pure liquids
  R({ id: 'H2SO4-conc', name: 'Sulfuric acid 98%', label: 'H2SO4 conc.', group: 'Liquids', unit: 'mL', amount: 5, swatch: 0xf4f2e8, make: liquidOf('H2SO4(l)') }),
  R({ id: 'AcOH-glacial', name: 'Glacial acetic acid', label: 'CH3COOH', group: 'Liquids', unit: 'mL', amount: 5, swatch: 0xf4f4f0, make: liquidOf('AcOH(l)') }),
  R({ id: 'EtOH', name: 'Ethanol', label: 'C2H5OH', group: 'Liquids', unit: 'mL', amount: 10, swatch: 0xf4f4f0, make: liquidOf('EtOH(l)') }),
  // gases from cylinders
  ...([
    ['H2', 'Hydrogen'],
    ['O2', 'Oxygen'],
    ['N2', 'Nitrogen'],
    ['CO2', 'Carbon dioxide'],
    ['NH3', 'Ammonia gas'],
  ] as const).map(([g, name]) => R({ id: 'gas:' + g, name, label: g, group: 'Gases', unit: 'mL', amount: 100, swatch: 0xf4f4f0, gas: g, make: () => emptyMixture() })),
  // solids
  ...[
    'NaCl', 'NaOH', 'KNO3', 'NH4NO3', 'NH4Cl', 'NaHCO3', 'Na2CO3', 'NaAc', 'CuSO4.5H2O', 'KI', 'KMnO4', 'CaCO3',
    'Sucrose', 'Mg', 'Zn', 'Zn:powder', 'Fe', 'Cu', 'Al', 'MnO2', 'Ca(OH)2', 'AgNO3', 'Pb(NO3)2',
  ].map((id) =>
    R({
      id: 's:' + id,
      name: PHASES[id].name,
      label: id === 'Zn:powder' ? 'Zn powder' : PHASES[id].formula,
      group: 'Solids',
      unit: 'g',
      amount: PHASES[id].metal ? 1 : 2,
      swatch: sw(id),
      make: solidOf(id),
    }),
  ),
  // indicators (molar strength of the stock solution)
  R({ id: 'phph', name: 'Phenolphthalein', label: 'Phenolphthalein', group: 'Indicators', unit: 'drops', amount: 3, swatch: 0xe060b0, make: indicator('Phph', 0.0157) }),
  R({ id: 'mo', name: 'Methyl orange', label: 'Methyl orange', group: 'Indicators', unit: 'drops', amount: 3, swatch: 0xe87830, make: indicator('MO', 0.003) }),
  R({ id: 'btb', name: 'Bromothymol blue', label: 'Bromothymol blue', group: 'Indicators', unit: 'drops', amount: 3, swatch: 0x3a70c8, make: indicator('BTB', 0.00064) }),
  R({ id: 'univ', name: 'Universal indicator', label: 'Universal', group: 'Indicators', unit: 'drops', amount: 5, swatch: 0x60b050, make: indicator('Univ', 0.001) }),
];

/** Every reagent by id: the shelf, and the user's substances while their experiment is open. */
export const REAGENT: Record<string, Reagent> = Object.fromEntries(REAGENTS.map((r) => [r.id, r]));

void COMPONENTS;
