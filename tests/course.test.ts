/// <reference types="node" />
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import {
  advanceStep, answerCheck, checkItems, confirmLimit, confirmOptions, estimate, lessonUid, LESSONS, newPicks, nextQuizId,
  position, quizAnswer, quizPicks, startProgress, stepsFor, unitPhrases, type LessonProgress,
} from '../src/course';
import type { LessonNo, Unit } from '../src/content/types';
import { PHRASES } from '../src/data/phrases';
import { addDays, dayKey } from '../src/dates';
import { openAppDb, type AppDb, type ReviewRecord } from '../src/db';
import { balance } from '../src/fund';
import { parseImport } from '../src/importfile';
import { buildQueue, Lesson } from '../src/lesson';
import { applyAnswer, createCard, createConfirmCard, introduceUnrated, isDue, type Card } from '../src/schedule';
import { FIXTURE_UNITS } from './unit-fixture';

const units = FIXTURE_UNITS;
const unit1 = units[0]!;
const now = new Date(2027, 0, 4, 9);
const later = (days: number, hour = 9) => {
  const d = addDays(now, days);
  d.setHours(hour);
  return d;
};
let n = 0;
const fresh = () => `course-${++n}`;
const answer = (phraseId: string, at: Date, correct: boolean): ReviewRecord =>
  ({ phraseId, at, correct, mode: 'keyboard', answer: '' });

/** Put a lesson at its last step and finish it. */
async function finish(db: AppDb, unit: number, lesson: LessonNo, at: Date) {
  const stored = await db.getLessonProgress(lessonUid(unit, lesson));
  const saved = await db.putProgress(
    { ...startProgress(unit, lesson, at), step: 'take', ...(stored ? { version: stored.version! } : {}) });
  return db.completeLesson(saved, at);
}
const where = async (db: AppDb, at: Date, from: readonly Unit[] = units) => {
  const p = position(from, await db.getProgress(), dayKey(at));
  return p.kind === 'lesson' ? [p.unit.number, p.lesson, p.doneToday]
    : [p.kind, ...(p.kind === 'none' ? [] : [p.doneToday])];
};

describe('position', () => {
  it('has nothing without units, and stops at a unit that is not written', () => {
    expect(position([], [], '2027-01-04')).toEqual({ kind: 'none' });
    expect(position([units[1]!], [], '2027-01-04')).toEqual({ kind: 'unwritten', unit: 1, doneToday: false });
    expect(position([{ ...unit1, items: [] }], [], '2027-01-04')).toMatchObject({ kind: 'unwritten', unit: 1 });
  });
  it('moves one lesson a day, keeps its place over a gap, and rolls to the next unit', async () => {
    const db = await openAppDb(fresh());
    expect(await where(db, now)).toEqual([1, 1, false]);
    expect(await finish(db, 1, 1, now)).toEqual({ status: 'completed', cents: 300 });
    expect(await where(db, now)).toEqual([1, 2, true]);
    expect(await finish(db, 1, 2, later(0, 23))).toEqual({ status: 'day-taken', cents: 0 });
    expect(await where(db, later(10))).toEqual([1, 2, false]);
    for (const [i, lesson] of ([2, 3, 4, 5] as const).entries()) await finish(db, 1, lesson, later(10 + i));
    expect(await where(db, later(14))).toEqual([2, 1, false]);
    for (const [i, lesson] of LESSONS.entries()) await finish(db, 2, lesson, later(20 + i));
    expect(await where(db, later(30))).toEqual(['unwritten', false]);
    expect(balance(await db.getRewards())).toBe(3000);
  });
  it('starts the catch-up week after unit 10, and no further unit', () => {
    const done = Array.from({ length: 10 }, (_, u) => LESSONS.map((l) =>
      ({ ...startProgress(u + 1, l, now), step: 'done' as const, completedDay: '2027-01-04' }))).flat();
    expect(position(units, done, '2027-01-04')).toEqual({ kind: 'catchup', lesson: 1, doneToday: true });
    expect(position(units, done, '2027-01-05')).toEqual({ kind: 'catchup', lesson: 1, doneToday: false });
  });
  it('ignores progress for unit ids this build does not have', () => {
    expect(position(units, [startProgress(42, 1, now)], '2027-01-04')).toMatchObject({ kind: 'lesson', lesson: 1 });
  });
  it('completes across a month, a year, and a daylight saving change', async () => {
    // Named, because deleting TZ afterwards would not bring the old zone back.
    const zone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    process.env.TZ = 'America/New_York';
    try {
      expect(new Date(2027, 2, 13).getTimezoneOffset()).not.toBe(new Date(2027, 2, 15).getTimezoneOffset());
      const days = [new Date(2027, 2, 13, 23, 30), new Date(2027, 2, 14, 23, 30), new Date(2027, 2, 31, 23, 59),
        new Date(2027, 3, 1, 0, 1), new Date(2027, 11, 31, 23, 59), new Date(2028, 0, 1, 0, 1)];
      const db = await openAppDb(fresh());
      for (const [i, at] of days.entries()) {
        expect((await finish(db, i < 5 ? 1 : 2, i < 5 ? LESSONS[i]! : 1, at)).status).toBe('completed');
      }
      expect((await db.getRewards()).map((r) => r.day)).toEqual(
        ['2027-03-13', '2027-03-14', '2027-03-31', '2027-04-01', '2027-12-31', '2028-01-01']);
    } finally {
      process.env.TZ = zone;
    }
  });
});

