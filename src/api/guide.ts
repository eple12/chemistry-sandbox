// The guide an AI agent reads to make an experiment file. The words are in guide.md; the lists of apparatus,
// reagents and species come from the catalog, so they cannot drift from what the lab accepts.
// The same text is served as public/llms.txt (and put in the page for agents); a test keeps them equal.
// Regenerate with: npm run lab -- guide --out public/llms.txt
import { catalog } from './lab';
import text from './guide.md?raw';
import type { Script } from './script';

export interface Recipe {
  /** What it is, and the requests it answers. */
  title: string;
  script: Script;
}

/** Scripts shown in the guide for agents to start from. A test runs each one, so they work. */
export const GUIDE_RECIPES: Recipe[] = [
  {
    title: 'Precipitate and filter (reagents mixed in a beaker, solid caught on filter paper)',
    script: {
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
      report: { at: [{ scene: 0, t: 60 }, { scene: 1 }], series: [{ obj: 'beaker', quantity: 'pH', scene: 0, every: 10 }] },
    },
  },
  {
    title: 'Titration (burette, flask on it, indicator, pH probe)',
    script: {
      title: 'Acid base titration',
      scenes: [
        {
          name: 'Titrate',
          length: 150,
          note: '0.1 M NaOH from a burette into 25 mL of 0.1 M HCl with phenolphthalein. Watch the pH jump and the colour change.',
          steps: [
            { t: 0, do: 'place', kind: 'burette', variant: '50', as: 'burette' },
            { do: 'place', kind: 'erlenmeyer', variant: '250', on: 'burette', as: 'flask' },
            { do: 'add', obj: 'burette', reagent: 'NaOH-0.1', amount: 50 },
            { do: 'add', obj: 'flask', reagent: 'HCl-0.1', amount: 25 },
            { do: 'add', obj: 'flask', reagent: 'phph', amount: 3 },
            { do: 'place', kind: 'phmeter', on: 'flask', as: 'probe' },
            { t: 5, do: 'valve', obj: 'burette', mLps: 0.25 },
            { t: 145, do: 'valve', obj: 'burette', mLps: 0 },
          ],
        },
      ],
      report: { at: [{ scene: 0, t: 100 }, { scene: 0 }], series: [{ obj: 'flask', quantity: 'pH', every: 10 }] },
    },
  },
  {
    title: 'Gas collection (a reaction that gives off gas, a tube, a gas syringe)',
    script: {
      title: 'Hydrogen from zinc and acid',
      scenes: [
        {
          name: 'Collect hydrogen',
          length: 120,
          note: 'Zinc in 1 M hydrochloric acid gives hydrogen, led by a tube into a gas syringe.',
          steps: [
            { do: 'place', kind: 'erlenmeyer', variant: '100', as: 'flask' },
            { do: 'place', kind: 'syringe', as: 'syringe' },
            { do: 'tube', from: 'flask', to: 'syringe' },
            { do: 'add', obj: 'flask', reagent: 'HCl-1', amount: 30 },
            { t: 5, do: 'add', obj: 'flask', reagent: 's:Zn', amount: 1 },
          ],
        },
      ],
      report: { series: [{ obj: 'syringe', quantity: 'reading', every: 15 }] },
    },
  },
  {
    title: 'Heating and boiling (hot plate, thermometer)',
    script: {
      title: 'Heating water to boiling',
      scenes: [
        {
          name: 'Heat',
          length: 600,
          note: '100 mL of water on a hot plate at 120 °C. Watch the thermometer level off at the boiling point.',
          steps: [
            { do: 'place', kind: 'hotplate', as: 'plate' },
            { do: 'place', kind: 'beaker', variant: '250', on: 'plate', as: 'beaker' },
            { do: 'add', obj: 'beaker', reagent: 'water', amount: 100 },
            { do: 'place', kind: 'thermometer', on: 'beaker', as: 'thermo' },
            { do: 'heat', obj: 'plate', celsius: 120 },
          ],
        },
      ],
      report: { series: [{ obj: 'beaker', quantity: 'tempC', every: 60 }] },
    },
  },
  {
    title: 'Distillation (round flask on a mantle, condenser, receiver)',
    script: {
      title: 'Distilling ethanol and water',
      scenes: [
        {
          name: 'Distil',
          length: 900,
          note: '20 mL ethanol with 60 mL water in a round flask on a mantle. The vapour condenses into the beaker; the temperature climbs as the ethanol goes.',
          steps: [
            { do: 'place', kind: 'mantle', as: 'mantle' },
            { do: 'place', kind: 'roundflask', variant: '250', on: 'mantle', as: 'flask' },
            { do: 'add', obj: 'flask', reagent: 'EtOH', amount: 20 },
            { do: 'add', obj: 'flask', reagent: 'water', amount: 60 },
            { do: 'place', kind: 'condenser', as: 'cond' },
            { do: 'place', kind: 'beaker', variant: '100', on: 'cond', as: 'receiver' },
            { do: 'tube', from: 'flask', to: 'cond' },
            { do: 'place', kind: 'thermometer', on: 'flask', as: 'thermo' },
            { do: 'heat', obj: 'mantle', celsius: 200 },
          ],
        },
      ],
      report: { series: [{ obj: 'receiver', quantity: 'volumeML', every: 120 }, { obj: 'flask', quantity: 'tempC', every: 120 }] },
    },
  },
  {
    title: 'Weighing and dissolving (balance, tare, solid and water)',
    script: {
      title: 'Weighing salt',
      scenes: [
        {
          name: 'Weigh and dissolve',
          length: 60,
          note: 'Tare the empty beaker, add 5 g of salt, then water. The balance shows the mass.',
          steps: [
            { do: 'place', kind: 'balance', as: 'scale' },
            { do: 'place', kind: 'beaker', variant: '100', on: 'scale', as: 'beaker' },
            { do: 'tare', obj: 'scale' },
            { t: 3, do: 'add', obj: 'beaker', reagent: 's:NaCl', amount: 5 },
            { t: 8, do: 'add', obj: 'beaker', reagent: 'water', amount: 50 },
          ],
        },
      ],
      report: { series: [{ obj: 'scale', quantity: 'reading', every: 5 }] },
    },
  },
  {
    title: 'Your own substance and reaction (a reaction you define, with a rate)',
    script: {
      title: 'Glucose fermentation',
      substances: ['Glucose'],
      reactions: [{ name: 'Fermentation', equation: 'Glucose -> 2 C2H5OH + 2 g:CO2', k: 0.00001, Ea: 40 }],
      scenes: [
        {
          name: 'Dissolve',
          length: 60,
          note: '9 g of glucose in 100 mL of water on a stirred hot plate.',
          steps: [
            { do: 'place', kind: 'hotplate', as: 'plate' },
            { do: 'place', kind: 'erlenmeyer', variant: '250', on: 'plate', as: 'flask' },
            { do: 'add', obj: 'flask', reagent: 'water', amount: 100 },
            { do: 'add', obj: 'flask', reagent: 'Glucose', amount: 9 },
            { do: 'stir', obj: 'plate' },
          ],
        },
        {
          name: 'Ferment',
          length: 600,
          note: 'Warmed to 37 °C, the glucose slowly ferments; the carbon dioxide fills the gas syringe.',
          steps: [
            { do: 'place', kind: 'syringe', as: 'syringe' },
            { do: 'tube', from: 'flask', to: 'syringe' },
            { do: 'heat', obj: 'plate', celsius: 37 },
          ],
        },
      ],
      report: { series: [{ obj: 'syringe', quantity: 'reading', scene: 1, every: 60 }] },
    },
  },
];

