// Experiment = scenes; a scene = ops on a timeline. A scene starts where the previous one ended.
// The world at (scene, t) is replayed from the scene start, with checkpoints for fast scrubbing.
import type { CustomReaction } from '../chem/custom';
import { applySubstances, type CustomSubstance } from '../chem/substances';
import { applyOp, cloneWorld, DT, emptyWorld, stepWorld, type Op, type World } from './world';

export interface Scene {
  id: number;
  name: string;
  /** Seconds. */
  length: number;
  /** Sorted by t, then by insertion. */
  ops: Op[];
  /** A short guide shown above the steps (the tutorial uses it). */
  note?: string;
}

export interface Experiment {
  version: 2;
  title: string;
  scenes: Scene[];
  nextId: number;
  /** Reactions written in the reaction editor. */
  reactions?: CustomReaction[];
  /** Substances the user defined, usable as reagents and in reactions. */
  substances?: CustomSubstance[];
}

export const newExperiment = (): Experiment => ({
  version: 2,
  title: 'Untitled',
  scenes: [{ id: 1, name: 'Scene 1', length: 60, ops: [] }],
  nextId: 2,
});

const CP_TICKS = 20;
export const snapT = (t: number) => Math.round(t / DT) * DT;
const tick = (t: number) => Math.round(t / DT);

interface SceneCache {
  scene: Scene;
  start: World;
  reactions: CustomReaction[] | undefined;
  substances: CustomSubstance[] | undefined;
  /** Checkpoints by tick index / CP_TICKS. */
  cps: World[];
  /** A moving cursor for playback. */
  cursor: { w: World; k: number } | null;
  end: World | null;
}

/** Apply ops with tick in (from, to]. `from` = -1 includes tick 0. */
function applyRange(w: World, ops: Op[], from: number, to: number) {
  for (const op of ops) {
    const k = tick(op.t);
    if (k > from && k <= to) applyOp(w, op);
  }
}

/** Earliest tick at which two op lists (sorted by t) differ; Infinity when they are the same. */
function firstChange(a: Op[], b: Op[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] === b[i] || JSON.stringify(a[i]) === JSON.stringify(b[i])) continue;
    return Math.min(tick(a[i].t), tick(b[i].t));
  }
  if (a.length > n) return tick(a[n].t);
  if (b.length > n) return tick(b[n].t);
  return Infinity;
}

export class Timeline {
  private caches: SceneCache[] = [];

  private cacheFor(exp: Experiment, i: number): SceneCache {
    applySubstances(exp.substances);
    const scene = exp.scenes[i];
    const start = i === 0 ? EMPTY : this.endOf(exp, i - 1);
    let c = this.caches[i];
    if (c && c.scene !== scene && c.start === start && c.reactions === exp.reactions && c.substances === exp.substances) {
      // only the ops changed: keep the checkpoints from before the first change
      const kc = firstChange(c.scene.ops, scene.ops);
      if (kc > 0) {
        const keep = Math.floor((kc - 1) / CP_TICKS) + 1;
        c.cps.length = Math.min(c.cps.length, keep);
        c.scene = scene;
        c.end = null;
        if (c.cursor && c.cursor.k >= kc) c.cursor = null;
        return c;
      }
    }
    if (!c || c.scene !== scene || c.start !== start || c.reactions !== exp.reactions || c.substances !== exp.substances) {
      const w0 = cloneWorld(start);
      w0.t = 0;
      w0.failed = [];
      applyRange(w0, scene.ops, -1, 0);
      c = { scene, start, reactions: exp.reactions, substances: exp.substances, cps: [w0], cursor: null, end: null };
      this.caches[i] = c;
      this.caches.length = Math.min(this.caches.length, exp.scenes.length);
    }
    return c;
  }

  endOf(exp: Experiment, i: number): World {
    const c = this.cacheFor(exp, i);
    if (!c.end) c.end = this.at(exp, i, c.scene.length);
    return c.end;
  }

  /** The world at time t of scene i. Returned worlds must not be mutated. */
  at(exp: Experiment, i: number, t: number): World {
    const c = this.cacheFor(exp, i);
    const K = Math.max(0, Math.min(tick(c.scene.length), tick(t)));
    // continue the cursor if it is behind K and past the best checkpoint
    const cpIdx = Math.min(c.cps.length - 1, Math.floor(K / CP_TICKS));
    let w: World;
    let k: number;
    if (c.cursor && c.cursor.k <= K && c.cursor.k >= cpIdx * CP_TICKS) {
      w = c.cursor.w;
      k = c.cursor.k;
    } else {
      w = cloneWorld(c.cps[cpIdx]);
      k = cpIdx * CP_TICKS;
    }
    while (k < K) {
      stepWorld(w, DT, exp.reactions);
      k++;
      w.t = k * DT;
      applyRange(w, c.scene.ops, k - 1, k);
      if (k % CP_TICKS === 0 && c.cps.length === k / CP_TICKS) c.cps.push(cloneWorld(w));
    }
    c.cursor = { w, k };
    // hand out a copy so the cursor can keep stepping
    return snapshot(c, w, k);
  }
}

const shown = new WeakMap<World, { k: number; copy: World }>();
function snapshot(_c: SceneCache, w: World, k: number): World {
  const s = shown.get(w);
  if (s && s.k === k) return s.copy;
  const copy = cloneWorld(w);
  shown.set(w, { k, copy });
  return copy;
}

const EMPTY = emptyWorld();

export const timeline = new Timeline();
