/// <reference types="node" />
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CheckState } from '../src/check';
import {
  advanceStep, CATCH_UP_UNIT, catchUpNumber, catchUpSlot, isCatchUp, lessonUid, LESSONS, newPicks, position,
  SEASON_CHECK_UNIT, startProgress, stepsFor, UNIT_COUNT, untaught, type LessonProgress,
} from '../src/course';
import type { LessonNo } from '../src/content/types';
import { PHRASES } from '../src/data/phrases';
import { openAppDb, type AppDb, type ReviewRecord, type TalkRecord } from '../src/db';
import { parseImport } from '../src/importfile';
import { stable } from '../src/merge';
import type { Pause } from '../src/pause';
import { createCard, createConfirmCard, type Card } from '../src/schedule';
import { recallLine, seasonCounts, seasonSpan, usedLine } from '../src/season';
import { FIXTURE_UNITS } from './unit-fixture';

const units = FIXTURE_UNITS;
const noon = (day: string) => new Date(`${day}T12:00:00`);
let n = 0;
const fresh = () => openAppDb(`season-${++n}`);

const done = (unit: number, lesson: LessonNo, day = '2027-01-04'): LessonProgress =>
  ({ ...startProgress(unit, lesson, noon(day)), step: 'done', completedDay: day });
/** All ten units, the last lesson finished on January 4. */
const course = Array.from({ length: 10 }, (_, u) => LESSONS.map((l) => done(u + 1, l, u === 9 && l === 5 ? '2027-01-04' : '2027-01-01'))).flat();
const check = (step: 'quiz' | 'take', day = '2027-01-20'): LessonProgress =>
  ({ ...startProgress(SEASON_CHECK_UNIT, 5, noon(day)), step });
const at = (today: string, more: LessonProgress[] = [], pauses: Pause[] = []) =>
  position(units, [...course, ...more], today, pauses);
const kind = (today: string, pauses: Pause[] = []) => at(today, [], pauses).kind;
const pause = (start: string, end?: string): Pause => ({ id: start, start, ...(end ? { end } : {}), updatedAt: 1 });

