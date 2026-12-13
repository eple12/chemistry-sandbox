// Chemical data. Values at 25 °C from standard tables (NBS/CRC): ΔHf° in kJ/mol, Ksp, pKa, molar masses.
//
// The aqueous model tracks COMPONENTS, not species:
//  - strong ions (Na+, Cl-, ...) are components and species at once;
//  - each weak acid/base system has a reference species (CH3COOH, H2CO3, NH3, H3PO4, SO4 2-) and one total;
//  - 'H' is the proton excess over those references (H+ minus OH-, minus conjugate bases, plus NH4+ ...);
//  - 'H2O' is the water amount.
// Species are computed from the totals and [H+] (see solution.ts). Every formula is written in these components.

export type RGB = readonly [number, number, number];

export interface WeakSpecies {
  name: string;
  /** Protons relative to the reference species. */
  p: number;
  dHf: number;
  eps?: RGB;
}

export interface Component {
  id: string;
  /** Mass of the reference formula, g/mol. */
  M: number;
  /** ΔHf° of the reference species in water. */
  dHf: number;
  /** Weak systems: species from most to least protonated, and the pKa between each pair. */
  weak?: { species: WeakSpecies[]; pKa: number[] };
  /** Light absorbance per RGB channel, L/(mol cm). */
  eps?: RGB;
  /** A band past the red the eye does not see (spectrophotometer only): centre nm, L/(mol cm), half width nm. */
  nir?: [number, number, number];
  /** Ammine complex: free ion share 1 / (1 + beta [NH3]^n). */
  ammine?: { n: number; beta: number; name: string; eps?: RGB };
  /** Hydroxo complex: M + n OH- = name, overall beta. Makes the hydroxide dissolve in excess base. */
  hydroxo?: { n: number; beta: number; name: string };
  /** First hydrolysis of the aqua ion, M + H2O = MOH + H+, pK = -log *K. It makes a solution of the salt
   *  acidic, and keeps the hydroxide from coming out of it. Where the dimer, 2 M + 2 H2O = M2(OH)2 + 2 H+,
   *  sets the pH of a strong solution, its pK = -log *beta22 too. */
  hydrolysis?: { pK: number; name: string; dimer?: { pK: number; name: string } };
  /** Partial molar volume, mL/mol, when it matters for the liquid volume. */
  vol?: number;
  /** Specific rotation [α]D at 20 °C, degrees per dm per g/mL. */
  rot?: number;
  /** Refractive index increment, per g/mL dissolved (0.17 when left out). */
  dndc?: number;
  /** Name shown for it, when the id is not a formula (substances the user defines). */
  label?: string;
  /** Indicator: absorbance of the acid and base forms, pKa. */
  indicator?: { pKa: number; acid: RGB; base: RGB } | { table: readonly [number, number][] };
}

const C = (id: string, M: number, dHf: number, extra: Partial<Component> = {}): Component => ({ id, M, dHf, ...extra });

