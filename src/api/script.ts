// A whole experiment as one JSON document: substances, reactions, scenes of timed steps, and what to report.
// The command line tool runs these; agents that cannot run code can still write one.
import { Lab, LabError, type PlaceOptions, type ReactionSpec, type Snapshot, type SubstanceSpec } from './lab';

export type Step = { t?: number; do: string } & Record<string, unknown>;

export interface Script {
  title?: string;
  /** Preset keys ("Glucose") or substance values. */
  substances?: (string | SubstanceSpec)[];
  reactions?: ReactionSpec[];
  scenes: { name?: string; length?: number; note?: string; steps?: Step[] }[];
  report?: {
    /** Snapshots to take. Left out: the end of every scene. */
    at?: { scene: number; t?: number; objects?: (string | number)[] }[];
    series?: { obj: string | number; quantity: string; scene?: number; from?: number; to?: number; every?: number }[];
  };
}

export interface ScriptResult {
  ok: true;
  title: string;
  scenes: number;
  warnings: string[];
  /** Steps that could not apply, by scene. */
  failed: { scene: number; t: number; step: string }[];
  reports: Snapshot[];
  series: { obj: string | number; quantity: string; scene: number; points: { t: number; value: number | null }[] }[];
  lab: Lab;
}

/** Where in the script a mistake is, for the error message. */
export class ScriptError extends Error {
  constructor(
    public reason: string,
    public where: string,
    public hint?: string,
  ) {
    super(`${where}: ${reason}${hint ? ' ' + hint : ''}`);
    this.name = 'ScriptError';
  }
}

const STEP_KEYS: Record<string, string[]> = {
  place: ['kind', 'variant', 'x', 'y', 'rot', 'on', 'as'],
  move: ['obj', 'x', 'y', 'on'],
  rotate: ['obj', 'rot'],
  remove: ['obj'],
  add: ['obj', 'to', 'reagent', 'amount'],
  transfer: ['from', 'to', 'mL'],
  empty: ['obj'],
  heat: ['obj', 'celsius'],
  stir: ['obj', 'on'],
  valve: ['obj', 'mLps'],
  spin: ['obj', 'rpm'],
  wavelength: ['obj', 'nm'],
  tare: ['obj'],
  tube: ['from', 'to', 'as'],
  removeTube: ['tube'],
  wait: ['s'],
};

const need = <T>(v: unknown, name: string, type: 'string' | 'number' | 'ref'): T => {
  if (type === 'ref' ? typeof v === 'string' || typeof v === 'number' : typeof v === type) return v as T;
  throw new LabError(`"${name}" is required${type === 'ref' ? ' (a name or id)' : ` (a ${type})`}.`);
};

function runStep(lab: Lab, s: Step) {
  const keys = STEP_KEYS[s.do];
  if (!keys) throw new LabError(`Unknown step "${s.do}".`, `Steps: ${Object.keys(STEP_KEYS).join(', ')}.`);
  for (const k of Object.keys(s)) if (k !== 'do' && k !== 't' && !keys.includes(k)) throw new LabError(`"${s.do}" does not take "${k}".`, `It takes: ${keys.join(', ')}.`);
  if (s.t !== undefined) lab.at(need<number>(s.t, 't', 'number'));
  const obj = () => need<string | number>(s.obj, 'obj', 'ref');
  switch (s.do) {
    case 'place':
      lab.place(need<string>(s.kind, 'kind', 'string'), s as PlaceOptions);
      return;
    case 'move':
      lab.move(obj(), { x: s.x as number | undefined, y: s.y as number | undefined, on: s.on as string | number | undefined });
      return;
    case 'rotate':
      lab.rotate(obj(), need<number>(s.rot, 'rot', 'number'));
      return;
    case 'remove':
      lab.remove(obj());
      return;
    case 'add':
      lab.add(need<string | number>(s.obj ?? s.to, 'obj', 'ref'), need<string>(s.reagent, 'reagent', 'string'), need<number>(s.amount, 'amount', 'number'));
      return;
    case 'transfer':
      lab.transfer(need(s.from, 'from', 'ref'), need(s.to, 'to', 'ref'), s.mL === 'all' ? 'all' : need<number>(s.mL, 'mL', 'number'));
      return;
    case 'empty':
      lab.empty(obj());
      return;
    case 'heat':
      lab.heat(obj(), need<number>(s.celsius, 'celsius', 'number'));
      return;
    case 'spin':
      lab.spin(obj(), need<number>(s.rpm, 'rpm', 'number'));
      return;
    case 'wavelength':
      lab.wavelength(obj(), need<number>(s.nm, 'nm', 'number'));
      return;
    case 'stir':
      lab.stir(obj(), s.on === undefined ? true : !!s.on);
      return;
    case 'valve':
      lab.valve(obj(), need<number>(s.mLps, 'mLps', 'number'));
      return;
    case 'tare':
      lab.tare(obj());
      return;
    case 'tube':
      lab.tube(need(s.from, 'from', 'ref'), need(s.to, 'to', 'ref'), s.as as string | undefined);
      return;
    case 'removeTube':
      lab.removeTube(need(s.tube, 'tube', 'ref'));
      return;
    case 'wait':
      lab.wait(need<number>(s.s, 's', 'number'));
      return;
  }
}

