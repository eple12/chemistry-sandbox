// The guide card over the bench: the scene's note and the things to try in it, ticked as they are done.
// It folds into a small tab so it never stands in the way.
import { useSyncExternalStore } from 'react';
import { iconUrl } from '../art/icons';
import { UI } from '../art/palette';
import { t } from '../i18n';
import { useStore } from '../model/store';
import { taskDone, useDids } from '../model/tour';
import { Icon, IconButton } from './parts';

let folded = false;
const listeners = new Set<() => void>();
const setFolded = (v: boolean) => {
  folded = v;
  listeners.forEach((l) => l());
};
const useFolded = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => folded,
  );

export function Tour() {
  const exp = useStore((s) => s.exp);
  const si = useStore((s) => s.scene);
  const viewing = useStore((s) => !!s.viewer);
  const isFolded = useFolded();
  useDids();
  const scene = exp.scenes[si];
  const tasks = scene?.tasks ?? [];
  if (!scene || (!scene.note && !tasks.length)) return null;
  const done = tasks.map((k) => !viewing && taskDone(exp, si, k));
  const count = tasks.length ? `${done.filter(Boolean).length}/${tasks.length}` : '';
  const all = tasks.length > 0 && done.every(Boolean);

  if (isFolded)
    return (
      <button className={'tour folded' + (all ? ' all' : '')} onClick={() => setFolded(false)}>
        <Icon name="book" />
        <span>{t('Try it')}</span>
        {count && <span className="tcount">{count}</span>}
      </button>
    );

  return (
    <div className="tour">
      <div className="thead">
        <Icon name="book" />
        <span className="tname">{scene.name}</span>
        {count && <span className={'tcount' + (all ? ' all' : '')}>{count}</span>}
        <IconButton icon="minus" tip={t('Fold')} onClick={() => setFolded(true)} />
      </div>
      <div className="tbody">
        {scene.note && <div className="tnote">{scene.note}</div>}
        {!viewing && tasks.length > 0 && (
          <>
            <div className="sub">{t('Try it')}</div>
            {tasks.map((k, i) => (
              <div key={i} className={'ttask' + (done[i] ? ' done' : '')}>
                <span className="tbox">{done[i] && <img src={iconUrl('check', UI.accent)} alt="" draggable={false} />}</span>
                <span>{k.text}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
