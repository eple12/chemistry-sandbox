import { describe, expect, it } from 'vitest';
import { Lab } from '../api/lab';
import { MOLAR_GAS_ML } from '../chem/data';
import { contentLines } from '../model/contentLines';
import type { World } from './world';

describe('gas from a cylinder', () => {
  it('is listed with what the vessel took in, even an empty one', () => {
    const lab = new Lab();
    lab.place('beaker', { as: 'empty' });
    lab.place('beaker', { as: 'wet' });
    lab.add('wet', 'water', 50);
    lab.at(1).add('empty', 'gas:H2', 100).add('wet', 'gas:H2', 100);
    lab.at(5);
    const w = (lab as unknown as { world(): World }).world();
    for (const id of Object.keys(w.objs)) {
      const m = w.objs[+id].mix!;
      // hydrogen hardly dissolves: all 100 mL goes through, and is shown going through
      expect(m.gasThru!.H2 * MOLAR_GAS_ML).toBeCloseTo(100, 0);
      expect(contentLines(m).some(([name, v]) => name.startsWith('H2') && v === '100.0 mL')).toBe(true);
    }
  });
});
