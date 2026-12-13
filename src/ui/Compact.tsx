// Pieces for tablets and phones: the dock that opens the panels, the selection's own buttons,
// and the hint while a tapped item waits to be placed.
import { useEffect } from 'react';
import { t } from '../i18n';
import { deleteSelection, duplicateSelection, rotateSelection, setValue } from '../model/actions';
import { sealed } from '../sim/world';
import { store, useBusy, useStore, useWorld } from '../model/store';
import { coarse, setSheet, useLayout, useSheet, type Sheet } from './layout';
import { REAGENT } from '../chem/reagents';
import { KIND } from '../apparatus/registry';
import { Formula } from './Formula';
import { IconButton } from './parts';
import { frame } from '../board/render';

/** The view before a sheet moved it, and where it moved it to: put back when the sheet goes. */
let moved: { before: { x: number; y: number }; after: { x: number; y: number } } | null = null;

/** The sheet went down: the bench goes back where it was, unless it was moved since. */
function restoreView() {
  const m = moved;
  moved = null;
  if (!m) return;
  const c = store.get().cam;
  if (c.x === m.after.x && c.y === m.after.y) store.set({ cam: m.before });
}

/** A sheet came up over the board: bring what is selected into the part still showing. */
function revealSelection() {
  const s = store.get();
  const boxes = s.selection.map((id) => frame.boxes.get(id)).filter((b) => !!b);
  const board = document.querySelector('.board')?.getBoundingClientRect();
  const sheet = document.querySelector('.panel.open')?.getBoundingClientRect();
  if (!boxes.length || !board || !sheet) return;
  // canvas pixels per CSS pixel, as the board measures its pointers
  const cv = document.querySelector('.board canvas') as HTMLCanvasElement | null;
  const cw = cv?.getBoundingClientRect().width;
  const dpr = cv && cw ? cv.width / cw : window.devicePixelRatio || 1;
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const y0 = Math.min(...boxes.map((b) => b.y0));
  const y1 = Math.max(...boxes.map((b) => b.y1));
  const shownH = Math.max(0, sheet.top - board.top) * dpr;
  const z = s.zoom;
  // already in view above the sheet
  if (y0 >= s.cam.y && y1 <= s.cam.y + shownH / z && x0 >= s.cam.x && x1 <= s.cam.x + s.view.w / z) return;
  const after = { x: Math.round((x0 + x1) / 2 - s.view.w / z / 2), y: Math.round((y0 + y1) / 2 - shownH / z / 2) };
  moved = { before: moved?.before ?? s.cam, after };
  store.set({ cam: after });
}

/** Phone: the bottom row that opens apparatus, chemicals or the inspector over the board. */
export function Dock() {
  const sheet = useSheet();
  const tab = useStore((s) => s.libraryTab);
  const hasSel = useStore((s) => s.selection.length > 0);
  const viewing = useStore((s) => !!s.viewer);
  const open = (s: Sheet, libTab?: 'Apparatus' | 'Chemicals') => {
    const on = sheet === s && (!libTab || tab === libTab);
    if (libTab) store.set({ libraryTab: libTab });
    setSheet(on ? null : s);
    if (!on && s === 'inspector') requestAnimationFrame(revealSelection);
  };
  const libOn = (name: 'Apparatus' | 'Chemicals') => sheet === 'library' && tab === name;
  // however the inspector closes (its close button, the dock, a tap on the bench)
  useEffect(() => {
    if (sheet !== 'inspector') restoreView();
  }, [sheet]);
  return (
    <nav className="dock">
      {!viewing && (
        <>
          <button className={'dtab' + (libOn('Apparatus') ? ' on' : '')} onClick={() => open('library', 'Apparatus')}>
            {t('Apparatus')}
          </button>
          <button className={'dtab' + (libOn('Chemicals') ? ' on' : '')} onClick={() => open('library', 'Chemicals')}>
            {t('Chemicals')}
          </button>
        </>
      )}
      <button className={'dtab' + (sheet === 'inspector' ? ' on' : '')} onClick={() => open('inspector')}>
        {hasSel ? t('Properties') : t('Scene')}
      </button>
    </nav>
  );
}

