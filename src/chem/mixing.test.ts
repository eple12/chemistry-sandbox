import { describe, expect, it } from 'vitest';
import { Lab } from '../api/lab';

const mixT = (water: number, ethanol: number) => {
  const lab = new Lab();
  lab.place('beaker', { variant: 100, as: 'b' });
  lab.add('b', 'water', water).add('b', 'EtOH', ethanol);
  lab.sceneInfo({ length: 2 });
  return lab.end().objects[0].contents!.tempC;
};

describe('mixing ethanol and water', () => {
  it('warms a few degrees, as measured, not by the dilute heat of solution', () => {
    // about +5 to +8 °C for 30 mL water and 20 mL ethanol
    const t = mixT(30, 20);
    expect(t).toBeGreaterThan(29);
    expect(t).toBeLessThan(34);
  });

  it('warms a little when only a splash goes in', () => {
    const t = mixT(95, 5);
    expect(t).toBeGreaterThan(25.5);
    expect(t).toBeLessThan(28);
  });
});
