import { did } from '../model/tour';
import { useEffect, useRef } from 'react';
import { Raster } from '../art/raster';
import { heightMM, Z_PER_MM } from '../apparatus/geometry';
import { KIND } from '../apparatus/registry';
import { canMove, dropOn, moveSelection, place, popoverFor, reagentTarget, targetFor } from '../model/actions';
import { store, ZOOM_MAX, ZOOM_MIN, type Target } from '../model/store';
import { benchFree } from '../sim/world';
import { project, unproject } from './iso';
import { draggedIds, frame, GHOST_ID, renderBoard } from './render';

/** Space held: left drag pans. Shared with the keyboard handler. */
export const keys = { space: false };

type Mode =
  | { kind: 'none' }
  | { kind: 'pan'; sx: number; sy: number; cam: { x: number; y: number } }
  | { kind: 'press'; sx: number; sy: number; ax: number; ay: number; hit: number; shift: boolean; moved: boolean }
  | { kind: 'marquee'; ax: number; ay: number; shift: boolean }
  /** Two fingers: spread to zoom, move together to pan. */
  | { kind: 'pinch'; d0: number; z0: number; mx: number; my: number; cam: { x: number; y: number } }
  /** After a pinch, until every finger is up. */
  | { kind: 'rest' };

const snap = (v: number, step: number) => Math.round(v / step) * step;

