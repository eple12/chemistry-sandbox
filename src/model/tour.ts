// The tutorial's tasks: which are done. A task is done by a step the user added in its scene, or by
// something done in the app (play, zoom, undo...), remembered in this browser.
import { useSyncExternalStore } from 'react';
import { KIND } from '../apparatus/registry';
import type { Did, Experiment, OpCheck, Task } from '../sim/timeline';
import type { Op } from '../sim/world';

const KEY = 'chem-sandbox:did';
let dids = new Set<Did>(read());
let version = 0;
const listeners = new Set<() => void>();

function read(): Did[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Note that something was done. */
export function did(d: Did) {
  if (dids.has(d)) return;
  dids.add(d);
  version++;
  try {
    localStorage.setItem(KEY, JSON.stringify([...dids]));
  } catch {
    // the ticks only last this visit
  }
  listeners.forEach((l) => l());
}

/** A fresh tutorial starts with nothing ticked. */
export function forgetDids() {
  dids = new Set();
  version++;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing kept
  }
  listeners.forEach((l) => l());
}

export const useDids = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );

/** How an object came onto the bench: its kind and variant. */
function placed(exp: Experiment, obj: number | null | undefined): { kind: string; variant: string } | undefined {
  if (obj === null || obj === undefined) return undefined;
  for (const s of exp.scenes) for (const o of s.ops) if (o.type === 'place' && o.obj === obj) return o;
  return undefined;
}

/** The objects a step acts on. */
function objsOf(op: Op): number[] {
  switch (op.type) {
    case 'transfer':
      return [op.from, op.to];
    case 'link':
      return [op.a, op.b];
    case 'unlink':
      return [];
    default:
      return [op.obj];
  }
}

/** Where a step puts something: onto, into or piped to. */
function destOf(op: Op): number | null | undefined {
  switch (op.type) {
    case 'place':
    case 'move':
      return op.on;
    case 'add':
      return op.obj;
    case 'transfer':
      return op.to;
    case 'link':
      return op.b;
    default:
      return undefined;
  }
}

/** What a step with a destination acts on: the thing placed or moved, poured from, piped from. */
function subjectOf(op: Op): number | undefined {
  switch (op.type) {
    case 'transfer':
      return op.from;
    case 'link':
      return op.a;
    case 'unlink':
      return undefined;
    default:
      return op.obj;
  }
}

const near = (v: number, want: number, share: number) => Math.abs(v - want) <= Math.max(Math.abs(want) * share, 1e-6);

function fits(exp: Experiment, op: Op, c: OpCheck): boolean {
  if (op.type !== c.op) return false;
  if (c.key && (op.type !== 'set' || op.key !== c.key)) return false;
  if (c.value !== undefined && (op.type !== 'set' || !near(op.value, c.value, 0.05))) return false;
  if (c.reagent && (op.type !== 'add' || !op.reagent.startsWith(c.reagent))) return false;
  if (c.amount !== undefined) {
    const amt = op.type === 'add' ? op.amount : op.type === 'transfer' ? op.mL : NaN;
    if (!near(amt, c.amount, 0.1)) return false;
  }
  if (c.to && placed(exp, destOf(op))?.kind !== c.to) return false;
  const ok = (p: { kind: string; variant: string } | undefined) =>
    !!p && (!c.kind || p.kind === c.kind) && (!c.role || KIND[p.kind]?.role === c.role) && (!c.variant || p.variant === c.variant);
  if (!c.kind && !c.role && !c.variant) return true;
  if (op.type === 'place') return ok(op);
  // with a destination named, the rest describes what goes there
  if (c.to) return ok(placed(exp, subjectOf(op)));
  const objs = objsOf(op).map((o) => placed(exp, o));
  // pouring between containers: both ends are containers (a pipette filling from one is not a pour)
  return op.type === 'transfer' && c.role === 'container' ? objs.every(ok) : objs.some(ok);
}

/** How close to its time a step must be done, s. */
const SLACK = 1.5;

export function taskDone(exp: Experiment, scene: number, task: Task): boolean {
  const c = task.check;
  if ('did' in c) return dids.has(c.did);
  const from = exp.tour ?? 0;
  return (exp.scenes[scene]?.ops ?? []).some((op) => op.id >= from && (task.at === undefined || Math.abs(op.t - task.at) <= SLACK) && fits(exp, op, c));
}
