import { describe, expect, it } from 'vitest';
import { catalog, Lab, LabError } from './lab';

describe('headless lab', () => {
  it('weighs a solid on a tared balance', () => {
    const lab = new Lab();
    lab.place('balance', { as: 'scale' });
    lab.place('beaker', { variant: 100, on: 'scale', as: 'b' });
    lab.wait(1).tare('scale');
    lab.wait(1).add('b', 's:NaCl', 5);
    const r = lab.wait(1).read('scale');
    expect(r.reading!.value).toBeCloseTo(5, 1);
    expect(r.name).toBe('Electronic balance 1');
    expect(lab.read('b').on).toBe('Electronic balance 1');
  });

  it('titrates with a burette and follows the pH', () => {
    const lab = new Lab().title('Titration');
    lab.place('burette', { variant: 50, as: 'bur' });
    lab.place('erlenmeyer', { variant: 250, on: 'bur', as: 'flask' });
    lab.add('bur', 'NaOH 0.1 M', 50);
    lab.add('flask', 'HCl-0.1', 25).add('flask', 'Phenolphthalein', 3);
    lab.place('phmeter', { on: 'flask' });
    lab.wait(2).valve('bur', 0.25);
    lab.at(120).valve('bur', 0);
    const ph = lab.series('flask', 'pH', { from: 0, to: 120, every: 10 });
    expect(ph[0].value!).toBeLessThan(1.5);
    expect(ph.at(-1)!.value!).toBeGreaterThan(11);
    // 0.25 mL/s for 118 s, read from the top mark
    expect(lab.read('bur', { t: 120 }).reading!.value).toBeCloseTo(29.5, 0);
    expect(lab.read('pH probe 1', { t: 120 }).reading!.text).toMatch(/^pH 1[12]/);
  });

  it('makes a substance and a reaction and runs them', () => {
    const lab = new Lab();
    const glucose = lab.substance('Glucose');
    expect(glucose).toMatch(/^my:\d+$/);
    const yeast = lab.reaction({ name: 'Fermentation', equation: 'Glucose -> 2 C2H5OH + 2 g:CO2', k: 0.01, Ea: 40 });
    expect(yeast.balanced).toBe(true);
    lab.place('erlenmeyer', { as: 'f' });
    lab.add('f', 'water', 100).add('f', 'Glucose', 9);
    lab.place('syringe', { as: 'gas' });
    lab.tube('f', 'gas');
    lab.sceneInfo({ length: 300 });
    const end = lab.end();
    const f = end.objects.find((o) => o.name === 'Erlenmeyer flask 1')!;
    expect(f.contents!.dissolved.some((d) => d.species === 'EtOH')).toBe(true);
    expect(end.objects.find((o) => o.kind === 'syringe')!.reading!.value).toBeGreaterThan(10);
  });

  it('reads its own files back and the tutorial', () => {
    const lab = new Lab();
    lab.substance({ name: 'Sugar alcohol', formula: 'C6H14O6', solubility: 200, rho: 1.49 });
    lab.place('beaker', { as: 'b' });
    lab.add('b', 'water', 50).add('b', 'Sugar alcohol', 10);
    const back = Lab.fromJSON(JSON.stringify(lab.toJSON()));
    expect(back.substances[0].M).toBeCloseTo(182.17, 1);
    expect(back.end().objects[0].contents!.dissolved[0].name).toBe('Sugar alcohol');
    const tut = Lab.tutorial();
    expect(tut.experiment.scenes.length).toBe(19);
    expect(tut.end(4).objects.length).toBeGreaterThan(2);
    expect(tut.steps(0)[0].step).toMatch(/^Place/);
  });

  it('heats on a hot plate and reports the temperature', () => {
    const lab = new Lab();
    lab.place('hotplate', { as: 'hp' });
    lab.place('beaker', { variant: 250, on: 'hp', as: 'b' });
    lab.add('b', 'water', 100);
    lab.place('thermometer', { on: 'b' });
    lab.heat('hp', 100).stir('hp');
    lab.sceneInfo({ length: 600 });
    const t = lab.series('b', 'tempC', { every: 100 });
    expect(t.at(-1)!.value!).toBeGreaterThan(60);
    expect(lab.read('Thermometer probe 1', { t: 600 }).reading!.value!).toBeGreaterThan(60);
  });

  it('refuses what the app would refuse, with a hint', () => {
    const lab = new Lab();
    lab.place('beaker', { as: 'a' });
    expect(() => lab.place('kettle')).toThrow(/Use one of: beaker/);
    expect(() => lab.place('beaker', { on: 'a' })).toThrow(LabError);
    expect(() => lab.place('beaker', { variant: 333 })).toThrow(/Sizes: 50, 100/);
    expect(() => lab.add('a', 'unobtainium', 1)).toThrow(/Unknown reagent/);
    expect(() => lab.heat('a', 50)).toThrow(/not a hot plate/);
    expect(() => lab.reaction({ equation: 'g:O2 -> H2O' })).toThrow(/Gases can only be products/);
    expect(() => lab.read('Nothing 9')).toThrow(/Known: a/);
  });

  it('reads species names, with (aq), (s) and (g) when needed', () => {
    const lab = new Lab();
    lab.reaction({ name: 'Boil off', equation: 'NH3 -> NH3(g)', k: 0.001 });
    lab.reaction({ name: 'Silver', equation: 'Ag+ + Cl- -> AgCl(s)', k: 10 });
    expect(lab.reactions.map((r) => r.right[0].sp)).toEqual(['g:NH3', 'ph:AgCl']);
    expect(lab.reactions[0].left[0].sp).toBe('NH3');
  });

  it('places side by side without overlap and lists the catalog', () => {
    const lab = new Lab();
    const ids = [1, 2, 3, 4].map(() => lab.place('beaker', { variant: 500 }));
    expect(new Set(ids).size).toBe(4);
    const pts = lab.snapshot().objects.map((o) => [o.x, o.y]);
    expect(new Set(pts.map(String)).size).toBe(4);
    const c = catalog();
    expect(c.apparatus.find((a) => a.kind === 'beaker')!.sizes.length).toBe(5);
    expect(c.reagents.some((r) => r.id === 'phph')).toBe(true);
  });
});

describe('scripts', () => {
  it('runs the example scripts', async () => {
    const { runScript } = await import('./script');
    const titration = (await import('../../examples/titration.json')).default as never;
    const glucose = (await import('../../examples/glucose.json')).default as never;
    const a = runScript(titration);
    expect(a.failed).toEqual([]);
    expect(a.series[0].points.at(-1)!.value!).toBeGreaterThan(11);
    const b = runScript(glucose);
    expect(b.scenes).toBe(2);
    expect(b.series[0].points.at(-1)!.value!).toBeGreaterThan(10);
    const instruments = (await import('../../examples/instruments.json')).default as never;
    const c = runScript(instruments);
    expect(c.failed).toEqual([]);
    expect(c.warnings).toEqual([]);
  });

  it('says where a script goes wrong', async () => {
    const { runScript } = await import('./script');
    expect(() => runScript({ scenes: [{ steps: [{ do: 'place', kind: 'beaker', as: 'a' }, { do: 'pour', obj: 'a' }] }] })).toThrow(/scenes\[0\]\.steps\[1\] \(pour\): Unknown step/);
    expect(() => runScript({ scenes: [{ steps: [{ do: 'add', obj: 'a', reagent: 'water', amount: 5 }] }] })).toThrow(/Nothing is called "a"/);
  });
});
