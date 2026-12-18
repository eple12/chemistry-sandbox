import { describe, expect, it } from 'vitest';
import served from '../../public/llms.txt?raw';
import { agentGuide, GUIDE_EXAMPLE } from './guide';
import { catalog } from './lab';
import { runScript } from './script';

describe('agent guide', () => {
  it('has its example run clean', () => {
    const r = runScript(JSON.parse(JSON.stringify(GUIDE_EXAMPLE)));
    expect(r.failed).toEqual([]);
    expect(r.warnings).toEqual([]);
    // the precipitate stays on the paper
    const last = r.reports.at(-1)!.objects;
    expect(last.some((o) => (o.contents?.undissolved ?? []).some((u) => u.phase === 'Cu(OH)2'))).toBe(true);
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