describe('completing and paying', () => {
  it('pays a lesson once, and only from its last step', async () => {
    const db = await openAppDb(fresh());
    await expect(db.completeLesson({ uid: 'u01-l1' }, now)).rejects.toThrow(/started/);
    let saved = await db.putProgress(startProgress(1, 1, now));
    await expect(db.completeLesson(saved, now)).rejects.toThrow(/last step/);
    expect([await db.getRewards(), await db.getLessons()]).toEqual([[], []]);
    saved = await db.putProgress({ ...saved, step: 'take' });
    const results = await Promise.all([db.completeLesson(saved, now), db.completeLesson(saved, now)]);
    expect(results.map((r) => r.cents).sort()).toEqual([0, 300]);
    expect(await db.completeLesson(saved, later(1))).toEqual({ status: 'already', cents: 0 });
    expect(await db.getRewards()).toEqual([
      { uid: 'lesson:u01-l1', at: now, day: '2027-01-04', kind: 'earned', cents: 300 }]);
    expect((await db.getLessonProgress('u01-l1'))!).toMatchObject({ step: 'done', completedDay: '2027-01-04' });
    // A stale tab can't reopen it.
    await expect(db.putProgress(startProgress(1, 1, now))).rejects.toThrow(/done/);
    await expect(db.recordLessonAnswer(startProgress(1, 1, now))).rejects.toThrow(/done/);
    await expect(db.putProgress({ ...startProgress(1, 2, now), completedDay: '2027-01-04' })).rejects.toThrow(/completeLesson/);
  });
  it('caps a month at $65, and starts again the next month', async () => {
    const db = await openAppDb(fresh());
    const cents: number[] = [];
    for (let i = 0; i < 23; i++) {
      cents.push((await finish(db, Math.floor(i / 5) + 1, LESSONS[i % 5]!, later(i))).cents);
    }
    expect(cents.slice(20)).toEqual([300, 200, 0]);
    expect(balance(await db.getRewards())).toBe(6500);
    expect((await finish(db, 5, 4, new Date(2027, 1, 1))).cents).toBe(300);
    expect((await db.getProgress()).filter((p) => p.completedDay)).toHaveLength(24);
  });
  it('only adds spending, within the balance, and has no way to edit money rows', async () => {
    const db = await openAppDb(fresh());
    await expect(db.addSpend(100, '', now)).rejects.toThrow(/balance/);
    await finish(db, 1, 1, now);
    await expect(db.addSpend(0, '', now)).rejects.toThrow(/above zero/);
    await expect(db.addSpend(301, '', now)).rejects.toThrow(/balance/);
    await db.addSpend(100, '  coffee  ', later(0, 10));
    const rows = await db.getRewards();
    expect(rows.map((r) => [r.kind, r.cents, r.note])).toEqual([['earned', 300, undefined], ['spent', 100, 'coffee']]);
    expect(rows[1]!.uid).toMatch(/^spent:/);
    expect(balance(rows)).toBe(200);
    expect(Object.keys(db).filter((k) => /reward|spend/i.test(k)).sort()).toEqual(['addSpend', 'getRewards']);
  });
  it('saves nothing when a write fails', async () => {
    const db = await openAppDb(fresh());
    const bad = { ...createCard('u01-i01', now), bad: () => 1 };
    await expect(db.recordLessonAnswer(startProgress(1, 1, now), { review: answer('u01-i01', now, true), card: bad }))
      .rejects.toThrow();
    expect([await db.getProgress(), await db.getReviews(), await db.getCards(), await db.getLessons()])
      .toEqual([[], [], [], []]);
  });
  it('gives each day with an answer its own lesson row', async () => {
    const db = await openAppDb(fresh());
    const start = startProgress(1, 2, new Date(2027, 0, 4, 23, 59));
    const first = await db.recordLessonAnswer(start, { minutes: 1.5 });
    const second = await db.recordLessonAnswer(first.progress, { minutes: 2 });
    await db.recordLessonAnswer({ ...second.progress, updatedAt: new Date(2027, 0, 5, 0, 1) }, { minutes: 1 });
    expect((await db.getLessons()).map((l) => [l.day, l.kind, l.minutes]))
      .toEqual([['2027-01-04', 'full', 3.5], ['2027-01-05', 'full', 1]]);
  });
});

