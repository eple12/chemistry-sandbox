import { describe, expect, it } from 'vitest';
import { Lab } from '../api/lab';
import { readExperimentFile } from './files';

const file = (v: unknown) => new File([typeof v === 'string' ? v : JSON.stringify(v)], 'x.json');

describe('open file', () => {
  it('reads an experiment file', async () => {
    const exp = new Lab().title('Plain').toJSON();
    const back = await readExperimentFile(file(exp));
    expect(typeof back).toBe('object');
    expect((back as { title: string }).title).toBe('Plain');
  });

  it('builds an experiment from a script', async () => {
    const back = await readExperimentFile(
      file({
        title: 'From a script',
        scenes: [{ length: 30, steps: [{ do: 'place', kind: 'beaker', variant: '250', as: 'b' }, { do: 'add', obj: 'b', reagent: 'water', amount: 100 }] }],
      }),
    );
    expect(typeof back).toBe('object');
    const exp = back as Exclude<typeof back, string>;
    expect(exp.title).toBe('From a script');
    expect(exp.scenes[0].ops.map((o) => o.type)).toEqual(['place', 'add']);
  });

  it('says where a script goes wrong', async () => {
    const back = await readExperimentFile(file({ scenes: [{ steps: [{ do: 'add', obj: 'nothing', reagent: 'water', amount: 5 }] }] }));
    expect(typeof back).toBe('string');
    expect(back).toMatch(/scenes\[0\]\.steps\[0\] \(add\)/);
  });

  it('refuses anything else', async () => {
    expect(await readExperimentFile(file('not json'))).toBe('Not an experiment file');
    expect(await readExperimentFile(file({ hello: 1 }))).toBe('Not an experiment file');
    expect(await readExperimentFile(file({ scenes: [] }))).toBe('Not an experiment file');
  });
});
