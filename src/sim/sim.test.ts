import { describe, expect, it } from 'vitest';
import { liquidML, speciate } from '../chem/mixture';
import { newExperiment, Timeline, type Experiment } from './timeline';
import type { Op, OpBody } from './world';
import { balanceReading } from './world';
import { balance } from '../chem/custom';
import { checkExperiment } from './validate';

let nid = 100;
const op = (t: number, b: OpBody): Op => ({ ...b, id: nid++, t });

function exp(scenes: Op[][], lengths?: number[]): Experiment {
  const e = newExperiment();
  e.scenes = scenes.map((ops, i) => ({ id: i + 1, name: `Scene ${i + 1}`, length: lengths?.[i] ?? 60, ops }));
  return e;
}

describe('world and timeline', () => {
  it('stands a thing on a host placed after it at the same instant', () => {
    // a beaker put down, then a hot plate, then the beaker moved onto it: one place op that names
    // a host not yet there when it runs
    const e = exp([
      [
        op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 10, y: 10, rot: 0, on: 2 }),
        op(0, { type: 'add', obj: 1, reagent: 'water', amount: 50 }),
        op(0, { type: 'place', obj: 2, kind: 'hotplate', variant: '', x: 10, y: 10, rot: 0, on: null }),
      ],
    ]);
    const w = new Timeline().at(e, 0, 0);
    expect(w.objs[1].on).toBe(2);
    expect(liquidML(w.objs[1].mix!)).toBeGreaterThan(49);
  });

  it('places, adds and reacts over time', () => {
    const e = exp([
      [
        op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null }),
        op(0, { type: 'add', obj: 1, reagent: 'HCl-1', amount: 50 }),
        op(5, { type: 'add', obj: 1, reagent: 'NaOH-1', amount: 50 }),
      ],
    ]);
    const tl = new Timeline();
    const w0 = tl.at(e, 0, 0);
    expect(liquidML(w0.objs[1].mix!)).toBeGreaterThan(49);
    expect(speciate(w0.objs[1].mix!)!.pH).toBeLessThan(0.5);
    const w1 = tl.at(e, 0, 10);
    expect(liquidML(w1.objs[1].mix!)).toBeGreaterThan(99);
    expect(speciate(w1.objs[1].mix!)!.pH).toBeGreaterThan(5);
    expect(w1.objs[1].mix!.T - 273.15).toBeGreaterThan(29);
  });

  it('carries the end of one scene into the next', () => {
    const e = exp(
      [
        [op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '100', x: 0, y: 0, rot: 0, on: null }), op(0, { type: 'add', obj: 1, reagent: 'AgNO3-0.1', amount: 20 })],
        [op(0, { type: 'add', obj: 1, reagent: 'NaCl-0.1', amount: 20 })],
      ],
      [10, 30],
    );
    const tl = new Timeline();
    const w = tl.at(e, 1, 30);
    expect(w.objs[1].mix!.phases.AgCl?.n ?? 0).toBeGreaterThan(0.0018);
  });

  it('weighs on a balance and heats on a hot plate', () => {
    const e = exp(
      [
        [
          op(0, { type: 'place', obj: 1, kind: 'balance', variant: 'std', x: 0, y: 0, rot: 0, on: null }),
          op(0, { type: 'place', obj: 2, kind: 'beaker', variant: '100', x: 0, y: 0, rot: 0, on: 1 }),
          op(1, { type: 'tare', obj: 1 }),
          op(2, { type: 'add', obj: 2, reagent: 's:NaCl', amount: 5.85 }),
          op(3, { type: 'place', obj: 3, kind: 'hotplate', variant: 'std', x: 8, y: 0, rot: 0, on: null }),
          op(3, { type: 'place', obj: 4, kind: 'beaker', variant: '250', x: 8, y: 0, rot: 0, on: 3 }),
          op(3, { type: 'add', obj: 4, reagent: 'water', amount: 100 }),
          op(3, { type: 'set', obj: 3, key: 'heat', value: 300 }),
        ],
      ],
      [600],
    );
    const tl = new Timeline();
    const w = tl.at(e, 0, 4);
    expect(balanceReading(w, w.objs[1])).toBeCloseTo(5.85, 1);
    const hot = tl.at(e, 0, 600);
    expect(hot.objs[4].mix!.T - 273.15).toBeGreaterThan(90);
  });

  it('drains a burette into the flask below', () => {
    const e = exp([
      [
        op(0, { type: 'place', obj: 1, kind: 'burette', variant: '50', x: 0, y: 0, rot: 0, on: null }),
        op(0, { type: 'place', obj: 2, kind: 'erlenmeyer', variant: '250', x: 0, y: 1, rot: 0, on: 1 }),
        op(0, { type: 'add', obj: 1, reagent: 'NaOH-0.1', amount: 50 }),
        op(0, { type: 'add', obj: 2, reagent: 'HCl-0.1', amount: 20 }),
        op(0, { type: 'add', obj: 2, reagent: 'phph', amount: 2 }),
        op(1, { type: 'set', obj: 1, key: 'valve', value: 0.5 }),
      ],
    ]);
    const tl = new Timeline();
    const w = tl.at(e, 0, 45);
    expect(liquidML(w.objs[1].mix!)).toBeCloseTo(28, 0);
    expect(speciate(w.objs[2].mix!)!.pH).toBeGreaterThan(8);
  });

  it('sends gas through a tube', () => {
    const e = exp(
      [
        [
          op(0, { type: 'place', obj: 1, kind: 'erlenmeyer', variant: '250', x: 0, y: 0, rot: 0, on: null }),
          op(0, { type: 'place', obj: 2, kind: 'testtube', variant: '50', x: 4, y: 0, rot: 0, on: null }),
          op(0, { type: 'add', obj: 2, reagent: 'limewater', amount: 30 }),
          op(0, { type: 'link', link: 3, a: 1, b: 2 }),
          op(0, { type: 'add', obj: 1, reagent: 's:CaCO3', amount: 0.2 }),
          op(0, { type: 'add', obj: 1, reagent: 'HCl-1', amount: 30 }),
          // much more CO2 later clears it again as Ca(HCO3)2
          op(150, { type: 'add', obj: 1, reagent: 's:CaCO3', amount: 2 }),
        ],
      ],
      [450],
    );
    const tl = new Timeline();
    const milky = tl.at(e, 0, 140).objs[2].mix!.phases.CaCO3?.n ?? 0;
    expect(milky).toBeGreaterThan(1e-4);
    expect(tl.at(e, 0, 450).objs[2].mix!.phases.CaCO3?.n ?? 0).toBeLessThan(milky / 2);
  });
});