describe('export, import, and merge', () => {
  const file = async (db: AppDb) => JSON.stringify({ exportedAt: now.toISOString(), ...(await db.exportAll()) });

  it('carries progress and money to another app, without ever changing a money row', async () => {
    const a = await openAppDb(fresh());
    await finish(a, 1, 1, now);
    await a.addSpend(100, 'tea', now);
    await a.putProgress({ ...startProgress(1, 2, later(1)), step: 'new', picks: { 0: 1 } });
    const exported = await file(a);
    const b = await openAppDb(fresh());
    await b.mergeIn(parseImport(exported).data);
    expect(await b.getRewards()).toEqual(await a.getRewards());
    expect(await b.getProgress()).toEqual(await a.getProgress());

    const data = parseImport(exported).data;
    for (const r of data.rewards as { cents: number }[]) r.cents = 9999;
    const summary = await b.mergeIn(data);
    expect(summary.rewards).toEqual({ added: 0, updated: 0 });
    expect(balance(await b.getRewards())).toBe(200);
  });
  it('keeps the completed, then later, progress on both sides', async () => {
    const a = await openAppDb(fresh());
    const b = await openAppDb(fresh());
    await finish(a, 1, 1, now);
    await a.putProgress({ ...startProgress(1, 2, later(1)), step: 'read' });
    await b.putProgress({ ...startProgress(1, 1, later(3)), step: 'take' });
    await b.putProgress({ ...startProgress(1, 2, later(3)), step: 'new' });
    const fromA = await file(a);
    await a.mergeIn(parseImport(await file(b)).data);
    await b.mergeIn(parseImport(fromA).data);
    expect(await a.getProgress()).toEqual(await b.getProgress());
    expect((await a.getProgress()).map((p) => p.step)).toEqual(['done', 'read']);
  });
  it('rejects damaged progress and money rows', async () => {
    const a = await openAppDb(fresh());
    await finish(a, 1, 1, now);
    const good = await file(a);
    const bad = (change: (stores: any) => void) => {
      const copy = JSON.parse(good);
      change(copy.stores);
      return () => parseImport(JSON.stringify(copy));
    };
    expect(bad(() => {})).not.toThrow();
    expect(bad((s) => { s.rewards[0].cents = -300; })).toThrow();
    expect(bad((s) => { s.rewards[0].cents = 1.5; })).toThrow();
    expect(bad((s) => { s.rewards[0].uid = 'spent:x'; })).toThrow();
    expect(bad((s) => { s.rewards.push(s.rewards[0]); })).toThrow();
    expect(bad((s) => { s.progress[0].step = 'later'; })).toThrow();
    expect(bad((s) => { s.progress[0].uid = 'u02-l1'; })).toThrow();
    expect(bad((s) => { s.progress[0].updatedAt = 'today'; })).toThrow();
  });
  it('does not undo a reset card', async () => {
    const before = createConfirmCard('u01-i01', now);
    const a = await openAppDb(fresh());
    await a.putCard(before);
    const old = await file(a);
    await a.recordAnswer(answer('u01-i01', later(1), false), applyAnswer(before, false, 'keyboard', later(1)));
    const reset = await a.getCards();
    await a.mergeIn(parseImport(old).data);
    expect(await a.getCards()).toEqual(reset);
    const b = await openAppDb(fresh());
    await b.mergeIn(parseImport(old).data);
    await b.mergeIn(parseImport(await file(a)).data);
    expect(await b.getCards()).toEqual(reset);
  });
});

