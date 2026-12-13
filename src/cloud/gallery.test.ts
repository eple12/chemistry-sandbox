import { describe, expect, it } from 'vitest';
import { galleryOrder, matches, type Post } from './gallery';

const post = (p: Partial<Post>): Post => ({ id: 'x', owner: 'u', by: 'Minsu Kim', title: 'Glucose mutarotation', scenes: 1, thumb: null, at: 0, pinned: false, folder: null, handle: 'minsu_k', ...p });

describe('gallery', () => {
  it('finds by title and by name, every word, any case', () => {
    expect(matches(post({}), 'minsu GLUCOSE')).toBe(true);
    expect(matches(post({}), 'kim')).toBe(true);
    expect(matches(post({}), '@minsu_k')).toBe(true);
    expect(matches(post({}), 'glucose titration')).toBe(false);
    expect(matches(post({ by: '김민수', title: '중화 적정' }), '민수 적정')).toBe(true);
    expect(matches(post({}), '  ')).toBe(true);
  });
  it('puts pinned posts first, then the newest', () => {
    const list = [post({ id: 'old', at: 1 }), post({ id: 'new', at: 3 }), post({ id: 'pin', at: 0, pinned: true })];
    expect(list.sort(galleryOrder).map((p) => p.id)).toEqual(['pin', 'new', 'old']);
  });
});
