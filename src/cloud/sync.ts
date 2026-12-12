// Keeping the library in this browser and the signed-in user's cloud copy the same.
// Each experiment carries a revision time; the later side wins, and a deletion is a revision too.
import type { Entry, Folder, Library } from '../model/library';

/** One experiment as the cloud keeps it. */
export interface RemoteItem {
  id: string;
  rev: number;
  deleted?: boolean;
  title?: string;
  folder?: string | null;
  created?: number;
  updated?: number;
  scenes?: number;
  share?: string | null;
  /** The experiment file, as text. */
  data?: string;
  thumb?: string | null;
}

export interface RemoteFolders {
  folders: Folder[];
  rev: number;
}

/** What the sync needs from the cloud. */
export interface Remote {
  items(): Promise<RemoteItem[]>;
  put(item: RemoteItem): Promise<void>;
  folders(): Promise<RemoteFolders | null>;
  putFolders(f: RemoteFolders): Promise<void>;
}

/** Largest experiment the cloud takes, characters (a cloud document holds 1 MiB). */
export const MAX_DATA = 900_000;

/** The cloud form of a local experiment, or of its deletion. Null when there is nothing to send. */
export function outgoing(lib: Library, id: string): RemoteItem | null {
  const e = lib.entry(id);
  if (!e) {
    const rev = lib.removedAt(id);
    return rev ? { id, rev, deleted: true } : null;
  }
  const data = lib.raw(id);
  if (!data || data.length > MAX_DATA) return null;
  const thumb = lib.thumb(id);
  return {
    id,
    rev: e.rev,
    title: e.title,
    folder: e.folder,
    created: e.created,
    updated: e.updated,
    scenes: e.scenes,
    share: e.share ?? null,
    data,
    thumb: thumb && thumb.length < 200_000 ? thumb : null,
  };
}

const entryOf = (r: RemoteItem): Entry => ({
  id: r.id,
  title: typeof r.title === 'string' ? r.title : 'Untitled',
  folder: typeof r.folder === 'string' ? r.folder : null,
  created: Number(r.created) || r.rev,
  updated: Number(r.updated) || r.rev,
  scenes: Number(r.scenes) || 1,
  rev: r.rev,
  ...(typeof r.share === 'string' && r.share ? { share: r.share } : {}),
});

export interface MergeResult {
  pulled: number;
  pushed: number;
}

/** Bring the two sides together: what is newer here goes up, what is newer there comes down. */
export async function merge(lib: Library, remote: Remote): Promise<MergeResult> {
  let pulled = 0;
  let pushed = 0;

  // folders first, so experiments coming down find theirs
  const rf = await remote.folders();
  const localRev = lib.get().foldersRev ?? 0;
  if (rf && rf.rev > localRev) {
    // take theirs, but keep a folder made here that still holds experiments
    const theirs = new Set(rf.folders.map((f) => f.id));
    const used = new Set(lib.get().items.map((e) => e.folder));
    const extra = lib.get().folders.filter((f) => !theirs.has(f.id) && used.has(f.id));
    const folders = [...rf.folders, ...extra];
    lib.foldersIn(folders, extra.length ? rf.rev + 1 : rf.rev);
    if (extra.length) await remote.putFolders({ folders, rev: rf.rev + 1 });
  } else if (!rf || localRev > rf.rev) {
    await remote.putFolders({ folders: lib.get().folders, rev: localRev });
  }

  const there = new Map((await remote.items()).map((r) => [r.id, r]));
  const ids = new Set([...there.keys(), ...lib.get().items.map((e) => e.id), ...Object.keys(lib.get().removed ?? {})]);
  for (const id of ids) {
    const r = there.get(id);
    const e = lib.entry(id);
    const mine = e?.rev ?? lib.removedAt(id) ?? -1;
    const theirs = r?.rev ?? -1;
    if (r && theirs > mine) {
      if (r.deleted) {
        if (e) lib.dropIn(id, r.rev);
      } else if (typeof r.data === 'string' && lib.bringIn(entryOf(r), r.data, r.thumb ?? null)) pulled++;
    } else if (mine > theirs) {
      // a deletion nobody else knew of needs no record there
      if (!e && !r) continue;
      const out = outgoing(lib, id);
      if (out) {
        await remote.put(out);
        pushed++;
      }
    }
  }
  return { pulled, pushed };
}
