import { describe, expect, it } from 'vitest';
import { KIND } from '../apparatus/registry';
import { footprint, overlaps } from '../apparatus/geometry';
import { liquidML, speciate } from '../chem/mixture';
import { instrumentReading } from '../sim/instruments';
import { Timeline } from '../sim/timeline';
import { checkExperiment } from '../sim/validate';
import { pressureAtm, probeReading, type World } from '../sim/world';
import { taskDone } from './tour';
import { tutorialExperiment } from './tutorial';

describe('tutorial', () => {
  // as the steps build it
  const e = tutorialExperiment(true);
  const tl = new Timeline();
  const idx = (name: string) => e.scenes.findIndex((s) => s.name === name);
  const end = (name: string) => tl.at(e, idx(name), e.scenes[idx(name)].length);
  const solid = (w: World, obj: number, phase: string) => w.objs[obj].mix!.phases[phase]?.n ?? 0;

  it('is a valid file and every step succeeds', () => {
    expect(checkExperiment(JSON.parse(JSON.stringify(e)))).toEqual(e);
    for (let i = 0; i < e.scenes.length; i++) expect(tl.at(e, i, e.scenes[i].length).failed, e.scenes[i].name).toEqual([]);
  }, 120000);

  it('never puts two things in the same spot on the bench', () => {
    for (let i = 0; i < e.scenes.length; i++) {
      const w = tl.at(e, i, e.scenes[i].length);
      const floor = Object.values(w.objs).filter((o) => o.on === null && KIND[o.kind].role !== 'probe');
      for (const a of floor)
        for (const b of floor)
          if (a.id < b.id) expect(overlaps(footprint(a.kind, a.variant, a.rot), a.x, a.y, footprint(b.kind, b.variant, b.rot), b.x, b.y), `${e.scenes[i].name}: ${a.kind} ${a.id} and ${b.kind} ${b.id}`).toBe(false);
    }
  });

  it('starts empty, with a guide and things to do in every scene, none done yet', () => {
    const blank = tutorialExperiment();
    expect(checkExperiment(JSON.parse(JSON.stringify(blank)))).toEqual(blank);
    for (let i = 0; i < blank.scenes.length; i++) {
      const s = blank.scenes[i];
      expect(s.ops, s.name).toEqual([]);
      expect(s.note, s.name).toBeTruthy();
      expect(s.tasks?.length, s.name).toBeGreaterThan(0);
      for (const k of s.tasks!) if ('op' in k.check) expect(taskDone(blank, i, k), k.text).toBe(false);
    }
  });

  it('ticks every step when built as written, and only at its time', () => {
    const mine = { ...e, tour: 0 };
    for (let i = 0; i < e.scenes.length; i++)
      for (const k of e.scenes[i].tasks!) if (k.at !== undefined) expect(taskDone(mine, i, k), `${e.scenes[i].name}: ${k.text}`).toBe(true);
    // the same step done much later does not count
    const i = idx('Weigh');
    const late = { ...mine, scenes: mine.scenes.map((s, n) => (n === i ? { ...s, ops: s.ops.map((o) => ({ ...o, t: o.t + 20 })) } : s)) };
    expect(late.scenes[i].tasks!.filter((k) => k.at !== undefined && taskDone(late, i, k))).toEqual([]);
  });

  it('ticks a task off when the user does it', () => {
    const i = idx('Weigh');
    const mine = { ...e, scenes: e.scenes.map((s, k) => (k === i ? { ...s, ops: [...s.ops, { id: e.tour!, t: 3, type: 'tare' as const, obj: 1 }] } : s)) };
    const tare = mine.scenes[i].tasks!.find((k) => 'op' in k.check && k.check.op === 'tare')!;
    expect(taskDone(e, i, tare)).toBe(false);
    expect(taskDone(mine, i, tare)).toBe(true);
  });

  it('covers every kind of apparatus', () => {
    const used = new Set(e.scenes.flatMap((s) => s.ops.flatMap((o) => (o.type === 'place' ? [o.kind] : []))));
    expect(Object.keys(KIND).filter((k) => !used.has(k))).toEqual([]);
  });

  it('shows what each scene promises', () => {
    // weighed in on a tared balance
    expect(solid(end('Weigh'), 2, 'CuSO4.5H2O')).toBeGreaterThan(0);
    // dissolved after heating and stirring
    const heat = end('Heat and stir');
    expect(solid(heat, 2, 'CuSO4.5H2O')).toBeLessThan(1e-5);
    expect(heat.objs[2].mix!.T - 273.15).toBeGreaterThan(40);
    // blue precipitate from the pipette
    expect(solid(end('Pipette'), 2, 'Cu(OH)2')).toBeGreaterThan(0.008);
    // black oxide, not boiled dry
    const bake = end('Bake it black');
    expect(solid(bake, 2, 'CuO')).toBeGreaterThan(0.008);
    expect(liquidML(bake.objs[2].mix!)).toBeGreaterThan(10);
    // the oxide stays on the paper, the filtrate runs through clear
    const filt = end('Filter');
    expect(solid(filt, 20, 'CuO')).toBeGreaterThan(0.008);
    expect(solid(filt, 21, 'CuO')).toBeLessThan(1e-4);
    expect(liquidML(filt.objs[21].mix!)).toBeGreaterThan(20);
    // salt left in the dish
    const evap = end('Evaporate');
    expect(liquidML(evap.objs[23].mix!)).toBeLessThan(0.5);
    expect(solid(evap, 23, 'Na2SO4')).toBeGreaterThan(1e-4);
    // the centrifuge settles what standing alone would not
    const spun = end('Spin down');
    const ctube = spun.objs[25].mix!.phases.BaSO4!;
    expect(ctube.n).toBeGreaterThan(1e-4);
    expect(ctube.sus).toBeLessThan(0.2);
    // 0.1 M copper sulfate made up to the mark
    const vol = end('Measure volume');
    expect(liquidML(vol.objs[27].mix!)).toBeGreaterThan(95);
    // absorbance of copper at 620 nm, and a cloudy sample
    const light = end('Light');
    expect(instrumentReading(light, light.objs[28])!.value!).toBeGreaterThan(0.1);
    expect(instrumentReading(light, light.objs[30])!.value!).toBeGreaterThan(5);
    // sugar turns light and bends it
    const sugar = end('Sugar');
    expect(instrumentReading(sugar, sugar.objs[34])!.value!).toBeGreaterThan(1);
    expect(instrumentReading(sugar, sugar.objs[35])!.value!).toBeGreaterThan(1.34);
    // neutralisation warms the calorimeter; salt raises the conductivity
    const cal = end('Heat of reaction');
    expect(cal.objs[36].mix!.T - 273.15).toBeGreaterThan(29);
    expect(probeReading(cal, cal.objs[39])).toMatch(/[mµ]S/);
    // the baths
    const baths = end('Baths');
    expect(baths.objs[41].mix!.T - 273.15).toBeGreaterThan(45);
    expect(baths.objs[44].mix!.T - 273.15).toBeLessThan(10);
    // titration: just past the end point
    const tit = end('Titrate');
    expect(speciate(tit.objs[9].mix!)!.pH).toBeLessThan(5);
    // limewater milky, hydrogen in the syringe
    const gas = end('Catch a gas');
    expect(solid(gas, 11, 'CaCO3')).toBeGreaterThan(1e-4);
    expect(gas.objs[47].gasML).toBeGreaterThan(20);
    // the stoppered flask keeps its hydrogen, under pressure
    expect((gas.objs[49].head?.H2 ?? 0) * 24465).toBeGreaterThan(40);
    expect(pressureAtm(gas, gas.objs[49])).toBeGreaterThan(1.3);
    // distillate richer in ethanol than the pot
    const dist = end('Distil');
    const r = dist.objs[16].mix!;
    expect(liquidML(r)).toBeGreaterThan(5);
    const pot = dist.objs[14].mix!;
    expect((r.aq.EtOH ?? 0) / (r.water + (r.aq.EtOH ?? 0))).toBeGreaterThan((pot.aq.EtOH ?? 0) / (pot.water + (pot.aq.EtOH ?? 0)));
    // silver from the user reaction, none with it off
    expect(solid(end('Your reaction'), 18, 'Ag')).toBeGreaterThan(1e-4);
    const off = { ...e, reactions: e.reactions!.map((x) => ({ ...x, on: false })) };
    expect(solid(new Timeline().at(off, idx('Your reaction'), 60), 18, 'Ag')).toBeLessThan(1e-6);
  }, 120000);
});
