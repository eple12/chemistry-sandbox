// Pieces for tablets and phones: the dock that opens the panels, the selection's own buttons,
// and the hint while a tapped item waits to be placed.
import { t } from '../i18n';
import { deleteSelection, duplicateSelection, rotateSelection } from '../model/actions';
import { store, useBusy, useStore } from '../model/store';
import { setSheet, useLayout, useSheet, type Sheet } from './layout';
import { IconButton } from './parts';
import { frame } from '../board/render';

/** A sheet came up over the board: bring what is selected into the part still showing. */
function revealSelection() {
  const s = store.get();
  const boxes = s.selection.map((id) => frame.boxes.get(id)).filter((b) => !!b);
  const board = document.querySelector('.board')?.getBoundingClientRect();
  const sheet = document.querySelector('.panel.open')?.getBoundingClientRect();
  if (!boxes.length || !board || !sheet) return;
  const dpr = window.devicePixelRatio || 1;
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const y0 = Math.min(...boxes.map((b) => b.y0));
  const y1 = Math.max(...boxes.map((b) => b.y1));
  const shownH = Math.max(0, sheet.top - board.top) * dpr;
  const z = s.zoom;
  // already in view above the sheet
  if (y0 >= s.cam.y && y1 <= s.cam.y + shownH / z && x0 >= s.cam.x && x1 <= s.cam.x + s.view.w / z) return;
  store.set({ cam: { x: Math.round((x0 + x1) / 2 - s.view.w / z / 2), y: Math.round((y0 + y1) / 2 - shownH / z / 2) } });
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
  if (layout !== 'narrow' || !n || viewing || busy) return null;
  return (
    <div className="selbar">
      <IconButton icon="rotate" tip={t('Rotate  R')} onClick={() => rotateSelection(store.world(), 1)} />
      <IconButton icon="duplicate" tip={t('Duplicate  Ctrl D')} onClick={() => duplicateSelection(store.world())} />
      <IconButton icon="trash" tip={t('Remove  Del')} onClick={() => deleteSelection(store.world())} />
      <IconButton icon="close" tip={t('Close')} onClick={() => store.set({ selection: [] })} />
    </div>
  );
}

/** A tapped item from the shelf: where to put it, and a way out. */
export function PlaceHint() {
  const armed = useStore((s) => !!s.spawn?.armed);
  if (!armed) return null;
  return (
    <div className="placehint">
      <span>{t('Tap the bench to place it')}</span>
      <IconButton icon="close" tip={t('Cancel')} onClick={() => store.set({ spawn: null })} />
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
