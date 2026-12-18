import { forgetDids } from '../model/tour';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { logoUrl } from '../art/logo';
import { library, type Entry } from '../model/library';
import { exampleCopy, store, useStore } from '../model/store';
import { benchPicture, placedIn } from '../model/thumb';
import { tutorialExperiment } from '../model/tutorial';
import { newExperiment, timeline } from '../sim/timeline';
import { exportExperiment, readExperimentFile, readExperimentText } from './files';
import { Icon, IconButton, FullscreenButton } from './parts';
import { coarse } from './layout';
import type { IconName } from '../art/icons';
import { APP_NAME } from './Splash';
import { ChewButton } from './Encounter';
import { scenes, when } from './when';
import { GalleryView, MembersView, PostPop, RankBadge } from './Gallery';
import { FeedbackView, InboxView, UnreadMark } from './Feedback';
import { isCreator, refreshUnread } from '../cloud/feedback';
import { canManage, canPost } from '../cloud/gallery';
import { at, openHandlePicker } from './Handle';
import { getLang, setLang, t as tr, type Lang } from '../i18n';
import { cloudState, share, signIn, signOut, syncNow, unshare, useCloud } from '../cloud/cloud';

/** 'all', a folder id, or 'gallery' / 'members' / 'feedback' / 'inbox'. */
type Place = string;
const GALLERY = 'gallery';
const MEMBERS = 'members';
const FEEDBACK = 'feedback';
const INBOX = 'inbox';
/** Back from an experiment, the menu shows where it was. */
let lastPlace: Place = 'all';

const useLibrary = () => useSyncExternalStore(library.subscribe, library.get);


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

