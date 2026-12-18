import { describe, expect, it } from 'vitest';
import served from '../../public/llms.txt?raw';
import { agentGuide, GUIDE_RECIPES } from './guide';
import { catalog } from './lab';
import { runScript } from './script';

describe('agent guide', () => {
  it.each(GUIDE_RECIPES.map((r) => [r.title, r] as const))('recipe runs clean: %s', (_t, r) => {
    const res = runScript(JSON.parse(JSON.stringify(r.script)));
    expect(res.failed).toEqual([]);
    expect(res.warnings).toEqual([]);
  });

  it('recipes do what they say', () => {
    const by = (t: string) => runScript(JSON.parse(JSON.stringify(GUIDE_RECIPES.find((r) => r.script.title === t)!.script)));
    const last = (t: string, i = 0) => by(t).series[i].points.at(-1)!.value!;
    expect(by('Copper hydroxide').reports.at(-1)!.objects.some((o) => (o.contents?.undissolved ?? []).some((u) => u.phase === 'Cu(OH)2'))).toBe(true);
    expect(last('Acid base titration')).toBeGreaterThan(11);
    expect(last('Hydrogen from zinc and acid')).toBeGreaterThan(10);
    expect(last('Heating water to boiling')).toBeGreaterThan(99);
    expect(last('Distilling ethanol and water')).toBeGreaterThan(30);
    expect(last('Weighing salt')).toBeGreaterThan(50);
    expect(last('Glucose fermentation')).toBeGreaterThan(0);
  });

  it('shows each recipe as text that parses back to the script', () => {
    const g = agentGuide();
    for (const r of GUIDE_RECIPES) {
      const at = g.indexOf(`### ${r.title}`);
      expect(at).toBeGreaterThan(0);
      const from = g.indexOf('```json\n', at) + 8;
      const body = g.slice(from, g.indexOf('\n```', from));
      expect(JSON.parse(body)).toEqual(r.script);
    }
  });

  it('lists everything in the catalog and leaves nothing unfilled', () => {
    const g = agentGuide();
    expect(g).not.toMatch(/\{\{\w+\}\}/);
    const c = catalog();
    for (const a of c.apparatus) expect(g).toContain(`- ${a.kind} (`);
    for (const r of c.reagents) expect(g).toContain(`- ${r.id} (`);
    expect(g).toContain('https://github.com/eple12/chemistry-sandbox');
  });

  it('is what public/llms.txt serves (npm run lab -- guide --out public/llms.txt)', () => {
    expect(served.replace(/\r\n/g, '\n')).toBe(agentGuide());
  });
});
