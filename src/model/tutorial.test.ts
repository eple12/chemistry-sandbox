import { describe, expect, it } from 'vitest';
import { liquidML, speciate } from '../chem/mixture';
import { Timeline } from '../sim/timeline';
import { checkExperiment } from '../sim/validate';
import { tutorialExperiment } from './tutorial';

describe('tutorial', () => {
  const e = tutorialExperiment();
  const tl = new Timeline();
  const end = (i: number) => tl.at(e, i, e.scenes[i].length);

  it('is a valid file and every step succeeds', () => {
    expect(checkExperiment(JSON.parse(JSON.stringify(e)))).toEqual(e);
    for (let i = 0; i < e.scenes.length; i++) expect(end(i).failed, e.scenes[i].name).toEqual([]);
  });

  it('shows what each scene promises', () => {
    const w0 = end(0);
    // weighed in on a tared balance (water included)
    expect(w0.objs[2].mix!.phases['CuSO4.5H2O']?.n ?? 0).toBeGreaterThan(0);
    // dissolved after heating and stirring
    const w1 = end(1);
    expect(w1.objs[2].mix!.phases['CuSO4.5H2O']?.n ?? 0).toBeLessThan(1e-5);
    expect(w1.objs[2].mix!.T - 273.15).toBeGreaterThan(40);
    // blue precipitate from the pipette
    expect(end(2).objs[2].mix!.phases['Cu(OH)2']?.n ?? 0).toBeGreaterThan(0.008);
    // black oxide, and the beaker has not boiled dry
    const w3 = end(3);
    expect(w3.objs[2].mix!.phases.CuO?.n ?? 0).toBeGreaterThan(0.008);
    expect(liquidML(w3.objs[2].mix!)).toBeGreaterThan(10);
    // titration: just past the end point, pink gone
    const w4 = end(4);
    expect(speciate(w4.objs[9].mix!)!.pH).toBeLessThan(5);
    expect(liquidML(w4.objs[8].mix!)).toBeGreaterThan(20);
    // limewater milky
    expect(end(5).objs[11].mix!.phases.CaCO3?.n ?? 0).toBeGreaterThan(1e-4);
    // distillate collected, richer in ethanol than the pot
    const w6 = end(6);
    const r = w6.objs[16].mix!;
    expect(liquidML(r)).toBeGreaterThan(5);
    const xr = (r.aq.EtOH ?? 0) / (r.water + (r.aq.EtOH ?? 0));
    const pot = w6.objs[14].mix!;
    const xp = (pot.aq.EtOH ?? 0) / (pot.water + (pot.aq.EtOH ?? 0));
    expect(xr).toBeGreaterThan(xp);
    // silver from the user reaction, none with it off
    expect(end(7).objs[18].mix!.phases.Ag?.n ?? 0).toBeGreaterThan(1e-4);
    const off = { ...e, reactions: e.reactions!.map((x) => ({ ...x, on: false })) };
    const w7off = new Timeline().at(off, 7, 60);
    expect(w7off.objs[18].mix!.phases.Ag?.n ?? 0).toBeLessThan(1e-6);
  }, 60000);
});