describe('the season timeline', () => {
  it('is a week of catch-up, a free week, then the check', () => {
    expect([kind('2027-01-04'), kind('2027-01-05'), kind('2027-01-11')]).toEqual(['catchup', 'catchup', 'catchup']);
    expect([kind('2027-01-12'), kind('2027-01-18')]).toEqual(['free', 'free']);
    expect([kind('2027-01-19'), kind('2027-06-01'), kind('2028-03-01')]).toEqual(Array(3).fill('season-check'));
  });
  it('counts only unpaused days', () => {
    // January 8 to 12 are paused, so the last catch-up day moves from the 11th to the 16th.
    const rest = [pause('2027-01-08', '2027-01-13')];
    expect([kind('2027-01-16', rest), kind('2027-01-17', rest)]).toEqual(['catchup', 'free']);
    expect([kind('2027-01-23', rest), kind('2027-01-24', rest)]).toEqual(['free', 'season-check']);
    // A pause still on, and two that overlap, count each day once.
    expect(kind('2027-03-01', [pause('2027-01-10')])).toBe('catchup');
    expect(kind('2027-01-17', [...rest, pause('2027-01-09', '2027-01-12')])).toBe('free');
    // Only the part after the last lesson counts, and a pause planned for later counts for nothing yet.
    expect(kind('2027-01-12', [pause('2027-01-02', '2027-01-06')])).toBe('catchup');
    expect(kind('2027-01-19', [pause('2027-02-01', '2027-02-10')])).toBe('season-check');
  });
  it('keeps to a check that was started or finished, however the clock is set', () => {
    for (const today of ['2025-01-01', '2027-01-04', '2027-01-08', '2028-01-01']) {
      expect(at(today, [check('quiz')]).kind, today).toBe('season-check');
      expect(at(today, [check('take')]).kind, today).toBe('season-done');
    }
    // Set back before anything, it is the first catch-up day. No unit comes back.
    expect(at('2020-01-01')).toEqual({ kind: 'catchup', lesson: 1, doneToday: false });
  });
  it('offers up to five catch-up lessons in turn, one a day', () => {
    const l = (lesson: LessonNo, day = '2027-01-05') => done(CATCH_UP_UNIT, lesson, day);
    expect(at('2027-01-05', [l(1)])).toEqual({ kind: 'catchup', lesson: 2, doneToday: true });
    expect(at('2027-01-06', [l(1)])).toEqual({ kind: 'catchup', lesson: 2, doneToday: false });
    expect(at('2027-01-11', LESSONS.map((x) => l(x)))).toEqual({ kind: 'catchup', doneToday: false });
  });
  it('lets a started catch-up lesson finish in the free week, but not after it', () => {
    const open = startProgress(CATCH_UP_UNIT, 1, noon('2027-01-11'));
    expect(at('2027-01-12', [open])).toEqual({ kind: 'free', lesson: 1, progress: open, doneToday: false });
    expect(at('2027-01-12')).toEqual({ kind: 'free', doneToday: false });
    expect(at('2027-01-19', [open])).toEqual({ kind: 'season-check', doneToday: false });
  });
  it('gives the catch-up lesson and the check their own steps', () => {
    expect(stepsFor(1, CATCH_UP_UNIT)).toEqual(['review', 'new', 'take']);
    expect(stepsFor(5, CATCH_UP_UNIT)).toEqual(['review', 'new', 'take']);
    expect(stepsFor(5, SEASON_CHECK_UNIT)).toEqual(['quiz', 'take']);
    expect(stepsFor(5, 1)).toEqual(['review', 'quiz', 'read', 'take']);
    expect(lessonUid(CATCH_UP_UNIT, 1)).toBe('u101-l1');
    expect(lessonUid(SEASON_CHECK_UNIT, 5)).toBe('u201-l5');
    expect(advanceStep(startProgress(CATCH_UP_UNIT, 1, noon('2027-01-05')), noon('2027-01-05')).step).toBe('new');
  });
  it('catches up on items never introduced, from any unit, and nothing twice', () => {
    const all = units.flatMap((u) => u.items.map((i) => i.id));
    const left = ['u01-i07', 'u02-i16'];
    const cards = all.filter((id) => !left.includes(id))
      .map((id) => ({ ...createCard(id, noon('2027-01-01'), 'understand'), introducedAt: noon('2027-01-01') }));
    const picks = (have: Card[]) => newPicks(
      { units, unit: UNIT_COUNT, lesson: 4, cards: have, phrases: PHRASES, reviewOver: false });
    expect(picks(cards)).toEqual(left);
    expect(picks([...cards, ...left.map((id) => createConfirmCard(id, noon('2027-01-01')))])).toEqual([]);
  });
});