describe('skip-ahead check', () => {
  it('asks only items without a card, and makes a confirm card for "I can say it"', () => {
    const cards = [createCard('u01-i02', now)];
    expect(checkItems(unit1, cards, new Set(['u01-i03'])).map((i) => i.id)).not.toEqual(
      expect.arrayContaining(['u01-i02', 'u01-i03']));
    const start = startProgress(1, 1, now);
    expect(stepsFor(1)[0]).toBe('check');
    const yes = answerCheck(start, 'u01-i01', true, 8, now);
    expect(yes.card).toMatchObject({ stage: 'understand', mode: 'keyboard', introducedAt: now, confirm: true });
    expect([isDue(yes.card!, now), isDue(yes.card!, later(1, 0))]).toEqual([false, true]);
    const no = answerCheck(yes.progress, 'u01-i04', false, 15, now);
    expect(no.card).toBeUndefined();
    expect(no.progress.check).toEqual({ answers: { 'u01-i01': true, 'u01-i04': false }, secondsUsed: 15 });
    expect(answerCheck(start, 'u01-i02', true, 1, now, cards[0]).card).toBeUndefined();
    expect(() => answerCheck(advanceStep(no.progress, now), 'u01-i05', true, 20, now)).toThrow(/finished/);
  });
  it('confirms on a typed match, and resets on a miss, keeping every answer', async () => {
    const db = await openAppDb(fresh());
    const [hit, miss] = [createConfirmCard('u01-i01', now), createConfirmCard('u01-i02', now)];
    await db.putCard(hit);
    await db.putCard(miss);
    const passed = applyAnswer(hit, true, 'keyboard', later(1));
    expect(passed).toMatchObject({ stage: 'recall', confirmed: true });
    expect(passed).not.toHaveProperty('confirm');
    const failed = applyAnswer(miss, false, 'keyboard', later(1));
    expect(failed).toMatchObject({ stage: 'new', mode: 'tiles', introducedAt: null, tileStreak: 0 });
    expect(failed).not.toHaveProperty('confirm');
    expect(failed.fsrs.last_review).toEqual(later(1));
    await db.recordAnswer(answer('u01-i01', later(1), true), passed);
    await db.recordAnswer(answer('u01-i02', later(1), false), failed);
    const reviews = await db.getReviews();
    expect(reviews.map((r) => r.confirm)).toEqual([true, true]);
    expect(confirmLimit(reviews, later(1))).toBe(3);
    expect(confirmLimit(reviews, later(2))).toBe(5);
  });
  it('never asks both halves of a pair on one day', () => {
    const [a, b] = [createConfirmCard('u01-i06', now), createConfirmCard('u01-i08', now)];
    const queue = (cards: Card[], reviews: ReviewRecord[], at: Date) =>
      buildQueue(cards, at, new Set(), confirmOptions(units, reviews, at));
    expect(queue([a, b], [], later(1))).toEqual(['u01-i06']);
    const answered = [{ ...answer('u01-i06', later(1), true), confirm: true }];
    expect(queue([b], answered, later(1))).toEqual([]);
    expect(queue([b], answered, later(2))).toEqual(['u01-i08']);
    const due = { ...createCard('u01-i06', now, 'understand'), introducedAt: now };
    expect(queue([due, b], [], later(1))).toEqual(['u01-i06']);
  });
  it('asks at most 5 confirm cards a day', () => {
    const cards = Array.from({ length: 8 }, (_, i) => createConfirmCard(`u01-i0${i + 1}`, now));
    expect(buildQueue(cards, later(1))).toHaveLength(5);
    expect(buildQueue(cards, later(1), new Set(), { confirmLimit: 2 })).toHaveLength(2);
    expect(buildQueue(cards, later(1), new Set(), { confirmLimit: 0 })).toEqual([]);
  });
});

describe('a clock behind the last review', () => {
  it('still schedules from the last review', () => {
    const reviewed = applyAnswer(createCard('p001', later(10)), true, 'tiles', later(10));
    for (const mode of ['tiles', 'keyboard'] as const) {
      for (const correct of [true, false]) {
        const next = applyAnswer(reviewed, correct, mode, now);
        expect(next.fsrs.last_review).toEqual(later(10));
        expect(dayKey(next.fsrs.due) > dayKey(later(10))).toBe(true);
      }
    }
  });
});

