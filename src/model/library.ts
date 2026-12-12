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
}

export interface Index {
  folders: Folder[];
  items: Entry[];
}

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
          }));
        this.idx = { folders, items };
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

  private commit(idx: Index) {
    this.st.setItem(KEY.index, JSON.stringify(idx));
    this.idx = idx;
    for (const l of this.listeners) l();
  }

  entry(id: string): Entry | undefined {
    return this.idx.items.find((e) => e.id === id);
  }

  // ---- experiments ----

  create(exp: Experiment, folder: string | null = null): string {
    const id = uid();
    const t = this.now();
    this.st.setItem(KEY.exp(id), JSON.stringify(exp));
    this.commit({
      ...this.idx,
      items: [...this.idx.items, { id, title: exp.title, folder, created: t, updated: t, scenes: exp.scenes.length }],
    });
    return id;
  }

  save(id: string, exp: Experiment) {
    if (!this.entry(id)) return;
    this.st.setItem(KEY.exp(id), JSON.stringify(exp));
    const t = this.now();
    this.commit({
      ...this.idx,
      items: this.idx.items.map((e) => (e.id === id ? { ...e, title: exp.title, scenes: exp.scenes.length, updated: t } : e)),
    });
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
    this.commit({ ...this.idx, items: this.idx.items.map((e) => (e.id === id ? { ...e, folder } : e)) });
  }

  remove(id: string) {
    this.st.removeItem(KEY.exp(id));
    this.st.removeItem(KEY.thumb(id));
    this.commit({ ...this.idx, items: this.idx.items.filter((e) => e.id !== id) });
  }

  thumb(id: string): string | null {
    try {
      return this.st.getItem(KEY.thumb(id));
    } catch {
      return null;
    }
  }

  setThumb(id: string, url: string) {
    try {
      this.st.setItem(KEY.thumb(id), url);
    } catch {
      /* a missing picture is fine */
    }
  }

  // ---- folders ----

  addFolder(name: string): string {
    const id = uid();
    this.commit({ ...this.idx, folders: [...this.idx.folders, { id, name: name.trim() || 'Folder' }] });
    return id;
  }

  renameFolder(id: string, name: string) {
    if (!name.trim()) return;
    this.commit({ ...this.idx, folders: this.idx.folders.map((f) => (f.id === id ? { ...f, name: name.trim() } : f)) });
  }

  /** Remove a folder; its experiments stay, outside any folder. */
  removeFolder(id: string) {
    this.commit({
      folders: this.idx.folders.filter((f) => f.id !== id),
      items: this.idx.items.map((e) => (e.folder === id ? { ...e, folder: null } : e)),
    });
  }
}

export const library = new Library(typeof localStorage !== 'undefined' ? localStorage : memoryStorage());
