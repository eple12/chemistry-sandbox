import { describe, expect, it } from 'vitest';
import { checkExperiment } from './validate';
import { newExperiment } from './timeline';

describe('name tags', () => {
  it('keep whole ids once, and drop anything else', () => {
    const e = checkExperiment({ ...newExperiment(), nameTags: [3, 3, 'x', 1.5, 7] });
    expect(e?.nameTags).toEqual([3, 7]);
    expect('nameTags' in (checkExperiment({ ...newExperiment(), nameTags: [] }) ?? {})).toBe(false);
  });
});
