import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { logoUrl } from '../art/logo';
import { library, type Entry } from '../model/library';
import { store, useStore } from '../model/store';
import { benchPicture, placedIn } from '../model/thumb';
import { tutorialExperiment } from '../model/tutorial';
import { newExperiment, timeline } from '../sim/timeline';
import { exportExperiment, readExperimentFile } from './files';
import { Icon, IconButton } from './parts';
import { APP_NAME } from './Splash';
import { getLang, setLang, t as tr, type Lang } from '../i18n';

/** 'all', or a folder id. */
type Place = string;

const useLibrary = () => useSyncExternalStore(library.subscribe, library.get);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function when(t: number) {
  const d = new Date(t);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const ko = getLang() === 'ko';
  const day = ko ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (d.getFullYear() === now.getFullYear()) return day;
  return ko ? `${d.getFullYear()}년 ${day}` : `${day} ${d.getFullYear()}`;
}

const scenes = (n: number) => tr(n === 1 ? '{n} scene' : '{n} scenes', { n });

/** A blank experiment, named in the interface language. */
const blank = () => {
  const e = newExperiment();
  return { ...e, title: tr('Untitled'), scenes: e.scenes.map((s) => ({ ...s, name: tr('Scene {n}', { n: 1 }) })) };
};

function openEntry(id: string) {
  const exp = library.read(id);
  if (exp) store.open(exp, id);
  else store.say(tr('This experiment could not be read'));
}

function create(folder: string | null) {
  const exp = blank();
  try {
    store.open(exp, library.create(exp, folder));
  } catch {
    store.say(tr('Could not save: storage full'));
  }
}

/** A name that edits in place. */
function NameEdit({ value, onDone }: { value: string; onDone: (v: string | null) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <input
      className="nameedit"
      autoFocus
      value={draft}
      spellCheck={false}
      onFocus={(e) => e.target.select()}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onDone(draft.trim() && draft.trim() !== value ? draft.trim() : null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value);
          onDone(null);
        }
      }}
    />
  );
}

let tutorialPic: string | null = null;
const tried = new Set<string>();

function TutorialCard() {
  const [pic, setPic] = useState(tutorialPic);
  useEffect(() => {
    if (pic) return;
    // drawn once, after the menu is up
    const t = setTimeout(() => {
      const exp = tutorialExperiment();
      tutorialPic = benchPicture(timeline.at(exp, 1, exp.scenes[1].length), store.get(), placedIn(exp, 1));
      setPic(tutorialPic);
    }, 50);
    return () => clearTimeout(t);
  }, [pic]);
  const exp = tutorialExperiment();
  return (
    <div className="card example" onClick={() => store.open(tutorialExperiment(), null)}>
      <div className="cpic">{pic && <img src={pic} alt="" draggable={false} />}</div>
      <div className="cmeta">
        <span className="ctitle">
          <Icon name="book" /> {tr(exp.title)}
        </span>
        <span className="dim">{scenes(exp.scenes.length)}</span>
      </div>
    </div>
  );
}

