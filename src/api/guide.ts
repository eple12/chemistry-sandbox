// The guide an AI agent reads to make an experiment file. The words are in guide.md; the lists of apparatus,
// reagents and species come from the catalog, so they cannot drift from what the lab accepts.
// The same text is served as public/llms.txt (and put in the page for agents); a test keeps them equal.
// Regenerate with: npm run lab -- guide --out public/llms.txt
import { catalog } from './lab';
import text from './guide.md?raw';
import type { Script } from './script';

/** The script shown in the guide. A test runs it, so it works. */
export const GUIDE_EXAMPLE: Script = {
  title: 'Copper hydroxide',
  scenes: [
    {
      name: 'Precipitate',
      length: 60,
      note: '0.5 M copper sulfate with 1 M sodium hydroxide: a pale blue precipitate.',
      steps: [
        { do: 'place', kind: 'hotplate', as: 'plate' },
        { do: 'place', kind: 'beaker', variant: '250', on: 'plate', as: 'beaker' },
        { do: 'add', obj: 'beaker', reagent: 'CuSO4-0.5', amount: 20 },
        { t: 5, do: 'add', obj: 'beaker', reagent: 'NaOH-1', amount: 20 },
        { do: 'stir', obj: 'plate' },
      ],
    },
    {
      name: 'Filter',
      length: 90,
      note: 'The solid stays on the paper, the liquid runs through.',
      steps: [
        { do: 'place', kind: 'filter', variant: 'paper', as: 'funnel' },
        { do: 'place', kind: 'beaker', variant: '100', on: 'funnel', as: 'filtrate' },
        { t: 5, do: 'transfer', from: 'beaker', to: 'funnel', mL: 'all' },
      ],
    },
  ],
  report: {
    at: [{ scene: 0, t: 60 }, { scene: 1 }],
    series: [{ obj: 'beaker', quantity: 'pH', scene: 0, every: 10 }],
  },
};

/** The guide, with the example and the lists of what exists filled in. */
export function agentGuide(): string {
  const c = catalog();
  const apparatus = c.apparatus
    .map((a) => {
      const sizes = a.sizes.map((s) => (s.variant === a.defaultSize ? '*' : '') + s.variant).join(', ');
      return `- ${a.kind} (${a.role}): ${sizes}${a.holds ? `; holds ${a.holds}` : ''}${a.reads ? `; reads ${a.reads}` : ''}`;
    })
    .join('\n');
  const reagents = c.reagents.map((r) => `- ${r.id} (${r.unit}): ${r.name}`).join('\n');
  const groups = new Map<string, string[]>();
  for (const s of c.species) groups.set(s.group, [...(groups.get(s.group) ?? []), s.id]);
  const species = [...groups].map(([g, ids]) => `- ${g}: ${ids.join(', ')}`).join('\n');
  return text
    .replace(/\r\n/g, '\n')
    .replace('{{example}}', () => JSON.stringify(GUIDE_EXAMPLE, null, 2))
    .replace('{{apparatus}}', () => apparatus)
    .replace('{{reagents}}', () => reagents)
    .replace('{{species}}', () => species);
}