export function Board({ children }: { children?: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvas.current!;
    const box = wrap.current!;
    const ctx = cv.getContext('2d')!;
    const raster = new Raster();
    const off = document.createElement('canvas');
    const offCtx = off.getContext('2d')!;
    let img: ImageData | null = null;
    let queued = false;
    let centred = false;
    let mode: Mode = { kind: 'none' };
    /** Fingers on the board, in device pixels. */
    const touches = new Map<number, { vx: number; vy: number }>();
    /** A tapped library item waits for a finger that came down on the board. */
    let spawnDown = false;

    const draw = () => {
      queued = false;
      const s = store.get();
      if (!s.view.w || !s.view.h) return;
      raster.resize(Math.ceil(s.view.w / s.zoom), Math.ceil(s.view.h / s.zoom));
      renderBoard(raster, s, store.world());
      if (!img || img.width !== raster.w || img.height !== raster.h) {
        off.width = raster.w;
        off.height = raster.h;
        img = new ImageData(raster.w, raster.h);
      }
      new Uint32Array(img.data.buffer).set(raster.data);
      offCtx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, raster.w * s.zoom, raster.h * s.zoom);
    };
    const queue = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(draw);
      }
    };
    const unsub = store.subscribe(queue);

    const ro = new ResizeObserver((entries) => {
      const e = entries[0];
      const dpr = window.devicePixelRatio || 1;
      const dev = e.devicePixelContentBoxSize?.[0];
      const w = dev ? dev.inlineSize : Math.round(e.contentRect.width * dpr);
      const h = dev ? dev.blockSize : Math.round(e.contentRect.height * dpr);
      cv.width = w;
      cv.height = h;
      const patch: Parameters<typeof store.set>[0] = { view: { w, h } };
      const { zoom: z, view: old, cam } = store.get();
      const first = !centred;
      if (!centred) {
        centred = true;
        patch.cam = { x: Math.round(-w / z / 2), y: Math.round(-h / z / 2) };
      } else if (old.w && old.h && (old.w !== w || old.h !== h)) {
        // a panel opening or closing, or the phone's address bar: the bench keeps its centre
        patch.cam = { x: Math.round(cam.x + (old.w - w) / z / 2), y: Math.round(cam.y + (old.h - h) / z / 2) };
      }
      store.set(patch);
      // a guided scene (the tutorial) opens on its own apparatus
      if (first && store.get().exp.scenes[store.get().scene]?.note) store.focusScene(store.get().scene);
      draw();
    });
    try {
      ro.observe(box, { box: 'device-pixel-content-box' });
    } catch {
      ro.observe(box);
    }

    // ---- pointer helpers ----
    const dev = (e: { clientX: number; clientY: number }) => {
      const r = cv.getBoundingClientRect();
      // the canvas's own pixels per CSS pixel, as it was sized: the same as devicePixelRatio on most
      // screens, but right also where the two differ (browser zoom, fractional scaling, emulators)
      const kx = r.width ? cv.width / r.width : window.devicePixelRatio || 1;
      const ky = r.height ? cv.height / r.height : kx;
      return { vx: (e.clientX - r.left) * kx, vy: (e.clientY - r.top) * ky, inside: e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom };
    };
    const art = (vx: number, vy: number) => {
      const s = store.get();
      return { ax: s.cam.x + vx / s.zoom, ay: s.cam.y + vy / s.zoom };
    };
    const idAt = (ax: number, ay: number) => {
      const x = Math.floor(ax) - raster.ox;
      const y = Math.floor(ay) - raster.oy;
      if (x < 0 || y < 0 || x >= raster.w || y >= raster.h) return 0;
      const id = raster.id[y * raster.w + x];
      return id === GHOST_ID ? 0 : id;
    };
    /** The frontmost object under the point that is not in `skip`: pixels first, then boxes. */
    const hitBelow = (ax: number, ay: number, skip: Set<number>) => {
      const id = idAt(ax, ay);
      if (id && !skip.has(id)) return id;
      let best = 0;
      let bestO = -1;
      for (const [k, b] of frame.boxes) {
        if (skip.has(k) || ax < b.x0 || ax > b.x1 || ay < b.y0 || ay > b.y1) continue;
        const o = frame.order.get(k) ?? -1;
        if (o > bestO) {
          bestO = o;
          best = k;
        }
      }
      return best;
    };
    const upperHalf = (id: number, ay: number) => {
      const b = frame.boxes.get(id);
      return !!b && ay < (b.y0 + b.y1) / 2;
    };
    const setCursor = (ax: number, ay: number) => {
      const g = unproject(ax, ay);
      store.set({ cursor: { x: Math.floor(g.x * 2) / 2, y: Math.floor(g.y * 2) / 2 } });
    };
    const clientOf = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });

    /** Leave whatever one finger started without doing it. */
    const drop = () => {
      const s = store.get();
      if (s.drag || s.marquee) store.set({ drag: null, marquee: null });
      mode = { kind: 'none' };
    };
    const pinchFrom = () => {
      const [a, b] = [...touches.values()];
      const s = store.get();
      mode = { kind: 'pinch', d0: Math.max(1, Math.hypot(a.vx - b.vx, a.vy - b.vy)), z0: s.zoom, mx: (a.vx + b.vx) / 2, my: (a.vy + b.vy) / 2, cam: { ...s.cam } };
    };

    const onDown = (e: PointerEvent) => {
      const s = store.get();
      const finger = e.pointerType === 'touch';
      if (finger) {
        const p = dev(e);
        touches.set(e.pointerId, { vx: p.vx, vy: p.vy });
      }
      if (s.spawn) {
        if (s.spawn.armed) {
          spawnDown = true;
          onMove(e);
        }
        return;
      }
      if (s.popover) store.set({ popover: null });
      const { vx, vy } = dev(e);
      const { ax, ay } = art(vx, vy);
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        // a pointer the browser no longer tracks: the window listeners still follow it
      }
      if (finger && touches.size >= 2) {
        drop();
        if (touches.size === 2) pinchFrom();
        return;
      }
      if (e.button === 1 || e.button === 2 || (e.button === 0 && keys.space)) {
        mode = { kind: 'pan', sx: vx, sy: vy, cam: { ...s.cam } };
        cv.style.cursor = 'grabbing';
        return;
      }
      if (e.button !== 0) return;
      const hit = idAt(ax, ay);
      // finishing a tube
      if (s.linkFrom !== null) {
        const w = store.world();
        const t = w.objs[hit];
        const a = s.linkFrom;
        const twice = Object.values(w.links).some((l) => (l.a === a && l.b === hit) || (l.a === hit && l.b === a));
        const ok = t && hit !== a && !twice && (t.mix || KIND[t.kind].role === 'syringe' || KIND[t.kind].role === 'condenser');
        if (ok) {
          const id = store.reserve();
          store.record([{ type: 'link', link: id, a: s.linkFrom, b: hit }], { linkFrom: null });
        } else store.set({ linkFrom: null });
        mode = { kind: 'none' };
        return;
      }
      if (hit) {
        const sel = s.selection;
        if (e.shiftKey) {
          store.set({ selection: sel.includes(hit) ? sel.filter((i) => i !== hit) : [...sel, hit] });
        } else if (!sel.includes(hit)) {
          store.set({ selection: [hit] });
        }
        mode = { kind: 'press', sx: vx, sy: vy, ax, ay, hit, shift: e.shiftKey, moved: false };
      } else if (finger) {
        // a finger on the empty bench moves the view; it has no box to draw
        mode = { kind: 'pan', sx: vx, sy: vy, cam: { ...s.cam } };
        if (s.selection.length) store.set({ selection: [] });
      } else {
        mode = { kind: 'marquee', ax, ay, shift: e.shiftKey };
        if (!e.shiftKey) store.set({ selection: [] });
      }
    };

    const onMove = (e: PointerEvent) => {
      const { vx, vy, inside } = dev(e);
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { vx, vy });
      if (mode.kind === 'rest') return;
      if (mode.kind === 'pinch') {
        if (touches.size < 2) return;
        const [a, b] = [...touches.values()];
        const m = mode;
        const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round((m.z0 * Math.hypot(a.vx - b.vx, a.vy - b.vy)) / m.d0)));
        if (nz !== m.z0) did('zoom');
        // the bench point that was under the fingers stays under them
        const ax0 = m.cam.x + m.mx / m.z0;
        const ay0 = m.cam.y + m.my / m.z0;
        const mx = (a.vx + b.vx) / 2;
        const my = (a.vy + b.vy) / 2;
        store.set({ zoom: nz, cam: { x: Math.round(ax0 - mx / nz), y: Math.round(ay0 - my / nz) } });
        return;
      }
      const { ax, ay } = art(vx, vy);
      const s = store.get();
      const w = store.world();

      if (s.spawn) {
        if (!inside) {
          if (s.spawn.at) store.set({ spawn: { ...s.spawn, at: null, valid: false, target: null } });
          return;
        }
        const item = s.spawn.item;
        const hit = hitBelow(ax, ay, new Set());
        if (item.type === 'reagent') {
          const target = reagentTarget(w, hit);
          store.set({ spawn: { ...s.spawn, at: { x: 0, y: 0 }, valid: !!target, target } });
          setCursor(ax, ay);
          return;
        }
        const target = targetFor(w, item.kind, item.variant, hit, upperHalf(hit, ay), new Set());
        const hpx = heightMM(item.kind, item.variant) * Z_PER_MM;
        const g = unproject(ax, ay + hpx / 2);
        const step = e.altKey ? 0.25 : 0.5;
        const x = snap(g.x, step);
        const y = snap(g.y, step);
        const valid = !!target || benchFree(w, item.kind, item.variant, 0, x, y, new Set());
        const prev = s.spawn;
        if (prev.at && prev.at.x === x && prev.at.y === y && prev.target?.id === target?.id && prev.target?.mode === target?.mode) return;
        store.set({ spawn: { ...prev, at: { x, y }, valid, target } });
        setCursor(ax, ay);
        return;
      }

      if (mode.kind === 'pan') {
        const z = s.zoom;
        store.set({ cam: { x: mode.cam.x - Math.round((vx - mode.sx) / z), y: mode.cam.y - Math.round((vy - mode.sy) / z) } });
        return;
      }
      if (mode.kind === 'press') {
        if (!mode.moved && Math.hypot(vx - mode.sx, vy - mode.sy) < 4) return;
        mode.moved = true;
        const g0 = unproject(mode.ax, mode.ay);
        const g = unproject(ax, ay);
        const step = e.altKey ? 0.25 : 0.5;
        const dx = snap(g.x - g0.x, step);
        const dy = snap(g.y - g0.y, step);
        // a single object can be dropped on another
        let target: Target | null = null;
        if (s.selection.length === 1) {
          const id = s.selection[0];
          const o = w.objs[id];
          const skip = draggedIds(w, s.selection);
          const hit = hitBelow(ax, ay, skip);
          if (o && hit) target = targetFor(w, o.kind, o.variant, hit, upperHalf(hit, ay), skip, id);
          // held by its rim, the cursor is above the device the base would land on: look under the base too
          if (o && (!target || target.id === o.on)) {
            const [bx, by] = project(o.x + dx, o.y + dy, 0);
            const under = hitBelow(bx, by, skip);
            const t2 = under ? targetFor(w, o.kind, o.variant, under, false, skip, id) : null;
            if (t2 && t2.mode === 'stack' && t2.id !== o.on) target = t2;
          }
          if (target && target.id === o?.on && (target.mode === 'stack' || target.mode === 'insert')) target = null;
        }
        const valid = target ? true : canMove(w, s.selection, dx, dy);
        const d = s.drag;
        if (!d || d.dx !== dx || d.dy !== dy || d.valid !== valid || d.target?.id !== target?.id || d.target?.mode !== target?.mode)
          store.set({ drag: { dx, dy, valid, target } });
        return;
      }
      if (mode.kind === 'marquee') {
        store.set({ marquee: { x0: Math.floor(mode.ax), y0: Math.floor(mode.ay), x1: Math.floor(ax), y1: Math.floor(ay) } });
        return;
      }
      if (inside) {
        const hit = idAt(ax, ay);
        if (hit !== s.hover) store.set({ hover: hit });
        setCursor(ax, ay);
      }
    };

    const openPopover = (e: PointerEvent, mode: 'add' | 'pour' | 'draw' | 'dispense', to: number, from?: number, reagent?: string) => {
      const w = store.world();
      const { amount, max } = popoverFor(w, mode, to, from, reagent);
      const c = clientOf(e);
      store.set({ popover: { mode, x: c.x, y: c.y, to, from, reagent, amount, max } });
    };

    const onUp = (e: PointerEvent) => {
      const s = store.get();
      const w = store.world();
      touches.delete(e.pointerId);
      if (mode.kind === 'pinch' || mode.kind === 'rest') {
        mode = touches.size ? { kind: 'rest' } : { kind: 'none' };
        return;
      }
      if (s.spawn?.armed) {
        // the tap that picked the item, or a tap elsewhere: keep waiting for the bench
        if (!spawnDown) return;
        spawnDown = false;
        const sp = s.spawn;
        if (!sp.at || !sp.valid) {
          store.set({ spawn: { ...sp, at: null, valid: false, target: null } });
          return;
        }
      }
      if (s.spawn) {
        const sp = s.spawn;
        store.set({ spawn: null });
        document.body.classList.remove('dragging');
        if (sp.at && sp.valid) {
          if (sp.item.type === 'reagent' && sp.target) openPopover(e, 'add', sp.target.id, undefined, sp.item.id);
          else if (sp.item.type === 'apparatus') place(w, sp.item.kind, sp.item.variant, sp.at.x, sp.at.y, sp.target);
        }
        return;
      }
      if (mode.kind === 'pan') cv.style.cursor = '';
      if (mode.kind === 'press') {
        if (mode.moved && s.drag) {
          const { dx, dy, valid, target } = s.drag;
          store.set({ drag: null });
          const id = s.selection[0];
          if (target) {
            if (target.mode === 'stack' || target.mode === 'insert') dropOn(w, id, target);
            else if (target.mode === 'pour') openPopover(e, 'pour', target.id, id);
            else if (target.mode === 'draw') openPopover(e, 'draw', target.id, id);
            else if (target.mode === 'dispense') openPopover(e, 'dispense', target.id, id);
          } else if (valid && (dx || dy)) moveSelection(w, dx, dy);
          else if (valid && !dx && !dy) {
            // dragged off a device and back: nothing to do
          }
        } else if (!mode.shift) {
          store.set({ selection: [mode.hit] });
        }
      }
      if (mode.kind === 'marquee' && s.marquee) {
        const m = s.marquee;
        const x0 = Math.min(m.x0, m.x1);
        const x1 = Math.max(m.x0, m.x1);
        const y0 = Math.min(m.y0, m.y1);
        const y1 = Math.max(m.y0, m.y1);
        const hits: number[] = [];
        for (const [id, b] of frame.boxes) if (w.objs[id] && b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1) hits.push(id);
        const sel = mode.shift ? [...new Set([...s.selection, ...hits])] : hits;
        store.set({ marquee: null, selection: sel });
      }
      mode = { kind: 'none' };
      if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId);
    };

    let wheelAcc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) < 40) return;
      const { vx, vy } = dev(e);
      const s = store.get();
      store.zoomTo(s.zoom + (wheelAcc < 0 ? 1 : -1), vx, vy);
      wheelAcc = 0;
    };
    const onCancel = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      spawnDown = false;
      if (mode.kind === 'pan') cv.style.cursor = '';
      if (mode.kind !== 'none') drop();
      if (touches.size) mode = { kind: 'rest' };
    };
    const onLeave = () => {
      if (mode.kind === 'none') store.set({ hover: 0, cursor: null });
    };
    const noMenu = (e: Event) => e.preventDefault();

    cv.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    cv.addEventListener('pointerleave', onLeave);
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', noMenu);
    return () => {
      unsub();
      ro.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      cv.removeEventListener('pointerleave', onLeave);
      cv.removeEventListener('wheel', onWheel);
      cv.removeEventListener('contextmenu', noMenu);
    };
  }, []);

  return (
    <div className="board" ref={wrap}>
      <canvas ref={canvas} />
      {children}
    </div>
  );
}
