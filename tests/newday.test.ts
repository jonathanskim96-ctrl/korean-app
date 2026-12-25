import { describe, expect, it } from 'vitest';
import { newDayWatcher, pendingTalk } from '../src/newday';

describe('new day', () => {
  it('fires once when the local day has changed', () => {
    let now = new Date(2027, 0, 4, 23, 0);
    let fired = 0;
    const check = newDayWatcher(() => now, () => { fired++; });
    check();
    now = new Date(2027, 0, 5, 0, 1);
    check();
    check();
    expect(fired).toBe(1);
  });
  it('asks about the latest line only if unanswered', () => {
    const t = { id: 2, day: '2027-01-04', phraseId: 'p001', used: null };
    expect(pendingTalk([t], '2027-01-05')).toBe(2);
    expect(pendingTalk([t, { ...t, id: 3, day: '2027-01-05', used: true }], '2027-01-06')).toBeUndefined();
  });
  it('does not ask about a line saved today', () => {
    const t = { id: 2, day: '2027-01-04', phraseId: 'p001', used: null };
    expect(pendingTalk([t], '2027-01-04')).toBeUndefined();
    expect(pendingTalk([t], '2027-01-05')).toBe(2);
  });
  it("still asks about yesterday's line after one is saved today", () => {
    const yesterday = { id: 2, day: '2027-01-04', phraseId: 'p001', used: null };
    const today = { id: 3, day: '2027-01-05', phraseId: 'p002', used: null };
    expect(pendingTalk([yesterday, today], '2027-01-05')).toBe(2);
    expect(pendingTalk([{ ...yesterday, used: true }, today], '2027-01-05')).toBeUndefined();
  });
});
