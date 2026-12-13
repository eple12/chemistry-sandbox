import { describe, expect, it } from 'vitest';
import { deltaH, kOf, type CustomReaction } from './custom';
import { emptyMixture, speciate, type Mixture } from './mixture';
import { mixInto, stepMixture } from './process';
import { REAGENT } from './reagents';
import { checkExperiment } from '../sim/validate';
import { newExperiment } from '../sim/timeline';

const make = (parts: [string, number][]): Mixture => {
  const m = emptyMixture();
  for (const [id, amt] of parts) mixInto(m, REAGENT[id].make(amt));
  return m;
};

const run = (m: Mixture, seconds: number, reactions: CustomReaction[], dt = 0.25, stir = false) => {
  for (let t = 0; t < seconds; t += dt) stepMixture(m, { dt, stir, heatW: 0, hA: 0, Tamb: 298.15, topArea: 0, Cvessel: 0, reactions });
};

// a made-up exchange, to watch the arithmetic: Na+ <-> K+
const swap = (over: Partial<CustomReaction>): CustomReaction => ({ id: 1, name: 'swap', on: true, left: [{ sp: 'Na+', n: 1 }], right: [{ sp: 'K+', n: 1 }], k: 1, Ea: 0, ...over });
const ratio = (m: Mixture) => {
  const c = speciate(m)!.c;
  return c['K+'] / c['Na+'];
};
const KAt = (r: CustomReaction, T: number) => kOf(r.dG!) * Math.exp((-deltaH(r) * 1000) / 8.314 * (1 / T - 1 / 298.15));

describe('reactions with a ΔG°', () => {
  const dG = -8.314 * 298.15 * Math.log(2) / 1000; // K = 2 at 25 °C
  it('settle at Q = K, coming from either side', () => {
    const r = swap({ dG });
    const a = make([['NaCl-0.1', 100]]);
    run(a, 60, [r]);
    expect(ratio(a) / KAt(r, a.T)).toBeCloseTo(1, 2);
    const b = make([['water', 100], ['s:KNO3', 1.011]]);
    run(b, 180, [r], 0.25, true);
    expect(ratio(b) / KAt(r, b.T)).toBeCloseTo(1, 2);
  });
  it('do not swing past it when fast and the step is long', () => {
    const r = swap({ dG, k: 1e4 });
    const m = make([['NaCl-0.1', 100]]);
    const seen: number[] = [];
    for (let i = 0; i < 12; i++) {
      run(m, 1, [r], 1);
      seen.push(ratio(m) / KAt(r, m.T));
    }
    for (const q of seen) expect(q).toBeLessThan(1.001);
    expect(seen[seen.length - 1]).toBeCloseTo(1, 2);
  });
  it('without one, run forward to the end', () => {
    const m = make([['NaCl-0.1', 100]]);
    run(m, 120, [swap({ k: 1 })]);
    expect(ratio(m)).toBeGreaterThan(100);
  });
});

describe('orders', () => {
  it('order 0: the same rate whatever is left', () => {
    // k mol/(L s) times 0.1 L times 10 s = 1e-4 mol, a tenth of the Na+ there
    const m = make([['NaCl-0.1', 100]]);
    const na0 = speciate(m)!.c['Na+'] * 0.1;
    run(m, 10, [swap({ k: 1e-4, left: [{ sp: 'Na+', n: 1, o: 0 }] })]);
    const gone = na0 - speciate(m)!.c['Na+'] * speciate(m)!.V;
    expect(gone / 1e-4).toBeCloseTo(1, 1);
  });
  it('are kept with ΔG° when an experiment is read back', () => {
    const e = checkExperiment({ ...newExperiment(), reactions: [swap({ dG: -5, left: [{ sp: 'Na+', n: 2, o: 1.5 }] })] });
    expect(e?.reactions?.[0].dG).toBe(-5);
    expect(e?.reactions?.[0].left[0].o).toBe(1.5);
  });
});
