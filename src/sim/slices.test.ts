import { describe, expect, it } from 'vitest';
import mut from '../../examples/mutarotation.json';
import { runScript } from '../api/script';
import { atBy, Timeline } from './timeline';

describe('replay in slices', () => {
  it('stops at the deadline and carries on to the same bench', () => {
    const exp = runScript(mut as never).lab.experiment;
    const last = 2;
    const whole = new Timeline().at(exp, last, 600);
    const tl = new Timeline();
    let w = null;
    let slices = 0;
    const left0 = tl.pending(exp, last, 600);
    while (!w) {
      w = atBy(tl, exp, last, 600, performance.now() + 5);
      slices++;
      if (!w) expect(tl.pending(exp, last, 600)).toBeLessThan(left0);
    }
    expect(slices).toBeGreaterThan(1);
    expect(tl.pending(exp, last, 600)).toBe(0);
    expect(JSON.stringify(w)).toBe(JSON.stringify(whole));
  }, 60000);
});
