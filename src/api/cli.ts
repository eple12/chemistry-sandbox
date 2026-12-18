// Command line front of the headless lab. Every command prints JSON to stdout; errors print
// { "ok": false, "error": ... } and exit with code 1. Run `npm run lab -- help`.
import { agentGuide, catalog, Lab, LabError, runScript, ScriptError, type Script } from './index';

// the few Node globals this file needs (the project has no Node type package)
declare const process: { argv: string[]; exitCode?: number; stdout: { write(s: string): void } };
type Fs = { readFileSync(p: string | number, enc: 'utf8'): string; writeFileSync(p: string, data: string): void };

const HELP = `Chemistry Sandbox headless lab

  lab catalog [apparatus|reagents|species|substancePresets|settings]
      What can be used: apparatus kinds and sizes, reagent ids, reaction species.
  lab run <script.json | -> [--out experiment.json] [--brief]
      Build and simulate an experiment from a script; print reports and series.
  lab inspect <experiment.json> [--scene N] [--t S] [--obj NAME]
      The bench at a time (default: end of the last scene).
  lab series <experiment.json> --obj NAME --q QUANTITY [--scene N] [--from S] [--to S] [--every S]
      One quantity over time: pH, tempC, volumeML, massG, reading, a species or a phase.
  lab steps <experiment.json> [--scene N]
      The steps of a scene in plain English.
  lab tutorial --out <file.json>
      Write the built-in tutorial experiment.
  lab guide [--out file]
      The guide for AI agents (plain text), the same as public/llms.txt.

Experiment files are the ones the app's Open file button reads and its export writes.`;

function parse(argv: string[]) {
  const pos: string[] = [];
  const opt: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1];
      if (v !== undefined && !v.startsWith('--')) {
        opt[k] = v;
        i++;
      } else opt[k] = true;
    } else pos.push(a);
  }
  return { pos, opt };
}

const num = (v: string | true | undefined, name: string): number | undefined => {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (v === true || !Number.isFinite(n)) throw new LabError(`--${name} needs a number.`);
  return n;
};
const ref = (v: string) => (/^\d+$/.test(v) ? Number(v) : v);
const out = (v: unknown) => process.stdout.write(JSON.stringify(v, null, 2) + '\n');

async function main() {
  const fs = (await import('node:fs' as string)) as Fs;
  const read = (p: string) => (p === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(p, 'utf8'));
  const load = (p: string | undefined) => {
    if (!p) throw new LabError('Give an experiment file.');
    return Lab.fromJSON(read(p));
  };
  const { pos, opt } = parse(process.argv.slice(2));
  const [cmd, file] = pos;
  switch (cmd) {
    case undefined:
    case 'help':
      process.stdout.write(HELP + '\n');
      return;
    case 'catalog': {
      const c = catalog();
      if (file && !(file in c)) throw new LabError(`No section "${file}".`, `Sections: ${Object.keys(c).join(', ')}.`);
      out(file ? c[file as keyof typeof c] : c);
      return;
    }
    case 'run': {
      if (!file) throw new LabError('Give a script file, or - for stdin.');
      const script = JSON.parse(read(file)) as Script;
      const r = runScript(script);
      const { lab, ...rest } = r;
      if (typeof opt.out === 'string') fs.writeFileSync(opt.out, JSON.stringify(lab.toJSON(), null, 2));
      out({ ...rest, ...(typeof opt.out === 'string' ? { saved: opt.out } : {}), ...(opt.brief ? { reports: rest.reports.map(brief) } : {}) });
      return;
    }
    case 'inspect': {
      const lab = load(file);
      const scene = num(opt.scene, 'scene');
      const t = num(opt.t, 't');
      const snap = t === undefined ? lab.end(scene) : lab.snapshot({ scene: scene ?? 0, t });
      out(typeof opt.obj === 'string' ? lab.read(ref(opt.obj), { scene: snap.scene, t: snap.t }) : snap);
      return;
    }
    case 'series': {
      const lab = load(file);
      if (typeof opt.obj !== 'string' || typeof opt.q !== 'string') throw new LabError('series needs --obj and --q.');
      out(lab.series(ref(opt.obj), opt.q, { scene: num(opt.scene, 'scene') ?? 0, from: num(opt.from, 'from'), to: num(opt.to, 'to'), every: num(opt.every, 'every') }));
      return;
    }
    case 'steps': {
      const lab = load(file);
      out(lab.steps(num(opt.scene, 'scene') ?? 0).map(({ t, step }) => ({ t, step })));
      return;
    }
    case 'tutorial': {
      if (typeof opt.out !== 'string') throw new LabError('tutorial needs --out <file.json>.');
      fs.writeFileSync(opt.out, JSON.stringify(Lab.tutorial().toJSON(), null, 2));
      out({ ok: true, saved: opt.out });
      return;
    }
    case 'guide': {
      if (typeof opt.out === 'string') {
        fs.writeFileSync(opt.out, agentGuide());
        out({ ok: true, saved: opt.out });
      } else process.stdout.write(agentGuide());
      return;
    }
    default:
      throw new LabError(`Unknown command "${cmd}".`, 'Run: lab help');
  }
}

/** A report with one line per object, for a quick look. */
function brief(s: ReturnType<Lab['snapshot']>) {
  return {
    scene: s.scene,
    t: s.t,
    objects: s.objects.map((o) => {
      const parts = [o.name];
      if (o.contents) parts.push(`${o.contents.volumeML} mL`, `${o.contents.tempC} °C`, o.contents.pH === null ? '' : `pH ${o.contents.pH}`);
      if (o.reading) parts.push(o.reading.text);
      return parts.filter(Boolean).join(', ');
    }),
    ...(s.failed.length ? { failed: s.failed } : {}),
  };
}

main().catch((e: unknown) => {
  const known = e instanceof LabError || e instanceof ScriptError;
  const msg = known ? e.reason : e instanceof Error ? e.message : String(e);
  out({ ok: false, error: msg, ...(e instanceof ScriptError ? { where: e.where } : {}), ...(known && e.hint ? { hint: e.hint } : {}) });
  process.exitCode = 1;
});
