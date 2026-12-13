// The tutorial's tasks: which are done. A task is done by a step the user added in its scene, or by
// something done in the app (play, zoom, undo...), remembered in this browser.
import { useSyncExternalStore } from 'react';
import { KIND } from '../apparatus/registry';
import type { Did, Experiment, Task } from '../sim/timeline';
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

function kindOf(exp: Experiment, obj: number): string | undefined {
  for (const s of exp.scenes) for (const o of s.ops) if (o.type === 'place' && o.obj === obj) return o.kind;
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

export function taskDone(exp: Experiment, scene: number, task: Task): boolean {
  const c = task.check;
  if ('did' in c) return dids.has(c.did);
  const from = exp.tour ?? 0;
  return (exp.scenes[scene]?.ops ?? []).some((op) => {
    if (op.id < from || op.type !== c.op) return false;
    if (c.key && (op.type !== 'set' || op.key !== c.key)) return false;
    if (c.reagent && (op.type !== 'add' || !op.reagent.startsWith(c.reagent))) return false;
    if (!c.kind && !c.role) return true;
    const kinds = op.type === 'place' ? [op.kind] : objsOf(op).map((o) => kindOf(exp, o));
    const fits = (k: string | undefined) => !!k && (!c.kind || k === c.kind) && (!c.role || KIND[k]?.role === c.role);
    // pouring between containers: both ends are containers (a pipette filling from one is not a pour)
    return op.type === 'transfer' && c.role === 'container' ? kinds.every(fits) : kinds.some(fits);
  });
}
