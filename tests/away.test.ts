import { describe, expect, it } from 'vitest';
import { catchingUp, returnDay } from '../src/away';
import { reviewLimitMinutes } from '../src/course';
import { Lesson } from '../src/lesson';
import type { Pause } from '../src/pause';
import { applyAnswer, createCard, type Card } from '../src/schedule';

const jan = (d: number) => `2027-01-${String(d).padStart(2, '0')}`;
const day = (key: string) => new Date(`${key}T12:00:00`);
const pause = (start: string, end?: string): Pause => ({ id: start, start, ...(end ? { end } : {}), updatedAt: 1 });
const card = (id: string, due: string, reviewed = jan(1)): Card => {
  const made = createCard(id, day(reviewed), 'understand');
  return { ...made, introducedAt: day(reviewed), fsrs: { ...made.fsrs, due: day(due) } };
};
const none = new Set<string>();

describe('the day of coming back', () => {
  it('needs three days away, not two', () => {
    expect(returnDay([jan(1), jan(4)], jan(4))).toBeUndefined(); // the 2nd and 3rd
    expect(returnDay([jan(1), jan(5)], jan(5))).toBe(jan(5));
    expect(returnDay([jan(1)], jan(4))).toBeUndefined();
    expect(returnDay([jan(1)], jan(5))).toBe(jan(5));
  });

  it('is the later day of the latest break, and stays after it', () => {
    expect(returnDay([jan(1), jan(8), jan(9), jan(10)], jan(11))).toBe(jan(8));
    expect(returnDay([jan(1), jan(8), jan(20)], jan(21))).toBe(jan(20));
  });

  it('does not count paused days', () => {
    expect(returnDay([jan(1), jan(17)], jan(17), [pause(jan(2), jan(17))])).toBeUndefined();
    expect(returnDay([jan(1), jan(17)], jan(17), [pause(jan(2), jan(15))])).toBeUndefined(); // two days after
    expect(returnDay([jan(1), jan(17)], jan(17), [pause(jan(2), jan(14))])).toBe(jan(17));
    // Days away before and after a pause add up; a pause reaching outside the gap counts only inside it.
    expect(returnDay([jan(1), jan(9)], jan(9), [pause(jan(3), jan(7))])).toBe(jan(9));
    expect(returnDay([jan(5), jan(9)], jan(9), [pause(jan(1), jan(7))])).toBeUndefined();
    expect(returnDay([jan(5)], jan(20), [pause(jan(6))])).toBeUndefined();
  });

  it('ignores lessons after today, and finds none with no lessons', () => {
    expect(returnDay([], jan(20))).toBeUndefined();
    expect(returnDay([jan(10), jan(11)], jan(9))).toBeUndefined(); // the clock is set back before them all
    expect(returnDay([jan(1), jan(2), jan(30)], jan(3))).toBeUndefined();
  });
});

describe('catching up', () => {
  const days = [jan(1), jan(15)];
  const backlog = card('p001', jan(3));

  it('lasts while something due by the return is still due', () => {
    expect(catchingUp([backlog], days, jan(15), [], none)).toBe(true);
    expect(catchingUp([backlog], days, jan(18), [], none)).toBe(true);
    const answered = applyAnswer(backlog, true, 'tiles', day(jan(15)));
    expect(catchingUp([answered], days, jan(15), [], none)).toBe(false);
    expect(catchingUp([applyAnswer(backlog, false, 'tiles', day(jan(15)))], days, jan(16), [], none)).toBe(false);
  });

  it('leaves out cards due later, hidden, or not introduced', () => {
    expect(catchingUp([card('p001', jan(16))], days, jan(17), [], none)).toBe(false);
    expect(catchingUp([backlog], days, jan(15), [], new Set(['p001']))).toBe(false);
    expect(catchingUp([createCard('p002', day(jan(1)))], days, jan(15), [], none)).toBe(false);
  });

  it('uses the day after pauses', () => {
    // Not due when the pause began on the 2nd, so the pause moves it past the return.
    expect(catchingUp([backlog], [jan(1), jan(20)], jan(20), [], none)).toBe(true);
    expect(catchingUp([card('p001', jan(6))], [jan(1), jan(20)], jan(20), [pause(jan(2), jan(17))], none)).toBe(false);
  });

  it('gives a review of 10 minutes or less after two weeks away with 100 cards due', () => {
    const cards = Array.from({ length: 100 }, (_, i) => card(`p${String(i + 1).padStart(3, '0')}`, jan(3)));
    expect(catchingUp(cards, days, jan(15), [], none)).toBe(true);
    let now = day(jan(15)).getTime();
    const lesson = new Lesson(cards, 'full', () => new Date(now), none, { limitMinutes: 10 });
    let asked = 0;
    while (lesson.next() !== null) { now += 20_000; asked++; }
    expect(asked).toBe(30);
    expect(lesson.minutes()).toBeLessThanOrEqual(10);
    expect(lesson.dueRemaining()).toBe(70);
  });

  it('adds no new phrase once a catch-up review is past 7 minutes', () => {
    const due = Array.from({ length: 3 }, (_, i) => card(`p00${i + 1}`, jan(3)));
    const fresh = createCard('p050', day(jan(1)));
    const asked = (seconds: number, noNewAfterMinutes?: number) => {
      let now = day(jan(15)).getTime();
      const lesson = new Lesson([...due, fresh], 'full', () => new Date(now), none,
        { limitMinutes: 10, ...(noNewAfterMinutes ? { noNewAfterMinutes } : {}) });
      const ids: string[] = [];
      for (let id = lesson.next(); id !== null; id = lesson.next()) { ids.push(id); now += seconds * 1000; }
      return ids;
    };
    expect(asked(150, 7)).toEqual(['p001', 'p002', 'p003']); // 7.5 minutes used
    expect(asked(140, 7)).toEqual(['p001', 'p002', 'p003', 'p050']); // 7 minutes is not over
    expect(asked(150)).toEqual(['p001', 'p002', 'p003', 'p050']); // not catching up
  });

  it('allows 10 minutes of lesson review, or 8 in the first lesson', () => {
    expect([reviewLimitMinutes(1), reviewLimitMinutes(2)]).toEqual([5, 7]);
    expect([reviewLimitMinutes(1, true), reviewLimitMinutes(2, true)]).toEqual([8, 10]);
  });
});