function Card({ e, folders }: { e: Entry; folders: { id: string; name: string }[] }) {
  const [renaming, setRenaming] = useState(false);
  const [moving, setMoving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pic = library.thumb(e.id);
  // a click elsewhere closes the folder list and the delete question
  useEffect(() => {
    if (!moving && !deleting) return;
    const away = (ev: PointerEvent) => {
      if (!ref.current?.contains(ev.target as Node)) {
        setMoving(false);
        setDeleting(false);
      }
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [moving, deleting]);
  return (
    <div
      ref={ref}
      className={'card' + (moving || deleting ? ' held' : '')}
      draggable={!renaming}
      onDragStart={(ev) => {
        ev.dataTransfer.setData('text/x-experiment', e.id);
        ev.dataTransfer.effectAllowed = 'move';
      }}
      onClick={() => !renaming && openEntry(e.id)}
    >
      <div className="cpic">{pic && <img src={pic} alt="" draggable={false} />}</div>
      <div className="cmeta">
        {renaming ? (
          <NameEdit
            value={e.title}
            onDone={(v) => {
              setRenaming(false);
              if (v) library.rename(e.id, v);
            }}
          />
        ) : (
          <span className="ctitle" onDoubleClick={(ev) => (ev.stopPropagation(), setRenaming(true))}>
            {e.title}
          </span>
        )}
        <span className="dim">
          {scenes(e.scenes)}
          <span className="sep" />
          {when(e.updated)}
        </span>
      </div>
      <div className="cacts" onClick={(ev) => ev.stopPropagation()}>
        <IconButton icon="pencil" tip={tr('Rename')} onClick={() => setRenaming(true)} />
        <IconButton icon="folder" tip={tr('Move to folder')} onClick={() => setMoving(!moving)} />
        <IconButton icon="duplicate" tip={tr('Duplicate')} onClick={() => library.duplicate(e.id)} />
        <IconButton
          icon="save"
          tip={tr('Export JSON')}
          onClick={() => {
            const exp = library.read(e.id);
            if (exp) exportExperiment(exp);
          }}
        />
        <IconButton icon="trash" tip={tr('Delete')} onClick={() => setDeleting(true)} />
      </div>
      {moving && (
        <div className="cpop" onClick={(ev) => ev.stopPropagation()}>
          {[{ id: '', name: tr('No folder') }, ...folders].map((f) => (
            <button
              key={f.id}
              className={'fitem' + ((e.folder ?? '') === f.id ? ' on' : '')}
              onClick={() => {
                library.move(e.id, f.id || null);
                setMoving(false);
              }}
            >
              <Icon name="folder" /> {f.name}
            </button>
          ))}
        </div>
      )}
      {deleting && (
        <div className="cpop ask" onClick={(ev) => ev.stopPropagation()}>
          <span>{tr('Delete for good?')}</span>
          <div className="row2">
            <button className="tbtn" onClick={() => setDeleting(false)}>
              {tr('Keep')}
            </button>
            <button className="tbtn danger" onClick={() => library.remove(e.id)}>
              {tr('Delete')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function FolderItem(props: { id: Place; name: string; count: number; on: boolean; onPick: () => void; icon: 'folder' | 'home' }) {
  const [over, setOver] = useState(false);
  const target = props.id !== 'all';
  return (
    <button
      className={'fitem' + (props.on ? ' on' : '') + (over ? ' over' : '')}
      onClick={props.onPick}
      onDragOver={(ev) => {
        if (!ev.dataTransfer.types.includes('text/x-experiment')) return;
        ev.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(ev) => {
        setOver(false);
        const id = ev.dataTransfer.getData('text/x-experiment');
        if (id) library.move(id, target ? props.id : null);
      }}
    >
      <Icon name={props.icon} />
      <span className="fname">{props.name}</span>
      <span className="dim">{props.count}</span>
    </button>
  );
}

export function Menu() {
  const { folders, items } = useLibrary();
  const notice = useStore((s) => s.notice);
  const ok = useStore((s) => s.noticeOk);
  // experiments saved before pictures existed get one, a single one at a time
  const [, redraw] = useState(0);
  useEffect(() => {
    const missing = items.find((e) => !library.thumb(e.id) && !tried.has(e.id));
    if (!missing) return;
    const t = setTimeout(() => {
      tried.add(missing.id);
      const exp = library.read(missing.id);
      if (exp) {
        const last = exp.scenes.length - 1;
        library.setThumb(missing.id, benchPicture(timeline.at(exp, last, exp.scenes[last].length), store.get(), placedIn(exp, last)));
      }
      redraw((n) => n + 1);
    }, 120);
    return () => clearTimeout(t);
  });
  const [place, setPlace] = useState<Place>('all');
  const [renaming, setRenaming] = useState(false);
  const [dropping, setDropping] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const folder = folders.find((f) => f.id === place) ?? null;
  // a folder removed elsewhere falls back to everything
  useEffect(() => {
    if (place !== 'all' && !folder) setPlace('all');
  }, [place, folder]);
  const shown = items.filter((e) => place === 'all' || e.folder === place).sort((a, b) => b.updated - a.updated);
  const here = folder ? folder.id : null;

  return (
    <div className="home">
      <aside className="mside">
        <div className="brand">
          <img className="logo" src={logoUrl()} alt="" draggable={false} />
          <span>{APP_NAME}</span>
        </div>
        <button className="mbtn primary" onClick={() => create(here)}>
          <Icon name="page" />
          {tr('New experiment')}
        </button>
        <button className="mbtn" onClick={() => file.current?.click()}>
          <Icon name="open" />
          {tr('Open file')}
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (ev) => {
            const f = ev.target.files?.[0];
            ev.target.value = '';
            if (!f) return;
            const exp = await readExperimentFile(f);
            if (!exp) return store.say(tr('Not an experiment file'));
            try {
              store.open(exp, library.create(exp, here));
            } catch {
              store.say(tr('Could not save: storage full'));
            }
          }}
        />
        <div className="sub">{tr('Folders')}</div>
        <div className="folders">
          <FolderItem id="all" name={tr('My experiments')} icon="home" count={items.length} on={place === 'all'} onPick={() => setPlace('all')} />
          {folders.map((f) => (
            <FolderItem
              key={f.id}
              id={f.id}
              name={f.name}
              icon="folder"
              count={items.filter((e) => e.folder === f.id).length}
              on={place === f.id}
              onPick={() => setPlace(f.id)}
            />
          ))}
          <button
            className="fitem add"
            onClick={() => {
              setPlace(library.addFolder(tr('Folder {n}', { n: folders.length + 1 })));
              setRenaming(true);
            }}
          >
            <Icon name="folderAdd" />
            <span className="fname">{tr('New folder')}</span>
          </button>
        </div>
        <div className="spacer" />
        <div className="langs">
          {(
            [
              ['en', 'English'],
              ['ko', '한국어'],
            ] as [Lang, string][]
          ).map(([l, name]) => (
            <button key={l} className={'chip' + (getLang() === l ? ' on' : '')} onClick={() => setLang(l)}>
              {name}
            </button>
          ))}
        </div>
      </aside>

      <main className="mmain">
        {place === 'all' && (
          <section>
            <div className="mhead">
              <span className="htitle">{tr('Examples')}</span>
            </div>
            <div className="grid">
              <TutorialCard />
            </div>
          </section>
        )}
        <section>
          <div className="mhead">
            {folder && renaming ? (
              <NameEdit
                value={folder.name}
                onDone={(v) => {
                  setRenaming(false);
                  if (v) library.renameFolder(folder.id, v);
                }}
              />
            ) : (
              <span className="htitle" onDoubleClick={() => folder && setRenaming(true)}>
                {folder ? folder.name : tr('My experiments')}
              </span>
            )}
            {folder && !renaming && (
              <>
                <IconButton icon="pencil" tip={tr('Rename folder')} onClick={() => setRenaming(true)} />
                {dropping ? (
                  <span className="ask inline">
                    <span>{tr('Remove folder? Its experiments stay')}</span>
                    <button className="tbtn" onClick={() => setDropping(false)}>
                      {tr('Keep')}
                    </button>
                    <button
                      className="tbtn danger"
                      onClick={() => {
                        setDropping(false);
                        library.removeFolder(folder.id);
                        setPlace('all');
                      }}
                    >
                      {tr('Remove it')}
                    </button>
                  </span>
                ) : (
                  <IconButton icon="trash" tip={tr('Remove folder')} onClick={() => setDropping(true)} />
                )}
              </>
            )}
          </div>
          <div className="grid">
            {shown.map((e) => (
              <Card key={e.id} e={e} folders={folders} />
            ))}
            <button className="card new" onClick={() => create(here)}>
              <Icon name="plus" />
              <span>{tr('New experiment')}</span>
            </button>
          </div>
        </section>
      </main>
      <footer className="status">{notice && <span className={'cell ' + (ok ? 'accent' : 'warn')}>{notice}</span>}</footer>
    </div>
  );
}
