import { did } from './tour';
import { applySubstances } from '../chem/substances';
import { library } from './library';
import { t } from '../i18n';
import { useSyncExternalStore } from 'react';
import { KIND, KINDS } from '../apparatus/registry';
import { atBy, newExperiment, snapT, timeline, type Experiment, type Scene } from '../sim/timeline';
import { emptyWorld, type OpBody, type World } from '../sim/world';
import { project } from '../board/iso';
import { A_PER_MM, drawnMM, radiusMM, Z_PER_MM } from '../apparatus/geometry';

export interface Marquee {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type TargetMode = 'stack' | 'insert' | 'pour' | 'draw' | 'dispense' | 'add';
export interface Target {
  id: number;
  mode: TargetMode;
}

/** A move in progress: offsets in tiles applied to the selection, not yet committed. */
export interface Drag {
  dx: number;
  dy: number;
  valid: boolean;
  target: Target | null;
}

export type SpawnItem = { type: 'apparatus'; kind: string; variant: string } | { type: 'reagent'; id: string };

export interface Spawn {
  item: SpawnItem;
  /** Ghost centre on the board, or null while off the board. */
  at: { x: number; y: number } | null;
  valid: boolean;
  target: Target | null;
  /** Picked with a tap: waits for a tap on the bench instead of following a drag. */
  armed?: boolean;
}

export interface Popover {
  mode: 'add' | 'pour' | 'draw' | 'dispense';
  /** Client px. */
  x: number;
  y: number;
  to: number;
  from?: number;
  reagent?: string;
  amount: number;
  max?: number;
}

export interface Snapshot {
  exp: Experiment;
  selection: readonly number[];
}

export interface State {
  exp: Experiment;
  past: Snapshot[];
  future: Snapshot[];
  scene: number;
  playhead: number;
  /** Counts finished long replays, so the bench redraws. */
  computed: number;
  playing: boolean;
  speed: number;
  /** Playing the experiment through: its scenes as one timeline, steps shown as bubbles on the bench. */
  whole: boolean;
  selection: readonly number[];
  hover: number;
  zoom: number;
  cam: { x: number; y: number };
  view: { w: number; h: number };
  cursor: { x: number; y: number } | null;
  drag: Drag | null;
  spawn: Spawn | null;
  marquee: Marquee | null;
  popover: Popover | null;
  /** Tube mode: the vessel a new tube starts from. */
  linkFrom: number | null;
  /** Chosen size per apparatus kind in the library. */
  pick: Record<string, string>;
  libraryTab: 'Apparatus' | 'Chemicals';
  /** Reaction editor open. */
  editor: boolean;
  /** Substance editor open. */
  subsEditor: boolean;
  /** A short message in the status bar. */
  notice: string | null;
  /** The message is good news, not a problem. */
  noticeOk: boolean;
  /** The main menu, or the bench. */
  screen: 'menu' | 'editor';
  /** The library entry being edited; null for a built-in example not yet changed. */
  current: string | null;
  /** Opened from a share link: watch only, until saved as a copy. `by` is who shared it. */
  /** Watching someone's experiment: from a share link, or from the gallery (owner set). */
  viewer: { by: string; owner?: string } | null;
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 8;
export const SPEEDS = [1, 10, 60, 600];
const HISTORY = 200;

type Listener = () => void;

/** A replay this long finishes before the frame is drawn; a longer one runs in slices behind a cover. */
const SYNC_MS = 40;
const SLICE_MS = 24;
/** The cover shows only for work that lasts longer than this, so short waits do not flash. */
const COVER_AFTER_MS = 150;

/** The long replay in progress, if any: how far along it is, 0 to 1. */
type Busy = { shown: boolean; done: number } | null;
let busyNow: Busy = null;
const busySubs = new Set<() => void>();
const setBusy = (b: Busy) => {
  busyNow = b;
  busySubs.forEach((f) => f());
};
export const isBusy = () => busyNow !== null;
export const useBusy = () =>
  useSyncExternalStore(
    (f) => (busySubs.add(f), () => busySubs.delete(f)),
    () => busyNow,
  );
const BLANK = emptyWorld();

class Store {
  state: State;
  private listeners = new Set<Listener>();
  private worldKey: { exp: Experiment; scene: number; t: number } | null = null;
  private worldVal: World | null = null;

  constructor(s: State) {
    this.state = s;
  }

