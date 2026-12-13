// The guide card over the bench: the scene's note and the things to try in it, ticked as they are done.
// It folds into a small tab so it never stands in the way.
import { useSyncExternalStore } from 'react';
import { iconUrl } from '../art/icons';
import { UI } from '../art/palette';
import { t } from '../i18n';
import { store, useStore } from '../model/store';
import type { Task } from '../sim/timeline';
import { taskDone, useDids } from '../model/tour';
import { Icon, IconButton } from './parts';
import { useLayout, useSheet } from './layout';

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

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export function Tour() {
  const exp = useStore((s) => s.exp);
  const si = useStore((s) => s.scene);
  const viewing = useStore((s) => !!s.viewer);
  const isFolded = useFolded();
  // on a tablet the apparatus sheet comes out on the left, where the card sits: the card moves right,
  // so what to do stays readable while picking
  const layout = useLayout();
  const sheet = useSheet();
  const aside = layout === 'mid' && sheet === 'library';
  // on a phone a sheet comes up from below over the bench: the card keeps to the one step to do now
  const brief = layout === 'narrow' && !!sheet;
  useDids();
  const scene = exp.scenes[si];
  const tasks = scene?.tasks ?? [];
  if (!scene || (!scene.note && !tasks.length)) return null;
  const done = tasks.map((k) => !viewing && taskDone(exp, si, k));
  const steps = tasks.map((k, i) => [k, i] as const).filter(([k]) => k.at !== undefined);
  const tries = tasks.map((k, i) => [k, i] as const).filter(([k]) => k.at === undefined);
  // the first step not done yet stands out
  const next = steps.find(([, i]) => !done[i])?.[1];
  const row = ([k, i]: readonly [Task, number]) => (
    <div key={i} className={'ttask' + (done[i] ? ' done' : '') + (i === next ? ' next' : '')}>
      <span className="tbox">{done[i] && <img src={iconUrl('check', UI.accent)} alt="" draggable={false} />}</span>
      {k.at !== undefined && (
        <button className="ttime" onClick={() => store.seek(k.at!)}>
          {clock(k.at)}
        </button>
      )}
      <span>{k.text}</span>
    </div>
  );
  const count = tasks.length ? `${done.filter(Boolean).length}/${tasks.length}` : '';
  const all = tasks.length > 0 && done.every(Boolean);

  if (isFolded)
    return (
      <button className={'tour folded' + (all ? ' all' : '') + (aside ? ' aside' : '')} onClick={() => setFolded(false)}>
        <Icon name="book" />
        <span>{t('Try it')}</span>
        {count && <span className="tcount">{count}</span>}
      </button>
    );

  return (
    <div className={'tour' + (aside ? ' aside' : '')}>
      <div className="thead">
        <Icon name="book" />
        <span className="tname">{scene.name}</span>
        {count && <span className={'tcount' + (all ? ' all' : '')}>{count}</span>}
        <IconButton icon="minus" tip={t('Fold')} onClick={() => setFolded(true)} />
      </div>
      {brief ? (
        next !== undefined && <div className="tbody">{row([tasks[next], next])}</div>
      ) : (
        <div className="tbody">
          {scene.note && <div className="tnote">{scene.note}</div>}
          {!viewing && steps.length > 0 && (
            <>
              <div className="sub">{t('Build it')}</div>
              {steps.map(row)}
            </>
          )}
          {!viewing && tries.length > 0 && (
            <>
              <div className="sub">{t('Try it')}</div>
              {tries.map(row)}
            </>
          )}
        </div>
      )}
    </div>
  );
}
