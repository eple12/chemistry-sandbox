// Preview pictures of experiments for the main menu: the bench at one art pixel per UI pixel.
import { pixelsUrl } from '../art/icons';
import { Raster } from '../art/raster';
import { drawnMM, Z_PER_MM } from '../apparatus/geometry';
import { project } from '../board/iso';
import { renderBoard } from '../board/render';
import { baseZ, type Obj, type World } from '../sim/world';
import type { Experiment } from '../sim/timeline';
import { library } from './library';
import { flushSave, store, type State } from './store';

/** Picture box in UI pixels; the picture fills it at one art pixel per device pixel, like the bench at x1. */
export const THUMB_W = 176;
export const THUMB_H = 96;

function devicePerUi() {
  const p = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--p')) || 1;
  return Math.max(1, Math.min(3, Math.round(p * (window.devicePixelRatio || 1))));
}

/** Ids of what a scene puts on the bench. */
export const placedIn = (exp: Experiment, scene: number) =>
  new Set((exp.scenes[scene]?.ops ?? []).flatMap((o) => (o.type === 'place' ? [o.obj] : [])));

/** Only the objects in focus, with what they stand on and what stands on them: other apparatus would be
 *  cut by the picture's edge. */
function isolate(w: World, focus: Set<number>): World {
  const keep = new Set<number>();
  // down the stack an object stands on: does it come to one in focus?
  const reaches = (id: number) => {
    const seen = new Set<number>();
    let o: Obj | undefined = w.objs[id];
    while (o && !seen.has(o.id)) {
      if (focus.has(o.id)) return true;
      seen.add(o.id);
      o = o.on !== null ? w.objs[o.on] : undefined;
    }
    return false;
  };
  for (const o of Object.values(w.objs)) if (reaches(o.id)) keep.add(o.id);
  for (const id of [...keep]) for (let o = w.objs[id]; o && o.on !== null && !keep.has(o.on); o = w.objs[o.on]) keep.add(o.on);
  if (!keep.size) return w;
  const objs: World['objs'] = {};
  for (const id of keep) objs[id] = w.objs[id];
  const links: World['links'] = {};
  for (const [k, l] of Object.entries(w.links)) if (keep.has(l.a) && keep.has(l.b)) links[+k] = l;
  return { ...w, objs, links };
}

/** The bench of w, centred on the objects in focus that are there, or on everything.
 *  `alone` leaves out everything not in focus. */
export function benchPicture(w: World, base: State, focus?: Set<number>, alone = false): string {
  if (alone && focus?.size) w = isolate(w, focus);
  const all = Object.values(w.objs);
  const picked = focus ? all.filter((o) => focus.has(o.id)) : [];
  const objs = picked.length ? picked : all;
  let cx = 0;
  let cy = 0;
  if (objs.length) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const o of objs) {
      const z = baseZ(w, o) * Z_PER_MM;
      const [bx, by] = project(o.x, o.y, z);
      x0 = Math.min(x0, bx);
      x1 = Math.max(x1, bx);
      y0 = Math.min(y0, by - drawnMM(o.kind, o.variant) * Z_PER_MM);
      y1 = Math.max(y1, by + z);
    }
    cx = (x0 + x1) / 2;
    cy = (y0 + y1) / 2;
  }
  const k = devicePerUi();
  const W = THUMB_W * k;
  const H = THUMB_H * k;
  const r = new Raster(W, H);
  const s: State = {
    ...base,
    cam: { x: Math.round(cx - W / 2), y: Math.round(cy - H / 2) },
    selection: [],
    hover: 0,
    drag: null,
    spawn: null,
    marquee: null,
    linkFrom: null,
  };
  renderBoard(r, s, w);
  return pixelsUrl(r.w, r.h, r.data);
}

/** Keep a picture of the open experiment, as it stands at the playhead. */
export function saveThumb() {
  flushSave();
  const s = store.get();
  if (!s.current) return;
  try {
    library.setThumb(s.current, benchPicture(store.world(), s, placedIn(s.exp, s.scene)));
  } catch {
    /* no picture */
  }
}

export function leaveToMenu() {
  saveThumb();
  store.toMenu();
}
