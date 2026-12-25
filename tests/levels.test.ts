import { describe, expect, it } from 'vitest';
import { unitPhrases } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { countStages, LEVELS, mapIsOpen, stageOf, STAGES, type StageCounts } from '../src/levels';
import { answerSpot, finishCheck, nextStep, rate, startCheck } from '../src/check';
import type { Pause } from '../src/pause';
import { applyAnswer, createCard, createConfirmCard, createFixCard, introduceUnrated, markUsed } from '../src/schedule';
import { UNITS } from '../src/content';
import { addDayKey } from '../src/dates';
import { phrase } from './fixtures';

const now = new Date(2027, 0, 4, 12);
const counts = (n: Partial<StageCounts>): StageCounts => ({ new: 0, understand: 0, recall: 0, used: 0, ...n });
const sum = (c: StageCounts) => STAGES.reduce((total, s) => total + c[s], 0);

describe('stageOf', () => {
  it('follows how the app moves a card', () => {
    const fresh = createCard('a', now);
    expect(stageOf(undefined)).toBe('new');
    expect(stageOf(fresh)).toBe('new');
    expect(stageOf(introduceUnrated(fresh, now))).toBe('new'); // "Mine may be right" on a new item
    expect(stageOf(applyAnswer(fresh, false, 'tiles', now))).toBe('new');
    const understood = applyAnswer(fresh, true, 'tiles', now);
    expect(stageOf(understood)).toBe('understand');
    const recalled = applyAnswer(understood, true, 'keyboard', now);
    expect(stageOf(recalled)).toBe('recall');
    expect(stageOf(applyAnswer(recalled, false, 'keyboard', now))).toBe('recall'); // a later miss keeps it
    expect(stageOf(markUsed(recalled, now))).toBe('used');
    expect(stageOf(applyAnswer(markUsed(recalled, now), false, 'keyboard', now))).toBe('used');
    expect(stageOf(createFixCard('fix-a', now))).toBe('understand');
  });

  it('keeps a quick check skip in Understand until typed, and returns it to New on a miss', () => {
    const skipped = createConfirmCard('a', now);
    expect(stageOf(skipped)).toBe('understand');
    expect(stageOf(applyAnswer(skipped, true, 'keyboard', now))).toBe('recall');
    expect(stageOf(applyAnswer(skipped, false, 'keyboard', now))).toBe('new');
    expect(stageOf(applyAnswer(markUsed(skipped, now), false, 'keyboard', now))).toBe('new');
  });

  it('counts "I can say it" in the starting check as Recall only once it was typed', () => {
    let state = startCheck(PHRASES, 1);
    for (let step = nextStep(state); step.kind === 'rate'; step = nextStep(state)) {
      state = rate(state, step.phraseId, 'say', PHRASES);
    }
    const [passed, failed] = state.spot!;
    for (const id of state.spot!) state = answerSpot(state, id, id !== failed);
    const cards = new Map(finishCheck(state, PHRASES, now).cards.map((c) => [c.phraseId, c]));
    expect(stageOf(cards.get(passed!))).toBe('recall');
    expect(stageOf(cards.get(failed!))).toBe('understand');
    const unchecked = state.order.find((id) => !state.spot!.includes(id))!;
    expect(stageOf(cards.get(unchecked))).toBe('understand');
  });
});

describe('countStages', () => {
  const items = [
    phrase('a', 1, '가'), phrase('b', 1, '나'), phrase('c', 2, '다', { level: 2 }),
    phrase('d', 1, '라'), phrase('fix-1', 0, '마'), phrase('fix-2', 0, '바'),
  ];
  const cards = [
    { ...createCard('a', now), stage: 'used' as const },
    createCard('c', now, 'recall'),
    createCard('d', now, 'recall'),
    createFixCard('fix-1', now),
    createCard('from-a-newer-build', now, 'used'),
  ];

  it('counts each visible item once, with Fix list cards apart', () => {
    const map = countStages(items, cards, new Set(['d', 'fix-2']));
    expect(map.levels[1]).toEqual(counts({ used: 1, new: 1 }));
    expect(map.levels[2]).toEqual(counts({ recall: 1 }));
    for (const level of [3, 4, 5, 6] as const) expect(map.levels[level]).toEqual(counts({}));
    expect(map.fixes).toEqual(counts({ understand: 1 }));
  });

  it('adds up to every built-in phrase and course item', () => {
    const all = [...PHRASES, ...unitPhrases(UNITS)];
    const hidden = new Set([all[0]!.id, all.at(-1)!.id]);
    const map = countStages(all, [createCard(all[0]!.id, now), createCard(all[1]!.id, now, 'recall')], hidden);
    expect(LEVELS.reduce((total, l) => total + sum(map.levels[l]), 0)).toBe(all.length - 2);
    expect(sum(map.fixes)).toBe(0);
  });
});

describe('mapIsOpen', () => {
  const first = '2027-01-01';
  const day = (n: number) => addDayKey(first, n);
  const pause = (start: number, end?: number): Pause =>
    ({ id: `${start}`, start: day(start), ...(end === undefined ? {} : { end: day(end) }), updatedAt: 1 });
  const opens = (pauses: Pause[] = []) =>
    Array.from({ length: 200 }, (_, n) => n).find((n) => mapIsOpen(first, day(n), pauses));

  it('opens 70 days after first use', () => {
    expect(mapIsOpen(first, day(69))).toBe(false);
    expect(mapIsOpen(first, day(70))).toBe(true);
    expect(day(70)).toBe('2027-03-12'); // across a clock change in the US
  });

  it('does not count paused days, and counts none twice', () => {
    expect(opens([pause(10, 24)])).toBe(84);
    expect(opens([pause(10, 24), pause(20, 30)])).toBe(90);
    expect(opens([pause(10, 10), pause(20, 15)])).toBe(70);
    expect(opens([pause(10)])).toBeUndefined(); // still paused
    expect(mapIsOpen(first, day(100), [pause(70)])).toBe(true); // paused after it opened
  });

  it('counts only the days between first use and today', () => {
    expect(opens([pause(-30, -10)])).toBe(70);
    expect(opens([pause(-30, 5)])).toBe(75);
    expect(mapIsOpen(first, day(70), [pause(75, 90)])).toBe(true); // planned, not yet reached
    // Planned from today with a return day ahead: only the days already past are taken off.
    expect(mapIsOpen(first, day(75), [pause(72, 90)])).toBe(true);
    expect(mapIsOpen(first, day(75), [pause(60, 90)])).toBe(false);
  });

  it('stays closed with no first use, or a clock set back before it', () => {
    expect(mapIsOpen(undefined, day(500))).toBe(false);
    expect(mapIsOpen(first, day(-400))).toBe(false);
    expect(mapIsOpen(first, day(-1), [pause(-10)])).toBe(false);
  });

  it('opens at once for an older first use brought in by an import', () => {
    expect(mapIsOpen('2025-06-01', first)).toBe(true);
  });
});
