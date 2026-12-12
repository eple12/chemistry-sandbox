// The experiments kept in this browser, and the folders they sit in.
// The index is one small record; each experiment and its preview picture are stored under their own keys.
import { checkExperiment } from '../sim/validate';
import type { Experiment } from '../sim/timeline';
import { t } from '../i18n';

export interface Folder {
  id: string;
  name: string;
}

export interface Entry {
  id: string;
  title: string;
  /** Folder id, or null for none. */
  folder: string | null;
  created: number;
  updated: number;
  scenes: number;
  /** Time of the last change of any kind (contents, folder, picture, share): what syncing compares. */
  rev: number;
  /** Id of its public share link, when it has one. */
  share?: string;
}

export interface Index {
  folders: Folder[];
  items: Entry[];
  /** When the folder list last changed. */
  foldersRev?: number;
  /** Experiments deleted here, by id, with the time: so a sync deletes them elsewhere too. */
  removed?: Record<string, number>;
}

/** What changed, for anyone mirroring the library (the cloud sync). */
export type Change = { type: 'item'; id: string } | { type: 'folders' };

/** What the library needs from storage: localStorage, or a stand-in in tests. */
export interface Storage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const KEY = {
  index: 'chem-sandbox:library',
  exp: (id: string) => `chem-sandbox:exp:${id}`,
  thumb: (id: string) => `chem-sandbox:thumb:${id}`,
  /** The single autosave of earlier versions. */
  legacy: 'chem-sandbox:exp',
};

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

export class Library {
  private idx: Index = { folders: [], items: [] };
  private listeners = new Set<() => void>();
  private writers = new Set<(c: Change) => void>();

  constructor(
    private st: Storage,
    private now: () => number = Date.now,
  ) {
    try {
      const raw = st.getItem(KEY.index);
      const v = raw ? JSON.parse(raw) : null;
      if (v && Array.isArray(v.folders) && Array.isArray(v.items)) {
        const folders: Folder[] = v.folders.filter((f: Folder) => f && typeof f.id === 'string' && typeof f.name === 'string');
        const ids = new Set(folders.map((f) => f.id));
        const items: Entry[] = v.items
          .filter((e: Entry) => e && typeof e.id === 'string')
          .map((e: Entry) => ({
            id: e.id,
            title: typeof e.title === 'string' ? e.title : 'Untitled',
            folder: e.folder && ids.has(e.folder) ? e.folder : null,
            created: Number(e.created) || 0,
            updated: Number(e.updated) || 0,
            scenes: Number(e.scenes) || 1,
            rev: Number(e.rev) || Number(e.updated) || 0,
            ...(typeof e.share === 'string' ? { share: e.share } : {}),
          }));
        const removed: Record<string, number> = {};
        if (v.removed && typeof v.removed === 'object') for (const [k, n] of Object.entries(v.removed)) if (Number(n)) removed[k] = Number(n);
        this.idx = { folders, items, foldersRev: Number(v.foldersRev) || 0, removed };
      }
    } catch {
      /* start empty */
    }
    this.migrate();
  }

