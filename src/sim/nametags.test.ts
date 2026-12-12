import { describe, expect, it } from 'vitest';
import { checkExperiment } from './validate';
import { newExperiment } from './timeline';

describe('name tags', () => {
  it('keep whole ids once, and drop anything else', () => {
    const e = checkExperiment({ ...newExperiment(), nameTags: [3, 3, 'x', 1.5, 7] });
    expect(e?.nameTags).toEqual([3, 7]);
    expect('nameTags' in (checkExperiment({ ...newExperiment(), nameTags: [] }) ?? {})).toBe(false);
  });

  it('names: whole-number ids to trimmed text, blanks and junk dropped', () => {
    const e = checkExperiment({ ...newExperiment(), names: { '3': '  my flask ', '4': '', x: 'no', '5': 7, '6': 'y'.repeat(60) } });
    expect(e?.names).toEqual({ '3': 'my flask', '6': 'y'.repeat(40) });
    expect('names' in (checkExperiment({ ...newExperiment(), names: ['a'] }) ?? {})).toBe(false);
  });
});