  get = () => this.state;

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  set(patch: Partial<State>) {
    const prev = this.state;
    this.state = { ...this.state, ...patch };
    if (patch.playing && !prev.playing) did('play');
    if (patch.speed !== undefined && patch.speed !== prev.speed) did('speed');
    if (patch.editor && !prev.editor) did('reactions');
    if (patch.subsEditor && !prev.subsEditor) did('substances');
    // the shelf and the data tables follow the open experiment
    applySubstances(this.state.exp.substances);
    for (const l of this.listeners) l();
  }

  /** The bench at the playhead. A long replay goes on in slices; until it is done this is the last bench shown. */
  world(): World {
    const { exp, scene, playhead } = this.state;
    const k = this.worldKey;
    if (k && k.exp === exp && k.scene === scene && k.t === playhead && this.worldVal) return this.worldVal;
    if (this.crunching) return this.worldVal ?? BLANK;
    const w = atBy(timeline, exp, scene, playhead, performance.now() + SYNC_MS);
    if (w) {
      this.worldVal = w;
      this.worldKey = { exp, scene, t: playhead };
      return w;
    }
    this.crunching = { since: performance.now(), total: 0 };
    setTimeout(this.crunch, 0);
    return this.worldVal ?? BLANK;
  }

  private crunching: { since: number; total: number } | null = null;
  /** A scene to bring into view once the bench is worked out. */
  private focusLater: number | null = null;

  private crunch = () => {
    const c = this.crunching;
    if (!c) return;
    const { exp, scene, playhead } = this.state;
    const w = atBy(timeline, exp, scene, playhead, performance.now() + SLICE_MS);
    if (w) {
      this.worldVal = w;
      this.worldKey = { exp, scene, t: playhead };
      this.crunching = null;
      setBusy(null);
      // everything that shows the bench draws again
      this.set({ computed: this.state.computed + 1 });
      const f = this.focusLater;
      this.focusLater = null;
      if (f !== null && f === this.state.scene) this.focusScene(f);
      return;
    }
    const left = timeline.pending(exp, scene, playhead);
    c.total = Math.max(c.total, left);
    if (performance.now() - c.since > COVER_AFTER_MS) setBusy({ shown: true, done: c.total ? 1 - left / c.total : 0 });
    setTimeout(this.crunch, 0);
  };

  /** Give an object a name of its own; an empty name goes back to the kind and number. */
  renameObject(id: number, name: string) {
    const { exp } = this.state;
    const names = { ...exp.names };
    const n = name.trim().slice(0, 40);
    if (n) names[id] = n;
    else delete names[id];
    if ((exp.names?.[id] ?? '') === (names[id] ?? '')) return;
    if (n) did('rename');
    const { names: _, ...rest } = exp;
    this.commit(Object.keys(names).length ? { ...rest, names } : rest);
  }

  /** Show or hide an object's name on the bench. Undoable like any change. */
  toggleNameTag(id: number) {
    const { exp } = this.state;
    const cur = exp.nameTags ?? [];
    const next = cur.includes(id) ? cur.filter((i) => i !== id) : [...cur, id];
    if (next.length > cur.length) did('nametag');
    const { nameTags: _, ...rest } = exp;
    this.commit(next.length ? { ...rest, nameTags: next } : rest);
  }

  /** Show or hide what a vessel holds beside it on the bench. Undoable like any change. */
  toggleContentTag(id: number) {
    const { exp } = this.state;
    const cur = exp.contentTags ?? [];
    const next = cur.includes(id) ? cur.filter((i) => i !== id) : [...cur, id];
    const { contentTags: _, ...rest } = exp;
    this.commit(next.length ? { ...rest, contentTags: next } : rest);
  }

  // ---- history ----

  commit(exp: Experiment, extra: Partial<State> = {}) {
    if (this.state.viewer) {
      this.say(t('View only: save a copy to change it'));
      return;
    }
    const past = [...this.state.past, { exp: this.state.exp, selection: this.state.selection }].slice(-HISTORY);
    this.set({ exp, past, future: [], ...extra });
  }

  undo() {
    const { past, future } = this.state;
    if (!past.length) return;
    const prev = past[past.length - 1];
    did('undo');
    this.set({
      exp: prev.exp,
      selection: prev.selection,
      past: past.slice(0, -1),
      future: [{ exp: this.state.exp, selection: this.state.selection }, ...future],
      ...this.clampScene(prev.exp),
      drag: null,
      hover: 0,
    });
  }

  redo() {
    const { past, future } = this.state;
    if (!future.length) return;
    const next = future[0];
    did('redo');
    this.set({
      exp: next.exp,
      selection: next.selection,
      past: [...past, { exp: this.state.exp, selection: this.state.selection }],
      future: future.slice(1),
      ...this.clampScene(next.exp),
      drag: null,
      hover: 0,
    });
  }

