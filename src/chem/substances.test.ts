import { describe, expect, it } from 'vitest';
import { newExperiment, Timeline, type Experiment } from '../sim/timeline';
import { checkExperiment } from '../sim/validate';
import type { Op, OpBody } from '../sim/world';
import { liquidML } from './mixture';
import { compId, molarMass, phaseId, PRESETS, reagentId, type CustomSubstance } from './substances';

let nid = 100;
const op = (t: number, b: OpBody): Op => ({ ...b, id: nid++, t });
const sub = (id: number, key: string): CustomSubstance => ({ id, ...PRESETS.find((p) => p.key === key)!.make() });

function exp(ops: Op[], substances: CustomSubstance[], length = 120): Experiment {
  const e = newExperiment();
  e.scenes = [{ id: 1, name: 'Scene 1', length, ops }];
  e.substances = substances;
  return e;
}

describe('custom substances', () => {
  it('reads molar masses from formulas', () => {
    expect(molarMass('C6H12O6')).toBeCloseTo(180.16, 1);
    expect(molarMass('CO(NH2)2')).toBeCloseTo(60.06, 1);
    expect(molarMass('CuSO4.5H2O')).toBeCloseTo(249.69, 0);
    expect(molarMass('Ca(OH)2')).toBeCloseTo(74.09, 1);
    expect(molarMass('Xy2')).toBeNull();
    expect(molarMass('C6H12O6)')).toBeNull();
    expect(molarMass('')).toBeNull();
  });

  it('dissolves glucose up to its solubility and leaves the rest', () => {
    const g = sub(1, 'Glucose');
    const place = op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null });
    const water = op(0, { type: 'add', obj: 1, reagent: 'water', amount: 50 });
    const tl = new Timeline();
    // 10 g in 50 mL: all of it dissolves
    const a = exp([place, water, op(1, { type: 'add', obj: 1, reagent: reagentId(1), amount: 10 })], [g], 600);
    const wa = tl.at(a, 0, 600).objs[1].mix!;
    expect(wa.phases[phaseId(1)]?.n ?? 0).toBeLessThan(1e-4);
    expect(wa.aq[compId(1)]).toBeCloseTo(10 / 180.16, 3);
    expect(liquidML(wa)).toBeGreaterThan(55);
    // 80 g in 50 mL: about 45 g dissolves (91 g per 100 g water), the rest stays solid
    const b = exp([place, water, op(1, { type: 'add', obj: 1, reagent: reagentId(1), amount: 80 })], [g], 1800);
    const wb = new Timeline().at(b, 0, 1800).objs[1].mix!;
    const left = (wb.phases[phaseId(1)]?.n ?? 0) * 180.16;
    expect(left).toBeGreaterThan(25);
    expect(left).toBeLessThan(45);
  });

  it('mixes a liquid substance into water', () => {
    const e = exp(
      [
        op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null }),
        op(0, { type: 'add', obj: 1, reagent: 'water', amount: 50 }),
        op(1, { type: 'add', obj: 1, reagent: reagentId(4), amount: 10 }),
      ],
      [sub(4, 'Glycerol')],
      30,
    );
    const m = new Timeline().at(e, 0, 30).objs[1].mix!;
    expect(m.phases[phaseId(4)]?.n ?? 0).toBeLessThan(1e-4);
    expect(m.aq[compId(4)]).toBeCloseTo((10 * 1.26) / 92.09, 3);
  });

  it('keeps substances through a file round trip and refuses unknown ones', () => {
    const g = sub(1, 'Glucose');
    const ops = [
      op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null }),
      op(1, { type: 'add', obj: 1, reagent: reagentId(1), amount: 5 }),
    ];
    const e = exp(ops, [g]);
    e.reactions = [{ id: 50, name: 'Burn', on: true, left: [{ sp: compId(1), n: 1 }], right: [{ sp: 'H2O', n: 6 }], k: 1, Ea: 50 }];
    const back = checkExperiment(JSON.parse(JSON.stringify(e)))!;
    expect(back.substances).toEqual([g]);
    expect(back.reactions![0].on).toBe(true);
    // an add naming a substance the file does not define is refused
    expect(checkExperiment(JSON.parse(JSON.stringify({ ...e, substances: undefined })))).toBeNull();
    // bad values are refused
    expect(checkExperiment(JSON.parse(JSON.stringify({ ...e, substances: [{ ...g, M: -1 }] })))).toBeNull();
  });
});
