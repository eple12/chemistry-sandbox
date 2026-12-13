import { describe, expect, it } from 'vitest';
import { emptyMixture, liquidColor, liquidML, speciate, type Mixture } from './mixture';
import { mixInto, settle, stepMixture, type StepEnv } from './process';
import { REAGENT } from './reagents';

const make = (parts: [string, number][]): Mixture => {
  const m = emptyMixture();
  for (const [id, amt] of parts) mixInto(m, REAGENT[id].make(amt));
  return m;
};

const env = (over: Partial<StepEnv> = {}): StepEnv => ({
  dt: 0.25,
  stir: true,
  heatW: 0,
  hA: 0,
  Tamb: 298.15,
  topArea: 0,
  Cvessel: 0,
  ...over,
});

const run = (m: Mixture, seconds: number, e: Partial<StepEnv> = {}) => {
  const gas: Record<string, number> = {};
  const E = env(e);
  for (let t = 0; t < seconds; t += E.dt) {
    const o = stepMixture(m, E);
    for (const [g, n] of Object.entries(o.gas)) gas[g] = (gas[g] ?? 0) + n;
  }
  return gas;
};

const pH = (m: Mixture) => speciate(m)!.pH;
const C = (K: number) => K - 273.15;

describe('acids and bases', () => {
  it('strong acid and base', () => {
    expect(pH(make([['HCl-0.1', 100]]))).toBeCloseTo(1.0, 1);
    expect(pH(make([['NaOH-0.1', 100]]))).toBeCloseTo(13.0, 1);
    expect(pH(make([['water', 100]]))).toBeCloseTo(7.0, 1);
  });
  it('weak acid, weak base, buffer, carbonate', () => {
    expect(pH(make([['AcOH-1', 10], ['water', 90]]))).toBeCloseTo(2.88, 1);
    expect(pH(make([['NH3-1', 10], ['water', 90]]))).toBeCloseTo(11.13, 1);
    const buf = make([['AcOH-1', 10], ['water', 90], ['s:NaAc', 0.8203]]);
    run(buf, 60);
    expect(pH(buf)).toBeCloseTo(4.76, 1);
    const carb = make([['Na2CO3-0.5', 20], ['water', 80]]);
    expect(pH(carb)).toBeCloseTo(11.65, 1);
  });
  it('sulfuric acid 1 M, second step partial', () => {
    expect(pH(make([['H2SO4-1', 10], ['water', 90]]))).toBeGreaterThan(0.95);
    expect(pH(make([['H2SO4-1', 10], ['water', 90]]))).toBeLessThan(1.05);
  });
});

describe('heat', () => {
  it('neutralisation: 50 mL 1 M HCl + 50 mL 1 M NaOH warms by about 6.7 K', () => {
    const m = make([['HCl-1', 50]]);
    settle(m);
    mixInto(m, REAGENT['NaOH-1'].make(50));
    run(m, 1);
    expect(C(m.T) - 25).toBeGreaterThan(6.2);
    expect(C(m.T) - 25).toBeLessThan(7.2);
    expect(pH(m)).toBeCloseTo(7, 0);
  });
  it('NaOH dissolving warms, NH4NO3 cools', () => {
    const a = make([['water', 100]]);
    settle(a);
    mixInto(a, REAGENT['s:NaOH'].make(4));
    run(a, 60);
    expect(C(a.T) - 25).toBeGreaterThan(9);
    expect(C(a.T) - 25).toBeLessThan(11.5);
    const b = make([['water', 100]]);
    settle(b);
    mixInto(b, REAGENT['s:NH4NO3'].make(8));
    run(b, 60);
    expect(C(b.T) - 25).toBeLessThan(-4.5);
    expect(C(b.T) - 25).toBeGreaterThan(-7.5);
  });
  it('heating 100 mL water with 300 W reaches boiling and boils off', () => {
    const m = make([['water', 100]]);
    settle(m);
    run(m, 120, { heatW: 300, topArea: 30 });
    expect(C(m.T)).toBeGreaterThan(99);
    expect(C(m.T)).toBeLessThan(100.5);
    expect(liquidML(m)).toBeLessThan(100);
  });
});

