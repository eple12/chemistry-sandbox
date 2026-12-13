// Checks an experiment read from a file or from storage, so a bad file cannot break the app.
import { KIND } from '../apparatus/registry';
import { reactionReady, type CustomReaction, type Term } from '../chem/custom';
import { REAGENT } from '../chem/reagents';
import { compId, phaseId, reagentId, substanceOk, type CustomSubstance } from '../chem/substances';
import { DIDS, type Did, type Experiment, type OpCheck, type Scene, type Task } from './timeline';
import type { Op } from './world';

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === 'string';
const ref = (v: unknown) => num(v) && Number.isInteger(v);
const rec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export const MAX_SCENE_S = 3600;

const OP_TYPES = ['place', 'move', 'rotate', 'remove', 'set', 'tare', 'add', 'transfer', 'empty', 'link', 'unlink'];

function tasksOf(v: unknown): Task[] {
  if (!Array.isArray(v)) return [];
  const out: Task[] = [];
  for (const x of v.slice(0, 20)) {
    if (!rec(x) || !str(x.text) || !x.text.trim() || !rec(x.check)) continue;
    const c = x.check;
    const text = x.text.slice(0, 200);
    const at = num(x.at) && (x.at as number) >= 0 ? { at: x.at as number } : {};
    if (str(c.did) && (DIDS as readonly string[]).includes(c.did)) out.push({ text, check: { did: c.did as Did }, ...at });
    else if (str(c.op) && OP_TYPES.includes(c.op)) {
      const check: OpCheck = { op: c.op };
      for (const k of ['kind', 'role', 'variant', 'to', 'key', 'reagent'] as const) if (str(c[k])) check[k] = (c[k] as string).slice(0, 40);
      for (const k of ['value', 'amount'] as const) if (num(c[k])) check[k] = c[k] as number;
      out.push({ text, check, ...at });
    }
  }
  return out;
}

function opOk(o: Record<string, unknown>, mine: ReadonlySet<string>): boolean {
  if (!ref(o.id) || !num(o.t) || (o.t as number) < 0) return false;
  switch (o.type) {
    case 'place':
      return ref(o.obj) && str(o.kind) && !!KIND[o.kind] && str(o.variant) && num(o.x) && num(o.y) && [0, 1, 2, 3].includes(o.rot as number) && (o.on === null || ref(o.on));
    case 'move':
      return ref(o.obj) && num(o.x) && num(o.y) && (o.on === null || ref(o.on));
    case 'rotate':
      return ref(o.obj) && [0, 1, 2, 3].includes(o.rot as number);
    case 'remove':
    case 'tare':
    case 'empty':
      return ref(o.obj);
    case 'set':
      return ref(o.obj) && str(o.key) && num(o.value);
    case 'add':
      return ref(o.obj) && str(o.reagent) && (mine.has(o.reagent) || (!o.reagent.startsWith('my:') && !!REAGENT[o.reagent])) && num(o.amount) && (o.amount as number) > 0 && (o.amount as number) < 1e5;
    case 'transfer':
      return ref(o.from) && ref(o.to) && num(o.mL);
    case 'link':
      return ref(o.link) && ref(o.a) && ref(o.b);
    case 'unlink':
      return ref(o.link);
    default:
      return false;
  }
}

function termOk(t: unknown): t is Term {
  return rec(t) && str(t.sp) && num(t.n) && t.n > 0 && t.n <= 100 && (t.o === undefined || (num(t.o) && t.o >= 0 && t.o <= 10));
}
const termOf = (t: Term): Term => (t.o === undefined ? { sp: t.sp, n: t.n } : { sp: t.sp, n: t.n, o: t.o });

function reactionOf(r: unknown, mine: ReadonlySet<string>): CustomReaction | null {
  if (!rec(r) || !ref(r.id) || !Array.isArray(r.left) || !Array.isArray(r.right)) return null;
  if (!r.left.every(termOk) || !r.right.every(termOk) || !num(r.k) || r.k < 0 || !num(r.Ea)) return null;
  const out: CustomReaction = {
    id: r.id as number,
    name: str(r.name) ? r.name.slice(0, 80) : 'Reaction',
    on: r.on === true,
    left: r.left.map(termOf),
    right: r.right.map(termOf),
    k: r.k,
    Ea: Math.max(0, Math.min(500, r.Ea)),
    ...(num(r.dG) ? { dG: Math.max(-2000, Math.min(2000, r.dG)) } : {}),
  };
  // a reaction naming species this version does not know stays, switched off
  if (out.on && !reactionReady(out, mine)) out.on = false;
  return out;
}