export const COMPONENTS: Record<string, Component> = Object.fromEntries(
  [
    C('Na+', 22.99, -240.12),
    C('K+', 39.1, -252.38),
    C('Ag+', 107.87, 105.58, { ammine: { n: 2, beta: 1.7e7, name: 'Ag(NH3)2+' } }),
    // hydrolysis constants: Baes and Mesmer, The Hydrolysis of Cations (1976), 25 °C; copper from
    // Powell et al., Pure Appl. Chem. 79 (2007) 895, whose dimer brings 0.2 M CuSO4 to about pH 4
    C('Cu2+', 63.55, 64.77, { hydrolysis: { pK: 7.95, name: 'CuOH+', dimer: { pK: 10.43, name: 'Cu2(OH)2 2+' } }, eps: [3.2, 0.42, 0.05], nir: [810, 12, 130], ammine: { n: 4, beta: 1.1e13, name: 'Cu(NH3)4 2+', eps: [42, 9, 0.4] } }),
    // zincate and plumbite betas chosen so the hydroxides redissolve as in Baes and Mesmer
    C('Zn2+', 65.38, -153.89, { hydrolysis: { pK: 8.96, name: 'ZnOH+' }, ammine: { n: 4, beta: 2.9e9, name: 'Zn(NH3)4 2+' }, hydroxo: { n: 4, beta: 1e16, name: 'Zn(OH)4 2-' } }),
    C('Mg2+', 24.31, -466.85, { hydrolysis: { pK: 11.44, name: 'MgOH+' } }),
    C('Ca2+', 40.08, -542.83),
    C('Ba2+', 137.33, -537.64),
    C('Fe2+', 55.85, -89.1, { hydrolysis: { pK: 9.5, name: 'FeOH+' }, eps: [0.35, 0.03, 0.22] }),
    C('Fe3+', 55.85, -48.5, { hydrolysis: { pK: 2.19, name: 'FeOH 2+' }, eps: [0.06, 0.9, 7.5] }),
    C('Pb2+', 207.2, -1.7, { hydrolysis: { pK: 7.71, name: 'PbOH+' }, hydroxo: { n: 3, beta: 2.8e18, name: 'Pb(OH)3-' } }),
    C('Al3+', 26.98, -531, { hydrolysis: { pK: 4.97, name: 'AlOH 2+' }, hydroxo: { n: 4, beta: 1e33, name: 'Al(OH)4-' } }),
    C('Ni2+', 58.69, -54, { hydrolysis: { pK: 9.86, name: 'NiOH+' }, eps: [2.2, 0.12, 1.4], nir: [720, 1.8, 60], ammine: { n: 6, beta: 3.1e8, name: 'Ni(NH3)6 2+', eps: [3.6, 4.6, 0.9] } }),
    C('Co2+', 58.93, -58.2, { hydrolysis: { pK: 9.65, name: 'CoOH+' }, eps: [0.25, 3.5, 0.9], ammine: { n: 6, beta: 1.3e5, name: 'Co(NH3)6 2+', eps: [0.6, 2.4, 1.2] } }),
    C('Mn2+', 54.94, -220.75, { hydrolysis: { pK: 10.59, name: 'MnOH+' } }),
    C('Cl-', 35.45, -167.16),
    C('Br-', 79.9, -121.55),
    C('I-', 126.9, -55.19),
    C('NO3-', 62.0, -207.36),
    C('MnO4-', 118.94, -541.4, { eps: [260, 2300, 420] }),
    C('CrO4 2-', 115.99, -881.15, { eps: [0, 40, 450] }),
    C('Ac', 60.05, -485.76, {
      weak: {
        species: [
          { name: 'CH3COOH', p: 0, dHf: -485.76 },
          { name: 'CH3COO-', p: -1, dHf: -486.01 },
        ],
        pKa: [4.756],
      },
    }),
    C('CO3', 62.03, -699.65, {
      weak: {
        species: [
          { name: 'H2CO3', p: 0, dHf: -699.65 },
          { name: 'HCO3-', p: -1, dHf: -691.99 },
          { name: 'CO3 2-', p: -2, dHf: -677.14 },
        ],
        pKa: [6.35, 10.33],
      },
    }),
    C('NH3', 17.03, -80.29, {
      weak: {
        species: [
          { name: 'NH4+', p: 1, dHf: -132.51 },
          { name: 'NH3', p: 0, dHf: -80.29 },
        ],
        pKa: [9.25],
      },
    }),
    C('PO4', 97.99, -1288.34, {
      weak: {
        species: [
          { name: 'H3PO4', p: 0, dHf: -1288.34 },
          { name: 'H2PO4-', p: -1, dHf: -1296.29 },
          { name: 'HPO4 2-', p: -2, dHf: -1292.14 },
          { name: 'PO4 3-', p: -3, dHf: -1277.4 },
        ],
        pKa: [2.15, 7.2, 12.35],
      },
    }),
    C('SO4', 96.06, -909.27, {
      weak: {
        species: [
          { name: 'HSO4-', p: 1, dHf: -887.34 },
          { name: 'SO4 2-', p: 0, dHf: -909.27 },
        ],
        pKa: [1.99],
      },
    }),
    C('H2O2', 34.01, -191.17),
    // iodine held as I3- by the iodide around it: yellow to brown
    C('I2', 253.81, 22.6, { eps: [25, 180, 760] }),
    C('Sucrose', 342.3, -2215.0, { vol: 211, rot: 66.5, dndc: 0.142 }),
    C('EtOH', 46.07, -288.3, { vol: 58, dndc: 0.065 }),
    C('Phph', 318.3, 0, { indicator: { pKa: 9.4, acid: [0, 0, 0], base: [3000, 31000, 9000] } }),
    C('MO', 327.3, 0, { indicator: { pKa: 3.47, acid: [800, 34000, 26000], base: [0, 5000, 26000] } }),
    C('BTB', 624.4, 0, { indicator: { pKa: 7.1, acid: [0, 2500, 20000], base: [40000, 14000, 800] } }),
    C('Univ', 300, 0, {
      // pH -> hue anchor table (pH, hex). Absorbance follows from the hex.
      indicator: {
        table: [
          [1, 0xe8322e],
          [3, 0xf0702a],
          [5, 0xf3b62c],
          [6, 0xe8d93a],
          [7, 0x5fb848],
          [8, 0x2f9a8a],
          [9, 0x2f6ac0],
          [10, 0x5a3fae],
          [12, 0x6b2a8e],
        ],
      },
    }),
  ].map((c) => [c.id, c]),
);