describe('replay', () => {
  it('gives the same world after an edit as a fresh replay, reusing earlier checkpoints', () => {
    const base = [
      op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null }),
      op(0, { type: 'add', obj: 1, reagent: 'CuSO4-0.5', amount: 20 }),
      op(10, { type: 'add', obj: 1, reagent: 'NaOH-1', amount: 10 }),
    ];
    const e1 = exp([base], [120]);
    const tl = new Timeline();
    tl.at(e1, 0, 120);
    const extra = op(60, { type: 'add', obj: 1, reagent: 'HCl-1', amount: 30 });
    const e2: Experiment = { ...e1, scenes: [{ ...e1.scenes[0], ops: [...base, extra] }] };
    const t0 = performance.now();
    const a = tl.at(e2, 0, 120);
    const fast = performance.now() - t0;
    const b = new Timeline().at(e2, 0, 120);
    expect(JSON.stringify(a.objs[1].mix)).toBe(JSON.stringify(b.objs[1].mix));
    expect(fast).toBeLessThan(5000);
  });

  it('precipitates at once when solutions are mixed', () => {
    const e = exp([
      [
        op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null }),
        op(0, { type: 'add', obj: 1, reagent: 'CuSO4-0.5', amount: 20 }),
        op(0, { type: 'add', obj: 1, reagent: 'NaOH-1', amount: 20 }),
      ],
    ]);
    const m = new Timeline().at(e, 0, 0).objs[1].mix!;
    expect(m.phases['Cu(OH)2']?.n ?? 0).toBeGreaterThan(0.009);
    expect(speciate(m)!.c['Cu2+'] ?? 0).toBeLessThan(1e-6);
  });
});