describe('review inside a lesson', () => {
  const due = (id: string) => ({ ...createCard(id, now, 'understand'), introducedAt: addDays(now, -1) });
  it('can leave out New cards, and says whether due cards remain', () => {
    const cards = [due('p001'), due('p002'), createCard('p003', now), createCard('p004', now, 'understand')];
    expect(buildQueue(cards, now, new Set(), { noNew: true })).toEqual(['p001', 'p002', 'p004']);
    expect(buildQueue(cards, now)).toEqual(['p001', 'p002', 'p004', 'p003']);
    const lesson = new Lesson(cards, 'full', () => now, undefined, { noNew: true });
    expect(lesson.dueRemaining()).toBe(2);
    lesson.next();
    expect(lesson.dueRemaining()).toBe(1);
  });
  it('counts at most 90 seconds a card, from the time already used', () => {
    let t = now.getTime();
    const cards = ['p001', 'p002', 'p003', 'p004'].map(due);
    const lesson = new Lesson(cards, 'full', () => new Date(t), undefined, { limitMinutes: 5, usedSeconds: 100 });
    expect(lesson.next()).toBe('p001');
    t += 30_000;
    expect(lesson.countedSeconds()).toBe(130);
    expect(lesson.next()).toBe('p002');
    t += 600_000; // left open
    expect(lesson.countedSeconds()).toBe(220);
    expect(lesson.next()).toBe('p003');
    t += 80_000;
    expect(lesson.next()).toBeNull();
    expect([lesson.countedSeconds(), lesson.dueRemaining()]).toEqual([300, 1]);
  });
});

describe('New picks', () => {
  const pick = (over: Partial<Parameters<typeof newPicks>[0]> = {}) =>
    newPicks({ units, unit: 1, lesson: 1, cards: [], phrases: PHRASES, reviewOver: false, ...over });
  const introduced = (ids: string[]) => ids.map((id) => ({ ...createCard(id, now, 'understand'), introducedAt: now }));
  const all = unit1.items.map((i) => i.id);

  it('takes at most five, none after a review that ran over, and none in lesson 5', () => {
    expect(pick()).toEqual(all.slice(0, 5));
    expect(pick({ lesson: 4 })).toEqual(all.slice(0, 5));
    expect(pick({ reviewOver: true })).toEqual([]);
    expect(pick({ lesson: 5 })).toEqual([]);
  });
  it('carries over skipped, reset, and earlier-unit items, but not later ones or hidden ones', () => {
    const reset = applyAnswer(createConfirmCard('u01-i02', now), false, 'keyboard', later(1));
    const cards = [...introduced(['u01-i01', 'u01-i03', 'u01-i04']), reset];
    expect(pick({ lesson: 2, cards, hidden: new Set(['u01-i05']) }))
      .toEqual(['u01-i02', 'u01-i06', 'u01-i07', 'u01-i12', 'u01-i13']);
    expect(pick({ unit: 2, lesson: 1, cards: introduced(all.filter((id) => id !== 'u01-i11')) }))
      .toEqual(['u01-i11', 'u02-i01', 'u02-i05', 'u02-i06', 'u02-i07']);
  });
  it('never picks both halves of a pair', () => {
    const cards = introduced(all.slice(0, 5));
    const got = pick({ lesson: 4, cards });
    expect(got).toContain('u01-i06');
    expect(got).not.toContain('u01-i08');
    expect(got).toHaveLength(5);
  });
  it('fills only free places with old New phrases, this group first', () => {
    const old = (ids: string[], stage: 'new' | 'understand' = 'new'): Card[] => ids.map((id) => createCard(id, now, stage));
    const group = (g: number) => PHRASES.filter((p) => p.group === g).map((p) => p.id);
    const cards = [...introduced([...all, 'u02-i05', 'u02-i06', 'u02-i07']), ...old([...group(1).slice(0, 4), ...group(2).slice(0, 3), ...group(3).slice(0, 1)])];
    expect(pick({ unit: 2, lesson: 1, cards })).toEqual(['u02-i01', ...group(2).slice(0, 3), group(1)[0]]);
    expect(pick({ unit: 2, lesson: 1, cards: [...cards, ...old([group(9)[0]!], 'understand')] })).toEqual(['u02-i01']);
    expect(pick({ unit: 1, lesson: 1, cards: old(group(1)) })).toEqual(all.slice(0, 5));
  });
  it('introduces an unrated item due tomorrow', () => {
    const card = introduceUnrated(createCard('u01-i01', now), now);
    expect([card.introducedAt, isDue(card, now), isDue(card, later(1))]).toEqual([now, false, true]);
    expect(card.fsrs.reps).toBe(0);
  });
});