export const DH_WATER = -285.83;
export const DH_OH = -229.99;
export const M_WATER = 18.015;
export const M_H = 1.008;

/** Name of the free species a strong ion component stands for. */
export const speciesOf = (comp: string) => comp;

// ---- phases that are not dissolved: solids and pure liquids ----

export interface Metal {
  /** Standard reduction potential of M^z+/M, V. */
  E: number;
  z: number;
  ion: string;
  /** Rate constant for H+ as the oxidant, mol/(s M g^(2/3)). */
  k: number;
}

export interface PhaseDef {
  id: string;
  name: string;
  formula: string;
  M: number;
  dHf: number;
  /** Density, g/mL. */
  rho: number;
  state: 's' | 'l';
  color: number;
  /** What one formula unit is made of, in components (with 'H2O' and 'H'). */
  comps: Record<string, number>;
  /** Free species in the solubility product and their counts. */
  ions?: [string, number][];
  /** Solubility product at 25 °C (molality based). Absent: does not dissolve by itself. */
  ksp?: number;
  /** Ksp fitted to molar solubility (very soluble salts): no activity correction. */
  molarKsp?: boolean;
  /** Measured solubility by temperature, [°C, g of anhydrous salt per 100 g water] (CRC): the Ksp
   *  follows it, since one dissolution enthalpy cannot bend a curve for a saturated solution. */
  solCurve?: readonly [number, number][];
  /** Molar mass the solubility curve counts in, g/mol. */
  solM?: number;
  /** Mixes with water in any ratio. */
  miscible?: boolean;
  /** Dissolution time constant in s, unstirred. */
  tau?: number;
  /** Seconds for a suspension to settle (fine precipitates stay cloudy longer). */
  settle?: number;
  metal?: Metal;
  /** Surface factor relative to a compact lump of the same mass. */
  surface?: number;
  /** Chemically the same as another phase (a different form, e.g. powder). */
  as?: string;
  catalyst?: 'H2O2';
  /** Never comes out of solution by itself (only forms by decomposition); still dissolves. */
  noForm?: boolean;
  /** Breaks down on heating: per formula unit, `ratio` of `to`, `water` mol of water, gases. */
  decomp?: { to: string; ratio: number; water: number; gas?: Record<string, number>; k25: number; Ea: number };
}

/** Ksp from a solubility in g per 100 g water, for a salt splitting into the given ion counts. */
export const kspFrom = (gPer100: number, M: number, counts: number[]) => {
  const m = (gPer100 * 10) / M;
  return counts.reduce((k, n) => k * (n * m) ** n, 1);
};

type P = Omit<PhaseDef, 'state' | 'rho'> & Partial<Pick<PhaseDef, 'state' | 'rho'>>;
const solid = (p: P): PhaseDef => ({ state: 's', rho: 2.2, tau: 12, ...p });

const salt = (
  id: string,
  name: string,
  formula: string,
  M: number,
  dHf: number,
  comps: Record<string, number>,
  ions: [string, number][],
  ksp: number,
  color = 0xf2f2ee,
  extra: Partial<PhaseDef> = {},
) => solid({ id, name, formula, M, dHf, comps, ions, ksp, color, ...extra });

const soluble = (
  id: string,
  name: string,
  formula: string,
  M: number,
  dHf: number,
  comps: Record<string, number>,
  ions: [string, number][],
  gPer100: number,
  Manhydrous: number,
  color = 0xf2f2ee,
  extra: Partial<PhaseDef> = {},
) => salt(id, name, formula, M, dHf, comps, ions, kspFrom(gPer100, Manhydrous, ions.map((i) => i[1])), color, { molarKsp: true, solM: Manhydrous, ...extra, ...(SOL[id] ? { solCurve: SOL[id] } : {}) });

/** Solubility, g anhydrous per 100 g water, by °C (CRC Handbook); the 25 °C point is the one above. */
const SOL: Record<string, readonly [number, number][]> = {
  NaCl: [[0, 35.7], [20, 35.9], [25, 36.0], [40, 36.4], [60, 37.1], [80, 38.0], [100, 39.2]],
  KCl: [[0, 28.0], [20, 34.2], [25, 35.5], [40, 40.1], [60, 45.8], [80, 51.3], [100, 56.3]],
  KNO3: [[0, 13.3], [20, 31.6], [25, 38], [40, 63.9], [60, 110], [80, 169], [100, 246]],
  NH4NO3: [[0, 118], [20, 192], [25, 213], [40, 297], [60, 421], [80, 580], [100, 871]],
  NH4Cl: [[0, 29.4], [20, 37.2], [25, 39.5], [40, 45.8], [60, 55.3], [80, 65.6], [100, 77.3]],
  'CuSO4.5H2O': [[0, 14.3], [20, 20.7], [25, 22.0], [40, 28.5], [60, 40.0], [80, 55.0], [100, 75.4]],
  KI: [[0, 128], [20, 144], [25, 148], [40, 162], [60, 176], [80, 192], [100, 206]],
  AgNO3: [[0, 122], [20, 216], [25, 234], [40, 311], [60, 440], [80, 585], [100, 733]],
  KMnO4: [[0, 2.8], [20, 6.4], [25, 7.6], [40, 12.6], [60, 22.1], [70, 28.0]],
  Sucrose: [[0, 179], [20, 204], [25, 211], [40, 238], [60, 287], [80, 362], [100, 487]],
};