describe('gas routing', () => {
  const gen = (extra: Op[]) =>
    exp(
      [
        [
          op(0, { type: 'place', obj: 1, kind: 'erlenmeyer', variant: '250', x: 0, y: 0, rot: 0, on: null }),
          op(0, { type: 'add', obj: 1, reagent: 's:CaCO3', amount: 0.3 }),
          op(0, { type: 'add', obj: 1, reagent: 'HCl-1', amount: 40 }),
          ...extra,
        ],
      ],
      [300],
    );

  it('shares gas between two tubes instead of copying it', () => {
    const one = new Timeline().at(
      gen([
        op(0, { type: 'place', obj: 2, kind: 'syringe', variant: '100', x: 4, y: 0, rot: 0, on: null }),
        op(0, { type: 'link', link: 3, a: 1, b: 2 }),
      ]),
      0,
      300,
    );
    const two = new Timeline().at(
      gen([
        op(0, { type: 'place', obj: 2, kind: 'syringe', variant: '100', x: 4, y: 0, rot: 0, on: null }),
        op(0, { type: 'place', obj: 4, kind: 'syringe', variant: '100', x: -4, y: 0, rot: 0, on: null }),
        op(0, { type: 'link', link: 3, a: 1, b: 2 }),
        op(0, { type: 'link', link: 5, a: 1, b: 4 }),
        op(0, { type: 'link', link: 6, a: 1, b: 4 }),
      ]),
      0,
      300,
    );
    const total = one.objs[2].gasML;
    expect(total).toBeGreaterThan(40);
    expect(total).toBeLessThan(90);
    expect(two.objs[2].gasML + two.objs[4].gasML).toBeCloseTo(total, 0);
    expect(Object.keys(two.links)).toHaveLength(2);
  });

  it('does not heat water that gas only bubbles through', () => {
    const w = new Timeline().at(
      gen([
        op(0, { type: 'place', obj: 2, kind: 'beaker', variant: '250', x: 4, y: 0, rot: 0, on: null }),
        op(0, { type: 'add', obj: 2, reagent: 'water', amount: 100 }),
        op(0, { type: 'link', link: 3, a: 1, b: 2 }),
      ]),
      0,
      300,
    );
    expect(w.objs[2].mix!.T - 273.15).toBeLessThan(25.6);
  });

  it('lets gas through an empty vessel instead of storing it', () => {
    const e = gen([
      op(0, { type: 'place', obj: 2, kind: 'beaker', variant: '250', x: 4, y: 0, rot: 0, on: null }),
      op(0, { type: 'link', link: 3, a: 1, b: 2 }),
      op(250, { type: 'add', obj: 2, reagent: 'limewater', amount: 50 }),
    ]);
    // only the last step's gas is on its way, not everything made so far (about 3 mmol)
    const held = Object.values(new Timeline().at(e, 0, 240).gasIn[2] ?? {}).reduce((a, b) => a + b, 0);
    expect(held).toBeLessThan(5e-5);
  });
});

describe('distillation, decomposition, custom reactions', () => {
  it('distils ethanol-rich liquid through a condenser', () => {
    const e = exp(
      [
        [
          op(0, { type: 'place', obj: 1, kind: 'mantle', variant: 'std', x: 0, y: 0, rot: 0, on: null }),
          op(0, { type: 'place', obj: 2, kind: 'roundflask', variant: '250', x: 0, y: 0, rot: 0, on: 1 }),
          op(0, { type: 'add', obj: 2, reagent: 'water', amount: 50 }),
          op(0, { type: 'add', obj: 2, reagent: 'EtOH', amount: 20 }),
          op(0, { type: 'place', obj: 3, kind: 'condenser', variant: 'liebig', x: 6, y: 0, rot: 0, on: null }),
          op(0, { type: 'place', obj: 4, kind: 'erlenmeyer', variant: '100', x: 6, y: 3.1, rot: 0, on: 3 }),
          op(0, { type: 'link', link: 5, a: 2, b: 3 }),
          op(0, { type: 'set', obj: 1, key: 'heat', value: 250 }),
        ],
      ],
      [1200],
    );
    const tl = new Timeline();
    // the first few mL that come over
    let t = 0;
    let rec = tl.at(e, 0, 0).objs[4].mix!;
    while (t < 1200 && liquidML(rec) < 4) {
      t += 20;
      rec = tl.at(e, 0, t).objs[4].mix!;
    }
    const xe = (rec.aq.EtOH ?? 0) / ((rec.aq.EtOH ?? 0) + rec.water);
    expect(liquidML(rec)).toBeGreaterThan(3);
    expect(xe).toBeGreaterThan(0.3);
    // the boiling flask starts near 85 °C, well under 100
    expect(tl.at(e, 0, t).objs[2].mix!.T - 273.15).toBeLessThan(92);
  });

  it('turns Cu(OH)2 into black CuO when heated', () => {
    const e = exp(
      [
        [
          op(0, { type: 'place', obj: 1, kind: 'hotplate', variant: 'std', x: 0, y: 0, rot: 0, on: null }),
          op(0, { type: 'place', obj: 2, kind: 'beaker', variant: '100', x: 0, y: -0.35, rot: 0, on: 1 }),
          op(0, { type: 'add', obj: 2, reagent: 'CuSO4-0.5', amount: 20 }),
          op(0, { type: 'add', obj: 2, reagent: 'NaOH-1', amount: 20 }),
          op(0, { type: 'add', obj: 2, reagent: 'water', amount: 20 }),
          op(1, { type: 'set', obj: 1, key: 'heat', value: 300 }),
        ],
      ],
      [600],
    );
    const tl = new Timeline();
    const cold = tl.at(e, 0, 1).objs[2].mix!;
    expect(cold.phases['Cu(OH)2']?.n ?? 0).toBeGreaterThan(0.009);
    const hot = tl.at(e, 0, 600).objs[2].mix!;
    expect(hot.phases.CuO?.n ?? 0).toBeGreaterThan(0.008);
    expect(hot.phases['Cu(OH)2']?.n ?? 0).toBeLessThan(0.002);
  });

  it('decomposes dry sodium bicarbonate on a hot plate', () => {
    const e = exp(
      [
        [
          op(0, { type: 'place', obj: 1, kind: 'hotplate', variant: 'std', x: 0, y: 0, rot: 0, on: null }),
          op(0, { type: 'place', obj: 2, kind: 'testtube', variant: '20', x: 0, y: -0.35, rot: 0, on: 1 }),
          op(0, { type: 'add', obj: 2, reagent: 's:NaHCO3', amount: 2 }),
          op(0, { type: 'set', obj: 1, key: 'heat', value: 300 }),
        ],
      ],
      [900],
    );
    const w = new Timeline().at(e, 0, 900);
    const m = w.objs[2].mix!;
    expect(m.phases.Na2CO3?.n ?? 0).toBeGreaterThan(0.005);
    expect(m.gasTotal.CO2 ?? 0).toBeGreaterThan(0.005);
  });

  it('runs a reaction written by the user, with heat from ΔHf', () => {
    const e = exp([
      [
        op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '100', x: 0, y: 0, rot: 0, on: null }),
        op(0, { type: 'add', obj: 1, reagent: 'FeSO4-0.1', amount: 25 }),
        op(5, { type: 'add', obj: 1, reagent: 'AgNO3-0.1', amount: 25 }),
      ],
    ]);
    e.reactions = [
      {
        id: 1,
        name: 'Silver by iron(II)',
        on: true,
        left: [
          { sp: 'Fe2+', n: 1 },
          { sp: 'Ag+', n: 1 },
        ],
        right: [
          { sp: 'Fe3+', n: 1 },
          { sp: 'ph:Ag', n: 1 },
        ],
        k: 5,
        Ea: 40,
      },
    ];
    expect(balance(e.reactions[0])).toMatchObject({ mass: true, charge: true });
    const tl = new Timeline();
    const w = tl.at(e, 0, 60);
    const m = w.objs[1].mix!;
    // some Ag+ is held as Ag2SO4, so not all of it reacts in a minute
    expect(m.phases.Ag?.n ?? 0).toBeGreaterThan(0.001);
    expect(m.aq['Fe3+'] ?? 0).toBeGreaterThan(0.001);
    // switched off: nothing happens
    const off = { ...e, reactions: [{ ...e.reactions[0], on: false }] };
    const mOff = tl.at(off, 0, 60).objs[1].mix!;
    expect(mOff.phases.Ag?.n ?? 0).toBeLessThan(1e-6);
    // exothermic: ΔH = ΔHf(Fe3+) - ΔHf(Fe2+) - ΔHf(Ag+) < 0, so warmer than without it
    expect(m.T - mOff.T).toBeGreaterThan(0.1);
  });
});