describe('catch-up waits for the learner', () => {
  const taught = (n: number, day: string): LessonProgress => {
    const { unit, lesson } = catchUpSlot(n);
    return done(unit, lesson, day);
  };
  const where = (today: string, waiting: boolean, more: LessonProgress[] = [], pauses: Pause[] = []) =>
    position(units, [...course, ...more], today, pauses, waiting);

  it('after a 60-day break, teaches what is left, then gives the free week, then the check', () => {
    // March 5 is 60 days after the last unit lesson.
    expect(where('2027-03-05', true)).toEqual({ kind: 'catchup', lesson: 1, over: true, doneToday: false });
    const one = [taught(1, '2027-03-05')];
    expect(where('2027-03-05', true, one)).toEqual({ kind: 'catchup', lesson: 2, over: true, doneToday: true });
    expect(where('2027-04-20', true, one)).toEqual({ kind: 'catchup', lesson: 2, over: true, doneToday: false });
    // The second lesson teaches the last of them.
    const two = [...one, taught(2, '2027-03-06')];
    expect(where('2027-03-06', false, two)).toEqual({ kind: 'catchup', over: true, doneToday: true });
    for (const day of ['2027-03-07', '2027-03-13']) {
      expect(where(day, false, two), day).toEqual({ kind: 'free', doneToday: false });
    }
    expect(where('2027-03-14', false, two).kind).toBe('season-check');
    expect(where('2027-05-14', false, two).kind).toBe('season-check');
  });
  it('after a 60-day break with nothing left, goes to the check as before', () => {
    expect(where('2027-03-05', false)).toEqual({ kind: 'season-check', doneToday: false });
  });
  it('skips paused days in the free week that follows', () => {
    const rows = [taught(1, '2027-03-05')];
    const rest = [pause('2027-03-08', '2027-03-18')];
    // March 6, 7, and 18 to 22 are the seven free days.
    expect(where('2027-03-22', false, rows, rest).kind).toBe('free');
    expect(where('2027-03-23', false, rows, rest).kind).toBe('season-check');
    // A pause before the lesson doesn't move the free week, which still starts the day after it.
    const early = [pause('2027-01-20', '2027-02-20')];
    expect(where('2027-03-12', false, rows, early).kind).toBe('free');
    expect(where('2027-03-13', false, rows, early).kind).toBe('season-check');
  });
  it('goes past five lessons while items wait, with rows an import accepts', () => {
    const five = [1, 2, 3, 4, 5].map((n) => taught(n, `2027-01-0${n + 4}`));
    expect(where('2027-01-10', true, five)).toEqual({ kind: 'catchup', lesson: 6, doneToday: false });
    expect(catchUpSlot(6)).toEqual({ unit: 1101, lesson: 1 });
    expect(catchUpSlot(11)).toEqual({ unit: 2101, lesson: 1 });
    expect([1, 5, 6, 10, 11].map((n) => catchUpNumber(catchUpSlot(n).unit, catchUpSlot(n).lesson)))
      .toEqual([1, 5, 6, 10, 11]);
    expect([101, 1101, 2101].map(isCatchUp)).toEqual([true, true, true]);
    expect([1, 10, 201].map(isCatchUp)).toEqual([false, false, false]);
    expect(stepsFor(1, 1101)).toEqual(['review', 'new', 'take']);
    expect(where('2027-02-01', true, [...five, taught(6, '2027-01-10')]))
      .toEqual({ kind: 'catchup', lesson: 7, over: true, doneToday: false });
  });
  it('pays for a sixth lesson once, and carries it through an export', async () => {
    const [a, b] = [await fresh(), await fresh()];
    expect(await finish(a, 1101, 1, '2027-01-11')).toEqual({ status: 'completed', cents: 300 });
    await b.mergeIn(await file(a));
    await b.mergeIn(await file(a));
    expect((await b.getProgress()).map((p) => p.uid)).toEqual(['u1101-l1']);
    expect((await b.getRewards()).map((r) => r.uid)).toEqual(['lesson:u1101-l1']);
  });
  it('brings two devices with different progress to the same place', async () => {
    const [a, b] = [await fresh(), await fresh()];
    await finish(a, CATCH_UP_UNIT, 1, '2027-03-05');
    await finish(a, CATCH_UP_UNIT, 2, '2027-03-06');
    await finish(b, CATCH_UP_UNIT, 1, '2027-03-05');
    const [fromA, fromB] = [await file(a), await file(b)];
    await a.mergeIn(fromB);
    await b.mergeIn(fromA);
    for (const db of [a, b]) {
      const rows = await db.getProgress();
      expect(where('2027-03-07', true, rows)).toEqual({ kind: 'catchup', lesson: 3, over: true, doneToday: false });
      expect(where('2027-03-07', false, rows)).toEqual({ kind: 'free', doneToday: false });
      expect(where('2027-03-14', false, rows).kind).toBe('season-check');
    }
  });
  it('gives the free week after a lesson that taught the last item but was left open', () => {
    const open = startProgress(CATCH_UP_UNIT, 1, noon('2027-03-05'));
    expect(where('2027-03-05', false, [open])).toEqual(
      { kind: 'catchup', lesson: 1, progress: open, over: true, doneToday: false });
    expect(where('2027-03-06', false, [open])).toEqual({ kind: 'free', lesson: 1, progress: open, doneToday: false });
    expect(where('2027-03-13', false, [open]).kind).toBe('season-check');
  });
  it('is not held by a lesson dated after today', () => {
    expect(where('2027-03-05', false, [taught(1, '2028-03-05')]).kind).toBe('season-check');
  });
  it('waits only for items that are visible and never introduced', () => {
    const all = units.flatMap((u) => u.items.map((i) => i.id));
    const cards = all.slice(1).map((id) => createConfirmCard(id, noon('2027-01-01')));
    expect(untaught(units, cards)).toBe(true);
    expect(untaught(units, cards, new Set([all[0]!]))).toBe(false); // hidden
    expect(untaught(units, [...cards, createCard(all[0]!, noon('2027-01-01'))])).toBe(true); // a card, never taught
    expect(untaught(units, [...cards, createConfirmCard(all[0]!, noon('2027-01-01'))])).toBe(false);
  });
  it('can bring catch-up back in the free week, but never once the check has a row', () => {
    expect(where('2027-01-13', true).kind).toBe('catchup');
    for (const step of ['quiz', 'take'] as const) {
      expect(where('2027-03-05', true, [check(step)]).kind).toBe(step === 'quiz' ? 'season-check' : 'season-done');
    }
  });
});