export const PHASES: Record<string, PhaseDef> = Object.fromEntries(
  [
    // soluble salts
    soluble('NaCl', 'Sodium chloride', 'NaCl', 58.44, -411.15, { 'Na+': 1, 'Cl-': 1 }, [['Na+', 1], ['Cl-', 1]], 36.0, 58.44),
    soluble('KCl', 'Potassium chloride', 'KCl', 74.55, -436.75, { 'K+': 1, 'Cl-': 1 }, [['K+', 1], ['Cl-', 1]], 35.5, 74.55),
    soluble('NaOH', 'Sodium hydroxide', 'NaOH', 40.0, -425.61, { 'Na+': 1, H2O: 1, H: -1 }, [['Na+', 1], ['OH-', 1]], 111, 40.0, 0xf4f4f0, { tau: 8 }),
    soluble('KNO3', 'Potassium nitrate', 'KNO3', 101.1, -494.63, { 'K+': 1, 'NO3-': 1 }, [['K+', 1], ['NO3-', 1]], 38, 101.1),
    soluble('NH4NO3', 'Ammonium nitrate', 'NH4NO3', 80.04, -365.56, { NH3: 1, H: 1, 'NO3-': 1 }, [['NH4+', 1], ['NO3-', 1]], 213, 80.04),
    soluble('NH4Cl', 'Ammonium chloride', 'NH4Cl', 53.49, -314.43, { NH3: 1, H: 1, 'Cl-': 1 }, [['NH4+', 1], ['Cl-', 1]], 39.5, 53.49),
    soluble('NaHCO3', 'Sodium bicarbonate', 'NaHCO3', 84.01, -950.81, { 'Na+': 1, CO3: 1, H: -1 }, [['Na+', 1], ['HCO3-', 1]], 10.3, 84.01, 0xf2f2ee, {
      // 2 NaHCO3 -> Na2CO3 + H2O + CO2, fast above about 120 °C
      decomp: { to: 'Na2CO3', ratio: 0.5, water: 0.5, gas: { CO2: 0.5 }, k25: 1e-9, Ea: 130 },
    }),
    soluble('Na2CO3', 'Sodium carbonate', 'Na2CO3', 105.99, -1130.68, { 'Na+': 2, CO3: 1, H: -2 }, [['Na+', 2], ['CO3 2-', 1]], 30.7, 105.99),
    soluble('NaAc', 'Sodium acetate', 'CH3COONa', 82.03, -708.8, { 'Na+': 1, Ac: 1, H: -1 }, [['Na+', 1], ['CH3COO-', 1]], 50.4, 82.03),
    soluble('CuSO4.5H2O', 'Copper(II) sulfate', 'CuSO4.5H2O', 249.69, -2279.65, { 'Cu2+': 1, SO4: 1, H2O: 5 }, [['Cu2+', 1], ['SO4 2-', 1]], 22.0, 159.6, 0x2f78d0, { rho: 2.28, tau: 20 }),
    soluble('KI', 'Potassium iodide', 'KI', 166.0, -327.9, { 'K+': 1, 'I-': 1 }, [['K+', 1], ['I-', 1]], 148, 166.0),
    soluble('KMnO4', 'Potassium permanganate', 'KMnO4', 158.03, -837.2, { 'K+': 1, 'MnO4-': 1 }, [['K+', 1], ['MnO4-', 1]], 7.6, 158.03, 0x3a1040, { tau: 25 }),
    soluble('AgNO3', 'Silver nitrate', 'AgNO3', 169.87, -124.39, { 'Ag+': 1, 'NO3-': 1 }, [['Ag+', 1], ['NO3-', 1]], 234, 169.87),
    soluble('Pb(NO3)2', 'Lead(II) nitrate', 'Pb(NO3)2', 331.2, -451.9, { 'Pb2+': 1, 'NO3-': 2 }, [['Pb2+', 1], ['NO3-', 2]], 59.7, 331.2),
    soluble('BaCl2.2H2O', 'Barium chloride', 'BaCl2.2H2O', 244.26, -1460.1, { 'Ba2+': 1, 'Cl-': 2, H2O: 2 }, [['Ba2+', 1], ['Cl-', 2]], 37, 208.23),
    soluble('CaCl2', 'Calcium chloride', 'CaCl2', 110.98, -795.8, { 'Ca2+': 1, 'Cl-': 2 }, [['Ca2+', 1], ['Cl-', 2]], 81.3, 110.98),
    soluble('Na2SO4', 'Sodium sulfate', 'Na2SO4', 142.04, -1387.08, { 'Na+': 2, SO4: 1 }, [['Na+', 2], ['SO4 2-', 1]], 28.1, 142.04),
    soluble('K2CrO4', 'Potassium chromate', 'K2CrO4', 194.19, -1403.7, { 'K+': 2, 'CrO4 2-': 1 }, [['K+', 2], ['CrO4 2-', 1]], 63, 194.19, 0xf0d020),
    soluble('ZnSO4.7H2O', 'Zinc sulfate', 'ZnSO4.7H2O', 287.56, -3077.75, { 'Zn2+': 1, SO4: 1, H2O: 7 }, [['Zn2+', 1], ['SO4 2-', 1]], 57.7, 161.47),
    soluble('FeSO4.7H2O', 'Iron(II) sulfate', 'FeSO4.7H2O', 278.01, -3014.6, { 'Fe2+': 1, SO4: 1, H2O: 7 }, [['Fe2+', 1], ['SO4 2-', 1]], 29.5, 151.91, 0xa8d8a0),
    soluble('FeCl3.6H2O', 'Iron(III) chloride', 'FeCl3.6H2O', 270.3, -2223.0, { 'Fe3+': 1, 'Cl-': 3, H2O: 6 }, [['Fe3+', 1], ['Cl-', 3]], 92, 162.2, 0xd8a020),
    soluble('NiSO4.6H2O', 'Nickel(II) sulfate', 'NiSO4.6H2O', 262.85, -2682.99, { 'Ni2+': 1, SO4: 1, H2O: 6 }, [['Ni2+', 1], ['SO4 2-', 1]], 65, 154.75, 0x3aa860),
    soluble('CoCl2.6H2O', 'Cobalt(II) chloride', 'CoCl2.6H2O', 237.93, -2115.4, { 'Co2+': 1, 'Cl-': 2, H2O: 6 }, [['Co2+', 1], ['Cl-', 2]], 56, 129.84, 0xb02860),
    soluble('Sucrose', 'Sucrose', 'C12H22O11', 342.3, -2226.1, { Sucrose: 1 }, [['Sucrose', 1]], 211, 342.3, 0xfafaf6, { rho: 1.59 }),
    // sparingly soluble: precipitates
    salt('AgCl', 'Silver chloride', 'AgCl', 143.32, -127.07, { 'Ag+': 1, 'Cl-': 1 }, [['Ag+', 1], ['Cl-', 1]], 1.77e-10, 0xf4f4f2, { rho: 5.56 }),
    salt('AgBr', 'Silver bromide', 'AgBr', 187.77, -100.37, { 'Ag+': 1, 'Br-': 1 }, [['Ag+', 1], ['Br-', 1]], 5.35e-13, 0xf2e8c0, { rho: 6.47 }),
    salt('AgI', 'Silver iodide', 'AgI', 234.77, -61.84, { 'Ag+': 1, 'I-': 1 }, [['Ag+', 1], ['I-', 1]], 8.52e-17, 0xf0dc70, { rho: 5.68 }),
    salt('Ag2CrO4', 'Silver chromate', 'Ag2CrO4', 331.73, -731.74, { 'Ag+': 2, 'CrO4 2-': 1 }, [['Ag+', 2], ['CrO4 2-', 1]], 1.12e-12, 0xa8382a, { rho: 5.63 }),
    salt('Ag2O', 'Silver oxide', 'Ag2O', 231.74, -31.05, { 'Ag+': 2, H2O: 1, H: -2 }, [['Ag+', 2], ['OH-', 2]], 4e-16, 0x4a3426, { rho: 7.14 }),
    salt('Ag2CO3', 'Silver carbonate', 'Ag2CO3', 275.75, -505.8, { 'Ag+': 2, CO3: 1, H: -2 }, [['Ag+', 2], ['CO3 2-', 1]], 8.46e-12, 0xe8e0b0, { rho: 6.08 }),
    salt('BaSO4', 'Barium sulfate', 'BaSO4', 233.39, -1473.2, { 'Ba2+': 1, SO4: 1 }, [['Ba2+', 1], ['SO4 2-', 1]], 1.08e-10, 0xf6f6f4, { rho: 4.5, settle: 600 }),
    salt('BaCO3', 'Barium carbonate', 'BaCO3', 197.34, -1216.3, { 'Ba2+': 1, CO3: 1, H: -2 }, [['Ba2+', 1], ['CO3 2-', 1]], 2.58e-9, 0xf4f4f2, { rho: 4.29 }),
    salt('BaCrO4', 'Barium chromate', 'BaCrO4', 253.32, -1446, { 'Ba2+': 1, 'CrO4 2-': 1 }, [['Ba2+', 1], ['CrO4 2-', 1]], 1.17e-10, 0xf0d840, { rho: 4.5 }),
    salt('CaCO3', 'Calcium carbonate', 'CaCO3', 100.09, -1206.92, { 'Ca2+': 1, CO3: 1, H: -2 }, [['Ca2+', 1], ['CO3 2-', 1]], 3.36e-9, 0xf4f2ec, { rho: 2.71, tau: 15, settle: 900 }),
    salt('CaSO4.2H2O', 'Calcium sulfate', 'CaSO4.2H2O', 172.17, -2022.63, { 'Ca2+': 1, SO4: 1, H2O: 2 }, [['Ca2+', 1], ['SO4 2-', 1]], 4.93e-5, 0xf4f4f0, { rho: 2.32 }),
    salt('Ca(OH)2', 'Calcium hydroxide', 'Ca(OH)2', 74.09, -985.2, { 'Ca2+': 1, H2O: 2, H: -2 }, [['Ca2+', 1], ['OH-', 2]], 8.7e-6, 0xf6f6f2, { rho: 2.21 }), // fitted to the measured 0.020 M: the Davies model has no CaOH+ pair
    salt('Mg(OH)2', 'Magnesium hydroxide', 'Mg(OH)2', 58.32, -924.54, { 'Mg2+': 1, H2O: 2, H: -2 }, [['Mg2+', 1], ['OH-', 2]], 5.61e-12, 0xf4f4f2, { rho: 2.34 }),
    salt('MgCO3', 'Magnesium carbonate', 'MgCO3', 84.31, -1095.8, { 'Mg2+': 1, CO3: 1, H: -2 }, [['Mg2+', 1], ['CO3 2-', 1]], 6.82e-6, 0xf4f4f2, { rho: 2.96 }),
    salt('Cu(OH)2', 'Copper(II) hydroxide', 'Cu(OH)2', 97.56, -449.8, { 'Cu2+': 1, H2O: 2, H: -2 }, [['Cu2+', 1], ['OH-', 2]], 2.2e-20, 0x5aa8dc, {
      rho: 3.37,
      // dehydrates to black CuO: days at room temperature, about a minute near 90 °C
      decomp: { to: 'CuO', ratio: 1, water: 1, k25: 1e-6, Ea: 127 },
    }),
    salt('CuO', 'Copper(II) oxide', 'CuO', 79.55, -157.3, { 'Cu2+': 1, H2O: 1, H: -2 }, [['Cu2+', 1], ['OH-', 2]], 2.0e-20, 0x1f1b1b, { rho: 6.31, noForm: true, tau: 40 }),
    salt('CuCO3', 'Copper(II) carbonate', 'CuCO3', 123.56, -595, { 'Cu2+': 1, CO3: 1, H: -2 }, [['Cu2+', 1], ['CO3 2-', 1]], 1.4e-10, 0x58b0a0, { rho: 4.0 }),
    salt('Fe(OH)3', 'Iron(III) hydroxide', 'Fe(OH)3', 106.87, -823.0, { 'Fe3+': 1, H2O: 3, H: -3 }, [['Fe3+', 1], ['OH-', 3]], 2.79e-39, 0x9a4a1c, { rho: 3.4 }),
    salt('Fe(OH)2', 'Iron(II) hydroxide', 'Fe(OH)2', 89.86, -569.0, { 'Fe2+': 1, H2O: 2, H: -2 }, [['Fe2+', 1], ['OH-', 2]], 4.87e-17, 0x5e7a48, { rho: 3.4 }),
    salt('Zn(OH)2', 'Zinc hydroxide', 'Zn(OH)2', 99.42, -641.91, { 'Zn2+': 1, H2O: 2, H: -2 }, [['Zn2+', 1], ['OH-', 2]], 3e-17, 0xf4f4f2, { rho: 3.05 }),
    salt('ZnCO3', 'Zinc carbonate', 'ZnCO3', 125.4, -812.78, { 'Zn2+': 1, CO3: 1, H: -2 }, [['Zn2+', 1], ['CO3 2-', 1]], 1.46e-10, 0xf4f4f2, { rho: 4.4 }),
    salt('Al(OH)3', 'Aluminium hydroxide', 'Al(OH)3', 78.0, -1293.1, { 'Al3+': 1, H2O: 3, H: -3 }, [['Al3+', 1], ['OH-', 3]], 1.3e-33, 0xf2f4f4, { rho: 2.42 }),
    salt('Ni(OH)2', 'Nickel(II) hydroxide', 'Ni(OH)2', 92.71, -529.7, { 'Ni2+': 1, H2O: 2, H: -2 }, [['Ni2+', 1], ['OH-', 2]], 5.48e-16, 0x70b860, { rho: 4.1 }),
    salt('Co(OH)2', 'Cobalt(II) hydroxide', 'Co(OH)2', 92.95, -539.7, { 'Co2+': 1, H2O: 2, H: -2 }, [['Co2+', 1], ['OH-', 2]], 5.92e-15, 0xc06080, { rho: 3.6 }),
    salt('Mn(OH)2', 'Manganese(II) hydroxide', 'Mn(OH)2', 88.95, -695.4, { 'Mn2+': 1, H2O: 2, H: -2 }, [['Mn2+', 1], ['OH-', 2]], 2e-13, 0xd8c8a8, { rho: 3.26 }),
    salt('PbCl2', 'Lead(II) chloride', 'PbCl2', 278.1, -359.41, { 'Pb2+': 1, 'Cl-': 2 }, [['Pb2+', 1], ['Cl-', 2]], 1.7e-5, 0xf6f6f4, { rho: 5.85 }),
    salt('PbI2', 'Lead(II) iodide', 'PbI2', 461.0, -175.48, { 'Pb2+': 1, 'I-': 2 }, [['Pb2+', 1], ['I-', 2]], 9.8e-9, 0xf8d020, { rho: 6.16 }),
    salt('PbSO4', 'Lead(II) sulfate', 'PbSO4', 303.26, -919.94, { 'Pb2+': 1, SO4: 1 }, [['Pb2+', 1], ['SO4 2-', 1]], 2.53e-8, 0xf6f6f4, { rho: 6.29 }),
    salt('PbCrO4', 'Lead(II) chromate', 'PbCrO4', 323.2, -930.9, { 'Pb2+': 1, 'CrO4 2-': 1 }, [['Pb2+', 1], ['CrO4 2-', 1]], 2.8e-13, 0xf8c010, { rho: 6.12 }),
    salt('Pb(OH)2', 'Lead(II) hydroxide', 'Pb(OH)2', 241.2, -515.9, { 'Pb2+': 1, H2O: 2, H: -2 }, [['Pb2+', 1], ['OH-', 2]], 1.43e-20, 0xf4f4f2, { rho: 7.6 }),
    salt('Ca3(PO4)2', 'Calcium phosphate', 'Ca3(PO4)2', 310.18, -4120.8, { 'Ca2+': 3, PO4: 2, H: -6 }, [['Ca2+', 3], ['PO4 3-', 2]], 2.07e-33, 0xf4f4f2, { rho: 3.14 }),
    // metals
    solid({ id: 'Mg', name: 'Magnesium ribbon', formula: 'Mg', M: 24.31, dHf: 0, rho: 1.74, color: 0xb8bcc4, comps: {}, metal: { E: -2.37, z: 2, ion: 'Mg2+', k: 4.6e-4 }, surface: 1 }),
    solid({ id: 'Al', name: 'Aluminium foil', formula: 'Al', M: 26.98, dHf: 0, rho: 2.7, color: 0xc8ccd2, comps: {}, metal: { E: -1.66, z: 3, ion: 'Al3+', k: 1.5e-6 }, surface: 2 }),
    solid({ id: 'Zn', name: 'Zinc granules', formula: 'Zn', M: 65.38, dHf: 0, rho: 7.14, color: 0x9aa0a8, comps: {}, metal: { E: -0.76, z: 2, ion: 'Zn2+', k: 6e-6 }, surface: 1 }),
    solid({ id: 'Zn:powder', as: 'Zn', name: 'Zinc powder', formula: 'Zn', M: 65.38, dHf: 0, rho: 7.14, color: 0x8a9098, comps: {}, metal: { E: -0.76, z: 2, ion: 'Zn2+', k: 6e-6 }, surface: 12 }),
    solid({ id: 'Fe', name: 'Iron filings', formula: 'Fe', M: 55.85, dHf: 0, rho: 7.87, color: 0x6a6460, comps: {}, metal: { E: -0.44, z: 2, ion: 'Fe2+', k: 2e-6 }, surface: 4 }),
    solid({ id: 'Pb', name: 'Lead shot', formula: 'Pb', M: 207.2, dHf: 0, rho: 11.34, color: 0x707880, comps: {}, metal: { E: -0.13, z: 2, ion: 'Pb2+', k: 2e-8 }, surface: 1 }),
    solid({ id: 'Cu', name: 'Copper turnings', formula: 'Cu', M: 63.55, dHf: 0, rho: 8.96, color: 0xc87840, comps: {}, metal: { E: 0.34, z: 2, ion: 'Cu2+', k: 2e-6 }, surface: 3 }),
    solid({ id: 'Ag', name: 'Silver', formula: 'Ag', M: 107.87, dHf: 0, rho: 10.49, color: 0x9a9a98, comps: {}, metal: { E: 0.8, z: 1, ion: 'Ag+', k: 1e-7 }, surface: 6 }),
    // catalysts and others
    solid({ id: 'MnO2', name: 'Manganese dioxide', formula: 'MnO2', M: 86.94, dHf: -520.03, rho: 5.03, color: 0x2a2624, comps: {}, catalyst: 'H2O2', surface: 10 }),
    // pure liquids that mix with water
    { id: 'H2SO4(l)', name: 'Sulfuric acid 98%', formula: 'H2SO4', M: 98.08, dHf: -813.99, rho: 1.83, state: 'l' as const, color: 0xf6f4ec, comps: { SO4: 1, H: 2 }, miscible: true, tau: 1 },
    { id: 'AcOH(l)', name: 'Glacial acetic acid', formula: 'CH3COOH', M: 60.05, dHf: -484.5, rho: 1.049, state: 'l' as const, color: 0xf6f6f2, comps: { Ac: 1 }, miscible: true, tau: 1 },
    { id: 'EtOH(l)', name: 'Ethanol', formula: 'C2H5OH', M: 46.07, dHf: -277.69, rho: 0.789, state: 'l' as const, color: 0xf6f6f2, comps: { EtOH: 1 }, miscible: true, tau: 1 },
  ].map((p) => [p.id, p]),
);

