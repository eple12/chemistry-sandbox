import { describe, expect, it } from 'vitest';
import { Lab } from '../api/lab';
import { checkExperiment } from '../sim/validate';

const syringe = (lab: Lab) => lab.end().objects.find((o) => o.kind === 'syringe')!.reading!.value;

describe('gases from cylinders', () => {
  it('passes an insoluble gas through into a syringe', () => {
    const lab = new Lab();
    lab.place('erlenmeyer', { as: 'f' });
    lab.add('f', 'water', 50);
    lab.place('syringe', { as: 's' });
    lab.tube('f', 's');
    lab.wait(1).add('f', 'gas:H2', 40);
    lab.sceneInfo({ length: 10 });
    expect(syringe(lab)).toBeCloseTo(40, 0);
    // and says what it holds
    expect(lab.end().objects.find((o) => o.kind === 'syringe')!.reading!.text).toMatch(/\(H2 40\.\d\)/);
    expect(lab.read('f').contents!.waterML).toBeCloseTo(50, 0);
    expect(lab.read('f').contents!.volumeML).toBeCloseTo(50, 0);
  });

  it('turns limewater milky with carbon dioxide', () => {
    const lab = new Lab();
    lab.place('beaker', { as: 'b' });
    lab.add('b', 'limewater', 50);
    lab.wait(1).add('b', 'gas:CO2', 20);
    lab.sceneInfo({ length: 20 });
    const c = lab.end().objects[0].contents!;
    expect(c.undissolved.some((p) => p.phase === 'CaCO3')).toBe(true);
  });

  it('dissolves ammonia and makes the water basic', () => {
    const lab = new Lab();
    lab.place('beaker', { as: 'b' });
    lab.add('b', 'water', 100);
    lab.wait(1).add('b', 'Ammonia gas', 200);
    lab.sceneInfo({ length: 5 });
    expect(lab.end().objects[0].contents!.pH!).toBeGreaterThan(10.5);
  });

  it('lets gas from an empty vessel out into the room', () => {
    const lab = new Lab();
    lab.place('beaker', { as: 'b' });
    lab.wait(1).add('b', 'gas:O2', 30);
    lab.sceneInfo({ length: 5 });
    expect(lab.end().objects[0].contents!.volumeML).toBe(0);
  });
});

describe('gases of your own', () => {
  it('dissolves up to saturation, the rest leaves, and warming drives it out', () => {
    const lab = new Lab();
    const so2 = lab.substance('Sulfur dioxide');
    expect(lab.substances[0].state).toBe('g');
    lab.place('hotplate', { as: 'hp' });
    lab.place('erlenmeyer', { variant: 250, on: 'hp', as: 'f' });
    lab.add('f', 'water', 50);
    lab.place('syringe', { variant: 100, as: 's' });
    const t1 = lab.tube('f', 's');
    // 50 mL of water holds about 4.7 g, 73 mmol, 1800 mL of gas: 100 mL all dissolves bar the 10% that slips through
    lab.wait(1).add('f', so2, 100);
    lab.sceneInfo({ length: 20 });
    const held = lab.end().objects.find((o) => o.name.startsWith('Erlenmeyer'))!.contents!.dissolved.find((d) => d.name === 'Sulfur dioxide');
    expect(held!.M).toBeGreaterThan(0.06);
    expect(syringe(lab)).toBeGreaterThan(5);
    expect(syringe(lab)).toBeLessThan(15);
    // saturate it, then heat: the gas comes back out
    lab.add('f', so2, 3000);
    lab.wait(30);
    const before = lab.read('s').reading!.value;
    lab.removeTube(t1);
    lab.place('syringe', { variant: 100, as: 's2' });
    lab.tube('f', 's2');
    lab.heat('hp', 90);
    lab.sceneInfo({ length: 400 });
    expect(before).toBeGreaterThan(50);
    expect(lab.end().objects.filter((o) => o.kind === 'syringe')[1].reading!.value).toBeGreaterThan(20);
  });

  it('does not dissolve an insoluble gas', () => {
    const lab = new Lab();
    lab.substance('Methane');
    lab.place('beaker', { as: 'b' });
    lab.add('b', 'water', 20);
    lab.wait(1).add('b', 'Methane', 50);
    lab.sceneInfo({ length: 5 });
    const c = lab.end().objects[0].contents!;
    expect(c.dissolved.some((d) => d.name === 'Methane')).toBe(false);
  });

  it('can be a product of a reaction and saves and loads', () => {
    const lab = new Lab();
    const cl = lab.substance({ name: 'Chlorine', formula: 'Cl2', state: 'g', solubility: 0.7, dHf: 0 });
    expect(lab.substances[0].rho).toBeCloseTo(70.9 / 24465, 6);
    const r = lab.reaction({ name: 'Bleach', equation: '2 Cl- -> Chlorine(g)', k: 0.001, Ea: 40 });
    expect(r.id).toBeGreaterThan(0);
    const back = checkExperiment(JSON.parse(JSON.stringify(lab.toJSON())));
    expect(back!.substances![0].state).toBe('g');
    expect(back!.reactions![0].right[0].sp).toBe('g:' + cl);
  });
});

