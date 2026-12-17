import { describe, expect, it } from 'vitest';
import { BANG, CHEW, DOG, HEART, ICON_ACT, ICON_FIGHT, ICON_ITEM, ICON_MERCY, LABEL, STAT } from './battle';

describe('encounter art', () => {
  it.each([
    ['heart', HEART],
    ['bubble', BANG],
    ['dog', DOG],
    ['chew', CHEW],
    ['fight icon', ICON_FIGHT],
    ['act icon', ICON_ACT],
    ['item icon', ICON_ITEM],
    ['mercy icon', ICON_MERCY],
    ...Object.entries(STAT).map(([k, rows]) => [`${k} figures`, rows] as [string, string[]]),
    ...Object.entries(LABEL).map(([k, rows]) => [`${k} label`, rows] as [string, string[]]),
  ])('%s is a full rectangle', (_, rows) => {
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
  });
});