describe('quiz', () => {
  it('takes the introduced, unhidden items of the unit', () => {
    const cards = ['u01-i01', 'u01-i02', 'u01-i03', 'u02-i01'].map((id) => createConfirmCard(id, now));
    cards.push(createCard('u01-i04', now));
    expect(quizPicks(unit1, cards, new Set(['u01-i03']), 1).sort()).toEqual(['u01-i01', 'u01-i02']);
    const progress: LessonProgress = { ...startProgress(1, 5, now), quizIds: ['u01-i01', 'u01-i02'], quizDone: ['u01-i01'] };
    expect(nextQuizId(progress)).toBe('u01-i02');
    expect(nextQuizId({ ...progress, quizSecondsUsed: 300 })).toBeNull();
    expect(nextQuizId({ ...progress, quizDone: progress.quizIds! })).toBeNull();
  });
  it.each([1, 2, 4, 6])('brings a miss back the next day after %i correct answers', (reps) => {
    let card = createCard('u01-i01', now);
    let day = now;
    for (let i = 0; i < reps; i++) {
      card = applyAnswer(card, true, card.mode, day);
      day = new Date(card.fsrs.due.getFullYear(), card.fsrs.due.getMonth(), card.fsrs.due.getDate(), 9);
    }
    const missed = quizAnswer(card, false, day);
    expect(dayKey(missed.fsrs.due)).toBe(dayKey(addDays(day, 1)));
    expect(missed.fsrs.last_review).toEqual(day);
  });
  it('leaves a correct card unchanged, and brings a miss back the next day', () => {
    const card = applyAnswer(applyAnswer(createCard('u01-i01', now), true, 'tiles', now), true, 'keyboard', later(3));
    expect(quizAnswer(card, true, later(4))).toBe(card);
    const missed = quizAnswer(card, false, later(4));
    expect(dayKey(missed.fsrs.due)).toBe(dayKey(later(5)));
    expect(quizAnswer(createConfirmCard('u01-i02', now), false, later(1))).toMatchObject({ introducedAt: null, stage: 'new' });
  });
});

describe('the fixture course', () => {
  it('takes less when a lesson has fewer items, unless old phrases are counted in', () => {
    for (const lesson of LESSONS) {
      const thin = { ...unit1, items: unit1.items.filter((i) => i.lesson !== lesson && lesson !== 5 && lesson !== 1) };
      expect(estimate(thin, lesson), `lesson ${lesson}`).toBeLessThan(18);
    }
    const two = { ...unit1, items: unit1.items.filter((i) => i.lesson === 2).slice(0, 2) };
    expect(estimate(two, 2)).toBe(17);
    expect(estimate(two, 2, 2)).toBe(19);
    expect(estimate(two, 2, 9)).toBe(20); // never more than five new
  });
  it('takes 18 to 22 minutes a lesson', () => {
    for (const unit of units) {
      for (const lesson of LESSONS) {
        const minutes = estimate(unit, lesson);
        expect(minutes, `${unit.id} lesson ${lesson}`).toBeGreaterThanOrEqual(18);
        expect(minutes, `${unit.id} lesson ${lesson}`).toBeLessThanOrEqual(22);
      }
    }
  });
  it('turns every item into a phrase', () => {
    expect(unitPhrases(units)).toHaveLength(33);
  });
});

describe('other tabs', () => {
  it('waits for an older tab to close, and says so', async () => {
    const name = fresh();
    const old = await openDB(name, 1, { upgrade(d) { d.createObjectStore('items', { keyPath: 'id' }); } });
    let blocked = 0;
    const opening = openAppDb(name, { onBlocked: () => { blocked++; old.close(); } });
    (await opening).close();
    expect(blocked).toBe(1);
  });
  it('closes for a newer version, and says so', async () => {
    const name = fresh();
    let told = 0;
    await openAppDb(name, { onBlocking: () => { told++; } });
    (await openDB(name, 3)).close(); // would hang if the app kept its connection
    expect(told).toBe(1);
  });
});
