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
  /** Things to try in this scene, ticked off as they are done (the tutorial uses them). */
  tasks?: Task[];
}

/** Something done in the app that no step records. */
export const DIDS = [
  'play', 'scrub', 'speed', 'zoom', 'tlzoom', 'step', 'undo', 'redo', 'rotate', 'duplicate', 'remove', 'rename', 'nametag',
  'reactions', 'reactionOff', 'reactionKin', 'substances', 'substanceNew', 'newScene', 'deleteStep', 'export',
] as const;
export type Did = (typeof DIDS)[number];

/**
 * A task is done by a step of its type the user added in its scene (on an object of that kind or role,
 * of that variant, into or onto one of kind `to`, setting that key to that value, adding a reagent
 * starting with that text, that amount), or by something done in the app.
 */
export interface OpCheck {
  op: string;
  kind?: string;
  role?: string;
  variant?: string;
  /** Kind of where it goes: what a thing is placed or moved onto, added or poured into, piped to. */
  to?: string;
  key?: string;
  /** For set: the value, within 5%. */
  value?: number;
  reagent?: string;
  /** For add and transfer: the amount, within 10%. */
  amount?: number;
}
export type TaskCheck = OpCheck | { did: Did };
export interface Task {
  text: string;
  check: TaskCheck;
  /** A step to build at this time in the scene, s; it counts when done within a second or so of it. */
  at?: number;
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
  /** Objects whose names show on the bench, by id. */
  nameTags?: number[];
  /** Vessels whose contents show beside them on the bench. */
  contentTags?: number[];
  /** Names the user gave objects, by id; the rest go by kind and number. */
  names?: Record<string, string>;
  /** Steps with an id from here on are the user's own: the tutorial's tasks count only those. */
  tour?: number;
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
  // a thing set on a host placed later at the same instant goes onto it once the host is there
  let late: Op[] = [];
  for (const op of ops) {
    const k = tick(op.t);
    if (k <= from || k > to) continue;
    if (late.length && tick(late[0].t) !== k) late = settle(w, late);
    if (op.type === 'place' && op.on !== null && !w.objs[op.on]) late.push(op);
    applyOp(w, op);
  }
  settle(w, late);
}

function settle(w: World, late: Op[]): Op[] {
  for (const op of late)
    if (op.type === 'place' && op.on !== null && w.objs[op.on] && w.objs[op.obj]?.on === null)
      applyOp(w, { id: op.id, t: op.t, type: 'move', obj: op.obj, x: op.x, y: op.y, on: op.on });
  return [];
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

/** Thrown when a deadline passes mid-replay; the work so far stays in the cache. */
const LATER = Symbol('later');

export class Timeline {
  private caches: SceneCache[] = [];
  /** Set while a call may stop early: ms from performance.now(). */
  private deadline = Infinity;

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

  by<T>(deadline: number, f: () => T): T | null {
    this.deadline = deadline;
    try {
      return f();
    } catch (e) {
      if (e === LATER) return null;
      throw e;
    } finally {
      this.deadline = Infinity;
    }
  }

  /** Ticks still to replay to reach time t of scene i, roughly: how much work at() has ahead. */
  pending(exp: Experiment, i: number, t: number): number {
    let n = 0;
    for (let j = 0; j <= i; j++) {
      const sc = exp.scenes[j];
      const c = this.caches[j];
      const K = j < i ? tick(sc.length) : Math.max(0, Math.min(tick(sc.length), tick(t)));
      if (j < i && c && c.scene === sc && c.end) continue;
      let k = 0;
      if (c && c.scene === sc) {
        k = Math.min(c.cps.length - 1, Math.floor(K / CP_TICKS)) * CP_TICKS;
        if (c.cursor && c.cursor.k <= K && c.cursor.k >= k) k = c.cursor.k;
      }
      n += K - k;
    }
    return n;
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
    const from = k;
    while (k < K) {
      // each call moves on at least a little, so slices always get somewhere
      if (k - from >= 32 && (k & 31) === 0 && performance.now() > this.deadline) {
        // out of time: keep the place, carry on next call
        c.cursor = { w, k };
        throw LATER;
      }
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

/** Like at(), but gives up at the deadline and returns null; the next call carries on from there. */
export function atBy(tl: Timeline, exp: Experiment, i: number, t: number, deadline: number): World | null {
  return tl.by(deadline, () => tl.at(exp, i, t));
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
