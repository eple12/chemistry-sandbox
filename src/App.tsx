import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Computing, Dock, EmptyBench, PlaceHint, SelBar } from './ui/Compact';
import { coarse, useLayout } from './ui/layout';
import { FullText } from './ui/FullText';
import { HandlePicker } from './ui/Handle';
import { FullscreenButton } from './ui/parts';
import { getLang, subscribeLang, t } from './i18n';
import { Board, keys } from './board/Board';
import { Tour } from './ui/Tour';
import { CM_PER_TILE } from './board/iso';
import { deleteSelection, duplicateSelection, moveSelection, rotateSelection } from './model/actions';
import { store, useStore, useWorld, isBusy, useBusy } from './model/store';
import { Inspector } from './ui/Inspector';
import { Library } from './ui/Library';
import { Popover } from './ui/Popover';
import { Reactions } from './ui/Reactions';
import { Substances } from './ui/Substances';
import { SceneBar } from './ui/SceneBar';
import { TopBar } from './ui/TopBar';
import { Menu } from './ui/Menu';
import { Splash } from './ui/Splash';
import { Encounter } from './ui/Encounter';
import { linkedShare, openShare } from './cloud/cloud';
import { linkedPost, openPost } from './cloud/gallery';
import { firebaseConfig } from './cloud/config';

/** A share link in the address opens that experiment to watch. */
function useShareLink() {
  useEffect(() => {
    const go = async () => {
      const g = linkedPost();
      if (g) {
        if (!firebaseConfig) return;
        const got = await openPost(g);
        if (got) store.open(got.exp, null, { by: got.by, owner: got.owner });
        else {
          history.replaceState(null, '', location.pathname + location.search);
          store.say(t('This gallery post is not there any more'));
        }
        return;
      }
      const id = linkedShare();
      if (!id) return;
      if (!firebaseConfig) return store.say(t('Share links do not work on this copy of the app'));
      const got = await openShare(id);
      if (got) store.open(got.exp, null, { by: got.by });
      else {
        history.replaceState(null, '', location.pathname + location.search);
        store.say(t('This link does not work any more'));
      }
    };
    void go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
}

function StatusBar() {
  const cursor = useStore((s) => s.cursor);
  const sel = useStore((s) => s.selection.length);
  const linking = useStore((s) => s.linkFrom !== null);
  const notice = useStore((s) => s.notice);
  const ok = useStore((s) => s.noticeOk);
  const w = useWorld();
  const count = Object.keys(w.objs).length;
  const failed = w.failed.length;
  return (
    <footer className="status">
      {/* where the pointer is: a finger has no pointer resting anywhere, so a phone has no use for it */}
      {!coarse() && <span className="cell">{cursor ? `X ${cursor.x * CM_PER_TILE}  Y ${cursor.y * CM_PER_TILE} cm` : ''}</span>}
      {linking && <span className="cell accent">{t('Click the vessel the tube goes to')}</span>}
      {notice && <span className={'cell ' + (ok ? 'accent' : 'warn')}>{notice}</span>}
      <div className="spacer" />
      {failed > 0 && <span className="cell warn">{t(failed > 1 ? '{n} steps skipped' : '{n} step skipped', { n: failed })}</span>}
      <span className="cell">{sel ? t('{n} of {m} selected', { n: sel, m: count }) : t(count === 1 ? '{n} object' : '{n} objects', { n: count })}</span>
      <FullscreenButton />
    </footer>
  );
}

const NUDGE: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowRight: [1, 0],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
};

function useKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || store.get().editor || store.get().subsEditor || store.get().screen !== 'editor') return;
      // the bench is still being worked out: what a key would act on is not there yet
      if (isBusy()) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key;
      const w = store.world();
      if (k === ' ') {
        keys.space = true;
        e.preventDefault();
        return;
      }
      if (mod && k.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      } else if (mod && k.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
      } else if (mod && k.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelection(w);
      } else if (mod && k.toLowerCase() === 'a') {
        e.preventDefault();
        store.set({ selection: Object.keys(w.objs).map(Number) });
      } else if (k === 'Delete' || k === 'Backspace') {
        deleteSelection(w);
      } else if (k.toLowerCase() === 'r' && !mod) {
        rotateSelection(w, e.shiftKey ? -1 : 1);
      } else if (k === 'Escape') {
        document.body.classList.remove('dragging');
        store.set({ selection: [], spawn: null, drag: null, marquee: null, popover: null, linkFrom: null });
      } else if (k === 'Enter' && !mod) {
        store.set({ playing: !store.get().playing });
      } else if (NUDGE[k]) {
        e.preventDefault();
        const step = e.altKey ? 0.25 : 0.5;
        moveSelection(w, NUDGE[k][0] * step, NUDGE[k][1] * step);
      } else if (k === '+' || k === '=') {
        store.zoomTo(store.get().zoom + 1);
      } else if (k === '-' || k === '_') {
        store.zoomTo(store.get().zoom - 1);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') keys.space = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);
}

function Editor() {
  useKeys();
  const viewing = useStore((s) => !!s.viewer);
  const layout = useLayout();
  const busy = !!useBusy()?.shown;
  return (
    <div className={'app' + (viewing ? ' watching' : '') + (busy ? ' busy' : '')}>
      <TopBar />
      {!viewing && <Library />}
      <Board>
        <Tour />
        <EmptyBench />
        <PlaceHint />
        <SelBar />
        <Computing />
      </Board>
      <Inspector />
      <SceneBar />
      {layout === 'narrow' && <Dock />}
      <StatusBar />
      <Popover />
      <Reactions />
      <Substances />
    </div>
  );
}

export function App() {
  const screen = useStore((s) => s.screen);
  // a new language redraws everything
  const lang = useSyncExternalStore(subscribeLang, getLang);
  const [splash, setSplash] = useState(true);
  const done = useCallback(() => setSplash(false), []);
  useShareLink();
  return (
    <>
      {screen === 'menu' ? <Menu key={lang} /> : <Editor key={lang} />}
      {splash && <Splash onDone={done} />}
      {!splash && <Encounter />}
      <FullText />
      <HandlePicker />
    </>
  );
}
