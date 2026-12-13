// Checks against handbook values, one for each point of the December 2026 chemistry review.
import { describe, expect, it } from 'vitest';
import { Lab } from '../api/lab';
import { absorbanceAt, conductivity } from '../sim/instruments';
import { kOf, type CustomReaction } from './custom';
import { dissolutionDH, emptyMixture, Kw, speciate, type Mixture } from './mixture';
import { boilingPoint, mixInto, stepMixture } from './process';
import { PHASES } from './data';
import { REAGENT } from './reagents';

const make = (parts: [string, number][]): Mixture => {
  const m = emptyMixture();
  for (const [id, amt] of parts) mixInto(m, REAGENT[id].make(amt));
  return m;
};
/** Held at `T` K by a strong pull to the surroundings. */
const run = (m: Mixture, seconds: number, o: { stir?: boolean; reactions?: CustomReaction[]; T?: number; dt?: number } = {}) => {
  const dt = o.dt ?? 0.25;
  const T = o.T ?? 298.15;
  for (let t = 0; t < seconds; t += dt) stepMixture(m, { dt, stir: !!o.stir, heatW: 0, hA: o.T ? 50 : 0, Tamb: T, topArea: 0, Cvessel: 0, reactions: o.reactions ?? [] });
};
const swap = (over: Partial<CustomReaction>): CustomReaction => ({ id: 1, name: 'swap', on: true, left: [{ sp: 'Na+', n: 1 }], right: [{ sp: 'K+', n: 1 }], k: 1, Ea: 0, ...over });

describe('handbook values', () => {
  it('dissolves nitrates with their measured heats (NO3- at -207.36 kJ/mol)', () => {
    expect(dissolutionDH('KNO3')).toBeCloseTo(34.89, 1);
    expect(dissolutionDH('NH4NO3')).toBeCloseTo(25.69, 1);
    expect(dissolutionDH('AgNO3')).toBeCloseTo(22.59, 1);
  });

  it('stirs only what happens at a solid surface', () => {
    const go = (stir: boolean) => {
      const m = make([['NaCl-0.1', 100]]);
      run(m, 20, { stir, reactions: [swap({ k: 0.01 })] });
      return speciate(m)!.c['K+'];
    };
    expect(go(true) / go(false)).toBeCloseTo(1, 6);
  });

  it('brings a sample cell to room temperature in minutes', () => {
    const lab = new Lab();
    lab.place('hotplate', { as: 'hp' });
    lab.place('beaker', { variant: 100, on: 'hp', as: 'b' });
    lab.add('b', 'water', 50);
    lab.heat('hp', 90);
    lab.place('polarimeter', { as: 'pol' });
    lab.place('refractometer', { as: 'ref' });
    lab.at(900).transfer('b', 'pol', 10).transfer('b', 'ref', 1);
    lab.sceneInfo({ length: 3000 });
    expect(lab.read('b', { t: 900 }).contents!.tempC).toBeGreaterThan(50);
    // about a 10 min time constant for the tube, 1 min for the prism
    expect(lab.read('pol', { t: 2700 }).contents!.tempC).toBeLessThan(30);
    expect(lab.read('ref', { t: 1200 }).contents!.tempC).toBeLessThan(26);
  });

  it('counts free H+ and OH- in the boiling point', () => {
    const rise = (parts: [string, number][]) => boilingPoint(make(parts)) - 373.15;
    // 1 mol in about 1 kg of water: i = 2 for all three
    const nacl = rise([['water', 1000], ['s:NaCl', 58.44]]);
    const naoh = rise([['water', 1000], ['s:NaOH', 40.0]]);
    expect(naoh / nacl).toBeGreaterThan(0.9);
    expect(naoh / nacl).toBeLessThan(1.1);
  });

  it('reads the KCl conductivity standards', () => {
    for (const [M, mScm] of [
      [0.001, 0.1469],
      [0.01, 1.413],
      [0.1, 12.89],
    ]) {
      const m = make([['water', 1000]]);
      m.aq['K+'] = M;
      m.aq['Cl-'] = M;
      expect(Math.abs(conductivity(m) * 1000 / mScm - 1)).toBeLessThan(0.03);
    }
  });

  it('settles at Q = K whatever order is set', () => {
    const r = swap({ dG: 0, k: 1, left: [{ sp: 'Na+', n: 1, o: 2 }] });
    const m = make([['NaCl-0.1', 100]]);
    run(m, 600, { reactions: [r] });
    const c = speciate(m)!.c;
    expect(c['K+'] / c['Na+']).toBeCloseTo(kOf(0), 2);
  });

  it('follows the solubility table of a very soluble salt', () => {
    // 150 g of KNO3 in 100 g of water at 60 °C: about 110 g goes in
    const m = make([['water', 100], ['s:KNO3', 150]]);
    run(m, 1200, { T: 333.15, stir: true, dt: 0.5 });
    const left = (m.phases.KNO3?.n ?? 0) * PHASES.KNO3.M;
    expect(150 - left).toBeGreaterThan(100);
    expect(150 - left).toBeLessThan(120);
  });

  it('sees hydrated copper(II) in the near infrared', () => {
    const m = make([['CuSO4-0.5', 10]]);
    expect(absorbanceAt(m, 800, 1)).toBeGreaterThan(absorbanceAt(m, 620, 1));
    expect(absorbanceAt(m, 800, 1) / 0.5).toBeGreaterThan(9);
  });

  it('has water ionise as the tables say when hot', () => {
    expect(-Math.log10(Kw(373.15))).toBeCloseTo(12.26, 1);
    expect(-Math.log10(Kw(323.15))).toBeCloseTo(13.26, 1);
  });

  it('saturates limewater at 0.020 M', () => {
    const m = make([['water', 100], ['s:Ca(OH)2', 1]]);
    run(m, 1200, { stir: true });
    expect(speciate(m)!.c['Ca2+']).toBeCloseTo(0.02, 2);
  });
});