/** Phone: what the top bar's rotate, duplicate and remove do, next to what is selected. */
export function SelBar() {
  const layout = useLayout();
  const n = useStore((s) => s.selection.length);
  const viewing = useStore((s) => !!s.viewer);
  const busy = useStore((s) => !!s.spawn || !!s.drag);
  const w = useWorld();
  const sel = useStore((s) => s.selection);
  // one vessel that takes a stopper: closed or opened from here
  const one = sel.length === 1 ? w.objs[sel[0]] : undefined;
  const stoppable = !!one && !!KIND[one.kind].stoppable;
  const closed = !!one && sealed(one);
  if (layout !== 'narrow' || !n || viewing || busy) return null;
  return (
    <div className="selbar">
      <IconButton icon="rotate" tip={t('Rotate  R')} onClick={() => rotateSelection(store.world(), 1)} />
      <IconButton icon="duplicate" tip={t('Duplicate  Ctrl D')} onClick={() => duplicateSelection(store.world())} />
      {stoppable && (
        <IconButton
          className={closed ? 'on' : undefined}
          icon="stopper"
          tip={t(closed ? 'Unstopper' : 'Put in stopper')}
          onClick={() => setValue(one!.id, 'stopper', closed ? 0 : 1)}
        />
      )}
      <IconButton icon="trash" tip={t('Remove  Del')} onClick={() => deleteSelection(store.world())} />
      <IconButton icon="close" tip={t('Close')} onClick={() => store.set({ selection: [] })} />
    </div>
  );
}

/** A tapped item from the shelf: what is held, where it goes, and a way out. */
export function PlaceHint() {
  const spawn = useStore((s) => (s.spawn?.armed ? s.spawn : null));
  if (!spawn) return null;
  const finger = coarse();
  const item = spawn.item;
  const reagent = item.type === 'reagent' ? REAGENT[item.id] : null;
  return (
    <div className="placehint">
      <span className="held">{item.type === 'apparatus' ? t(KIND[item.kind].name) : reagent?.group === 'Mine' ? reagent.name : reagent && <Formula text={t(reagent.label)} />}</span>
      <span>{reagent ? (finger ? t('Tap a vessel to add it') : t('Click a vessel to add it')) : finger ? t('Tap the bench to place it') : t('Click the bench to place it')}</span>
      <IconButton icon="close" tip={t('Cancel')} onClick={() => store.set({ spawn: null })} />
    </div>
  );
}

/** Tablet and phone, where the shelf is put away: an empty bench says where to start, with the way there.
 *  A guided scene has its card for that. */
export function EmptyBench() {
  const layout = useLayout();
  const sheet = useSheet();
  const empty = useStore((s) => {
    const sc = s.exp.scenes[s.scene];
    return !s.viewer && !s.whole && !s.spawn && !sc.ops.length && !sc.note && !sc.tasks?.length;
  });
  const objs = useWorld().objs;
  if (layout === 'wide' || sheet || !empty || Object.keys(objs).length) return null;
  return (
    <div className="emptybench">
      <button
        className="tbtn primary"
        onClick={() => {
          store.set({ libraryTab: 'Apparatus' });
          setSheet('library');
        }}
      >
        {t('Pick apparatus')}
      </button>
    </div>
  );
}

/** Tablet and phone: puts a panel away. */
export function SheetClose() {
  const layout = useLayout();
  if (layout === 'wide') return null;
  return <IconButton icon="close" tip={t('Close')} onClick={() => setSheet(null)} />;
}

/** A long replay: the bench greys over, with how far along it is. */
export function Computing() {
  const busy = useBusy();
  if (!busy?.shown) return null;
  return (
    <div className="computing">
      <div className="cbox">
        <span>{t('Working it out')}</span>
        <div className="cbar">
          <div style={{ width: `${Math.round(busy.done * 100)}%` }} />
          <i />
        </div>
      </div>
    </div>
  );
}
