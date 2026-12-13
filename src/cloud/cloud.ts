// Google sign in, the cloud copy of the library, and public share links, on Firebase.
// Firebase loads only when it is needed: a sign in, a returning signed-in user, or a share link.
import { useSyncExternalStore } from 'react';
import { library } from '../model/library';
import { checkExperiment } from '../sim/validate';
import type { Experiment } from '../sim/timeline';
import { CREATOR_UID, firebaseConfig } from './config';
import { MAX_DATA, merge, outgoing, type Remote, type RemoteFolders, type RemoteItem } from './sync';

export interface CloudUser {
  uid: string;
  name: string;
}

/** What an account may do in the gallery. The CREATOR is one account; the others are given. */
export type Rank = 'creator' | 'admin' | 'verified';

export interface CloudState {
  /** A Firebase project is set up for this site. */
  on: boolean;
  user: CloudUser | null;
  /** Waiting for the first answer about who is signed in. */
  checking: boolean;
  /** Changes waiting to go up, or a sync running. */
  busy: boolean;
  /** The last sync failed (offline, or refused). */
  failed: boolean;
  /** The signed-in account's rank, live. */
  rank: Rank | null;
  /** The ID this account chose (without '@'), once known; null when it has none yet. */
  handle: string | null;
  /** The ID has been looked up. */
  handleKnown: boolean;
}

