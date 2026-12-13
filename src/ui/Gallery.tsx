// The public gallery, the badges of ranks, and the screen where ADMIN and the CREATOR give ranks.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ICONS, iconUrl, type IconName } from '../art/icons';
import type { Hex } from '../art/color';
import { t as tr } from '../i18n';
import { store } from '../model/store';
import { useCloud, type Rank } from '../cloud/cloud';
import {
  canManage,
  canTakeDown,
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

function PostCard({ p, onGone }: { p: Post; onGone: () => void }) {
  const [asking, setAsking] = useState(false);
  const rank = useRanks()(p.owner);
  useCloud();
  return (
    <div className={'card' + (asking ? ' held' : '')} onClick={() => (location.hash = 'g=' + p.id)}>
      <div className="cpic">{p.thumb && <img src={p.thumb} alt="" draggable={false} />}</div>
      <div className="cmeta">
        <span className="ctitle">
          <span className="fit">{p.title}</span>
        </span>
        <span className="dim byline">
          <span className="fit">{p.by}</span>
          <RankBadge rank={rank} />
        </span>
        <span className="dim">
          {scenes(p.scenes)}
          <span className="sep" />
          {when(p.at)}
        </span>
      </div>
      <div className="cacts" onClick={(ev) => ev.stopPropagation()}>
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
                if (ok) onGone();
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

export function GalleryView() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [failed, setFailed] = useState(false);
  const cloud = useCloud();
  useEffect(() => {
    let live = true;
    listGallery().then(
      (p) => live && setPosts(p),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);
  return (
    <section>
      <div className="mhead">
        <span className="htitle">{tr('Gallery')}</span>
      </div>
      {cloud.user && !cloud.rank && <p className="dim mnote">{tr('Only approved accounts can post here')}</p>}
      {failed ? (
        <p className="dim mnote">{tr('The gallery could not be loaded')}</p>
      ) : !posts ? (
        <p className="dim mnote">{tr('Loading')}</p>
      ) : posts.length === 0 ? (
        <p className="dim mnote">{tr('Nothing here yet')}</p>
      ) : (
        <div className="grid">
          {posts.map((p) => (
            <PostCard key={p.id} p={p} onGone={() => setPosts((all) => all?.filter((x) => x.id !== p.id) ?? null)} />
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
  const q = find.trim().toLowerCase();
  const shown = people?.filter((p) => !q || p.name.toLowerCase().includes(q)) ?? [];
  return (
    <section>
      <div className="mhead">
        <span className="htitle">{tr('Members')}</span>
        <input className="num name-in find" placeholder={tr('Find a name')} value={find} onChange={(e) => setFind(e.target.value)} spellCheck={false} />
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