  private clampScene(exp: Experiment): Partial<State> {
    const scene = Math.min(this.state.scene, exp.scenes.length - 1);
    return { scene, playhead: Math.min(this.state.playhead, exp.scenes[scene].length) };
  }

  // ---- ops ----

  /** Record ops at the playhead of the current scene, folding edits made at the same instant. */
  record(bodies: OpBody[], extra: Partial<State> = {}) {
    const { exp, scene: si, playhead } = this.state;
    const t = snapT(playhead);
    const scene = exp.scenes[si];
    let ops = [...scene.ops];
    let nextId = exp.nextId;
    for (const body of bodies) {
      const same = (o: (typeof ops)[number]) => o.t === t;
      if (body.type === 'move' || body.type === 'rotate') {
        const place = ops.find((o) => same(o) && o.type === 'place' && o.obj === body.obj);
        if (place && place.type === 'place') {
          const merged = body.type === 'move' ? { ...place, x: body.x, y: body.y, on: body.on } : { ...place, rot: body.rot };
          ops = ops.map((o) => (o === place ? merged : o));
          continue;
        }
        ops = ops.filter((o) => !(same(o) && o.type === body.type && 'obj' in o && o.obj === body.obj));
      }
      if (body.type === 'set') ops = ops.filter((o) => !(same(o) && o.type === 'set' && o.obj === body.obj && o.key === body.key));
      if (body.type === 'remove') {
        const place = ops.find((o) => same(o) && o.type === 'place' && o.obj === body.obj);
        if (place) {
          ops = ops.filter((o) => !(same(o) && 'obj' in o && o.obj === body.obj));
          continue;
        }
      }
      ops.push({ ...body, id: nextId++, t });
    }
    ops.sort((a, b) => a.t - b.t);
    const scenes = exp.scenes.map((s, i) => (i === si ? { ...s, ops } : s));
    this.commit({ ...exp, scenes, nextId }, extra);
  }

  /** Reserve ids for new objects or tubes (kept with the next commit). */
  reserve(n = 1): number {
    const id = this.state.exp.nextId;
    this.state = { ...this.state, exp: { ...this.state.exp, nextId: id + n } };
    return id;
  }

  setTitle(title: string) {
    if (title === this.state.exp.title) return;
    this.commit({ ...this.state.exp, title });
  }

  // ---- scenes ----

  setScene(i: number) {
    this.set({ scene: i, playhead: 0, playing: false, drag: null, spawn: null, popover: null });
    // a guided scene brings its own apparatus into view
    if (this.state.exp.scenes[i]?.note) this.focusScene(i);
  }

  /** Centre the view on what scene i places (or on everything there when it places nothing), zooming out to fit. */
  focusScene(i: number) {
    const sc = this.state.exp.scenes[i];
    if (!sc) return;
    let items = sc.ops.flatMap((o) => (o.type === 'place' ? [{ x: o.x, y: o.y, kind: o.kind, variant: o.variant }] : []));
    if (!items.length) {
      // what is already there: the bench being shown, once it is worked out
      const w = i === this.state.scene ? this.world() : timeline.at(this.state.exp, i, 0);
      if (this.crunching) {
        this.focusLater = i;
        return;
      }
      items = Object.values(w.objs);
    }
    if (!items.length) return;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const it of items) {
      const [bx, by] = project(it.x, it.y, 0);
      const r = radiusMM(it.kind, it.variant) * A_PER_MM;
      const top = by - drawnMM(it.kind, it.variant) * Z_PER_MM;
      x0 = Math.min(x0, bx - r);
      x1 = Math.max(x1, bx + r);
      y0 = Math.min(y0, top - 14); // room for a readout tag
      y1 = Math.max(y1, by + r / 2);
    }
    const { view } = this.state;
    // the guide card covers part of the bench: frame the scene in the rest
    const [left, top] = cardRoom(view.w);
    const w = view.w - left;
    const h = view.h - top;
    // leaves room round the edge for readout tags and the bodies of devices
    const fit = Math.floor(Math.min((w * 0.75) / Math.max(1, x1 - x0), (h * 0.7) / Math.max(1, y1 - y0)));
    const zoom = Math.max(ZOOM_MIN, Math.min(defaultZoom(), fit));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    this.set({ zoom, cam: { x: Math.round(cx - (left + w / 2) / zoom), y: Math.round(cy - (top + h / 2) / zoom) } });
  }