describe('precipitation and solubility', () => {
  it('AgNO3 + NaCl gives AgCl', () => {
    const m = make([['AgNO3-0.1', 10], ['NaCl-0.1', 10]]);
    run(m, 1);
    expect(m.phases.AgCl.n).toBeCloseTo(0.001, 5);
    const sp = speciate(m)!;
    expect(sp.c['Ag+']).toBeLessThan(1e-4);
  });
  it('ammonia first precipitates Cu(OH)2, excess dissolves it to the ammine', () => {
    const m = make([['CuSO4-0.5', 10], ['water', 20], ['NH3-1', 6]]);
    run(m, 2);
    expect(m.phases['Cu(OH)2']?.n ?? 0).toBeGreaterThan(0.001);
    mixInto(m, REAGENT['NH3-6'].make(15));
    run(m, 120);
    expect(m.phases['Cu(OH)2']?.n ?? 0).toBeLessThan(2e-4);
    expect(speciate(m)!.c['Cu(NH3)4 2+']).toBeGreaterThan(0.05);
  });
  it('NaOH makes Cu(OH)2', () => {
    const m = make([['CuSO4-0.5', 10], ['NaOH-1', 10]]);
    run(m, 1);
    expect(m.phases['Cu(OH)2'].n).toBeGreaterThan(0.0045);
  });
  it('KNO3: 60 g in 100 mL does not all dissolve at 25 °C, does at 80 °C', () => {
    const m = make([['water', 100]]);
    settle(m);
    mixInto(m, REAGENT['s:KNO3'].make(60));
    run(m, 120, { hA: 50, Tamb: 298.15 });
    const left = m.phases.KNO3?.n ?? 0;
    expect(left * 101.1).toBeGreaterThan(15);
    run(m, 300, { hA: 50, Tamb: 353.15 });
    expect((m.phases.KNO3?.n ?? 0) * 101.1).toBeLessThan(1);
  });
  it('BaSO4 from BaCl2 and Na2SO4', () => {
    const m = make([['BaCl2-0.1', 10], ['Na2SO4-0.1', 10]]);
    run(m, 1);
    expect(m.phases.BaSO4.n).toBeCloseTo(0.001, 4);
  });
  it('salts of hydrolysing metals give clear acidic solutions, with no hydroxide', () => {
    // the aqua ion is a weak acid: 0.2 M CuSO4 is near pH 4, too acidic for Cu(OH)2
    const cu = make([['water', 50]]);
    settle(cu);
    mixInto(cu, REAGENT['s:CuSO4.5H2O'].make(2.5));
    run(cu, 60);
    expect(cu.phases['Cu(OH)2']?.n ?? 0).toBe(0);
    expect(pH(cu)).toBeGreaterThan(3.6);
    expect(pH(cu)).toBeLessThan(4.6);
    const bottles: [string, string, number, number][] = [
      ['CuSO4-0.5', 'Cu(OH)2', 3.5, 4.5],
      ['FeCl3-0.1', 'Fe(OH)3', 1.4, 2.2],
      ['ZnSO4-0.5', 'Zn(OH)2', 4.5, 6],
      ['PbNO3-0.1', 'Pb(OH)2', 3.5, 5],
      ['FeSO4-0.1', 'Fe(OH)2', 5, 6.5],
    ];
    for (const [id, hydroxide, lo, hi] of bottles) {
      const m = make([[id, 10]]);
      run(m, 30);
      expect(m.phases[hydroxide]?.n ?? 0, id).toBe(0);
      expect(pH(m), id).toBeGreaterThan(lo);
      expect(pH(m), id).toBeLessThan(hi);
    }
  });
});

describe('gas and redox', () => {
  it('marble chips in HCl give CO2', () => {
    const m = make([['HCl-1', 50]]);
    mixInto(m, REAGENT['s:CaCO3'].make(1));
    const gas = run(m, 300);
    expect(gas.CO2).toBeGreaterThan(0.007);
    expect(m.phases.CaCO3?.n ?? 0).toBeLessThan(0.002);
  });
  it('Mg ribbon in HCl gives H2 within a minute or two', () => {
    const m = make([['HCl-1', 50]]);
    mixInto(m, REAGENT['s:Mg'].make(0.1));
    const gas = run(m, 120);
    expect(gas.H2).toBeGreaterThan(0.0035);
    expect(C(m.T)).toBeGreaterThan(26);
  });
  it('zinc displaces copper', () => {
    const m = make([['CuSO4-0.5', 20]]);
    mixInto(m, REAGENT['s:Zn:powder'].make(0.5));
    run(m, 600);
    expect(m.phases.Cu?.n ?? 0).toBeGreaterThan(0.003);
  });
  it('MnO2 decomposes H2O2', () => {
    const m = make([['H2O2-3', 25]]);
    mixInto(m, REAGENT['s:MnO2'].make(0.5));
    const gas = run(m, 120);
    expect(gas.O2).toBeGreaterThan(0.009);
  });
  it('CO2 bubbled through limewater turns it milky', () => {
    const m = make([['limewater', 25]]);
    run(m, 1, { gasIn: { CO2: 0.0002 } });
    run(m, 5);
    expect(m.phases.CaCO3?.n ?? 0).toBeGreaterThan(0.0001);
  });
});

