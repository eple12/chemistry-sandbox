import { describe, expect, it } from 'vitest';
import { Lab } from '../api/lab';

const reading = (lab: Lab, ref: string, t?: number) => lab.read(ref, t === undefined ? {} : { t }).reading!.value!;

describe('instruments', () => {
  it('follows Beer-Lambert in a spectrophotometer', () => {
    const lab = new Lab();
    lab.place('spectro', { as: 'sp' });
    lab.place('cuvette', { on: 'sp', as: 'c' });
    lab.add('c', 'water', 2).add('c', 'KMnO4-0.01', 0.1);
    lab.wavelength('sp', 525);
    const a1 = reading(lab, 'sp', 1);
    lab.at(2).add('c', 'KMnO4-0.01', 0.1);
    const a2 = reading(lab, 'sp', 3);
    expect(a1).toBeGreaterThan(0.1);
    expect(a1).toBeLessThan(2);
    // twice the permanganate in a little more liquid: 0.1/2.1 -> 0.2/2.2 of the stock
    expect(a2 / a1).toBeCloseTo(0.2 / 2.2 / (0.1 / 2.1), 1);
    const sp = lab.spectrum('sp', { t: 3 });
    const peak = sp.reduce((a, b) => (b.A > a.A ? b : a));
    expect(peak.nm).toBeGreaterThan(500);
    expect(peak.nm).toBeLessThan(560);
    // copper(II) absorbs red
    const cu = new Lab();
    cu.place('beaker', { as: 'b' });
    cu.add('b', 'CuSO4-0.5', 20);
    const s = cu.spectrum('b');
    expect(s.find((p) => p.nm === 620)!.A).toBeGreaterThan(s.find((p) => p.nm === 450)!.A * 5);
  });

  it('zeroes a spectrophotometer on a blank', () => {
    const lab = new Lab();
    lab.place('spectro', { as: 'sp' });
    lab.place('cuvette', { on: 'sp', as: 'c' });
    lab.add('c', 'CuSO4-0.5', 3);
    lab.wavelength('sp', 620);
    lab.at(1).tare('sp');
    expect(reading(lab, 'sp', 2)).toBeCloseTo(0, 2);
  });

  it('reads optical rotation, refractive index and conductivity', () => {
    const lab = new Lab();
    lab.place('beaker', { variant: 100, as: 'b' });
    // 10 g sucrose made up to about 100 mL
    lab.add('b', 'water', 93.5).add('b', 's:Sucrose', 10);
    lab.place('polarimeter', { as: 'pol' });
    lab.place('refractometer', { as: 'ref' });
    lab.place('condmeter', { on: 'b' });
    lab.at(120).transfer('b', 'pol', 10).transfer('b', 'ref', 1);
    const alpha = reading(lab, 'pol', 121);
    expect(alpha).toBeGreaterThan(6.2);
    expect(alpha).toBeLessThan(7.0);
    const n = reading(lab, 'ref', 121);
    expect(n).toBeGreaterThan(1.346);
    expect(n).toBeLessThan(1.35);
    expect(reading(lab, 'Conductivity probe 1', 121)).toBeLessThan(0.01);
    const kcl = new Lab();
    kcl.place('beaker', { as: 'b' });
    kcl.add('b', 'water', 100).add('b', 's:NaCl', 0.0584);
    kcl.place('condmeter', { on: 'b', as: 'k' });
    // 0.01 M NaCl: 1.19 mS/cm at 25 °C
    expect(reading(kcl, 'k', 60)).toBeGreaterThan(1.1);
    expect(reading(kcl, 'k', 60)).toBeLessThan(1.3);
  });

  it('rotates light with a substance the user made', () => {
    const lab = new Lab();
    const glu = lab.substance('Glucose');
    const fru = lab.substance('Fructose');
    lab.place('polarimeter', { as: 'pol' });
    lab.add('pol', 'water', 9).add('pol', glu, 0.5).add('pol', fru, 0.5);
    // 0.05 g/mL of each: 0.05 * (52.7 - 92.4)
    const a = reading(lab, 'pol', 60);
    expect(a).toBeLessThan(-1.7);
    expect(a).toBeGreaterThan(-2.2);
  });

  it('filters a precipitate out and centrifuges a suspension down', () => {
    const lab = new Lab();
    lab.place('beaker', { as: 'b' });
    lab.add('b', 'AgNO3-0.1', 10).add('b', 'NaCl-0.1', 15);
    lab.place('filter', { as: 'f' });
    lab.place('erlenmeyer', { on: 'f', as: 'flask' });
    lab.at(5).transfer('b', 'f', 'all');
    lab.sceneInfo({ length: 300 });
    const f = lab.read('f', { t: 300 }).contents!;
    const flask = lab.read('flask', { t: 300 }).contents!;
    expect(f.undissolved.find((p) => p.phase === 'AgCl')!.g).toBeCloseTo(0.1433, 2);
    expect(flask.volumeML).toBeGreaterThan(22);
    expect(flask.undissolved.length).toBe(0);
    expect(flask.dissolved.some((d) => d.species === 'Na+')).toBe(true);

    const spin = (rpm: number) => {
      const c = new Lab();
      c.place('centrifuge', { as: 'cf' });
      c.place('testtube', { on: 'cf', as: 't' });
      c.add('t', 'BaCl2-0.1', 5).add('t', 'Na2SO4-0.1', 5);
      c.at(1).spin('cf', rpm);
      c.place('turbidimeter', { as: 'tb' });
      c.at(30).spin('cf', 0).move('t', { on: 'tb' });
      return c.read('tb', { t: 31 }).reading!.value!;
    };
    const still = spin(0);
    expect(still).toBeGreaterThan(20);
    expect(spin(4000)).toBeLessThan(still / 5);
  });

  it('heats and cools in baths and keeps heat in a calorimeter', () => {
    const lab = new Lab();
    lab.place('bath', { as: 'wb' });
    lab.place('beaker', { variant: 100, on: 'wb', as: 'b' });
    lab.add('b', 'water', 50);
    lab.heat('wb', 60);
    lab.place('icebath', { as: 'ice' });
    lab.place('beaker', { variant: 100, on: 'ice', as: 'c' });
    lab.add('c', 'water', 50);
    lab.sceneInfo({ length: 1200 });
    expect(lab.read('b', { t: 1200 }).contents!.tempC).toBeGreaterThan(55);
    expect(lab.read('c', { t: 1200 }).contents!.tempC).toBeLessThan(4);

    const cal = (kind: string) => {
      const c = new Lab();
      c.place(kind, { as: 'v' });
      c.add('v', 'water', 100).add('v', 's:NaOH', 4);
      c.sceneInfo({ length: 900 });
      return c.series('v', 'tempC', { every: 300 }).map((p) => p.value!);
    };
    const cup = cal('calorimeter');
    const open = cal('beaker');
    // about 10 K rise from 0.1 mol NaOH, held in the cup
    expect(Math.max(...cup)).toBeGreaterThan(33);
    expect(cup.at(-1)!).toBeGreaterThan(open.at(-1)! + 3);
  });

  it('weighs to 0.1 mg on the analytical balance', () => {
    const lab = new Lab();
    lab.place('balance', { variant: 'analytical', as: 'ab' });
    lab.place('beaker', { variant: 50, on: 'ab', as: 'b' });
    lab.at(1).tare('ab').at(2).add('b', 's:NaCl', 0.1234);
    expect(lab.read('ab', { t: 3 }).reading!.text).toBe('0.1234 g');
  });
});