function substanceOf(s: unknown): CustomSubstance | null {
  if (!rec(s) || !ref(s.id) || (s.id as number) < 0 || !str(s.name) || !num(s.M) || !num(s.rho) || !num(s.dHf)) return null;
  const out: CustomSubstance = {
    id: s.id as number,
    name: s.name.slice(0, 40),
    formula: str(s.formula) ? s.formula.slice(0, 40) : '',
    M: s.M,
    state: s.state === 'l' || s.state === 'g' ? s.state : 's',
    rho: s.rho,
    solubility: num(s.solubility) ? s.solubility : null,
    miscible: s.miscible === true,
    dHf: s.dHf,
    dHsol: num(s.dHsol) ? s.dHsol : 0,
    ...(num(s.rotation) && s.rotation !== 0 ? { rotation: s.rotation } : {}),
    color: num(s.color) ? (s.color as number) & 0xffffff : 0xf4f4f0,
  };
  return substanceOk(out) ? out : null;
}

/** A checked copy of x, or null when it is not an experiment. */
export function checkExperiment(x: unknown): Experiment | null {
  if (!rec(x) || x.version !== 2 || !Array.isArray(x.scenes) || !x.scenes.length || x.scenes.length > 200) return null;
  const substances: CustomSubstance[] = [];
  if (x.substances !== undefined) {
    if (!Array.isArray(x.substances) || x.substances.length > 100) return null;
    for (const s of x.substances) {
      const c = substanceOf(s);
      if (!c || substances.some((q) => q.id === c.id)) return null;
      substances.push(c);
    }
  }
  const mine = new Set(substances.flatMap((s) => [reagentId(s.id), compId(s.id), 'ph:' + phaseId(s.id), 'g:' + compId(s.id)]));
  const scenes: Scene[] = [];
  let maxId = 0;
  for (const s of x.scenes) {
    if (!rec(s) || !ref(s.id) || !Array.isArray(s.ops) || !num(s.length)) return null;
    const ops: Op[] = [];
    for (const o of s.ops) {
      if (!rec(o) || !opOk(o, mine)) return null;
      ops.push({ ...(o as unknown as Op) });
    }
    ops.sort((a, b) => a.t - b.t);
    for (const o of ops) for (const k of ['id', 'obj', 'link'] as const) if (ref((o as never)[k])) maxId = Math.max(maxId, (o as never)[k]);
    maxId = Math.max(maxId, s.id as number);
    scenes.push({
      id: s.id as number,
      name: str(s.name) ? s.name.slice(0, 40) : 'Scene',
      length: Math.max(1, Math.min(MAX_SCENE_S, s.length)),
      ops,
      ...(str(s.note) && s.note.trim() ? { note: s.note.slice(0, 600) } : {}),
      ...(tasksOf(s.tasks).length ? { tasks: tasksOf(s.tasks) } : {}),
    });
  }
  const reactions: CustomReaction[] = [];
  if (x.reactions !== undefined) {
    if (!Array.isArray(x.reactions)) return null;
    for (const r of x.reactions) {
      const c = reactionOf(r, mine);
      if (!c) return null;
      reactions.push(c);
      maxId = Math.max(maxId, c.id);
    }
  }
  return {
    version: 2,
    title: str(x.title) ? x.title.slice(0, 80) : 'Untitled',
    scenes,
    nextId: Math.max(maxId + 1, ref(x.nextId) ? (x.nextId as number) : 0),
    ...(reactions.length ? { reactions } : {}),
    ...(substances.length ? { substances } : {}),
    ...namesOf(x.names),
    ...(Array.isArray(x.nameTags) && x.nameTags.length ? { nameTags: [...new Set(x.nameTags.filter(ref))].slice(0, 500) as number[] } : {}),
    ...(Array.isArray(x.contentTags) && x.contentTags.length ? { contentTags: [...new Set(x.contentTags.filter(ref))].slice(0, 500) as number[] } : {}),
    ...(ref(x.tour) ? { tour: x.tour as number } : {}),
  };
}

/** Object names: whole-number ids to short text; anything else is left out. */
export const NAME_MAX = 40;
function namesOf(v: unknown): { names?: Record<string, string> } {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>).slice(0, 500)) {
    if (!/^\d+$/.test(k) || typeof n !== 'string') continue;
    const s = n.trim().slice(0, NAME_MAX);
    if (s) out[k] = s;
  }
  return Object.keys(out).length ? { names: out } : {};
}