async function finish(db: AppDb, unit: number, lesson: LessonNo, day: string) {
  let progress = startProgress(unit, lesson, noon(day));
  while (progress.step !== 'take') progress = advanceStep(progress, noon(day));
  return db.completeLesson(await db.putProgress(progress), noon(day));
}
/** Start the check and take it to its end. */
async function finishCheck(db: AppDb, day: string) {
  const started = await db.putProgress(startProgress(SEASON_CHECK_UNIT, 5, noon(day)));
  return db.putProgress(advanceStep(started, noon(day)));
}
const file = async (db: AppDb) => parseImport(JSON.stringify(await db.exportAll())).data;
const shared = async (db: AppDb) => {
  const { stores } = await db.exportAll();
  return [stores.progress, stores.rewards].map((rows) => (rows as object[]).map(stable).sort());
};

describe('what the season pays and saves', () => {
  it('pays a catch-up lesson once, one a day, and nothing for the check', async () => {
    const db = await fresh();
    expect(await finish(db, CATCH_UP_UNIT, 1, '2027-01-05')).toEqual({ status: 'completed', cents: 300 });
    expect(await finish(db, CATCH_UP_UNIT, 2, '2027-01-05')).toEqual({ status: 'day-taken', cents: 0 });
    await finishCheck(db, '2027-01-19');
    expect((await db.getRewards()).map((r) => r.uid)).toEqual(['lesson:u101-l1']);
    expect(await db.getLessonProgress('u201-l5')).not.toHaveProperty('completedDay');
    // The day's lesson is still free.
    expect(await finish(db, CATCH_UP_UNIT, 3, '2027-01-19')).toEqual({ status: 'completed', cents: 300 });
  });
  it('gives two devices the same rows, in either order, and imports them into a fresh app', async () => {
    const [a, b] = [await fresh(), await fresh()];
    await finish(a, CATCH_UP_UNIT, 1, '2027-01-05');
    await finishCheck(a, '2027-01-19');
    // The other device is still on a question, saved later.
    await b.putProgress({ ...startProgress(SEASON_CHECK_UNIT, 5, noon('2027-01-21')), quizIds: ['u01-i01'] });
    await finish(b, CATCH_UP_UNIT, 2, '2027-01-06');
    const [fromA, fromB] = [await file(a), await file(b)];
    await a.mergeIn(fromB);
    await b.mergeIn(fromA);
    expect(await shared(a)).toEqual(await shared(b));
    for (const db of [a, b]) {
      expect(position(units, [...course, ...await db.getProgress()], '2027-01-05').kind).toBe('season-done');
    }
    const c = await fresh();
    await c.mergeIn(await file(a));
    expect(await shared(c)).toEqual(await shared(a));
    expect((await c.getProgress()).map((p) => p.uid).sort()).toEqual(['u101-l1', 'u101-l2', 'u201-l5']);
  });
  it('still reads an export made before the season existed', () => {
    expect(() => parseImport(readFileSync(new URL('./data/v1-export.json', import.meta.url), 'utf8'))).not.toThrow();
  });
});

