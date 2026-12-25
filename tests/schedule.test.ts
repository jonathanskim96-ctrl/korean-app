import { describe, expect, it } from 'vitest';
import { buildQueue, Lesson } from '../src/lesson';
import { applyAnswer, createCard, createFixCard, isDue, markUsed, type Card } from '../src/schedule';
import { addDays } from '../src/dates';

const t0 = new Date(2027, 0, 31, 9, 0);
const fakeClock = () => {
  let now = t0.getTime();
  return { clock: () => new Date(now), pass: (min: number) => { now += min * 60000; } };
};

describe('schedule', () => {
  it('goes from tiles to keyboard to Recall', () => {
    let c = createCard('p001', t0, 'understand');
    let now = t0;
    for (let i = 0; i < 3; i++) {
      expect(c.mode).toBe('tiles');
      c = applyAnswer(c, true, 'tiles', now);
      now = c.fsrs.due;
    }
    expect(c).toMatchObject({ mode: 'keyboard', stage: 'understand' });
    c = applyAnswer(c, true, 'keyboard', now);
    expect(c).toMatchObject({ stage: 'recall', confirmed: true });
  });
  it('a perfect card reaches Recall a week after it starts, then spacing is uncapped', () => {
    let c = createCard('p001', t0, 'understand');
    let now = t0;
    const days: number[] = [];
    for (const mode of ['tiles', 'tiles', 'tiles', 'keyboard'] as const) {
      days.push(Math.round((addDays(now, 0).getTime() - addDays(t0, 0).getTime()) / 86_400_000));
      c = applyAnswer(c, true, mode, now);
      now = c.fsrs.due;
    }
    expect(days).toEqual([0, 1, 4, 7]);
    expect(c.stage).toBe('recall');
    expect(c.fsrs.due.getTime()).toBeGreaterThan(addDays(t0, 7 + 3 + 1).getTime());
  });
  it('needs three consecutive tile answers', () => {
    let c = createCard('p001', t0, 'understand');
    for (const ok of [true, true, false, true, true]) c = applyAnswer(c, ok, 'tiles', t0);
    expect(c).toMatchObject({ mode: 'tiles', tileStreak: 2 });
  });
  it('a wrong keyboard answer does not promote', () => {
    const c = applyAnswer(createCard('p', t0, 'understand', 'keyboard'), false, 'keyboard', t0);
    expect(c).toMatchObject({ stage: 'understand', confirmed: false, mode: 'keyboard' });
  });
  it('a new card answered by tiles becomes Understand', () => {
    expect(applyAnswer(createCard('p', t0), true, 'tiles', t0).stage).toBe('understand');
  });
  it('Used only comes from markUsed, and is still reviewed', () => {
    let c = markUsed(createCard('p', t0, 'recall', 'keyboard'), t0);
    c = applyAnswer(c, true, 'keyboard', t0);
    expect(c.stage).toBe('used');
    expect(isDue(c, c.fsrs.due)).toBe(true);
  });
  it('is due by local day, across month, year, and DST', () => {
    for (const start of [new Date(2027, 0, 31, 23, 50), new Date(2026, 11, 31, 23, 50), new Date(2027, 2, 13, 23, 50)]) {
      const c = createFixCard('fix-1', start);
      expect(isDue(c, start)).toBe(false);
      expect(isDue(c, addDays(start, 1))).toBe(true);
    }
    const c = applyAnswer(createCard('p', t0), false, 'tiles', t0);
    expect(isDue(c, t0)).toBe(false);
    expect(isDue(c, addDays(t0, 1))).toBe(true);
  });
});

describe('lesson', () => {
  const due: Card = { ...createFixCard('p050', addDays(t0, -3)) };
  const understand = createCard('p002', t0, 'understand');
  const fresh = Array.from({ length: 8 }, (_, i) => createCard(`p1${i}`, t0, 'new'));
  const cards = [...fresh, understand, due];

  it('orders due, then Understand, then up to 5 new', () => {
    expect(buildQueue(cards, t0)).toEqual(['p050', 'p002', 'p10', 'p11', 'p12', 'p13', 'p14']);
    expect(buildQueue(cards, t0, new Set(['p050']))[0]).toBe('p002');
  });
  it.each([['full', 7], ['short', 5]] as const)('%s review stops at %i minutes, between cards', (kind, limit) => {
    const f = fakeClock();
    const l = new Lesson(cards, kind, f.clock);
    f.pass(limit - 0.1);
    expect(l.next()).toBe('p050');
    f.pass(0.2);
    expect(l.next()).toBeNull();
  });
  it('brings an asked card back once, before new cards', () => {
    const l = new Lesson(cards, 'full', fakeClock().clock);
    expect(l.next()).toBe('p050');
    l.askLater('p050');
    expect([l.next(), l.next()]).toEqual(['p002', 'p050']);
    l.askLater('p050');
    expect(l.next()).toBe('p10');
  });
  it('repeats a waiting Understand card before any New card', () => {
    const l = new Lesson([understand, ...fresh], 'full', fakeClock().clock);
    l.askLater(l.next()!);
    expect(l.next()).toBe('p002');
    expect(l.next()).toBe('p10');
  });
  it('leaves an asked card for the next lesson when nothing is in between', () => {
    const l = new Lesson([due], 'full', fakeClock().clock);
    l.askLater(l.next()!);
    expect(l.next()).toBeNull();
    expect(new Lesson([due], 'full', fakeClock().clock).next()).toBe('p050');
  });
});