  /** Bring the old single autosave in as the first experiment. */
  private migrate() {
    let raw: string | null = null;
    try {
      raw = this.st.getItem(KEY.legacy);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const exp = checkExperiment(JSON.parse(raw));
      if (exp) this.create(exp);
      this.st.removeItem(KEY.legacy);
    } catch {
      /* leave it */
    }
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  get = (): Index => this.idx;

  /** Hear about each change made here (not changes brought in from elsewhere). */
  onChange = (w: (c: Change) => void) => {
    this.writers.add(w);
    return () => this.writers.delete(w);
  };

  private commit(idx: Index, change?: Change) {
    this.st.setItem(KEY.index, JSON.stringify(idx));
    this.idx = idx;
    for (const l of this.listeners) l();
    if (change) for (const w of this.writers) w(change);
  }

  /** A strictly later time than any revision so far, so two changes in one millisecond still order. */
  private stamp(prev = 0): number {
    return Math.max(this.now(), prev + 1);
  }

  private touch(id: string, patch: Partial<Entry>) {
    this.commit({ ...this.idx, items: this.idx.items.map((e) => (e.id === id ? { ...e, ...patch, rev: this.stamp(e.rev) } : e)) }, { type: 'item', id });
  }

  private folders(folders: Folder[], items = this.idx.items) {
    this.commit({ ...this.idx, folders, items, foldersRev: this.stamp(this.idx.foldersRev) }, { type: 'folders' });
  }

  entry(id: string): Entry | undefined {
    return this.idx.items.find((e) => e.id === id);
  }

  // ---- experiments ----

  create(exp: Experiment, folder: string | null = null): string {
    const id = uid();
    const t = this.now();
    this.st.setItem(KEY.exp(id), JSON.stringify(exp));
    this.commit(
      {
        ...this.idx,
        items: [...this.idx.items, { id, title: exp.title, folder, created: t, updated: t, scenes: exp.scenes.length, rev: t }],
      },
      { type: 'item', id },
    );
    return id;
  }

  save(id: string, exp: Experiment) {
    if (!this.entry(id)) return;
    this.st.setItem(KEY.exp(id), JSON.stringify(exp));
    this.touch(id, { title: exp.title, scenes: exp.scenes.length, updated: this.now() });
  }

  /** The stored text of an experiment, as it is. */
  raw(id: string): string | null {
    try {
      return this.st.getItem(KEY.exp(id));
    } catch {
      return null;
    }
  }

  read(id: string): Experiment | null {
    try {
      const raw = this.st.getItem(KEY.exp(id));
      return raw ? checkExperiment(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  rename(id: string, title: string) {
    const exp = this.read(id);
    if (!exp || !title.trim()) return;
    this.save(id, { ...exp, title: title.trim() });
  }

  duplicate(id: string): string | null {
    const exp = this.read(id);
    const e = this.entry(id);
    if (!exp || !e) return null;
    const copy = this.create({ ...exp, title: t('{title} copy', { title: exp.title }) }, e.folder);
    const th = this.thumb(id);
    if (th) this.setThumb(copy, th);
    return copy;
  }

  move(id: string, folder: string | null) {
    this.touch(id, { folder });
  }

  /** Record (or clear) the public share link of an experiment. */
  setShare(id: string, share: string | null) {
    const e = this.entry(id);
    if (!e) return;
    const { share: _old, ...rest } = e;
    void _old;
    this.commit(
      { ...this.idx, items: this.idx.items.map((x) => (x.id === id ? { ...rest, ...(share ? { share } : {}), rev: this.stamp(e.rev) } : x)) },
      { type: 'item', id },
    );
  }

  remove(id: string) {
    const e = this.entry(id);
    this.st.removeItem(KEY.exp(id));
    this.st.removeItem(KEY.thumb(id));
    this.commit(
      { ...this.idx, items: this.idx.items.filter((x) => x.id !== id), removed: { ...this.idx.removed, [id]: this.stamp(e?.rev) } },
      { type: 'item', id },
    );
  }

  /** When it was deleted here, if it was. */
  removedAt(id: string): number | undefined {
    return this.idx.removed?.[id];
  }

  // ---- changes from elsewhere (sync): written as they are, heard by the interface, not echoed back ----

  /** Bring in an experiment as another device has it. False when its contents are not an experiment. */
  bringIn(e: Entry, data: string, thumb: string | null): boolean {
    try {
      if (!checkExperiment(JSON.parse(data))) return false;
    } catch {
      return false;
    }
    this.st.setItem(KEY.exp(e.id), data);
    if (thumb) this.setThumbRaw(e.id, thumb);
    else this.st.removeItem(KEY.thumb(e.id));
    const folder = e.folder && this.idx.folders.some((f) => f.id === e.folder) ? e.folder : null;
    const rest = this.idx.items.filter((x) => x.id !== e.id);
    const removed = { ...this.idx.removed };
    delete removed[e.id];
    this.commit({ ...this.idx, items: [...rest, { ...e, folder }], removed });
    return true;
  }

  /** Another device deleted it. */
  dropIn(id: string, rev: number) {
    this.st.removeItem(KEY.exp(id));
    this.st.removeItem(KEY.thumb(id));
    this.commit({ ...this.idx, items: this.idx.items.filter((x) => x.id !== id), removed: { ...this.idx.removed, [id]: rev } });
  }

  /** Another device's folder list. Experiments in folders that are gone move out of them. */
  foldersIn(folders: Folder[], rev: number) {
    const ids = new Set(folders.map((f) => f.id));
    this.commit({
      ...this.idx,
      folders,
      foldersRev: rev,
      items: this.idx.items.map((e) => (e.folder && !ids.has(e.folder) ? { ...e, folder: null } : e)),
    });
  }

  thumb(id: string): string | null {
    try {
      return this.st.getItem(KEY.thumb(id));
    } catch {
      return null;
    }
  }

  setThumb(id: string, url: string) {
    if (this.thumb(id) === url) return;
    if (this.setThumbRaw(id, url) && this.entry(id)) this.touch(id, {});
  }

  private setThumbRaw(id: string, url: string): boolean {
    try {
      this.st.setItem(KEY.thumb(id), url);
      return true;
    } catch {
      /* a missing picture is fine */
      return false;
    }
  }

  // ---- folders ----

  addFolder(name: string): string {
    const id = uid();
    this.folders([...this.idx.folders, { id, name: name.trim() || 'Folder' }]);
    return id;
  }

  renameFolder(id: string, name: string) {
    if (!name.trim()) return;
    this.folders(this.idx.folders.map((f) => (f.id === id ? { ...f, name: name.trim() } : f)));
  }

  /** Remove a folder; its experiments stay, outside any folder. */
  removeFolder(id: string) {
    const moved = this.idx.items.filter((e) => e.folder === id);
    this.folders(
      this.idx.folders.filter((f) => f.id !== id),
      this.idx.items.map((e) => (e.folder === id ? { ...e, folder: null, rev: this.stamp(e.rev) } : e)),
    );
    for (const e of moved) for (const w of this.writers) w({ type: 'item', id: e.id });
  }
}

export const library = new Library(typeof localStorage !== 'undefined' ? localStorage : memoryStorage());
