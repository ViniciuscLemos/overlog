import { describe, expect, it } from 'vitest';
import { restJustEnded } from '../src/lib/restAlert';

describe('rest alert', () => {
  it('goes off on the tick the countdown reaches zero', () => {
    expect(restJustEnded({ setId: 4, left: 900 }, { setId: 4, left: -100 })).toBe(true);
    expect(restJustEnded({ setId: 4, left: 1000 }, { setId: 4, left: 0 })).toBe(true);
  });

  it('only once', () => {
    expect(restJustEnded({ setId: 4, left: -100 }, { setId: 4, left: -1100 })).toBe(false);
    expect(restJustEnded({ setId: 4, left: 5000 }, { setId: 4, left: 4000 })).toBe(false);
  });

  it('stays quiet when another set was ticked or the workout was just opened', () => {
    // ticking the next set before the rest ended starts a new countdown, it isn't the end of one
    expect(restJustEnded({ setId: 4, left: 30_000 }, { setId: 5, left: 180_000 })).toBe(false);
    expect(restJustEnded({ setId: 4, left: 800 }, { setId: 5, left: -200 })).toBe(false);
    // opening a workout whose rest ended an hour ago
    expect(restJustEnded(null, { setId: 4, left: -3_600_000 })).toBe(false);
    // no set done yet
    expect(restJustEnded({ setId: undefined, left: 0 }, { setId: undefined, left: 0 })).toBe(false);
  });
});
