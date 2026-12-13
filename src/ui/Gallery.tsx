// The public gallery, the badges of ranks, and the screen where ADMIN and the CREATOR give ranks.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ICONS, iconUrl, type IconName } from '../art/icons';
import type { Hex } from '../art/color';
import { t as tr } from '../i18n';
import { store } from '../model/store';
import { useCloud, type Rank } from '../cloud/cloud';
import {
  arrange,
  canManage,
  canTakeDown,
  galleryOrder,
  listFolders,
  matches,
  newFolderId,
  saveFolders,
  type GalleryFolder,
  galleryUrl,
  isPosted,
  listGallery,
  listPeople,
  loadRanks,
  post,
  rankOf,
  ranksVersion,
  setRank,
  subscribeRanks,
  takeDown,
  unpost,
  type Person,
  type Post,
} from '../cloud/gallery';
import { Icon, IconButton } from './parts';
import { scenes, when } from './when';
import { at, openHandlePicker } from './Handle';

const LABEL: Record<Rank, string> = { creator: 'CREATOR', admin: 'ADMIN', verified: 'VERIFIED' };
/** Each rank's mark: a yellow crown, a white shield, a white check. */
const MARK: Record<Rank, [IconName, Hex]> = { creator: ['crown', 0xf6c945], admin: ['shield', 0xffffff], verified: ['check', 0xffffff] };

/** A small coloured plate with the rank's mark and name in white. */
export function RankBadge({ rank }: { rank: Rank | null }) {
  if (!rank) return null;
  const [icon, hex] = MARK[rank];
  const rows = ICONS[icon];
  return (
    <span className={'rank ' + rank}>
      <img
        className="rmark"
        src={iconUrl(icon, hex)}
        alt=""
        draggable={false}
        style={{ width: `calc(var(--p) * ${rows[0].length})`, height: `calc(var(--p) * ${rows.length})` }}
      />
      {LABEL[rank]}
    </span>
  );
}

/** Badges of other accounts: ranks are read once, then kept. */
export function useRanks() {
  useSyncExternalStore(subscribeRanks, ranksVersion);
  useEffect(() => {
    if (!ranksVersion()) loadRanks().catch(() => {});
  }, []);
  return rankOf;
}

/** Put a library experiment in the gallery, bring it up to date, or take it out. */
export function PostPop({ id, onClose }: { id: string; onClose: () => void }) {
  const [posted, setPosted] = useState<boolean | null>(null);
  const [working, setWorking] = useState(false);
  const cloud = useCloud();
  useEffect(() => {
    let live = true;
    isPosted(id).then(
      (p) => live && setPosted(p),
      () => live && setPosted(false),
    );
    return () => {
      live = false;
    };
  }, [id]);
  const send = async () => {
    setWorking(true);
    const r = await post(id);
    setWorking(false);
    onClose();
    if (r === 'ok') store.say(tr(posted ? 'Gallery post brought up to date' : 'Posted to the gallery'), true);
    else if (r === 'big') store.say(tr('Too big for the gallery'));
    else if (r === 'denied') store.say(tr('Your account cannot post to the gallery'));
    else store.say(tr('Could not post to the gallery'));
  };
  if (cloud.handleKnown && !cloud.handle)
    return (
      <div className="cpop sharepop" onClick={(ev) => ev.stopPropagation()}>
        <span>{tr('Choose your ID before posting')}</span>
        <div className="row2">
          <button className="tbtn" onClick={onClose}>
            {tr('Close')}
          </button>
          <button
            className="tbtn primary"
            onClick={() => {
              onClose();
              openHandlePicker();
            }}
          >
            {tr('Choose your ID')}
          </button>
        </div>
      </div>
    );
  return (
    <div className="cpop sharepop" onClick={(ev) => ev.stopPropagation()}>
      <span>{posted === null ? tr('Checking the gallery') : posted ? tr('In the gallery. Post it again to show this version') : tr('Everyone can see it in the gallery')}</span>
      <div className="row2">
        {posted && (
          <button
            className="tbtn"
            disabled={working}
            onClick={async () => {
              setWorking(true);
              const ok = await unpost(id);
              onClose();
              store.say(ok ? tr('Taken out of the gallery') : tr('Could not take it out of the gallery'), ok);
            }}
          >
            {tr('Take it out')}
          </button>
        )}
        <button className="tbtn" onClick={onClose}>
          {tr('Close')}
        </button>
        {posted !== null && (
          <button className="tbtn primary" disabled={working} onClick={send}>
            {tr(posted ? 'Post again' : 'Post')}
          </button>
        )}
      </div>
    </div>
  );
}