  addScene() {
    const { exp } = this.state;
    const id = exp.nextId;
    const scene: Scene = { id, name: t('Scene {n}', { n: exp.scenes.length + 1 }), length: 60, ops: [] };
    const at = this.state.scene + 1;
    const scenes = [...exp.scenes.slice(0, at), scene, ...exp.scenes.slice(at)];
    did('newScene');
    this.commit({ ...exp, scenes, nextId: id + 1 }, { scene: at, playhead: 0, playing: false });
  }

  deleteScene(i: number) {
    const { exp } = this.state;
    if (exp.scenes.length <= 1) return;
    const scenes = exp.scenes.filter((_, k) => k !== i);
    const scene = Math.min(i, scenes.length - 1);
    this.commit({ ...exp, scenes }, { scene, playhead: 0, playing: false, selection: [] });
  }

  updateScene(i: number, patch: Partial<Scene>) {
    const { exp } = this.state;
    const scenes = exp.scenes.map((s, k) => (k === i ? { ...s, ...patch } : s));
    const extra: Partial<State> = {};
    if (patch.length !== undefined && i === this.state.scene) extra.playhead = Math.min(this.state.playhead, patch.length);
    this.commit({ ...exp, scenes }, extra);
  }

  /** Where each scene starts on the whole experiment's timeline, and where the last one ends. */
  starts(): number[] {
    const out = [0];
    for (const sc of this.state.exp.scenes) out.push(out[out.length - 1] + sc.length);
    return out;
  }

  /** Seek on the whole experiment's timeline: into the scene that holds that moment. */
  seekWhole(T: number) {
    const st = this.starts();
    const end = st[st.length - 1];
    T = Math.max(0, Math.min(end, T));
    let i = 0;
    while (i < st.length - 2 && T >= st[i + 1]) i++;
    const len = this.state.exp.scenes[i].length;
    this.set({ scene: i, playhead: Math.max(0, Math.min(len, snapT(T - st[i]))), drag: null, spawn: null, popover: null });
  }

  seek(t: number) {
    const len = this.state.exp.scenes[this.state.scene].length;
    this.set({ playhead: Math.max(0, Math.min(len, snapT(t))) });
  }

  setReactions(reactions: NonNullable<Experiment['reactions']>) {
    if (reactions.some((r) => !r.on)) did('reactionOff');
    if (reactions.some((r) => r.dG !== undefined || r.left.some((x) => x.o !== undefined))) did('reactionKin');
    this.commit({ ...this.state.exp, reactions });
  }

  setSubstances(substances: NonNullable<Experiment['substances']>) {
    if (substances.length > (this.state.exp.substances?.length ?? 0)) did('substanceNew');
    const { substances: _old, ...rest } = this.state.exp;
    void _old;
    this.commit(substances.length ? { ...rest, substances } : rest);
  }

  /** Open an experiment on the bench, with a fresh history. */
  open(exp: Experiment, current: string | null, viewer: State['viewer'] = null) {
    flushSave();
    saved = exp;
    unsaved = { folder: null };
    this.set({
      exp,
      current,
      viewer,
      screen: 'editor',
      past: [],
      future: [],
      scene: 0,
      playhead: 0,
      playing: false,
      whole: false,
      selection: [],
      drag: null,
      spawn: null,
      marquee: null,
      popover: null,
      linkFrom: null,
      editor: false,
      subsEditor: false,
      notice: null,
      hover: 0,
    });
    // the bench may not be laid out yet; it focuses itself when it is
    if (exp.scenes[0]?.note && this.state.view.w) this.focusScene(0);
  }

  /** Open an experiment that is not in the library yet: its first change saves it, into this folder.
   *  An example remembers the entry it became, so its card picks up there next time. */
  openUnsaved(exp: Experiment, folder: string | null, example?: string) {
    this.open(exp, null);
    unsaved = { folder, example };
    // an empty bench starts with what goes on it first
    this.set({ libraryTab: 'Apparatus' });
  }

  /** Save and go back to the main menu. */
  toMenu() {
    flushSave();
    if (this.state.viewer && location.hash) history.replaceState(null, '', location.pathname + location.search);
    this.set({ viewer: null, screen: 'menu', playing: false, editor: false, subsEditor: false, popover: null, spawn: null, drag: null, linkFrom: null });
  }

  /** Flash a message in the status bar. */
  say(msg: string, ok = false, ms = 4000) {
    this.set({ notice: msg, noticeOk: ok });
    setTimeout(() => this.state.notice === msg && this.set({ notice: null }), ms);
  }

