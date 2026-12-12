import { describe, expect, it } from 'vitest';
import { newExperiment } from '../sim/timeline';
import { Library, memoryStorage } from './library';
import { tutorialExperiment } from './tutorial';

describe('experiment library', () => {
  it('keeps experiments across a reload', () => {
    const st = memoryStorage();
    const a = new Library(st);
    const id = a.create({ ...newExperiment(), title: 'Acid base' });
    const b = new Library(st);
    expect(b.get().items.map((e) => e.title)).toEqual(['Acid base']);
    expect(b.read(id)?.title).toBe('Acid base');
  });

  it('saves, renames, duplicates and removes', () => {
    let t = 1;
    const lib = new Library(memoryStorage(), () => t++);
    const id = lib.create(newExperiment());
    lib.save(id, tutorialExperiment());
    expect(lib.entry(id)?.scenes).toBe(tutorialExperiment().scenes.length);
    expect(lib.entry(id)!.updated).toBeGreaterThan(lib.entry(id)!.created);
    lib.rename(id, 'Copper');
    expect(lib.read(id)?.title).toBe('Copper');
    const copy = lib.duplicate(id)!;
    expect(lib.read(copy)?.title).toBe('Copper copy');
    lib.remove(id);
    expect(lib.get().items.map((e) => e.id)).toEqual([copy]);
    expect(lib.read(id)).toBeNull();
  });

  it('removing a folder keeps what was in it', () => {
    const lib = new Library(memoryStorage());
    const f = lib.addFolder('Redox');
    const id = lib.create(newExperiment(), f);
    expect(lib.entry(id)?.folder).toBe(f);
    lib.removeFolder(f);
    expect(lib.get().folders).toEqual([]);
    expect(lib.entry(id)?.folder).toBeNull();
  });

  it('brings in the old single autosave', () => {
    const st = memoryStorage();
    st.setItem('chem-sandbox:exp', JSON.stringify({ ...newExperiment(), title: 'Old one' }));
    const lib = new Library(st);
    expect(lib.get().items.map((e) => e.title)).toEqual(['Old one']);
    expect(st.getItem('chem-sandbox:exp')).toBeNull();
  });

  it('ignores a damaged index', () => {
    const st = memoryStorage();
    st.setItem('chem-sandbox:library', '{"folders": 3');
    expect(new Library(st).get()).toEqual({ folders: [], items: [] });
  });
});