/** A blank bench; it joins the list with its first change, so an untouched one leaves nothing behind. */
function create(folder: string | null) {
  store.openUnsaved(blank(), folder);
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

/** The tutorial scene its card shows: the beaker on the hot plate. */
const TUTORIAL_PIC = 2;

function TutorialCard() {
  const [pic, setPic] = useState(tutorialPic);
  useEffect(() => {
    if (pic) return;
    // drawn once, after the menu is up
    const t = setTimeout(() => {
      // the scene as the steps build it
      const exp = tutorialExperiment(true);
      const i = TUTORIAL_PIC;
      tutorialPic = benchPicture(timeline.at(exp, i, exp.scenes[i].length), store.get(), placedIn(exp, i), true);
      setPic(tutorialPic);
    }, 50);
    return () => clearTimeout(t);
  }, [pic]);
  const exp = tutorialExperiment();
  // worked on before: the card carries on from there, with a way to start over
  const copy = exampleCopy(TUTORIAL);
  const fresh = () => {
    forgetDids();
    store.openUnsaved(tutorialExperiment(), null, TUTORIAL);
  };
  return (
    <div className="card example" onClick={() => (copy ? openEntry(copy) : fresh())}>
      <div className="cpic">{pic && <img src={pic} alt="" draggable={false} />}</div>
      <div className="cmeta">
        <span className="ctitle">
          <Icon name="book" /> <span className="fit">{tr(exp.title)}</span>
        </span>
        <span className="dim">
          {scenes(exp.scenes.length)}
          {copy && (
            <>
              <span className="sep" />
              <span className="accent">{tr('Continue')}</span>
            </>
          )}
        </span>
      </div>
      {copy && (
        <div className="cacts" onClick={(ev) => ev.stopPropagation()}>
          <IconButton icon="start" tip={tr('Start over')} onClick={fresh} />
        </div>
      )}
    </div>
  );
}

const TUTORIAL = 'tutorial';

/** The public link of an experiment: made when opened, copied, or taken down. */
export function SharePop({ id, onClose }: { id: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    share(id).then((u) => {
      if (!live) return;
      if (u) setUrl(u);
      else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [id]);
  return (
    <div className="cpop sharepop" onClick={(ev) => ev.stopPropagation()}>
      <span>{failed ? tr('Could not make a link') : url ? tr('Anyone with this link can watch it') : tr('Making a link')}</span>
      {url && <input className="linkbox" readOnly value={url} onFocus={(ev) => ev.target.select()} />}
      <div className="row2">
        {url && (
          <button
            className="tbtn"
            onClick={async () => {
              unshare(id).then((ok) => store.say(ok ? tr('Link taken down') : tr('Could not take the link down'), ok));
              onClose();
            }}
          >
            {tr('Stop sharing')}
          </button>
        )}
        {url && (
          <button
            className="tbtn primary"
            onClick={() => {
              navigator.clipboard?.writeText(url).then(
                () => store.say(tr('Link copied'), true),
                () => store.say(tr('Select the link and copy it')),
              );
              onClose();
            }}
          >
            {tr('Copy link')}
          </button>
        )}
        {!url && (
          <button className="tbtn" onClick={onClose}>
            {tr('Close')}
          </button>
        )}
      </div>
    </div>
  );
}

/** A row of a card's list on a touch screen. */
function MenuItem({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button className="mrow" onClick={onClick}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );
}

/** Ask for a share link: only signed in, since the link lives in the cloud. */
export function canShare(): boolean {
  if (!cloudState().on) return false;
  if (!cloudState().user) {
    store.say(tr('Sign in with Google to share a link'));
    return false;
  }
  return true;
}

function Card({ e, folders }: { e: Entry; folders: { id: string; name: string }[] }) {
  const [renaming, setRenaming] = useState(false);
  const [moving, setMoving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [menu, setMenu] = useState(false);
  const touch = coarse();
  const cloud = useCloud();
  const ref = useRef<HTMLDivElement>(null);
  const pic = library.thumb(e.id);
  // a click elsewhere closes the folder list and the delete question
  useEffect(() => {
    if (!moving && !deleting && !sharing && !posting && !menu) return;
    const away = (ev: PointerEvent) => {
      if (!ref.current?.contains(ev.target as Node)) {
        setMenu(false);
        setMoving(false);
        setDeleting(false);
        setSharing(false);
        setPosting(false);
      }
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [moving, deleting, sharing, posting, menu]);
  return (
    <div
      ref={ref}
      className={'card' + (moving || deleting || sharing || posting || menu ? ' held' : '')}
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
            <span className="fit">{e.title}</span>
          </span>
        )}
        <span className="dim">
          {scenes(e.scenes)}
          <span className="sep" />
          {when(e.updated)}
          {e.share && (
            <>
              <span className="sep" />
              <Icon name="link" />
            </>
          )}
        </span>
      </div>
      {touch ? (
        // a finger gets one button and a list with words: six small icons over the picture are easy to miss-tap
        <div className="cacts one" onClick={(ev) => ev.stopPropagation()}>
          <IconButton icon="more" tip={tr('More')} onClick={() => setMenu(!menu)} />
        </div>
      ) : (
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
          {cloud.on && <IconButton icon="link" tip={tr('Share link')} onClick={() => canShare() && setSharing(true)} />}
          {cloud.rank && canPost() && <IconButton icon="gallery" tip={tr('Post to the gallery')} onClick={() => setPosting(true)} />}
          <IconButton icon="trash" tip={tr('Delete')} onClick={() => setDeleting(true)} />
        </div>
      )}
      {menu && (
        <div className="cpop cmenu" onClick={(ev) => ev.stopPropagation()}>
          <MenuItem icon="pencil" label={tr('Rename')} onClick={() => (setMenu(false), setRenaming(true))} />
          <MenuItem icon="folder" label={tr('Move to folder')} onClick={() => (setMenu(false), setMoving(true))} />
          <MenuItem icon="duplicate" label={tr('Duplicate')} onClick={() => (setMenu(false), library.duplicate(e.id))} />
          <MenuItem
            icon="save"
            label={tr('Export JSON')}
            onClick={() => {
              setMenu(false);
              const exp = library.read(e.id);
              if (exp) exportExperiment(exp);
            }}
          />
          {cloud.on && <MenuItem icon="link" label={tr('Share link')} onClick={() => (setMenu(false), canShare() && setSharing(true))} />}
          {cloud.rank && canPost() && <MenuItem icon="gallery" label={tr('Post to the gallery')} onClick={() => (setMenu(false), setPosting(true))} />}
          <div className="msep" />
          <MenuItem icon="trash" label={tr('Delete')} onClick={() => (setMenu(false), setDeleting(true))} />
        </div>
      )}
      {sharing && <SharePop id={e.id} onClose={() => setSharing(false)} />}
      {posting && <PostPop id={e.id} onClose={() => setPosting(false)} />}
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

function Account() {
  const c = useCloud();
  const [waiting, setWaiting] = useState(false);
  if (!c.on) return null;
  if (!c.user)
    return (
      <div className="account">
        <button
          className="mbtn"
          disabled={waiting || c.checking}
          onClick={async () => {
            setWaiting(true);
            const ok = await signIn();
            setWaiting(false);
            if (!ok) store.say(tr('Sign in did not finish'));
          }}
        >
          <Icon name="user" />
          {tr('Sign in with Google')}
        </button>
        <span className="dim note">{tr('Save to the cloud and share links')}</span>
      </div>
    );
  return (
    <div className="account">
      <div className="who">
        <Icon name="user" />
        <span className="fname">{c.user.name}</span>
        <RankBadge rank={c.rank} />
      </div>
      {c.handle ? (
        <span className="dim handle">{at(c.handle)}</span>
      ) : (
        c.handleKnown && (
          <button className="linkish" onClick={openHandlePicker}>
            {tr('Choose your ID')}
          </button>
        )
      )}
      <div className="sync">
        <Icon name="cloud" off={c.busy} />
        {c.failed ? (
          <button className="linkish warn" onClick={syncNow}>
            {tr('Not saved to the cloud. Try again')}
          </button>
        ) : (
          <span className="dim">{c.busy ? tr('Saving to the cloud') : tr('Saved to the cloud')}</span>
        )}
      </div>
      <button className="tbtn" onClick={() => signOut()}>
        {tr('Sign out')}
      </button>
    </div>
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
  const cloud = useCloud();
  const [place, pick] = useState<Place>(lastPlace);
  const setPlace = (p: Place) => {
    lastPlace = p;
    pick(p);
  };
  const creator = !!cloud.user && isCreator();
  const browsing = place === GALLERY || place === FEEDBACK || (place === MEMBERS && canManage()) || (place === INBOX && creator);
  // the CREATOR sees at once whether anything new was sent
  useEffect(() => {
    if (creator) void refreshUnread();
  }, [creator]);
  const [renaming, setRenaming] = useState(false);
  const [dropping, setDropping] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const folder = folders.find((f) => f.id === place) ?? null;
  // a folder removed elsewhere falls back to everything
  useEffect(() => {
    if (place !== 'all' && !folder && !browsing) setPlace('all');
  });
  const shown = items.filter((e) => place === 'all' || e.folder === place).sort((a, b) => b.updated - a.updated);
  const here = folder ? folder.id : null;
  // Pasting JSON on the menu opens it like a file (for an agent that can give text but not a file)
  useEffect(() => {
    const onPaste = async (ev: ClipboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const text = ev.clipboardData?.getData('text') ?? '';
      if (!/^\s*\{/.test(text)) return;
      ev.preventDefault();
      const exp = await readExperimentText(text);
      if (typeof exp === 'string') return store.say(exp);
      try {
        store.open(exp, library.create(exp, here));
      } catch {
        store.say(tr('Could not save: storage full'));
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [here, tr]);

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
            if (typeof exp === 'string') return store.say(exp);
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
        {cloud.on && (
          <>
            <div className="sub">{tr('Public')}</div>
            <div className="folders">
              <button className={'fitem' + (place === GALLERY ? ' on' : '')} onClick={() => setPlace(GALLERY)}>
                <Icon name="gallery" />
                <span className="fname">{tr('Gallery')}</span>
              </button>
              {canManage() && (
                <button className={'fitem' + (place === MEMBERS ? ' on' : '')} onClick={() => setPlace(MEMBERS)}>
                  <Icon name="members" />
                  <span className="fname">{tr('Members')}</span>
                </button>
              )}
              {creator && (
                <button className={'fitem' + (place === INBOX ? ' on' : '')} onClick={() => setPlace(INBOX)}>
                  <Icon name="mail" />
                  <span className="fname">{tr('Messages')}</span>
                  <UnreadMark />
                </button>
              )}
            </div>
          </>
        )}
        {cloud.on && !creator && (
          <button className={'mbtn report' + (place === FEEDBACK ? ' on' : '')} onClick={() => setPlace(FEEDBACK)}>
            <Icon name="flag" />
            {/* when it must wrap, it wraps at the slash only */}
            <span className="rlabel">
              {tr('Report a bug / suggest an update')
                .split(' / ')
                .map((part, i, all) => (
                  <span key={i}>{part + (i < all.length - 1 ? ' /' : '')}</span>
                ))}
            </span>
          </button>
        )}
        <div className="spacer" />
        <Account />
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
        {place === GALLERY && <GalleryView />}
        {place === MEMBERS && browsing && <MembersView />}
        {place === FEEDBACK && <FeedbackView />}
        {place === INBOX && browsing && <InboxView />}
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
        {!browsing && (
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
        )}
      </main>
      <footer className="status">
        <ChewButton />
        {notice && <span className={'cell ' + (ok ? 'accent' : 'warn')}>{notice}</span>}
        <div className="spacer" />
        <FullscreenButton />
      </footer>
    </div>
  );
}