  // ---- view ----

  /** Zoom by whole steps, keeping the art point under (vx, vy) device px fixed. */
  zoomTo(z: number, vx = this.state.view.w / 2, vy = this.state.view.h / 2) {
    did('zoom');
    const { zoom, cam } = this.state;
    const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z)));
    if (nz === zoom) return;
    const ax = cam.x + vx / zoom;
    const ay = cam.y + vy / zoom;
    this.set({ zoom: nz, cam: { x: Math.round(ax - vx / nz), y: Math.round(ay - vy / nz) } });
  }
}

/**
 * Bench taken by the open guide card, in view pixels: [left, top]. A card that leaves room beside it
 * takes the left; one as wide as a phone screen takes the top.
 */
function cardRoom(viewW: number): [number, number] {
  if (typeof document === 'undefined') return [0, 0];
  const card = document.querySelector<HTMLElement>('.tour:not(.folded)');
  const board = card?.parentElement;
  if (!card || !board?.clientWidth) return [0, 0];
  const k = viewW / board.clientWidth;
  const right = card.offsetLeft + card.offsetWidth;
  return right < board.clientWidth * 0.6 ? [right * k, 0] : [0, (card.offsetTop + card.offsetHeight) * k];
}

export const defaultZoom = () => {
  const dpr = window.devicePixelRatio || 1;
  return Math.max(2, Math.round(dpr * 1.5));
};

export const store = new Store({
  exp: newExperiment(),
  past: [],
  future: [],
  scene: 0,
  playhead: 0,
  computed: 0,
  playing: false,
  speed: 1,
  whole: false,
  selection: [],
  hover: 0,
  zoom: defaultZoom(),
  cam: { x: 0, y: 0 },
  view: { w: 0, h: 0 },
  cursor: null,
  drag: null,
  spawn: null,
  marquee: null,
  popover: null,
  linkFrom: null,
  pick: Object.fromEntries(KINDS.map((k) => [k.id, k.variants[k.def].id])),
  libraryTab: 'Apparatus',
  editor: false,
  subsEditor: false,
  notice: null,
  noticeOk: false,
  screen: 'menu',
  viewer: null,
  current: null,
});

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => pick(store.state));
}

/** The world at the playhead; components re-render when the experiment, scene or playhead changes. */
export function useWorld(): World {
  useStore((s) => s.exp);
  useStore((s) => s.scene);
  useStore((s) => s.playhead);
  useStore((s) => s.computed);
  return store.world();
}

// Autosave the open experiment into the library a moment after each change.
// A built-in example becomes a library entry the first time it is changed.
let saveTimer = 0;
let saved = store.state.exp;
/** For an experiment not saved yet: the folder it goes in, and the example it came from. */
let unsaved: { folder: string | null; example?: string } = { folder: null };

const EXAMPLES_KEY = 'chem-sandbox:example-copies';
function exampleCopies(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(EXAMPLES_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
/** The library entry an example became when it was first changed, if it is still there. */
export function exampleCopy(example: string): string | null {
  const id = exampleCopies()[example];
  return id && library.get().items.some((e) => e.id === id) ? id : null;
}
function rememberExampleCopy(example: string, id: string) {
  try {
    localStorage.setItem(EXAMPLES_KEY, JSON.stringify({ ...exampleCopies(), [example]: id }));
  } catch {
    /* the card starts over next time */
  }
}

function writeSave() {
  saveTimer = 0;
  const { exp, current, screen, viewer } = store.state;
  if (exp === saved || screen !== 'editor' || viewer) return;
  try {
    if (current) library.save(current, exp);
    else {
      const id = library.create(exp, unsaved.folder);
      if (unsaved.example) rememberExampleCopy(unsaved.example, id);
      unsaved = { folder: null };
      saved = exp;
      store.set({ current: id });
      store.say(t('Saved to My experiments'), true);
    }
    saved = exp;
  } catch {
    store.say(t('Could not save: storage full'));
  }
}

/** Save now if a save is waiting. */
export function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    writeSave();
  }
}

store.subscribe(() => {
  if (store.state.exp === saved || store.state.screen !== 'editor' || saveTimer) return;
  saveTimer = window.setTimeout(writeSave, 400);
});

export const displayName = (kind: string, variantLabel?: string) => {
  const k = KIND[kind];
  return variantLabel && k.variants.length > 1 ? `${k.name} ${variantLabel}` : k.name;
};