describe('stoppered vessels', () => {
  it('keep the gas put into them, and let it go when opened', () => {
    const lab = new Lab();
    lab.place('erlenmeyer', { variant: 250, as: 'f' });
    lab.place('erlenmeyer', { variant: 250, as: 'open' });
    lab.add('f', 'water', 50).stopper('f');
    lab.wait(1).add('f', 'gas:H2', 40).add('open', 'gas:H2', 40);
    lab.sceneInfo({ length: 20 });
    const f = lab.read('f', { t: 10 }).contents!;
    expect(f.gasInsideML!.H2).toBeCloseTo(40, 0);
    // 40 mL more gas in the ~220 mL over the water
    expect(f.pressureAtm!).toBeGreaterThan(1.15);
    expect(f.pressureAtm!).toBeLessThan(1.25);
    expect(lab.read('open', { t: 10 }).contents!.gasInsideML).toBeUndefined();
    lab.at(12).stopper('f', false);
    expect(lab.read('f', { t: 15 }).contents!.gasInsideML).toBeUndefined();
  });

  it('send what they hold on through a tube leading out', () => {
    const lab = new Lab();
    lab.place('erlenmeyer', { as: 'f' });
    lab.place('syringe', { as: 's' });
    lab.stopper('f');
    lab.wait(1).add('f', 'gas:H2', 30);
    lab.at(5).tube('f', 's');
    lab.sceneInfo({ length: 10 });
    expect(lab.read('f', { t: 4 }).contents!.gasInsideML!.H2).toBeCloseTo(30, 0);
    expect(syringe(lab)).toBeCloseTo(30, 0);
  });

  it('lose no water to the air, and blow the stopper out when the pressure is too high', () => {
    const lab = new Lab();
    lab.place('hotplate', { as: 'hp' });
    lab.place('erlenmeyer', { on: 'hp', as: 'f' });
    lab.place('beaker', { as: 'gas' });
    lab.add('f', 'water', 50).stopper('f');
    lab.heat('hp', 90);
    lab.sceneInfo({ length: 300 });
    expect(lab.read('f', { t: 299 }).contents!.waterML).toBeCloseTo(50, 1);
    // a lot of hydrogen into a small closed tube
    lab.stopper('gas');
    lab.at(10).add('gas', 'gas:H2', 1000);
    const g = lab.read('gas', { t: 20 }).contents!;
    expect(g.stopperPoppedAt).toBeGreaterThan(9);
    expect(g.gasInsideML).toBeUndefined();
    expect(lab.read('gas', { t: 20 }).settings.stopper).toBe(0);
  });

  it('let limewater take up the carbon dioxide held over it', () => {
    const lab = new Lab();
    lab.place('hotplate', { as: 'hp' });
    lab.place('erlenmeyer', { variant: 250, on: 'hp', as: 'f' });
    lab.add('f', 'limewater', 50).stopper('f');
    // stirred: it crosses the surface far faster than from a still liquid
    lab.stir('hp');
    lab.sceneInfo({ length: 3600 });
    // carbon dioxide held in a second, empty flask, then let into the first through a tube
    lab.place('erlenmeyer', { variant: 250, as: 'src' });
    lab.stopper('src');
    lab.at(1).add('src', 'gas:CO2', 15);
    const early = lab.read('src', { t: 5 }).contents!.gasInsideML!.CO2;
    expect(early).toBeCloseTo(15, 0);
    lab.at(6).tube('src', 'f');
    const late = lab.read('f', { t: 3600 }).contents!;
    expect(late.undissolved.some((p) => p.phase === 'CaCO3')).toBe(true);
    expect(late.gasInsideML?.CO2 ?? 0).toBeLessThan(1);
  });

  it('balance a soluble gas between the liquid and the gas over it', () => {
    const lab = new Lab();
    lab.place('hotplate', { as: 'hp' });
    lab.place('erlenmeyer', { variant: 250, on: 'hp', as: 'f' });
    lab.add('f', 'water', 100).stopper('f');
    lab.stir('hp');
    lab.wait(1).add('f', 'gas:CO2', 100);
    lab.sceneInfo({ length: 1200 });
    const c = lab.read('f', { t: 1200 }).contents!;
    const pCO2 = c.gasInsideML!.CO2 / 1000 / 24.465 * 0.082057 * 298.15 / ((250 * 1.1 - 100) / 1000);
    const h2co3 = c.dissolved.find((d) => d.species === 'H2CO3')!.M;
    // Henry's law, within the slack of the head space estimate
    expect(h2co3 / pCO2).toBeGreaterThan(0.034 * 0.8);
    expect(h2co3 / pCO2).toBeLessThan(0.034 * 1.25);
    // ammonia: nearly all of it goes into the water
    const nh = new Lab();
    nh.place('erlenmeyer', { variant: 250, as: 'f' });
    nh.add('f', 'water', 100).stopper('f');
    nh.wait(1).add('f', 'Ammonia gas', 100);
    nh.sceneInfo({ length: 600 });
    expect(nh.read('f', { t: 600 }).contents!.gasInsideML?.NH3 ?? 0).toBeLessThan(0.5);
  });

  it('hold gas from a cylinder at once', () => {
    const lab = new Lab();
    lab.place('erlenmeyer', { variant: 250, as: 'f' });
    lab.add('f', 'water', 100).stopper('f');
    lab.wait(1).add('f', 'gas:O2', 10);
    expect(lab.read('f', { t: 1 }).contents!.gasInsideML!.O2).toBeCloseTo(10, 1);
  });

  it('push their air down a tube as they warm, and all of it once they boil', () => {
    const lab = new Lab();
    lab.place('hotplate', { as: 'hp' });
    lab.place('roundflask', { variant: 100, on: 'hp', as: 'f' });
    lab.add('f', 'water', 60);
    lab.place('syringe', { as: 's' });
    lab.tube('f', 's');
    lab.heat('hp', 300);
    lab.sceneInfo({ length: 1500 });
    const f = lab.read('f', { t: 1500 }).contents!;
    const got = lab.read('s', { t: 1500 }).reading!.value;
    // the air over the water (about the head space), steam not counted: it condenses in the cold tube
    expect(f.waterML).toBeLessThan(59);
    expect(got).toBeGreaterThan(40);
    expect(got).toBeLessThan(75);
    expect(lab.read('s', { t: 1500 }).reading!.text).toMatch(/N2 .*O2/);
  });

  it('do not boil when shut: the pressure climbs to the limit set and the stopper flies', () => {
    const run = (maxAtm?: number) => {
      const lab = new Lab();
      lab.place('hotplate', { as: 'hp' });
      lab.place('erlenmeyer', { variant: 100, on: 'hp', as: 'f' });
      lab.add('f', 'water', 30).stopper('f', true, maxAtm === undefined ? {} : { maxAtm });
      lab.heat('hp', 300);
      lab.sceneInfo({ length: 900 });
      return lab.read('f', { t: 900 }).contents!;
    };
    const weak = run(1.5);
    const strong = run(4);
    expect(weak.stopperPoppedAt).toBeGreaterThan(0);
    expect(strong.stopperPoppedAt ?? 9999).toBeGreaterThan(weak.stopperPoppedAt!);
    expect(() => new Lab().place('beaker', { as: 'b' }) && new Lab().stopper('x', true, { maxAtm: 50 })).toThrow();
  });
});
