import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { deleteSelection, duplicateSelection, rotateSelection } from '../model/actions';
import { store, useStore, ZOOM_MAX, ZOOM_MIN } from '../model/store';
import { exportExperiment, readExperimentFile } from './files';
import { library } from '../model/library';
import { IconButton } from './parts';
import { leaveToMenu } from '../model/thumb';

const exportJSON = () => exportExperiment(store.get().exp);

export function TopBar() {
  const title = useStore((s) => s.exp.title);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const hasSel = useStore((s) => s.selection.length > 0);
  const zoom = useStore((s) => s.zoom);
  const [draft, setDraft] = useState(title);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(title), [title]);

  const commitTitle = () => {
    const v = draft.trim() || t('Untitled');
    setDraft(v);
    store.setTitle(v);
  };

  return (
    <header className="top">
      <IconButton icon="home" tip={t('Main menu')} onClick={() => leaveToMenu()} />
      <input
        className="title"
        value={draft}
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitTitle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
        }}
      />
      <div className="group">
        <IconButton icon="open" tip={t('Open JSON')} onClick={() => file.current?.click()} />
        <IconButton icon="save" tip={t('Export JSON')} onClick={exportJSON} />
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
      </div>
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
      <div className="group">
        <IconButton icon="minus" tip={t('Zoom out  -')} disabled={zoom <= ZOOM_MIN} onClick={() => store.zoomTo(zoom - 1)} />
        <span className="readout">x{zoom}</span>
        <IconButton icon="plus" tip={t('Zoom in  +')} disabled={zoom >= ZOOM_MAX} onClick={() => store.zoomTo(zoom + 1)} />
      </div>
    </header>
  );
}
