import { describe, expect, it } from 'vitest';
import { balance, earnedInMonth, lessonReward, MONTH_CAP_CENTS, spendProblem, type RewardRecord } from '../src/fund';

const row = (cents: number, day = '2027-01-04', kind: 'earned' | 'spent' = 'earned'): RewardRecord =>
  ({ uid: `${kind}:${day}:${cents}`, at: new Date(2027, 0, 4), day, kind, cents });
const lessons = (n: number) => Array.from({ length: n }, () => row(300));

describe('coffee fund', () => {
  it('pays $3, then only what is left of $65, then nothing', () => {
    expect(MONTH_CAP_CENTS).toBe(6500);
    expect(lessonReward([], '2027-01-04')).toBe(300);
    expect(earnedInMonth(lessons(21), '2027-01')).toBe(6300);
    expect(lessonReward(lessons(21), '2027-01-31')).toBe(200);
    expect(lessonReward([...lessons(21), row(200)], '2027-01-31')).toBe(0);
    // Two offline devices together can pass the cap. Nothing is taken back.
    expect(lessonReward(lessons(30), '2027-01-31')).toBe(0);
  });
  it('starts again in a new month and a new year, and spending does not free up room', () => {
    const full = [...lessons(21), row(200)];
    expect(lessonReward(full, '2027-02-01')).toBe(300);
    expect(lessonReward(full, '2028-01-04')).toBe(300);
    expect(lessonReward([...full, row(6000, '2027-01-05', 'spent')], '2027-01-06')).toBe(0);
  });
  it('refuses zero, negatives, fractions, and more than the balance', () => {
    const rewards = [row(600), row(100, '2027-01-05', 'spent')];
    expect(balance(rewards)).toBe(500);
    for (const cents of [0, -100, 1.5, NaN, 501]) expect(spendProblem(rewards, cents), String(cents)).not.toBeNull();
    expect(spendProblem(rewards, 500)).toBeNull();
  });
});