/** A script as JSON text with one step per line, short enough to read and to copy. */
function showScript(s: Script): string {
  const line = (v: unknown) => JSON.stringify(v);
  const { title, substances, reactions, scenes, report } = s;
  const top: string[] = [`  "title": ${line(title)}`];
  if (substances) top.push(`  "substances": ${line(substances)}`);
  if (reactions) top.push(`  "reactions": [\n${reactions.map((r) => '    ' + line(r)).join(',\n')}\n  ]`);
  top.push(
    `  "scenes": [\n${scenes
      .map((sc) => {
        const { steps, ...head } = sc;
        return `    {\n      ${Object.entries(head).map(([k, v]) => `"${k}": ${line(v)}`).join(', ')},\n      "steps": [\n${(steps ?? []).map((st) => '        ' + line(st)).join(',\n')}\n      ]\n    }`;
      })
      .join(',\n')}\n  ]`,
  );
  if (report) top.push(`  "report": ${line(report)}`);
  return `{\n${top.join(',\n')}\n}`;
}

/** The guide, with the example and the lists of what exists filled in. */
export function agentGuide(): string {
  const c = catalog();
  // substances an experiment defined are not part of the catalog (they linger in the process after a script ran)
  const mine = (id: string) => /(^|:)my:/.test(id);
  const apparatus = c.apparatus
    .map((a) => {
      const sizes = a.sizes.map((s) => (s.variant === a.defaultSize ? '*' : '') + s.variant).join(', ');
      return `- ${a.kind} (${a.role}): ${sizes}${a.holds ? `; holds ${a.holds}` : ''}${a.reads ? `; reads ${a.reads}` : ''}`;
    })
    .join('\n');
  const reagents = c.reagents.filter((r) => !mine(r.id)).map((r) => `- ${r.id} (${r.unit}): ${r.name}`).join('\n');
  const groups = new Map<string, string[]>();
  for (const s of c.species.filter((x) => !mine(x.id))) groups.set(s.group, [...(groups.get(s.group) ?? []), s.id]);
  const species = [...groups].map(([g, ids]) => `- ${g}: ${ids.join(', ')}`).join('\n');
  const recipes = GUIDE_RECIPES.map((r) => `### ${r.title}\n\n\`\`\`json\n${showScript(r.script)}\n\`\`\``).join('\n\n');
  return text
    .replace(/\r\n/g, '\n')
    .replace('{{recipes}}', () => recipes)
    .replace('{{apparatus}}', () => apparatus)
    .replace('{{reagents}}', () => reagents)
    .replace('{{species}}', () => species);
}
