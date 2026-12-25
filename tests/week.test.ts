import { describe, expect, it } from 'vitest';
import { addDays, dayKey, weekStart } from '../src/dates';
import { linesUsed, weekView } from '../src/week';

const full = (day: string) => ({ day, kind: 'full' as const });
const statuses = (v: ReturnType<typeof weekView>) => v.days.map((d) => d.status);

describe('week', () => {
  it('runs Monday to Sunday, across a year boundary', () => {
    const v = weekView([], new Date(2027, 0, 3, 23, 59));
    expect(v.days[0]!.day).toBe('2026-12-28');
    expect(v.days[6]!.day).toBe('2027-01-03');
  });
  it('counts full and short lessons, and uses skip days automatically', () => {
    const v = weekView([full('2027-02-01'), { day: '2027-02-02', kind: 'short' }], new Date(2027, 1, 6));
    expect(statuses(v)).toEqual(['done', 'done', 'skip', 'skip', 'missed', 'today', 'upcoming']);
    expect(v).toMatchObject({ skipsUsed: 2, skipsLeft: 0 });
  });
  it('resets skip days each week', () => {
    const v = weekView([full('2027-02-01')], new Date(2027, 1, 8));
    expect(v.skipsLeft).toBe(2);
  });
  it('ignores days before first use', () => {
    expect(statuses(weekView([full('2027-02-04')], new Date(2027, 1, 5))).slice(0, 4))
      .toEqual(['before', 'before', 'before', 'done']);
    expect(weekView([], new Date(2027, 1, 5)).skipsUsed).toBe(0);
    expect(weekView([], new Date(2027, 1, 5), 2, '2027-02-04').skipsUsed).toBe(1);
  });
  it('handles DST and month boundaries', () => {
    for (const d of [new Date(2027, 2, 14, 23, 30), new Date(2027, 10, 7, 0, 30), new Date(2027, 1, 28)]) {
      const days = weekView([], d).days.map((x) => x.day);
      expect(new Set(days).size).toBe(7);
      expect(weekStart(d).getDay()).toBe(1);
      expect(days[6]).toBe(dayKey(d));
    }
    expect(dayKey(addDays(new Date(2027, 2, 13, 23, 30), 1))).toBe('2027-03-14');
  });
});

describe('lines used this week', () => {
  const talk = (day: string, used: boolean | null) => ({ day, used });

  it('counts only those used, from Monday to Sunday', () => {
    const talks = [
      talk('2027-01-31', true), // the Sunday before
      talk('2027-02-01', true), talk('2027-02-07', true), talk('2027-02-03', true),
      talk('2027-02-02', false), talk('2027-02-04', null),
      talk('2027-02-08', true), // the Monday after
    ];
    expect(linesUsed(talks, new Date(2027, 1, 4))).toBe(3);
    expect(linesUsed(talks, new Date(2027, 1, 1, 0, 0))).toBe(3);
    expect(linesUsed(talks, new Date(2027, 1, 7, 23, 59))).toBe(3);
    expect(linesUsed(talks, new Date(2027, 1, 8))).toBe(1);
    expect(linesUsed([], new Date(2027, 1, 4))).toBe(0);
  });
});