let state: CloudState = { on: !!firebaseConfig, user: null, checking: false, busy: false, failed: false, rank: null, handle: null, handleKnown: false };
const listeners = new Set<() => void>();
const set = (p: Partial<CloudState>) => {
  state = { ...state, ...p };
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const cloudState = () => state;
/** Development only: pretend to be signed in, to look at the screens. */
export const devCloud = (p: Partial<CloudState>) => import.meta.env.DEV && set(p);
export const useCloud = () => useSyncExternalStore(subscribe, cloudState);

/** Remembered so a returning user is signed back in without a click; nobody else loads Firebase. */
const SIGNED_IN = 'chem-sandbox:signed-in';

// ---- Firebase, loaded on first use ----

type Fb = Awaited<ReturnType<typeof load>>;
let fb: Promise<Fb> | null = null;

async function load() {
  const [{ initializeApp }, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = initializeApp(firebaseConfig!);
  return { auth, fs, a: auth.getAuth(app), db: fs.getFirestore(app) };
}

export const firebase = () => {
  if (!firebaseConfig) return Promise.reject(new Error('no cloud'));
  fb ??= load();
  return fb;
};

// ---- the user's library in Firestore: users/{uid}/items/{id} and users/{uid}/meta/folders ----

function remoteFor(f: Fb, uid: string): Remote {
  const { fs, db } = f;
  const items = fs.collection(db, 'users', uid, 'items');
  return {
    items: async () => (await fs.getDocs(items)).docs.map((d) => ({ ...(d.data() as RemoteItem), id: d.id })),
    put: async (i) => {
      const { id, ...rest } = i;
      await fs.setDoc(fs.doc(items, id), rest);
    },
    folders: async () => {
      const d = await fs.getDoc(fs.doc(db, 'users', uid, 'meta', 'folders'));
      return d.exists() ? (d.data() as RemoteFolders) : null;
    },
    putFolders: async (x) => void (await fs.setDoc(fs.doc(db, 'users', uid, 'meta', 'folders'), x)),
  };
}

// ---- live sync: each change here goes up a moment later ----

const pending = new Set<string>();
let foldersPending = false;
let timer = 0;
let stopLive: (() => void) | null = null;

function schedule() {
  set({ busy: true });
  clearTimeout(timer);
  timer = window.setTimeout(flush, 1500);
}

async function flush() {
  const user = state.user;
  if (!user) return;
  const f = await firebase();
  const remote = remoteFor(f, user.uid);
  const ids = [...pending];
  pending.clear();
  const folders = foldersPending;
  foldersPending = false;
  try {
    if (folders) await remote.putFolders({ folders: library.get().folders, rev: library.get().foldersRev ?? 0 });
    for (const id of ids) {
      const out = outgoing(library, id);
      if (!out) continue;
      await remote.put(out);
      // a shared experiment's link shows the latest version
      const e = library.entry(id);
      if (e?.share && out.data) await putShare(f, e.share, user, e.title, out.data);
    }
    set({ busy: pending.size > 0 || foldersPending, failed: false });
  } catch {
    for (const id of ids) pending.add(id);
    foldersPending ||= folders;
    set({ busy: false, failed: true });
  }
}

// ---- who is signed in, and their rank ----

let stopRank: (() => void) | null = null;
async function watchRank(user: CloudUser) {
  const { fs, db } = await firebase();
  // listed so a rank can be given to them; merged, so the ID stays
  const me = fs.doc(db, 'people', user.uid);
  fs.setDoc(me, { name: user.name.slice(0, 80), seen: Date.now() }, { merge: true })
    .then(() => fs.getDoc(me))
    .then((d) => {
      const h = d.data()?.handle;
      if (state.user?.uid === user.uid) set({ handle: typeof h === 'string' ? h : null, handleKnown: true });
    })
    .catch(() => {});
  stopRank?.();
  if (user.uid === CREATOR_UID) {
    set({ rank: 'creator' });
    return;
  }
  stopRank = fs.onSnapshot(
    fs.doc(db, 'ranks', user.uid),
    (d) => {
      const r = d.exists() ? (d.data() as { rank?: unknown }).rank : null;
      set({ rank: r === 'admin' || r === 'verified' ? r : null });
    },
    () => set({ rank: null }),
  );
}

async function start(user: CloudUser) {
  set({ user, busy: true, failed: false });
  void watchRank(user).catch(() => {});
  try {
    await merge(library, remoteFor(await firebase(), user.uid));
    set({ failed: false });
  } catch {
    set({ failed: true });
  }
  set({ busy: false });
  stopLive?.();
  stopLive = library.onChange((c) => {
    if (c.type === 'folders') foldersPending = true;
    else pending.add(c.id);
    schedule();
  });
}

function stop() {
  stopLive?.();
  stopLive = null;
  clearTimeout(timer);
  pending.clear();
  foldersPending = false;
  stopRank?.();
  stopRank = null;
  set({ user: null, busy: false, failed: false, rank: null, handle: null, handleKnown: false });
}

let watching = false;
async function watch() {
  if (watching) return;
  watching = true;
  set({ checking: true });
  const f = await firebase();
  f.auth.onAuthStateChanged(f.a, (u) => {
    set({ checking: false });
    if (u) {
      localStorage.setItem(SIGNED_IN, '1');
      if (state.user?.uid !== u.uid) void start({ uid: u.uid, name: u.displayName || u.email || 'Google user' });
    } else {
      localStorage.removeItem(SIGNED_IN);
      stop();
    }
  });
}

/** On start: a user signed in last time is signed in again. */
export function resumeCloud() {
  if (state.on && localStorage.getItem(SIGNED_IN)) void watch().catch(() => set({ checking: false, failed: true }));
}

export async function signIn(): Promise<boolean> {
  try {
    await watch();
    const f = await firebase();
    await f.auth.signInWithPopup(f.a, new f.auth.GoogleAuthProvider());
    return true;
  } catch {
    return false;
  }
}

/** Sign out after sending what is waiting. Experiments stay in this browser. */
export async function signOut() {
  if (timer) {
    clearTimeout(timer);
    await flush();
  }
  const f = await firebase();
  await f.auth.signOut(f.a);
}

/** Sync again now (after a failure). */
export function syncNow() {
  if (state.user) void start(state.user);
}

// ---- share links: shares/{id}, readable by anyone who has the id ----

export interface Shared {
  exp: Experiment;
  by: string;
}

async function putShare(f: Fb, id: string, user: CloudUser, title: string, data: string) {
  await f.fs.setDoc(f.fs.doc(f.db, 'shares', id), { owner: user.uid, by: user.name, title, data, updated: Date.now() });
}

const shareId = () => {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijkmnopqrstuvwxyz23456789'[b % 33]).join('');
};

export const shareUrl = (id: string) => `${location.origin}${location.pathname}#s=${id}`;

/** Make (or refresh) the public link of a library experiment. Null when it cannot be done. */
export async function share(entryId: string): Promise<string | null> {
  const user = state.user;
  const e = library.entry(entryId);
  const data = library.raw(entryId);
  if (!user || !e || !data || data.length > MAX_DATA) return null;
  try {
    const f = await firebase();
    const id = e.share ?? shareId();
    await putShare(f, id, user, e.title, data);
    if (!e.share) library.setShare(entryId, id);
    return shareUrl(id);
  } catch {
    return null;
  }
}

/** Take the link down; anyone opening it after sees nothing. */
export async function unshare(entryId: string): Promise<boolean> {
  const e = library.entry(entryId);
  if (!state.user || !e?.share) return false;
  try {
    const f = await firebase();
    await f.fs.deleteDoc(f.fs.doc(f.db, 'shares', e.share));
    library.setShare(entryId, null);
    return true;
  } catch {
    return false;
  }
}

/** The share id in the address, if the page was opened from a link. */
export function linkedShare(): string | null {
  const m = /^#s=([a-z0-9]{6,40})$/.exec(location.hash);
  return m ? m[1] : null;
}

export async function openShare(id: string): Promise<Shared | null> {
  try {
    const f = await firebase();
    const d = await f.fs.getDoc(f.fs.doc(f.db, 'shares', id));
    if (!d.exists()) return null;
    const v = d.data() as { data?: unknown; by?: unknown };
    const exp = typeof v.data === 'string' ? checkExperiment(JSON.parse(v.data)) : null;
    return exp ? { exp, by: typeof v.by === 'string' ? v.by : '' } : null;
  } catch {
    return null;
  }
}

// ---- IDs: handles/{id} -> uid, chosen once ----

/** Lower-case letters, digits and _, 3 to 20 of them. */
export const HANDLE = /^[a-z0-9_]{3,20}$/;

export async function handleFree(h: string): Promise<boolean> {
  const { fs, db } = await firebase();
  return !(await fs.getDoc(fs.doc(db, 'handles', h))).exists();
}

export type ClaimResult = 'ok' | 'taken' | 'bad' | 'failed';

/** Take an ID for the signed-in account: the ID and the account are written together, or neither. */
export async function claimHandle(h: string): Promise<ClaimResult> {
  const user = state.user;
  if (!user || state.handle) return 'failed';
  if (!HANDLE.test(h)) return 'bad';
  try {
    const { fs, db } = await firebase();
    if (!(await handleFree(h))) return 'taken';
    const b = fs.writeBatch(db);
    b.set(fs.doc(db, 'handles', h), { uid: user.uid });
    b.set(fs.doc(db, 'people', user.uid), { name: user.name.slice(0, 80), seen: Date.now(), handle: h }, { merge: true });
    await b.commit();
    set({ handle: h, handleKnown: true });
    return 'ok';
  } catch {
    // taken in the moment between the look and the write
    return (await handleFree(h).catch(() => true)) ? 'failed' : 'taken';
  }
}
