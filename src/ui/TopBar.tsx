import { did } from '../model/tour';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { deleteSelection, duplicateSelection, rotateSelection } from '../model/actions';
import { flushSave, store, useStore, ZOOM_MAX, ZOOM_MIN } from '../model/store';
import { exportExperiment, readExperimentFile } from './files';
import { library } from '../model/library';
import { Icon, IconButton } from './parts';
import { canShare, SharePop } from './Menu';
import { RankBadge, useRanks } from './Gallery';
import { useCloud } from '../cloud/cloud';
import { leaveToMenu } from '../model/thumb';
import { setSheet, useLayout, useSheet } from './layout';
import type { IconName } from '../art/icons';

const exportJSON = () => {
  did('export');
  exportExperiment(store.get().exp);
};

export function TopBar() {
  const title = useStore((s) => s.exp.title);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const hasSel = useStore((s) => s.selection.length > 0);
  const zoom = useStore((s) => s.zoom);
  const viewer = useStore((s) => s.viewer);
  const current = useStore((s) => s.current);
  const cloud = useCloud();
  const [sharing, setSharing] = useState(false);
  const [more, setMore] = useState(false);
  const layout = useLayout();
  const sheet = useSheet();
  const [draft, setDraft] = useState(title);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(title), [title]);

  const commitTitle = () => {
    const v = draft.trim() || t('Untitled');
    setDraft(v);
    store.setTitle(v);
  };

  if (viewer)
    return (
      <header className="top">
        <IconButton icon="home" tip={t('Main menu')} onClick={() => leaveToMenu()} />
        <span className="title static fit">{title}</span>
        <span className="viewing">
          <Icon name="eye" />
          {viewer.owner !== undefined ? (
            <>
              <span className="fit">{t('In the gallery, by {name}', { name: viewer.by })}</span>
              <OwnerBadge uid={viewer.owner} />
            </>
          ) : (
            <span className="fit">{viewer.by ? t('Shared by {name}, view only', { name: viewer.by }) : t('View only')}</span>
          )}
        </span>
        <button
          className="tbtn primary"
          onClick={() => {
            const exp = store.get().exp;
            try {
              const id = library.create(exp);
              history.replaceState(null, '', location.pathname + location.search);
              store.open(exp, id);
              store.say(t('Saved to My experiments'), true);
            } catch {
              store.say(t('Could not save: storage full'));
            }
          }}
        >
          {t('Save a copy')}
        </button>
        {layout !== 'narrow' && (
          <>
            <div className="group">
              <IconButton icon="save" tip={t('Export JSON')} onClick={exportJSON} />
            </div>
            <div className="spacer" />
            <div className="group">
              <IconButton icon="minus" tip={t('Zoom out  -')} disabled={zoom <= ZOOM_MIN} onClick={() => store.zoomTo(zoom - 1)} />
              <span className="readout">x{zoom}</span>
              <IconButton icon="plus" tip={t('Zoom in  +')} disabled={zoom >= ZOOM_MAX} onClick={() => store.zoomTo(zoom + 1)} />
            </div>
          </>
        )}
        {layout === 'mid' && <IconButton icon="panelRight" tip={t('Scene')} onClick={() => setSheet(sheet === 'inspector' ? null : 'inspector')} />}
      </header>
    );

  const narrow = layout === 'narrow';
  const mid = layout === 'mid';
  const toggle = (which: 'library' | 'inspector') => setSheet(sheet === which ? null : which);
  const shareNow = () => {
    if (!current || !canShare()) return;
    flushSave();
    setSharing(!sharing);
  };
  const zoomGroup = (
    <div className="group">
      <IconButton icon="minus" tip={t('Zoom out  -')} disabled={zoom <= ZOOM_MIN} onClick={() => store.zoomTo(zoom - 1)} />
      <span className="readout">x{zoom}</span>
      <IconButton icon="plus" tip={t('Zoom in  +')} disabled={zoom >= ZOOM_MAX} onClick={() => store.zoomTo(zoom + 1)} />
    </div>
  );
  const sharePop = sharing && current && <SharePop id={current} onClose={() => setSharing(false)} />;

  return (
    <header className="top">
      <IconButton icon="home" tip={t('Main menu')} onClick={() => leaveToMenu()} />
      {mid && <IconButton icon="panelLeft" tip={t('Apparatus')} onClick={() => toggle('library')} />}
      <span className="titlebox" data-v={draft}>
        <input
          className="title fit"
          value={draft}
          size={1}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
          }}
        />
      </span>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const exp = await readExperimentFile(f);
          if (!exp) return store.say(t('Not an experiment file'));
          try {
            store.open(exp, library.create(exp));
          } catch {
            store.say(t('Could not save: storage full'));
          }
        }}
      />
      {narrow ? (
        <>
          <div className="group">
            <IconButton icon="undo" tip={t('Undo  Ctrl Z')} disabled={!canUndo} onClick={() => store.undo()} />
            <IconButton icon="redo" tip={t('Redo  Ctrl Y')} disabled={!canRedo} onClick={() => store.redo()} />
          </div>
          <div className="group anchor">
            <IconButton icon="menu" tip={t('More')} onClick={() => setMore(!more)} />
            {more && (
              <TopMenu onClose={() => setMore(false)}>
                <MenuRow icon="open" label={t('Open JSON')} onClick={() => file.current?.click()} />
                <MenuRow icon="save" label={t('Export JSON')} onClick={exportJSON} />
                {cloud.on && <MenuRow icon="link" label={t('Share link')} disabled={!current} onClick={shareNow} />}
                <MenuRow icon="flask" label={t('Reactions')} onClick={() => store.set({ editor: true })} />
                <div className="mrow zoomrow">{zoomGroup}</div>
              </TopMenu>
            )}
            {sharePop}
          </div>
        </>
      ) : (
        <>
          <div className="group">
            <IconButton icon="open" tip={t('Open JSON')} onClick={() => file.current?.click()} />
            <IconButton icon="save" tip={t('Export JSON')} onClick={exportJSON} />
          </div>
          {cloud.on && (
            <div className="group anchor">
              <IconButton icon="link" tip={current ? t('Share link') : t('Change it first to save it, then share')} disabled={!current} onClick={shareNow} />
              {sharePop}
            </div>
          )}
          <div className="group">
            <IconButton icon="flask" tip={t('Reactions')} onClick={() => store.set({ editor: true })} />
          </div>
          <div className="group">
            <IconButton icon="undo" tip={t('Undo  Ctrl Z')} disabled={!canUndo} onClick={() => store.undo()} />
            <IconButton icon="redo" tip={t('Redo  Ctrl Y')} disabled={!canRedo} onClick={() => store.redo()} />
          </div>
          <div className="group">
            <IconButton icon="rotate" tip={t('Rotate  R')} disabled={!hasSel} onClick={() => rotateSelection(store.world(), 1)} />
            <IconButton icon="duplicate" tip={t('Duplicate  Ctrl D')} disabled={!hasSel} onClick={() => duplicateSelection(store.world())} />
            <IconButton icon="trash" tip={t('Remove  Del')} disabled={!hasSel} onClick={() => deleteSelection(store.world())} />
          </div>
          <div className="spacer" />
          {/* a tablet zooms with two fingers; the room goes to the panel button */}
          {!mid && zoomGroup}
          {mid && <IconButton icon="panelRight" tip={hasSel ? t('Properties') : t('Scene')} onClick={() => toggle('inspector')} />}
        </>
      )}
    </header>
  );
}

/** Phone: the top bar's other buttons, in a list. A press anywhere else puts it away. */
function TopMenu({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!box.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);
  return (
    <div ref={box} className="cpop topmenu" onClick={(e) => (e.target as HTMLElement).closest('.mrow:not(.zoomrow)') && onClose()}>
      {children}
    </div>
  );
}

function MenuRow({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button className="mrow" disabled={disabled} onClick={onClick}>
      <Icon name={icon} off={disabled} />
      <span>{label}</span>
    </button>
  );
}

function OwnerBadge({ uid }: { uid: string }) {
  return <RankBadge rank={useRanks()(uid)} />;
}