/** Build the experiment a script describes, run it, and collect what it asks for. */
export function runScript(script: Script, base?: Lab): ScriptResult {
  if (!script || !Array.isArray(script.scenes) || !script.scenes.length) throw new ScriptError('A script needs "scenes": a list with at least one scene.', 'script');
  const lab = base ?? new Lab();
  const at = <T>(where: string, f: () => T): T => {
    try {
      return f();
    } catch (e) {
      if (e instanceof LabError) throw new ScriptError(e.reason, where, e.hint);
      throw e;
    }
  };
  if (script.title) lab.title(script.title);
  script.substances?.forEach((s, i) => at(`substances[${i}]`, () => lab.substance(s)));
  script.reactions?.forEach((r, i) => at(`reactions[${i}]`, () => lab.reaction(r)));
  const first = base ? base.experiment.scenes.length : 0;
  script.scenes.forEach((sc, i) => {
    at(`scenes[${i}]`, () => {
      if (i === 0 && !base) lab.scene(0).sceneInfo({ name: sc.name ?? 'Scene 1', ...(sc.length ? { length: sc.length } : {}), ...(sc.note ? { note: sc.note } : {}) });
      else lab.addScene({ name: sc.name, length: sc.length, note: sc.note });
    });
    sc.steps?.forEach((st, j) => at(`scenes[${i}].steps[${j}] (${st?.do})`, () => runStep(lab, st)));
  });
  const n = lab.experiment.scenes.length;
  const reports = (script.report?.at ?? Array.from({ length: n - first }, (_, i) => ({ scene: first + i, t: undefined as number | undefined, objects: undefined }))).map((r, i) =>
    at(`report.at[${i}]`, () => {
      const snap = r.t === undefined ? lab.end(r.scene) : lab.snapshot({ scene: r.scene, t: r.t });
      if (!r.objects) return snap;
      const keep = new Set(r.objects.map((o) => lab.read(o, { scene: snap.scene, t: snap.t }).id));
      return { ...snap, objects: snap.objects.filter((o) => keep.has(o.id)) };
    }),
  );
  const series = (script.report?.series ?? []).map((s, i) =>
    at(`report.series[${i}]`, () => {
      const scene = s.scene ?? first;
      return { obj: s.obj, quantity: s.quantity, scene, points: lab.series(s.obj, s.quantity, { scene, from: s.from, to: s.to, every: s.every }) };
    }),
  );
  const failed = lab.experiment.scenes.flatMap((_, i) => lab.end(i).failed.map((f) => ({ scene: i, t: f.t, step: f.step })));
  return { ok: true, title: lab.experiment.title, scenes: n, warnings: [...lab.warnings], failed, reports, series, lab };
}