describe('indicators', () => {
  it('phenolphthalein is colourless in acid and pink in base', async () => {
    const { liquidColor } = await import('./mixture');
    const acid = make([['HCl-0.1', 50], ['phph', 3]]);
    const base = make([['NaOH-0.1', 50], ['phph', 3]]);
    const a = liquidColor(acid, speciate(acid)).rgb;
    const b = liquidColor(base, speciate(base)).rgb;
    expect(a[1]).toBeGreaterThan(200);
    expect(b[1]).toBeLessThan(120);
    expect(b[0]).toBeGreaterThan(b[1] + 60);
  });
});

describe('complexes and redox', () => {
  const solid = (m: Mixture, id: string) => m.phases[id]?.n ?? 0;

  it('zinc hydroxide forms with a little NaOH and redissolves in excess', () => {
    const m = make([['ZnSO4-0.5', 10], ['NaOH-1', 8]]);
    run(m, 60);
    const first = solid(m, 'Zn(OH)2');
    expect(first).toBeGreaterThan(0.003);
    mixInto(m, REAGENT['NaOH-1'].make(30));
    run(m, 300);
    expect(solid(m, 'Zn(OH)2')).toBeLessThan(first * 0.1);
    expect(speciate(m)!.c['Zn(OH)4 2-']).toBeGreaterThan(0.05);
  });

  it('nickel hydroxide dissolves in excess ammonia', () => {
    const m = make([['NiSO4-0.1', 10], ['NH3-1', 2]]);
    run(m, 60);
    expect(solid(m, 'Ni(OH)2')).toBeGreaterThan(2e-4);
    mixInto(m, REAGENT['NH3-6'].make(10));
    run(m, 300);
    expect(solid(m, 'Ni(OH)2')).toBeLessThan(5e-5);
    expect(speciate(m)!.c['Ni(NH3)6 2+']).toBeGreaterThan(0.03);
  });

  it('copper dissolves in nitric acid, giving NO', () => {
    const m = make([['HNO3-1', 25], ['s:Cu', 0.3]]);
    const gas = run(m, 600);
    expect(solid(m, 'Cu')).toBeLessThan((0.3 / 63.55) * 0.7);
    expect(gas.NO ?? 0).toBeGreaterThan(5e-4);
    expect(m.aq['Cu2+'] ?? 0).toBeGreaterThan(1e-3);
  });

  it('copper does not dissolve in hydrochloric acid', () => {
    const m = make([['HCl-1', 25], ['s:Cu', 0.3]]);
    run(m, 300);
    expect(solid(m, 'Cu')).toBeCloseTo(0.3 / 63.55, 6);
  });

  it('permanganate is decolourised by acidified iron(II)', () => {
    const m = make([['FeSO4-0.1', 10], ['H2SO4-1', 5], ['KMnO4-0.01', 5]]);
    run(m, 10);
    expect(m.aq['MnO4-'] ?? 0).toBeLessThan(1e-7);
    expect(m.aq['Fe3+'] ?? 0).toBeCloseTo(2.5e-4, 5);
  });

  it('peroxide turns acidified iodide brown, and iron(III) does too', () => {
    const a = make([['KI-0.1', 10], ['H2SO4-1', 5], ['H2O2-3', 5]]);
    run(a, 60);
    expect(a.aq.I2 ?? 0).toBeGreaterThan(2e-4);
    const b = make([['KI-0.1', 10], ['FeCl3-0.1', 5]]);
    run(b, 60);
    expect(b.aq.I2 ?? 0).toBeGreaterThan(1e-4);
    const lw = make([['KI-0.1', 10]]);
    expect(liquidColor(b, speciate(b)).rgb[2]).toBeLessThan(liquidColor(lw, speciate(lw)).rgb[2] - 40);
  });
});
