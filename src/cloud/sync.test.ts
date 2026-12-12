import { describe, expect, it } from 'vitest';
import { Library, memoryStorage } from '../model/library';
import { newExperiment } from '../sim/timeline';
import { merge, outgoing, type Remote, type RemoteFolders, type RemoteItem } from './sync';

function memoryRemote() {
  const items = new Map<string, RemoteItem>();
  let folders: RemoteFolders | null = null;
  const r: Remote & { items_: typeof items } = {
    items_: items,
    items: async () => [...items.values()].map((x) => ({ ...x })),
    put: async (i) => void items.set(i.id, { ...i }),
    folders: async () => folders,
    putFolders: async (f) => void (folders = f),
  };
  return r;
}

let clock = 1000;
const lib = () => new Library(memoryStorage(), () => (clock += 10));
const exp = (title: string) => ({ ...newExperiment(), title });

describe('cloud sync', () => {
  it('sends what is here and brings it to another browser', async () => {
    const remote = memoryRemote();
    const a = lib();
    const f = a.addFolder('Acids');
    const id = a.create(exp('Titration'), f);
    a.setThumb(id, 'data:pic');
    expect(await merge(a, remote)).toEqual({ pulled: 0, pushed: 1 });

    const b = lib();
    expect(await merge(b, remote)).toEqual({ pulled: 1, pushed: 0 });
    expect(b.get().folders.map((x) => x.name)).toEqual(['Acids']);
    expect(b.entry(id)).toMatchObject({ title: 'Titration', folder: f });
    expect(b.read(id)!.title).toBe('Titration');
    expect(b.thumb(id)).toBe('data:pic');
  });

  it('keeps the later change and carries deletions', async () => {
    const remote = memoryRemote();
    const a = lib();
    const keep = a.create(exp('Keep'));
    const gone = a.create(exp('Gone'));
    await merge(a, remote);
    const b = lib();
    await merge(b, remote);

    b.save(keep, exp('Keep, edited on b'));
    await remote.put(outgoing(b, keep)!);
    a.remove(gone);
    await merge(a, remote);
    expect(a.read(keep)!.title).toBe('Keep, edited on b');
    expect(remote.items_.get(gone)!.deleted).toBe(true);

    await merge(b, remote);
    expect(b.entry(gone)).toBeUndefined();
    // and it does not come back from b
    await merge(b, remote);
    await merge(a, remote);
    expect(a.entry(gone)).toBeUndefined();
  });

  it('refuses contents that are not an experiment', async () => {
    const remote = memoryRemote();
    await remote.put({ id: 'x', rev: 5, title: 'Bad', data: '{"not":1}' });
    const a = lib();
    expect((await merge(a, remote)).pulled).toBe(0);
    expect(a.entry('x')).toBeUndefined();
  });
});