function PostCard({ p, folders, onChange }: { p: Post; folders: GalleryFolder[]; onChange: (p: Post | null) => void }) {
  const [asking, setAsking] = useState(false);
  const [moving, setMoving] = useState(false);
  const rank = useRanks()(p.owner);
  useCloud();
  const manage = canManage();
  const ref = useRef<HTMLDivElement>(null);
  // a click elsewhere closes the folder list and the question
  useEffect(() => {
    if (!moving && !asking) return;
    const away = (ev: PointerEvent) => {
      if (!ref.current?.contains(ev.target as Node)) {
        setMoving(false);
        setAsking(false);
      }
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [moving, asking]);
  const move = async (change: { pinned?: boolean; folder?: string | null }) => {
    setMoving(false);
    if (await arrange(p.id, change)) onChange({ ...p, ...change });
    else store.say(tr('Could not change the gallery'));
  };
  return (
    <div ref={ref} className={'card' + (asking || moving ? ' held' : '') + (p.pinned ? ' pinned' : '')} onClick={() => (location.hash = 'g=' + p.id)}>
      <div className="cpic">{p.thumb && <img src={p.thumb} alt="" draggable={false} />}</div>
      <div className="cmeta">
        <span className="ctitle">
          {p.pinned && <Icon name="pin" />}
          <span className="fit">{p.title}</span>
        </span>
        <span className="dim byline">
          <span className="fit">
            {p.by}
            {p.handle && <span className="handle"> {at(p.handle)}</span>}
          </span>
          <RankBadge rank={rank} />
        </span>
        <span className="dim">
          {scenes(p.scenes)}
          <span className="sep" />
          {when(p.at)}
        </span>
      </div>
      <div className="cacts" onClick={(ev) => ev.stopPropagation()}>
        {manage && <IconButton icon="pin" tip={tr(p.pinned ? 'Unpin' : 'Pin to the top')} onClick={() => move({ pinned: !p.pinned })} />}
        {manage && <IconButton icon="folder" tip={tr('Move to folder')} onClick={() => setMoving(!moving)} />}
        <IconButton
          icon="link"
          tip={tr('Copy link')}
          onClick={() =>
            navigator.clipboard?.writeText(galleryUrl(p.id)).then(
              () => store.say(tr('Link copied'), true),
              () => store.say(tr('Could not copy the link')),
            )
          }
        />
        {canTakeDown(p) && <IconButton icon="trash" tip={tr('Take down')} onClick={() => setAsking(true)} />}
      </div>
      {moving && (
        <div className="cpop" onClick={(ev) => ev.stopPropagation()}>
          {[{ id: '', name: tr('No folder') }, ...folders].map((f) => (
            <button key={f.id} className={'fitem' + ((p.folder ?? '') === f.id ? ' on' : '')} onClick={() => move({ folder: f.id || null })}>
              <Icon name="folder" /> {f.name}
            </button>
          ))}
        </div>
      )}
      {asking && (
        <div className="cpop ask" onClick={(ev) => ev.stopPropagation()}>
          <span>{tr('Take it out of the gallery?')}</span>
          <div className="row2">
            <button className="tbtn" onClick={() => setAsking(false)}>
              {tr('Keep')}
            </button>
            <button
              className="tbtn danger"
              onClick={async () => {
                const ok = await takeDown(p.id);
                setAsking(false);
                store.say(ok ? tr('Taken out of the gallery') : tr('Could not take it out of the gallery'), ok);
                if (ok) onChange(null);
              }}
            >
              {tr('Take down')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** A folder name typed in place: Enter keeps it, Escape leaves it. */
function FolderName({ value, onDone }: { value: string; onDone: (v: string | null) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <input
      className="nameedit"
      autoFocus
      maxLength={40}
      value={draft}
      spellCheck={false}
      onFocus={(e) => e.target.select()}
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

/** The folder the gallery was showing, kept while an experiment is watched. */
let lastFolder = '';

export function GalleryView() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [folders, setFolders] = useState<GalleryFolder[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [folder, pickFolder] = useState(lastFolder);
  const [renaming, setRenaming] = useState(false);
  const [dropping, setDropping] = useState(false);
  const cloud = useCloud();
  const manage = canManage();
  const pick = (f: string) => {
    lastFolder = f;
    pickFolder(f);
    setRenaming(false);
    setDropping(false);
  };
  useEffect(() => {
    let live = true;
    Promise.all([listGallery(), listFolders().catch(() => [])]).then(
      ([p, f]) => {
        if (!live) return;
        setPosts(p);
        setFolders(f);
        if (lastFolder && !f.some((x) => x.id === lastFolder)) pick('');
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);
  const changeFolders = async (next: GalleryFolder[]) => {
    const before = folders;
    setFolders(next);
    if (!(await saveFolders(next))) {
      setFolders(before);
      store.say(tr('Could not change the gallery'));
    }
  };
  const here = folders.find((f) => f.id === folder) ?? null;
  const shown = (posts ?? [])
    .filter((p) => !here || p.folder === here.id)
    .filter((p) => matches(p, query))
    .sort(galleryOrder);
  return (
    <section>
      <div className="mhead">
        <span className="htitle">{tr('Gallery')}</span>
        <SearchBox value={query} onChange={setQuery} placeholder={tr('Find by title, name or ID')} />
      </div>
      {(folders.length > 0 || manage) && (
        <div className="gfolders">
          <button className={'chip' + (!here ? ' on' : '')} onClick={() => pick('')}>
            {tr('All')}
          </button>
          {folders.map((f) =>
            here?.id === f.id && renaming ? (
              <FolderName
                key={f.id}
                value={f.name}
                onDone={(v) => {
                  setRenaming(false);
                  if (v) void changeFolders(folders.map((x) => (x.id === f.id ? { ...x, name: v } : x)));
                }}
              />
            ) : (
              <button key={f.id} className={'chip' + (here?.id === f.id ? ' on' : '')} onClick={() => pick(f.id)} onDoubleClick={() => manage && setRenaming(true)}>
                <Icon name="folder" /> {f.name}
                <span className="dim"> {(posts ?? []).filter((p) => p.folder === f.id).length}</span>
              </button>
            ),
          )}
          {manage && (
            <button
              className="chip add"
              onClick={() => {
                const f = { id: newFolderId(), name: tr('Folder {n}', { n: folders.length + 1 }) };
                void changeFolders([...folders, f]);
                pick(f.id);
                setRenaming(true);
              }}
            >
              <Icon name="folderAdd" /> {tr('New folder')}
            </button>
          )}
          {manage && here && !renaming && (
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
                      void changeFolders(folders.filter((f) => f.id !== here.id));
                      pick('');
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
      )}
      {cloud.user && !cloud.rank && <p className="dim mnote">{tr('Only approved accounts can post here')}</p>}
      {failed ? (
        <p className="dim mnote">{tr('The gallery could not be loaded')}</p>
      ) : !posts ? (
        <p className="dim mnote">{tr('Loading')}</p>
      ) : shown.length === 0 ? (
        <p className="dim mnote">{query.trim() ? tr('Nothing matches') : tr('Nothing here yet')}</p>
      ) : (
        <div className="grid">
          {shown.map((p) => (
            <PostCard
              key={p.id}
              p={p}
              folders={folders}
              onChange={(next) =>
                setPosts((all) => (next ? all?.map((x) => (x.id === p.id ? next : x)) : all?.filter((x) => x.id !== p.id)) ?? null)
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

function PersonRow({ p, me, onChange }: { p: Person; me: string; onChange: (r: Person['rank']) => void }) {
  const [working, setWorking] = useState(false);
  const fixed = p.rank === 'creator' || p.uid === me;
  const give = async (r: 'admin' | 'verified' | null) => {
    setWorking(true);
    const ok = await setRank(p, r);
    setWorking(false);
    if (ok) onChange(r);
    else store.say(tr('Could not change the rank'));
  };
  return (
    <div className="prow">
      <Icon name="user" />
      <span className="fit pname">{p.name || tr('No name')}</span>
      {p.handle && <span className="dim handle">{at(p.handle)}</span>}
      <RankBadge rank={p.rank} />
      <span className="spacer" />
      {!fixed &&
        (['verified', 'admin'] as const).map((r) => (
          <button key={r} className={'chip' + (p.rank === r ? ' on' : '')} disabled={working} onClick={() => give(p.rank === r ? null : r)}>
            {LABEL[r]}
          </button>
        ))}
    </div>
  );
}

/** Everyone who has signed in, with the ranks ADMIN and the CREATOR can give and take. */
export function MembersView() {
  const cloud = useCloud();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [find, setFind] = useState('');
  useEffect(() => {
    let live = true;
    listPeople().then(
      (p) => live && setPeople(p),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);
  if (!canManage()) return null;
  const q = find.trim().toLowerCase().replace(/^@/, '');
  const shown = people?.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.handle ?? '').includes(q)) ?? [];
  return (
    <section>
      <div className="mhead">
        <span className="htitle">{tr('Members')}</span>
        <SearchBox value={find} onChange={setFind} placeholder={tr('Find a name or ID')} />
      </div>
      <p className="dim mnote">{tr('VERIFIED can post to the gallery and take down their own posts. ADMIN can also take down any post and give these ranks')}</p>
      {failed ? (
        <p className="dim mnote">{tr('The list could not be loaded')}</p>
      ) : !people ? (
        <p className="dim mnote">{tr('Loading')}</p>
      ) : (
        <div className="plist">
          {shown.map((p) => (
            <PersonRow key={p.uid} p={p} me={cloud.user?.uid ?? ''} onChange={(r) => setPeople((all) => all?.map((x) => (x.uid === p.uid ? { ...x, rank: r } : x)) ?? null)} />
          ))}
        </div>
      )}
    </section>
  );
}

/** A search field with a small magnifier in front. */
function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="find">
      <Icon name="search" />
      <input className="num name-in" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
    </label>
  );
}