/** Phase a precipitate or deposit lands in for a given dissolved metal (redox deposits). */
export const DEPOSIT: Record<string, string> = { 'Ag+': 'Ag', 'Cu2+': 'Cu', 'Pb2+': 'Pb', 'Zn2+': 'Zn', 'Fe2+': 'Fe' };

/** mL taken by 1 mol of gas at 25 °C and 1 atm. */
export const MOLAR_GAS_ML = 24465;

export interface GasDef {
  id: string;
  M: number;
  dHf: number;
  /** A gas the user defined: its name, and the dissolved component it becomes in water. */
  name?: string;
  label?: string;
  comp?: string;
  /** Dissolved concentration when saturated at 25 °C under 1 atm of the gas, mol/L. */
  sat?: number;
}

export const GASES: Record<string, GasDef> = {
  H2: { id: 'H2', M: 2.016, dHf: 0 },
  O2: { id: 'O2', M: 32.0, dHf: 0 },
  N2: { id: 'N2', M: 28.01, dHf: 0 },
  CO2: { id: 'CO2', M: 44.01, dHf: -393.51 },
  NH3: { id: 'NH3', M: 17.03, dHf: -46.11 },
  NO: { id: 'NO', M: 30.01, dHf: 90.25 },
};

/** Oxidants a metal can reduce: aqueous ion -> (E° of its couple, electrons taken, what it becomes, rate factor). */
export const OXIDANTS: { ion: string; E: number; n: number; to: { phase?: string; comp?: string; gas?: string }; beta: number }[] = [
  { ion: 'H+', E: 0, n: 1, to: { gas: 'H2' }, beta: 1 },
  { ion: 'Ag+', E: 0.8, n: 1, to: { phase: 'Ag' }, beta: 12 },
  { ion: 'Fe3+', E: 0.77, n: 1, to: { comp: 'Fe2+' }, beta: 5 },
  { ion: 'Cu2+', E: 0.34, n: 2, to: { phase: 'Cu' }, beta: 5 },
  { ion: 'Pb2+', E: -0.13, n: 2, to: { phase: 'Pb' }, beta: 3 },
  { ion: 'Fe2+', E: -0.44, n: 2, to: { phase: 'Fe' }, beta: 1 },
  { ion: 'Zn2+', E: -0.76, n: 2, to: { phase: 'Zn' }, beta: 1 },
];

// ---- the tables can change: substances the user defines come and go with the experiment ----

const dataListeners: (() => void)[] = [];
/** Run f whenever COMPONENTS or PHASES change, to drop what was derived from them. */
export const onDataChange = (f: () => void) => void dataListeners.push(f);
export const dataChanged = () => dataListeners.forEach((f) => f());