const review = (phraseId: string, day: string, more: Partial<ReviewRecord> = {}): ReviewRecord =>
  ({ phraseId, at: noon(day), correct: true, mode: 'keyboard', answer: '', context: 'review', ...more });
const talk = (phraseId: string, day: string, used: boolean | null = true): TalkRecord => ({ phraseId, day, used });
const spot: CheckState = {
  id: 'check', seed: 1, order: [], ratings: {}, spot: [], spotResults: { passed: true, failed: false }, finished: true,
};
const season = { from: '2027-01-04', to: '2027-03-20' };

/** Worked out by hand: a, e, failed, hidden, fix-1, first, and last moved to Recall; p, t, and fix-1 to Used. */
const reviews = [
  review('a', '2027-02-01'), review('a', '2027-01-10'),
  review('tiles', '2027-01-10', { mode: 'tiles' }), review('tiles', '2027-01-11', { mode: 'tiles', context: 'new' }),
  review('wrong', '2027-01-10', { correct: false }),
  review('quiz-only', '2027-01-10', { context: 'quiz' }),
  review('e', '2027-01-10', { context: 'quiz' }), review('e', '2027-02-01'),
  review('passed', '2027-01-10'), review('failed', '2027-01-10'),
  review('before', '2026-12-30'), review('before', '2027-01-10'),
  review('after', '2027-03-21'),
  review('hidden', '2027-01-10'), review('fix-1', '2027-01-10'),
  review('first', '2027-01-04'), review('last', '2027-03-20'),
];
const talks = [
  talk('p', '2027-01-05'), talk('p', '2027-02-01'),
  talk('not-yet', '2027-01-05', false), talk('waiting', '2027-01-05', null),
  talk('s', '2027-01-06'), talk('s', '2026-12-30'),
  talk('t', '2027-01-05', false), talk('t', '2027-02-02'),
  talk('fix-1', '2027-01-07'), talk('late', '2027-03-25'),
];

describe('the season summary', () => {
  it('counts each item once, by the first time it got there', () => {
    expect(seasonCounts(season, reviews, talks, spot)).toEqual({ recall: 7, used: 3 });
    expect(seasonCounts(season, [...reviews].reverse(), [...talks].reverse(), spot)).toEqual({ recall: 7, used: 3 });
    // With no starting check, the item that passed it counts too.
    expect(seasonCounts(season, reviews, talks).recall).toBe(8);
    expect(seasonCounts(season, [], [], spot)).toEqual({ recall: 0, used: 0 });
  });
  it('is the same after two histories are merged, and counts nothing twice', async () => {
    const [a, b] = [await fresh(), await fresh()];
    for (const [i, r] of reviews.entries()) await (i % 2 ? a : b).addReview(r);
    for (const [i, t] of talks.entries()) await (i % 2 ? a : b).addTalk(t);
    await a.saveCheck(spot, [createCard('p001', noon('2027-01-04'))]);
    const [fromA, fromB] = [await file(a), await file(b)];
    await a.mergeIn(fromB);
    await b.mergeIn(fromA);
    await a.mergeIn(await file(b));
    for (const db of [a, b]) {
      expect(seasonCounts(season, await db.getReviews(), await db.getTalks(), await db.getCheckState()))
        .toEqual({ recall: 7, used: 3 });
    }
  });
  it('runs from first use to the day the check was finished, and not before it is finished', () => {
    expect(seasonSpan([check('quiz')], '2027-01-04')).toBeUndefined();
    expect(seasonSpan([], '2027-01-04')).toBeUndefined();
    expect(seasonSpan([check('take', '2027-03-20')], '2027-01-04')).toEqual(season);
  });
  it('reads well with none, one, and many', () => {
    expect([0, 1, 2].map(recallLine)).toEqual([
      'Moved to Recall: 0 words and phrases', 'Moved to Recall: 1 word or phrase', 'Moved to Recall: 2 words and phrases',
    ]);
    expect([0, 1, 2].map(usedLine)).toEqual(
      ['Moved to Used: 0 words and phrases', 'Moved to Used: 1 word or phrase', 'Moved to Used: 2 words and phrases']);
  });
});
