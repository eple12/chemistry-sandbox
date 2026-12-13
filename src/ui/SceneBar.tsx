import { did } from '../model/tour';
import { useEffect, useRef, useState } from 'react';
import { useLayout } from './layout';
import { t as tr } from '../i18n';
import { SPEEDS, store, useStore } from '../model/store';
import { NumField } from './Inspector';
import { clock, ConfirmButton, Icon, IconButton } from './parts';
import { cellsWidth, Num } from './Num';

function SceneTab({ i, name, on }: { i: number; name: string; on: boolean }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(name);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => setDraft(name), [name]);
  // the current scene's tab stays in view
  useEffect(() => {
    if (on) btn.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [on]);
  if (edit)
    return (
      <input
        className="stab on edit"
        autoFocus
        value={draft}
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEdit(false);
          const n = draft.trim();
          if (n && n !== name) store.updateScene(i, { name: n });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
        }}
      />
    );
  return (
    <button
      ref={btn}
      className={'stab fit' + (on ? ' on' : '')}
      onClick={() => store.setScene(i)}
      onDoubleClick={() => !store.get().viewer && setEdit(true)}
    >
      {name}
    </button>
  );
}

/** The scene tabs scroll sideways; an arrow shows at each end that has more past it, and pages there. */
function SceneTabs({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ l: false, r: false });
  useEffect(() => {
    const el = box.current!;
    const check = () => {
      const l = el.scrollLeft > 1;
      const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setMore((m) => (m.l === l && m.r === r ? m : { l, r }));
    };
    check();
    // when the row narrows (the remove button asking to confirm, say), the open scene stays in sight
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        const on = el.querySelector<HTMLElement>('.stab.on')?.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        if (on && on.right > box.right) el.scrollLeft += on.right - box.right;
        else if (on && on.left < box.left) el.scrollLeft -= box.left - on.left;
      }
      check();
    });
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    el.addEventListener('scroll', check, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', check);
    };
  });
  const page = (dir: number) => {
    const el = box.current!;
    el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' });
  };
  return (
    <>
      {more.l && <IconButton className="snav" icon="prev" tip={tr('Earlier scenes')} onClick={() => page(-1)} />}
      <div
        ref={box}
        className={'stabs' + (more.l ? ' more-l' : '') + (more.r ? ' more-r' : '')}
        onWheel={(e) => {
          // a mouse wheel scrolls the tabs sideways
          e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {children}
      </div>
      {more.r && <IconButton className="snav" icon="next" tip={tr('Later scenes')} onClick={() => page(1)} />}
    </>
  );
}

const MIN_SPAN = 2;
/** Labelled step and the unlabelled step between, in seconds. */
const TICKS: [number, number][] = [
  [0.25, 0.05],
  [0.5, 0.1],
  [1, 0.25],
  [2, 0.5],
  [5, 1],
  [10, 2],
  [15, 5],
  [30, 5],
  [60, 10],
  [120, 30],
  [300, 60],
  [600, 120],
  [1200, 300],
];

/** A tick label: as precise as the step needs. */
const tickLabel = (x: number, step: number) => {
  const m = Math.floor(x / 60 + 1e-9);
  const s = x - m * 60;
  const d = step < 0.5 ? 2 : step < 1 ? 1 : 0;
  return `${m}:${s.toFixed(d).padStart(d ? 3 + d : 2, '0')}`;
};
const uiPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--p')) || 1;

/** The timeline. Wheel zooms around the cursor, Shift + wheel pans; zoomed, an overview strip shows where. */
function Scrubber() {
  const exp = useStore((s) => s.exp);
  const si = useStore((s) => s.scene);
  const at = useStore((s) => s.playhead);
  const playing = useStore((s) => s.playing);
  const whole = useStore((s) => s.whole);
  const scene = exp.scenes[si];
  // played through, the timeline runs over every scene
  const starts = whole ? store.starts() : [0, scene.length];
  const off = whole ? starts[si] : 0;
  const len = whole ? starts[starts.length - 1] : scene.length;
  const t = off + at;
  const track = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(400);
  useEffect(() => {
    const ro = new ResizeObserver(() => setWidth(track.current!.getBoundingClientRect().width));
    ro.observe(track.current!);
    return () => ro.disconnect();
  }, []);
  // the visible window in seconds; null shows the whole scene
  const [win, setWin] = useState<[number, number] | null>(null);
  useEffect(() => setWin(null), [whole ? -1 : si, len]);
  const [v0, v1] = win ?? [0, len];
  const span = v1 - v0;

  const clampWin = (a: number, b: number): [number, number] | null => {
    let w = Math.max(MIN_SPAN, Math.min(len, b - a));
    if (w >= len - 1e-9) return null;
    a = Math.max(0, Math.min(len - w, a));
    return [a, a + w];
  };
  const zoomAt = (at: number, factor: number) => {
    if (factor < 1) did('tlzoom');
    const w = span * factor;
    const f = span > 0 ? (at - v0) / span : 0.5;
    setWin(clampWin(at - f * w, at - f * w + w));
  };
  // keep the playhead in view while it runs or is moved elsewhere
  useEffect(() => {
    if (!win) return;
    if (t > v1 || t < v0) setWin(clampWin(playing ? t - span * 0.1 : t - span / 2, (playing ? t - span * 0.1 : t - span / 2) + span));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);
  // fingers on the track: one seeks, two pinch the window
  // `before`: where the playhead stood when the first finger came down, given back if a second
  // finger follows, so a pinch never leaves the scene seeked to where it began
  const pinch = useRef<{
    at: Map<number, number>;
    start: { d: number; span: number; at: number } | null;
    before: { scene: number; playhead: number } | null;
  }>({ at: new Map(), start: null, before: null });
  // wheel needs a non-passive listener to keep the page from scrolling
  const state = useRef({ v0, v1, span, len, zoomAt, clampWin });
  state.current = { v0, v1, span, len, zoomAt, clampWin };
  useEffect(() => {
    const el = track.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { v0, span, zoomAt, clampWin } = state.current;
      const r = el.getBoundingClientRect();
      const at = v0 + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * span;
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (dx) {
        const d = (dx / r.width) * span;
        setWin(clampWin(v0 + d, v0 + d + span));
      } else zoomAt(at, e.deltaY < 0 ? 0.8 : 1.25);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // move the zoomed window by a share of its width, earlier (-) or later (+)
  const pan = (share: number) => {
    const { v0, span, clampWin } = state.current;
    setWin(clampWin(v0 + share * span, v0 + share * span + span));
  };

  const seekAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    store.set({ playing: false });
    if (store.get().whole) store.seekWhole(v0 + f * span);
    else store.seek(v0 + f * span);
    did('scrub');
  };
  const pct = (x: number) => `${((x - v0) / span) * 100}%`;
  const inView = (x: number) => x >= v0 - 1e-9 && x <= v1 + 1e-9;
  const times = [...new Set(whole ? exp.scenes.flatMap((sc, i) => sc.ops.map((o) => starts[i] + o.t)) : scene.ops.map((o) => o.t))].filter(
    inView,
  );
  // where one scene gives way to the next
  const bounds = whole ? starts.slice(1, -1).filter(inView) : [];
  // pick the finest step whose labels still fit side by side
  const p = uiPx();
  const perSec = width / Math.max(span, 1e-9);
  const [step, minor] = TICKS.find(([st]) => st * perSec >= (tickLabel(v1, st).length * 5 + 10) * p) ?? TICKS[TICKS.length - 1];
  const majors: number[] = [];
  for (let k = Math.ceil(v0 / step - 1e-9); k * step <= v1 + 1e-9 && majors.length < 60; k++) majors.push(k * step);
  const minors: number[] = [];
  if (minor * perSec >= 4 * p)
    for (let k = Math.ceil(v0 / minor - 1e-9); k * minor <= v1 + 1e-9 && minors.length < 300; k++) {
      const x = k * minor;
      if (Math.abs(x / step - Math.round(x / step)) > 1e-6) minors.push(x);
    }
  // a label too near either end would spill past the track
  const edge = 12 * p;
  const labelled = (x: number) => {
    const px = (x - v0) * perSec;
    return px >= edge && px <= width - edge;
  };

  return (
    <div className={'tline' + (win ? ' zoomed' : '')}>
      <IconButton
        className="tzoom"
        icon="zoomOut"
        tip={tr('Zoom timeline out')}
        disabled={!win}
        onClick={() => zoomAt(Math.min(Math.max(t, v0), v1), 2)}
      />
      {win && <PanButton dir={-1} tip={tr('Earlier part')} pan={pan} />}
      <div
        className="scrub"
        ref={track}
        onPointerDown={(e) => {
          try {
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            // a pointer already gone: the moves still come here
          }
          const p = pinch.current;
          p.at.set(e.pointerId, e.clientX);
          if (p.at.size === 2) {
            // a second finger: the first one's seek is undone, and the two hold the moment between
            // them: spreading zooms, moving together scrolls
            if (p.before) store.set(p.before);
            const [a, b] = [...p.at.values()];
            const r = track.current!.getBoundingClientRect();
            const f = ((a + b) / 2 - r.left) / r.width;
            p.start = { d: Math.max(8, Math.abs(a - b)), span, at: v0 + f * span };
            return;
          }
          if (p.at.size === 1) {
            const s = store.get();
            p.before = { scene: s.scene, playhead: s.playhead };
            seekAt(e.clientX);
          }
        }}
        onPointerMove={(e) => {
          const p = pinch.current;
          if (p.at.has(e.pointerId)) p.at.set(e.pointerId, e.clientX);
          if (p.start && p.at.size === 2) {
            const [a, b] = [...p.at.values()];
            const k = p.start.d / Math.max(8, Math.abs(a - b));
            if (k < 1) did('tlzoom');
            const w = p.start.span * k;
            const r = track.current!.getBoundingClientRect();
            const f = ((a + b) / 2 - r.left) / r.width;
            setWin(clampWin(p.start.at - f * w, p.start.at - f * w + w));
            return;
          }
          if (!p.start && e.buttons & 1) seekAt(e.clientX);
        }}
        onPointerUp={(e) => {
          const p = pinch.current;
          p.at.delete(e.pointerId);
          // stay out of seeking until every finger is up
          if (!p.at.size) {
            p.start = null;
            p.before = null;
          }
        }}
        onPointerCancel={(e) => {
          const p = pinch.current;
          p.at.delete(e.pointerId);
          if (!p.at.size) {
            p.start = null;
            p.before = null;
          }
        }}
      >
        <div className="rail" />
        <div className="fill" style={{ width: t <= v0 ? 0 : t >= v1 ? '100%' : pct(t) }} />
        {minors.map((x) => (
          <div key={'n' + x} className="tick minor" style={{ left: pct(x) }} />
        ))}
        {majors.map((x) => (
          <div key={'t' + x} className="tick" style={{ left: pct(x) }}>
            {labelled(x) && <span>{tickLabel(x, step)}</span>}
          </div>
        ))}
        {bounds.map((x) => (
          <div key={'b' + x} className="sbound" style={{ left: pct(x) }} />
        ))}
        {times.map((x) => (
          <div key={x} className="mark" style={{ left: pct(x) }} />
        ))}
        {inView(t) && <div className="knob" style={{ left: pct(t) }} />}
        {win && (
          <div
            className="ov"
            style={{ left: `${(v0 / len) * 100}%`, width: `${(span / len) * 100}%` }}
            onPointerDown={(e) => {
              // drag the strip to move the window
              e.stopPropagation();
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              const r = track.current!.getBoundingClientRect();
              const x0 = e.clientX;
              const a0 = v0;
              const el = e.target as HTMLElement;
              const move = (m: PointerEvent) => {
                const d = ((m.clientX - x0) / r.width) * len;
                setWin(clampWin(a0 + d, a0 + d + span));
              };
              const up = () => {
                el.removeEventListener('pointermove', move);
                el.removeEventListener('pointerup', up);
              };
              el.addEventListener('pointermove', move);
              el.addEventListener('pointerup', up);
            }}
          />
        )}
      </div>
      {win && <PanButton dir={1} tip={tr('Later part')} pan={pan} />}
      <IconButton
        className="tzoom"
        icon="zoomIn"
        tip={tr('Zoom timeline in')}
        disabled={span <= MIN_SPAN + 1e-9}
        onClick={() => zoomAt(Math.min(Math.max(t, v0), v1), 0.5)}
      />
    </div>
  );
}

/** Moves the zoomed timeline: a tap by half its width; held, it keeps going. */
function PanButton({ dir, tip, pan }: { dir: -1 | 1; tip: string; pan: (share: number) => void }) {
  const timer = useRef(0);
  const stop = () => {
    clearTimeout(timer.current);
    clearInterval(timer.current);
  };
  useEffect(() => stop, []);
  return (
    <button
      className="ibtn tpan"
      data-tip={tip}
      aria-label={tip}
      onPointerDown={(e) => {
        if (e.button) return;
        e.preventDefault();
        pan(dir * 0.5);
        stop();
        timer.current = window.setTimeout(() => {
          timer.current = window.setInterval(() => pan(dir * 0.08), 40);
        }, 350);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') pan(dir * 0.5);
      }}
    >
      <Icon name={dir < 0 ? 'prev' : 'next'} />
    </button>
  );
}

function usePlayback() {
  const playing = useStore((s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    // ms of simulation work per simulated second, so heavy benches slow down instead of freezing
    let cost = 0;
    const tick = (now: number) => {
      const s = store.get();
      const len = s.exp.scenes[s.scene].length;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let step = dt * s.speed;
      // until the cost is known, take small steps
      step = Math.min(step, cost > 0 ? 30 / cost : 2);
      const next = s.playhead + step;
      if (next >= len) {
        if (s.whole && s.scene < s.exp.scenes.length - 1) {
          // straight on into the next scene, which starts where this one ended
          store.set({ scene: s.scene + 1, playhead: Math.min(next - len, s.exp.scenes[s.scene + 1].length) });
          store.world();
          raf = requestAnimationFrame(tick);
          return;
        }
        store.seek(len);
        store.set({ playing: false });
        return;
      }
      // keep the raw time so slow speeds still move between snapped steps
      const t0 = performance.now();
      store.set({ playhead: next });
      store.world();
      const ms = performance.now() - t0;
      if (step >= 0.5) cost = cost ? cost * 0.7 + (ms / step) * 0.3 : ms / step;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
}

export function SceneBar() {
  usePlayback();
  const exp = useStore((s) => s.exp);
  const si = useStore((s) => s.scene);
  const viewing = useStore((s) => !!s.viewer);
  const t = useStore((s) => s.playhead);
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const whole = useStore((s) => s.whole);
  const narrow = useLayout() === 'narrow';
  const scene = exp.scenes[si];
  const starts = store.starts();
  const total = starts[starts.length - 1];
  const atEnd = () => {
    const s = store.get();
    return s.whole ? s.scene === s.exp.scenes.length - 1 && s.playhead >= scene.length : s.playhead >= scene.length;
  };
  return (
    <section className="scenes">
      <div className="srow">
        <SceneTabs>
          {whole ? (
            <span className="stab on fit">{tr('Whole experiment')}</span>
          ) : (
            exp.scenes.map((s, i) => <SceneTab key={s.id} i={i} name={s.name} on={i === si} />)
          )}
        </SceneTabs>
        {!viewing && !whole && <IconButton icon="plus" tip={tr('New scene')} onClick={() => store.addScene()} />}
        <div className="spacer" />
        {!viewing && !whole && exp.scenes.length > 1 && (
          <ConfirmButton always icon="trash" tip={tr('Delete scene')} label={tr('Delete scene')} onConfirm={() => store.deleteScene(si)} />
        )}
        {exp.scenes.length > 1 && (
          <button
            className={'chip' + (whole ? ' on' : '')}
            onClick={() => {
              const s = store.get();
              if (s.whole) store.set({ whole: false, playing: false });
              // straight into playing: the button says it plays
              else store.set({ whole: true, scene: 0, playhead: 0, playing: true, selection: [] });
            }}
          >
            {whole ? tr('Back to scenes') : tr('Play through')}
          </button>
        )}
      </div>
      <div className="srow play">
        <IconButton
          icon="start"
          tip={tr('To start')}
          onClick={() => store.set(whole ? { scene: 0, playhead: 0, playing: false } : { playhead: 0, playing: false })}
        />
        <IconButton
          icon={playing ? 'pause' : 'play'}
          tip={playing ? tr('Pause') : tr('Play')}
          onClick={() => {
            const s = store.get();
            if (!s.playing && atEnd()) store.set(s.whole ? { scene: 0, playhead: 0 } : { playhead: 0 });
            store.set({ playing: !s.playing });
          }}
        />
        {narrow ? (
          // one chip that steps through the speeds
          <button className="chip on" onClick={() => store.set({ speed: SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] })}>
            x{speed}
          </button>
        ) : (
          <div className="speeds">
            {SPEEDS.map((v) => (
              <button key={v} className={'chip' + (v === speed ? ' on' : '')} onClick={() => store.set({ speed: v })}>
                x{v}
              </button>
            ))}
          </div>
        )}
        <Scrubber />
        {/* as wide as the scene's last moment, so the timeline beside it keeps its length */}
        <span className="clock" style={{ width: `calc(var(--p) * ${cellsWidth(fmt(whole ? total : scene.length))})` }}>
          <Num text={fmt(whole ? starts[si] + t : t)} />
        </span>
        {/* the whole experiment runs for minutes: its length reads as a time, not a count of seconds */}
        {whole ? (
          <span className="val total">{tickLabel(total, 1)}</span>
        ) : (
          <>
            {viewing ? (
              <span className="val">{scene.length}</span>
            ) : (
              <NumField
                value={scene.length}
                onCommit={(v) => store.updateScene(si, { length: Math.max(1, Math.min(3600, Math.round(v))) })}
              />
            )}
            <span className="unit">s</span>
          </>
        )}
      </div>
    </section>
  );
}

const fmt = clock;
