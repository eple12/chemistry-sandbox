// The public gallery (gallery/{id}) and the ranks that decide who may post in it (ranks/{uid}).
// Anyone can look; VERIFIED, ADMIN and the CREATOR post; ADMIN and the CREATOR take anything down
// and give or take ranks. firestore.rules holds the same rules: these checks only shape the screens.
import { library } from '../model/library';
import { checkExperiment } from '../sim/validate';
import type { Experiment } from '../sim/timeline';
import { cloudState, firebase, type Rank } from './cloud';
import { CREATOR_UID } from './config';

export const MAX_POST = 900_000;

export interface Post {
  id: string;
  owner: string;
  by: string;
  title: string;
  scenes: number;
  thumb: string | null;
  at: number;
  /** Kept at the top by ADMIN or the CREATOR. */
  pinned: boolean;
  /** A gallery folder id, or null. */
  folder: string | null;
  /** The poster's ID, when they had one. */
  handle: string | null;
}

export interface GalleryFolder {
  id: string;
  name: string;
}

export interface Person {
  uid: string;
  name: string;
  handle: string | null;
  rank: Rank | null;
}

const isAdmin = (r: Rank | null) => r === 'creator' || r === 'admin';
export const canPost = () => !!cloudState().user && cloudState().rank !== null;
/** Posting shows the poster's ID, so one is needed first. */
export const needsHandle = () => !!cloudState().user && cloudState().handleKnown && !cloudState().handle;
export const canManage = () => isAdmin(cloudState().rank);
/** A post may come down by its poster, or by ADMIN and the CREATOR. */
export const canTakeDown = (p: Post) => !!cloudState().user && (p.owner === cloudState().user!.uid || canManage());

/** One post per experiment per account: posting again brings it up to date. */
const postId = (uid: string, entryId: string) => `${uid}_${entryId}`.replace(/[^A-Za-z0-9_-]/g, '');

// ---- ranks, readable by anyone (badges) ----

let ranks: Map<string, Rank> | null = null;
const rankListeners = new Set<() => void>();
export const subscribeRanks = (l: () => void) => (rankListeners.add(l), () => void rankListeners.delete(l));
export const rankOf = (uid: string): Rank | null => (uid === CREATOR_UID ? 'creator' : (ranks?.get(uid) ?? null));
export const ranksVersion = () => ranks;

export async function loadRanks(): Promise<void> {
  const { fs, db } = await firebase();
  const snap = await fs.getDocs(fs.collection(db, 'ranks'));
  const m = new Map<string, Rank>();
  for (const d of snap.docs) {
    const r = (d.data() as { rank?: unknown }).rank;
    if (r === 'admin' || r === 'verified') m.set(d.id, r);
  }
  ranks = m;
  rankListeners.forEach((l) => l());
}

// ---- the gallery ----

export async function listGallery(): Promise<Post[]> {
  const { fs, db } = await firebase();
  const snap = await fs.getDocs(fs.query(fs.collection(db, 'gallery'), fs.orderBy('at', 'desc'), fs.limit(200)));
  return snap.docs.map((d) => {
    const v = d.data() as Partial<Post>;
    return {
      id: d.id,
      owner: String(v.owner ?? ''),
      by: String(v.by ?? ''),
      title: String(v.title ?? ''),
      scenes: Number(v.scenes ?? 0),
      thumb: typeof v.thumb === 'string' && v.thumb.startsWith('data:image/png') ? v.thumb : null,
      at: Number(v.at ?? 0),
      pinned: v.pinned === true,
      folder: typeof v.folder === 'string' ? v.folder : null,
      handle: typeof v.handle === 'string' ? v.handle : null,
    };
  });
}

// ---- pins and folders: ADMIN and the CREATOR ----

export async function listFolders(): Promise<GalleryFolder[]> {
  const { fs, db } = await firebase();
  const d = await fs.getDoc(fs.doc(db, 'galleryMeta', 'folders'));
  const raw = d.exists() ? (d.data() as { folders?: unknown }).folders : [];
  return Array.isArray(raw)
    ? raw.flatMap((f) => (f && typeof f.id === 'string' && typeof f.name === 'string' ? [{ id: f.id, name: f.name }] : []))
    : [];
}

export async function saveFolders(folders: GalleryFolder[]): Promise<boolean> {
  if (!canManage()) return false;
  try {
    const { fs, db } = await firebase();
    await fs.setDoc(fs.doc(db, 'galleryMeta', 'folders'), { folders: folders.map((f) => ({ id: f.id, name: f.name.slice(0, 40) })) });
    return true;
  } catch {
    return false;
  }
}

export const newFolderId = () => Math.random().toString(36).slice(2, 10);

/** Pin a post to the top, or file it in a folder (null: none). */
export async function arrange(id: string, change: { pinned?: boolean; folder?: string | null }): Promise<boolean> {
  if (!canManage()) return false;
  try {
    const { fs, db } = await firebase();
    await fs.updateDoc(fs.doc(db, 'gallery', id), change);
    return true;
  } catch {
    return false;
  }
}

