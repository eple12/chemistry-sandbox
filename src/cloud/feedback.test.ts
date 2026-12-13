import { describe, expect, it } from 'vitest';
import { draftProblems, type FeedbackDraft } from './feedback';

const draft = (p: Partial<FeedbackDraft>): FeedbackDraft => ({ kind: 'bug', title: '', what: '', how: '', expect: '', ...p });

describe('feedback drafts', () => {
  it('a bug report needs a title, what happened and how to make it happen again', () => {
    expect(draftProblems(draft({}))).toEqual(['title', 'what', 'how']);
    const ok = draft({ title: '비커가 비어요', what: '250 mL 비커에 물을 넣고 옮기면 비커가 비어 있습니다.', how: '1. 비커를 놓습니다 2. 물을 넣습니다 3. 끌어 옮깁니다' });
    expect(draftProblems(ok)).toEqual([]);
    // what it should have done may be left out
    expect(draftProblems({ ...ok, expect: '' })).toEqual([]);
  });
  it('a few words are not enough, and spaces do not count', () => {
    expect(draftProblems(draft({ title: 'abcd', what: 'too short' + ' '.repeat(30), how: 'x'.repeat(20) }))).toEqual(['what']);
  });
  it('an update suggestion needs the feature and what it is for', () => {
    expect(draftProblems(draft({ kind: 'idea', title: '뷰렛 적정', what: '뷰렛을 스탠드에 걸고 한 방울씩 떨어뜨리고 싶습니다', how: '산염기 적정 수업에서 종말점을 찾을 때' }))).toEqual([]);
  });
});
