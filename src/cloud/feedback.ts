// Bug reports and update suggestions (feedback/{id}), sent to the CREATOR. Anyone signed in sends;
// only the CREATOR reads, marks read and removes them. firestore.rules holds the same limits: the checks
// here only shape the form.
import { cloudState, firebase } from './cloud';
import { CREATOR_UID } from './config';

export type FeedbackKind = 'bug' | 'idea';

export interface FeedbackDraft {
  kind: FeedbackKind;
  title: string;
  /** Bug: what happened. Idea: the feature wanted. */
  what: string;
  /** Bug: the steps that make it happen. Idea: when it would be used, and why. */
  how: string;
  /** Bug only: what should have happened. May be empty. */
  expect: string;
}

export interface Feedback extends FeedbackDraft {
  id: string;
  uid: string;
  name: string;
  handle: string | null;
  /** Device, screen and browser, as the sender's app saw them. */
  env: string;
  at: number;
  read: boolean;
}

/** Length limits, the same as in firestore.rules. */
export const LIMIT = { title: [4, 120], what: [20, 4000], how: [20, 4000], expect: [0, 2000] } as const;

export const isCreator = () => cloudState().user?.uid === CREATOR_UID;

/** The sender's device in a few words: layout, pointer, window, browser and system. */
export function deviceSummary(t: (s: string) => string = (s) => s): string {
  const d = document.documentElement;
  const ua = navigator.userAgent;
  const layout = { wide: 'Desktop', mid: 'Tablet', narrow: 'Phone' }[d.dataset.layout ?? ''] ?? '';
  const browser =
    /SamsungBrowser\/(\d+)/.exec(ua)?.[0].replace('/', ' ') ??
    /Edg\/(\d+)/.exec(ua)?.[0].replace('Edg/', 'Edge ') ??
    /Firefox\/(\d+)/.exec(ua)?.[0].replace('/', ' ') ??
    /Chrome\/(\d+)/.exec(ua)?.[0].replace('/', ' ') ??
    (/Version\/(\d+).*Safari/.exec(ua) ? `Safari ${/Version\/(\d+)/.exec(ua)![1]}` : 'Browser');
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return [t(layout), t(d.classList.contains('touch') ? 'Touch' : 'Mouse'), `${innerWidth}x${innerHeight}`, browser, os].filter(Boolean).join(', ');
}

/** Sent with a report, so it can be reproduced: the summary, then the browser's own description. */
export function deviceInfo(): string {
  const ua = navigator.userAgent.replace(/\s+/g, ' ').slice(0, 300);
  return `${deviceSummary()} @${devicePixelRatio} ${document.documentElement.lang} | ${location.host} | ${ua}`;
}

/** What is missing or too short in a draft, by field; empty when it can be sent. */
export function draftProblems(f: FeedbackDraft): (keyof typeof LIMIT)[] {
  const out: (keyof typeof LIMIT)[] = [];
  for (const k of Object.keys(LIMIT) as (keyof typeof LIMIT)[]) {
    const n = f[k].trim().length;
    const [lo, hi] = LIMIT[k];
    if (n < lo || n > hi) out.push(k);
  }
  return out;
}

export async function sendFeedback(f: FeedbackDraft): Promise<boolean> {
  const c = cloudState();
  if (!c.user || draftProblems(f).length) return false;
  try {
    const { fs, db } = await firebase();
    await fs.addDoc(fs.collection(db, 'feedback'), {
      kind: f.kind,
      title: f.title.trim(),
      what: f.what.trim(),
      how: f.how.trim(),
      expect: f.kind === 'bug' ? f.expect.trim() : '',
      env: deviceInfo(),
      uid: c.user.uid,
      name: c.user.name.slice(0, 80),
      handle: c.handle ?? null,
      at: fs.serverTimestamp(),
      read: false,
    });
    return true;
  } catch {
    return false;
  }
}

// ---- the CREATOR's inbox ----

let unread = 0;
const listeners = new Set<() => void>();
export const subscribeUnread = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const unreadCount = () => unread;
const setUnread = (n: number) => {
  unread = n;
  listeners.forEach((l) => l());
};

export async function listFeedback(): Promise<Feedback[]> {
  const { fs, db } = await firebase();
  const snap = await fs.getDocs(fs.query(fs.collection(db, 'feedback'), fs.orderBy('at', 'desc'), fs.limit(300)));
  const all = snap.docs.map((d) => {
    const v = d.data() as Record<string, unknown>;
    const at = v.at as { toMillis?: () => number } | null;
    return {
      id: d.id,
      kind: v.kind === 'idea' ? 'idea' : 'bug',
      title: String(v.title ?? ''),
      what: String(v.what ?? ''),
      how: String(v.how ?? ''),
      expect: String(v.expect ?? ''),
      env: String(v.env ?? ''),
      uid: String(v.uid ?? ''),
      name: String(v.name ?? ''),
      handle: typeof v.handle === 'string' ? v.handle : null,
      at: at?.toMillis?.() ?? 0,
      read: v.read === true,
    } satisfies Feedback;
  });
  setUnread(all.filter((f) => !f.read).length);
  return all;
}

/** How many are unread, for the badge beside the inbox. */
export async function refreshUnread(): Promise<void> {
  if (!isCreator()) return setUnread(0);
  try {
    const { fs, db } = await firebase();
    const snap = await fs.getCountFromServer(fs.query(fs.collection(db, 'feedback'), fs.where('read', '==', false)));
    setUnread(snap.data().count);
  } catch {
    /* the badge waits for the next try */
  }
}

export async function markRead(id: string, read: boolean): Promise<boolean> {
  try {
    const { fs, db } = await firebase();
    await fs.updateDoc(fs.doc(db, 'feedback', id), { read });
    setUnread(Math.max(0, unread + (read ? -1 : 1)));
    return true;
  } catch {
    return false;
  }
}

export async function removeFeedback(id: string, wasRead: boolean): Promise<boolean> {
  try {
    const { fs, db } = await firebase();
    await fs.deleteDoc(fs.doc(db, 'feedback', id));
    if (!wasRead) setUnread(Math.max(0, unread - 1));
    return true;
  } catch {
    return false;
  }
}