/** Pinned first, then the newest. */
export const galleryOrder = (a: Post, b: Post) => Number(b.pinned) - Number(a.pinned) || b.at - a.at;

/** Posts whose title or poster's name holds every word of the query, any case. */
export function matches(p: Post, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = (p.title + ' ' + p.by + ' @' + (p.handle ?? '')).toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Whether this experiment of the signed-in account is in the gallery. */
export async function isPosted(entryId: string): Promise<boolean> {
  const user = cloudState().user;
  if (!user) return false;
  const { fs, db } = await firebase();
  return (await fs.getDoc(fs.doc(db, 'gallery', postId(user.uid, entryId)))).exists();
}

export type PostResult = 'ok' | 'big' | 'denied' | 'failed';

/** Put an experiment from the library in the gallery as it is now, or bring its post up to date. */
export async function post(entryId: string): Promise<PostResult> {
  const user = cloudState().user;
  const e = library.entry(entryId);
  const data = library.raw(entryId);
  if (!user || !e || !data) return 'failed';
  if (!canPost()) return 'denied';
  if (data.length > MAX_POST) return 'big';
  const thumb = library.thumb(entryId);
  try {
    const { fs, db } = await firebase();
    // merged, so a pin and a folder given by ADMIN stay when the post is brought up to date
    await fs.setDoc(fs.doc(db, 'gallery', postId(user.uid, entryId)), {
      owner: user.uid,
      by: user.name.slice(0, 80),
      title: e.title.slice(0, 120),
      scenes: e.scenes,
      data,
      thumb: thumb && thumb.length < 80_000 ? thumb : null,
      at: Date.now(),
      ...(cloudState().handle ? { handle: cloudState().handle } : {}),
    }, { merge: true });
    return 'ok';
  } catch (err) {
    return String(err).includes('permission') ? 'denied' : 'failed';
  }
}

export async function takeDown(id: string): Promise<boolean> {
  try {
    const { fs, db } = await firebase();
    await fs.deleteDoc(fs.doc(db, 'gallery', id));
    return true;
  } catch {
    return false;
  }
}

export const unpost = (entryId: string) => {
  const user = cloudState().user;
  return user ? takeDown(postId(user.uid, entryId)) : Promise.resolve(false);
};

export const galleryUrl = (id: string) => `${location.origin}${location.pathname}#g=${id}`;

export function linkedPost(): string | null {
  const m = /^#g=([A-Za-z0-9_-]{6,200})$/.exec(location.hash);
  return m ? m[1] : null;
}

export async function openPost(id: string): Promise<{ exp: Experiment; by: string; owner: string } | null> {
  try {
    const { fs, db } = await firebase();
    const d = await fs.getDoc(fs.doc(db, 'gallery', id));
    if (!d.exists()) return null;
    const v = d.data() as { data?: unknown; by?: unknown; owner?: unknown };
    const exp = typeof v.data === 'string' ? checkExperiment(JSON.parse(v.data)) : null;
    return exp ? { exp, by: String(v.by ?? ''), owner: String(v.owner ?? '') } : null;
  } catch {
    return null;
  }
}

// ---- giving ranks: ADMIN and the CREATOR ----

export async function listPeople(): Promise<Person[]> {
  const { fs, db } = await firebase();
  const [snap] = await Promise.all([fs.getDocs(fs.collection(db, 'people')), loadRanks()]);
  const out = snap.docs.map((d) => {
    const v = d.data() as { name?: unknown; handle?: unknown };
    return { uid: d.id, name: String(v.name ?? ''), handle: typeof v.handle === 'string' ? v.handle : null, rank: rankOf(d.id) };
  });
  const order = { creator: 0, admin: 1, verified: 2 } as const;
  return out.sort((a, b) => (a.rank ? order[a.rank] : 3) - (b.rank ? order[b.rank] : 3) || a.name.localeCompare(b.name));
}

/** Give a rank, or take it away (null). The CREATOR keeps theirs. */
export async function setRank(p: Person, rank: 'admin' | 'verified' | null): Promise<boolean> {
  const me = cloudState().user;
  if (!me || !canManage() || p.uid === CREATOR_UID) return false;
  try {
    const { fs, db } = await firebase();
    const ref = fs.doc(db, 'ranks', p.uid);
    if (rank) await fs.setDoc(ref, { rank, name: p.name.slice(0, 80), by: me.uid, at: Date.now() });
    else await fs.deleteDoc(ref);
    if (ranks) {
      if (rank) ranks.set(p.uid, rank);
      else ranks.delete(p.uid);
      ranks = new Map(ranks);
      rankListeners.forEach((l) => l());
    }
    return true;
  } catch {
    return false;
  }
}