describe('file checks', () => {
  it('rejects broken files and switches off reactions it cannot run', () => {
    const good = exp([[op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null })]]);
    expect(checkExperiment(JSON.parse(JSON.stringify(good)))).not.toBeNull();
    expect(checkExperiment({ ...good, reactions: [{ on: true }] })).toBeNull();
    expect(checkExperiment({ ...good, scenes: [{ id: 1, name: 'S', length: 60, ops: [{ id: 1, t: 0, type: 'add', obj: 1, reagent: 'nope', amount: 5 }] }] })).toBeNull();
    const big = checkExperiment({ ...good, title: 5, nextId: 'x', scenes: [{ ...good.scenes[0], length: 1e7 }] })!;
    expect(big.scenes[0].length).toBe(3600);
    expect(big.title).toBe('Untitled');
    expect(big.nextId).toBeGreaterThan(100);
    const blank = checkExperiment({ ...good, reactions: [{ id: 9, name: 'x', on: true, left: [{ sp: 'Ag+', n: 1 }], right: [{ sp: '', n: 1 }], k: 1, Ea: 40 }] })!;
    expect(blank.reactions![0].on).toBe(false);
  });

  it('does not run a reaction with a blank product', () => {
    const e = exp([
      [
        op(0, { type: 'place', obj: 1, kind: 'beaker', variant: '250', x: 0, y: 0, rot: 0, on: null }),
        op(0, { type: 'add', obj: 1, reagent: 'AgNO3-0.1', amount: 20 }),
      ],
    ]);
    e.reactions = [{ id: 50, name: 'x', on: true, left: [{ sp: 'Ag+', n: 1 }], right: [{ sp: '', n: 1 }], k: 100, Ea: 0 }];
    const w = new Timeline().at(e, 0, 30);
    expect(w.objs[1].mix!.aq['Ag+']).toBeCloseTo(0.002, 5);
  });
});
