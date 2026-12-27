import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { startProgress } from '../src/course';
import { CURRICULUM } from '../src/course2/content';
import {
  createDriver, DayDoneError, NotStartedError, OutOfLessonsError, PausedError, sittingSlot, type CourseSitting,
} from '../src/course2/driver';
import type { Exercise, Screenful } from '../src/course2/driver-types';
import { allResults } from '../src/course2/position';
import { newStepCard } from '../src/course2/steps';
import type { Curriculum, KRow, Result } from '../src/course2/types';
import { addDays, dayKey } from '../src/dates';
import { openAppDb, STORES, StaleLessonError, type AppDb } from '../src/db';
import { unitsOf } from '../src/hangul/jamo';
import { parseImport } from '../src/importfile';
import { createCard, createFixCard, type Card } from '../src/schedule';

const stage1Lessons = CURRICULUM.lessons.filter((l) => l.stage === 1);
const stage1Items = new Set(stage1Lessons.flatMap((l) => l.items));
const STAGE1: Curriculum = {
  ...CURRICULUM, lessons: stage1Lessons, items: CURRICULUM.items.filter((i) => stage1Items.has(i.id)),
};
const START = new Date(2027, 0, 4, 9);

// Made-up later lessons, as Stage 2 and 3 aren't written yet.
const words = [['나라', 'country'], ['아기', 'baby'], ['바지', 'trousers'], ['모자', 'hat'], ['우유', 'milk'], ['나무', 'tree']]
  .map(([korean, english], i) => ({
    id: `kw-2-90${i + 1}`, kind: 'word' as const, korean: korean!, english: english!, accepted: [],
    level: 1 as const, politeness: 'N' as const, source: 'AI-written', status: 'unchecked' as const,
  }));
const later = (id: string, stage: 2 | 3, extra: object) =>
  ({ id, stage, title: 'Fixture', type: 'words' as const, units: [], items: [], syllables: [], pages: [], earSets: [], ...extra });
const LATER: Curriculum = {
  items: [...STAGE1.items, ...words],
  lessons: [
    ...STAGE1.lessons,
    later('s2-01', 2, { items: words.map((w) => w.id) }),
    later('s3-01', 3, { type: 'check', checkId: 'fx-english' }),
  ],
  checks: [...CURRICULUM.checks, {
    id: 'fx-english',
    parts: [{ id: 'en', mode: 'english', count: 3, need: 3, pool: words.map((w) => ({ key: w.id, korean: w.korean, english: w.english, accepted: [] })) }],
  }],
};
let n = 0;

/** One device: its database, clock, device storage, and what can be heard. */
async function device(curriculum: Curriculum = STAGE1, started = true) {
  const db = await openAppDb(`course2-driver-${++n}`);
  if (started) await db.putSetting('course', { started: dayKey(START) });
  const clock = { at: START };
  const sound = { can: (_text: string): boolean => true, plays: true };
  const kept = new Map<string, string>();
  const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
  const audio = {
    source: (text: string) => (sound.can(text) ? 'device' as const : null),
    play: async (text: string) => (sound.can(text) && sound.plays ? 'device' as const : 'unavailable' as const),
    flag: async () => {},
    stop: () => {},
  };
  const driver = (course = curriculum) =>
    createDriver({ db, curriculum: course, audio, now: () => clock.at, storage, name: 'test' });
  const nextDay = (days = 1) => { clock.at = addDays(START, Math.round((clock.at.getTime() - START.getTime()) / 86_400_000) + days); clock.at.setHours(9); };
  return { db, clock, sound, driver, nextDay, audio };
}

const stored = async (db: AppDb) => (await db.getProgress()).filter((p) => p.k);
const results = async (db: AppDb) => allResults(await db.getProgress());
const earned = async (db: AppDb) => (await db.getRewards()).filter((r) => r.kind === 'earned').map((r) => r.cents);

const right = (ex: Exercise): string | null => ex.answer;
const exerciseOf = (screen: Screenful): Exercise => {
  if (screen.type !== 'exercise') throw new Error(`Expected an exercise, not ${screen.type}.`);
  return screen.exercise;
};
const idOf = (screen: Screenful) => (screen.type === 'exercise' ? screen.exercise.id : JSON.stringify(screen));

/** Answer and move on until the end, or until `until` says to stop. */
async function play(
  sitting: CourseSitting, answer: (ex: Exercise) => string | null = right, until?: (screen: Screenful) => boolean,
): Promise<Screenful[]> {
  const seen: Screenful[] = [];
  for (let i = 0; i < 600; i++) {
    const screen = sitting.current();
    seen.push(screen);
    if (screen.type === 'done' || until?.(screen)) return seen;
    if (screen.type === 'exercise') {
      if (sitting.canSetAside()) {
        await sitting.setAside();
        continue;
      }
      await sitting.answer(answer(screen.exercise));
    }
    await sitting.next();
  }
  throw new Error('The sitting never ended.');
}
const done = (screens: Screenful[]) => screens.at(-1) as Extract<Screenful, { type: 'done' }>;

/** Lessons before `lessonId` already passed, on an earlier day. */
async function passed(db: AppDb, curriculum: Curriculum, lessonId?: string) {
  const at = curriculum.lessons.findIndex((l) => l.id === lessonId);
  const old: Result[] = curriculum.lessons.slice(0, at < 0 ? undefined : at).map((l) => ({
    id: `seed:${l.id}`, lessonId: l.id, day: '2027-01-01', outcome: 'passed', right: [], missed: [], sets: [],
  }));
  const k: KRow = { lessonId: 's1-01', type: 'lesson', queue: [], done: ['ended|'], answers: [], setAside: [], results: old };
  await db.putProgress({ ...startProgress(3001, 1, START), uid: 'u3001-l1', step: 'take', k });
}

describe('a sitting', () => {
  it('is numbered from unit 3001, five to a unit', () => {
    expect(sittingSlot(1)).toEqual({ unit: 3001, lesson: 1 });
    expect(sittingSlot(5)).toEqual({ unit: 3001, lesson: 5 });
    expect(sittingSlot(6)).toEqual({ unit: 3002, lesson: 1 });
    expect(sittingSlot(5 * 99 + 1)).toEqual({ unit: 4001, lesson: 1 });
  });

  it('runs lesson 1 to the end: saved, judged, paid once, and one a day', async () => {
    const d = await device();
    expect(await d.driver().home()).toEqual({
      started: true, lessonId: 's1-01', type: 'lesson', doneToday: false, outOfLessons: false, open: false, retake: false,
    });
    const sitting = await d.driver().begin();
    let answers = 0;
    let items = 0;
    const screens = await play(sitting, (ex) => { answers++; if (ex.itemId) items++; return ex.answer; });
    expect(done(screens)).toEqual({ type: 'done', outcome: 'passed', cents: 300 });
    expect(sitting.result()?.outcome).toBe('passed');
    expect(answers).toBeGreaterThan(10);
    const reviews = await d.db.getReviews();
    expect(reviews).toHaveLength(items);
    expect(reviews.every((r) => r.step! >= 1)).toBe(true);
    const [row, ...rest] = await stored(d.db);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ uid: 'u3001-l1', step: 'done', completedDay: '2027-01-04' });
    expect(await results(d.db)).toHaveLength(1);
    expect(await earned(d.db)).toEqual([300]);
    expect((await d.db.getLessons()).map((l) => l.day)).toEqual(['2027-01-04']);
    expect(await d.driver().home()).toMatchObject({ doneToday: true, lessonId: 's1-02' });
    await expect(d.driver().begin()).rejects.toThrow(DayDoneError);
    expect(await earned(d.db)).toEqual([300]);
    d.nextDay();
    const second = await d.driver().begin();
    expect(second.lessonId).toBe('s1-02');
    expect(done(await play(second)).cents).toBe(300);
    expect((await stored(d.db)).map((p) => p.uid).sort()).toEqual(['u3001-l1', 'u3001-l2']);
  });

  it('needs the course started, and no pause', async () => {
    const d = await device(STAGE1, false);
    await expect(d.driver().begin()).rejects.toThrow(NotStartedError);
    await expect(d.driver().review(false)).rejects.toThrow(NotStartedError);
    expect((await d.driver().home()).started).toBe(false);
    await d.db.putSetting('course', { started: '2027-01-04' });
    await d.db.startPause('2027-01-04');
    await expect(d.driver().begin()).rejects.toThrow(PausedError);
    await expect(d.driver().review(true)).rejects.toThrow(PausedError);
    expect(await stored(d.db)).toEqual([]);
  });

  it('resumes at the same screen after the app closes, with nothing repeated', async () => {
    const d = await device();
    let sitting = await d.driver().begin();
    const asked: string[] = [];
    for (let visits = 0; visits < 200; visits++) {
      const screen = sitting.current();
      if (screen.type === 'done') break;
      // Closed before anything was answered: the same screen comes back.
      sitting = await d.driver().begin();
      expect(idOf(sitting.current())).toBe(idOf(screen));
      if (screen.type === 'exercise') {
        asked.push(screen.exercise.id);
        await sitting.answer(screen.exercise.answer);
        // Closed on the feedback: the answer is saved, and the next screen shows.
        if (visits % 2) await sitting.next();
        else sitting = await d.driver().begin();
      } else await sitting.next();
    }
    expect(sitting.current()).toEqual({ type: 'done', outcome: 'passed', cents: 300 });
    expect(new Set(asked).size).toBe(asked.length);
    const reviews = await d.db.getReviews();
    expect(new Set(reviews.map((r) => r.uid)).size).toBe(reviews.length);
    expect(reviews).toHaveLength(asked.filter((id) => /\|k[lw]-[\w-]+\|/.test(id)).length);
    expect(await earned(d.db)).toEqual([300]);
    expect(await results(d.db)).toHaveLength(1);
  });

  it('saves a second tap once, and refuses a second tab that is behind', async () => {
    const d = await device();
    const [a, b] = await Promise.all([d.driver().begin(), d.driver().begin()]);
    expect(await stored(d.db)).toHaveLength(1);
    await play(a, right, (s) => s.type === 'exercise' && s.exercise.itemId !== '');
    const before = a.current();
    const other = await d.driver().begin();
    expect(idOf(other.current())).toBe(idOf(before));
    const [one, two] = await Promise.all([a.answer(exerciseOf(before).answer), a.answer(null)]);
    expect(two).toEqual(one);
    expect(await d.db.getReviews()).toHaveLength(1);
    await expect(other.answer(null)).rejects.toThrow(StaleLessonError);
    expect(await d.db.getReviews()).toHaveLength(1);
    expect(b.lessonId).toBe('s1-01');
  });

  it('keeps a card that sync changed while its screen was open', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise' && s.exercise.itemId !== '');
    const { itemId, answer } = exerciseOf(sitting.current());
    const synced: Card = { ...newStepCard(itemId, d.clock.at), step: 4, stepAt: d.clock.at.getTime() - 5, everLearned: true };
    const empty = Object.fromEntries(STORES.map((s) => [s, [] as object[]])) as Record<(typeof STORES)[number], object[]>;
    await d.db.mergeIn({ ...empty, cards: [synced] });
    await sitting.answer(answer);
    expect((await d.db.getCards()).find((c) => c.phraseId === itemId)).toEqual(synced);
    expect(await d.db.getReviews()).toHaveLength(1);
    await sitting.next();
    expect(done(await play(sitting)).cents).toBe(300);
  });
});

describe('a whole stage', () => {
  it('is finished by an accurate learner, a lesson a day, with no same-day step 4 or 5 pass', async () => {
    const d = await device();
    let days = 0;
    for (; days < 40 && !(await d.driver().home()).outOfLessons; days++) {
      const before = (await d.driver().home()).lessonId;
      await play(await d.driver().review(false));
      const screens = await play(await d.driver().begin());
      expect([before, done(screens).cents > 0]).toEqual([before, true]);
      d.nextDay();
    }
    expect((await d.driver().home()).outOfLessons).toBe(true);
    expect((await results(d.db)).map((r) => r.outcome).filter((o) => o === 'passed')).toHaveLength(STAGE1.lessons.length);
    const exported = await d.db.exportAll();
    const passes = (await d.db.getReviews()).filter((r) => r.correct && r.step! >= 4);
    const seen = new Set(passes.map((r) => `${r.phraseId}|${dayKey(r.at)}`));
    for (const r of passes) {
      const first = (await d.db.getReviews()).find((x) => x.phraseId === r.phraseId)!;
      expect(dayKey(first.at) < dayKey(r.at)).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(0);
    // What was saved can be exported and read back, so it can sync.
    expect(() => parseImport(JSON.stringify(exported))).not.toThrow();
  }, 120_000);
});

describe('changes while a sitting is open', () => {
  it('skips an item hidden in the middle', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise' && s.exercise.itemId.startsWith('kw-'));
    const { itemId, answer } = exerciseOf(sitting.current());
    await d.db.putItem({ id: itemId, hidden: true, hiddenAt: 1 });
    await sitting.answer(answer);
    await sitting.next();
    const screens = await play(sitting);
    expect(screens.filter((s) => s.type === 'exercise' && s.exercise.itemId === itemId)).toEqual([]);
    expect(done(screens)).toMatchObject({ outcome: 'passed', cents: 300 });
  });

  it('does not judge a lesson another device has already finished', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise');
    const other: Result = { id: 'other:1', lessonId: 's1-01', day: '2027-01-04', outcome: 'passed', right: [], missed: [], sets: [] };
    const k: KRow = { lessonId: 's1-01', type: 'lesson', queue: [], done: [], answers: [], setAside: [], results: [other] };
    const empty = Object.fromEntries(STORES.map((s) => [s, [] as object[]])) as Record<(typeof STORES)[number], object[]>;
    // The same row from the other device, further along in nothing: only its result is added.
    await d.db.mergeIn({ ...empty, progress: [{ ...startProgress(3001, 1, addDays(START, -1)), uid: 'u3001-l1', step: 'review', k }] });
    let open = sitting;
    try {
      await open.answer(exerciseOf(open.current()).answer);
      await open.next();
    } catch (error) {
      expect(error).toBeInstanceOf(StaleLessonError);
      open = await d.driver().begin();
    }
    expect(done(await play(open))).toEqual({ type: 'done', cents: 300 });
    expect(await results(d.db)).toEqual([other]);
  });
});

describe('pay', () => {
  it('pays nothing with nothing graded, and pays once when the sitting can be done', async () => {
    const curriculum = STAGE1;
    const d = await device(curriculum);
    await passed(d.db, curriculum, 's1-18'); // the spelling check
    d.sound.can = () => false;
    const empty = await d.driver().begin();
    expect(done(await play(empty))).toMatchObject({ outcome: 'waiting', cents: 0 });
    expect(empty.anyAudio()).toBe(false);
    expect(await earned(d.db)).toEqual([]);
    expect((await stored(d.db)).every((p) => !p.completedDay)).toBe(true);
    d.sound.can = () => true;
    const again = await d.driver().begin();
    expect(done(await play(again))).toMatchObject({ outcome: 'passed', cents: 300 });
    expect(await stored(d.db)).toHaveLength(1);
    expect((await results(d.db)).filter((r) => !r.id.startsWith('seed')).map((r) => r.outcome).sort())
      .toEqual(['passed', 'waiting']);
    expect(await earned(d.db)).toEqual([300]);
  });

  it('waits for tomorrow when another lesson was finished today, without judging twice', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise');
    // The old course's lesson, finished on the same day.
    let old = await d.db.putProgress({ ...startProgress(1, 1, d.clock.at), step: 'take' });
    await d.db.completeLesson(old, d.clock.at);
    expect(done(await play(sitting)).cents).toBe(0);
    expect(await d.driver().home()).toMatchObject({ doneToday: false, open: true, lessonId: 's1-01' });
    d.nextDay();
    expect(await d.driver().home()).toMatchObject({ doneToday: false, lessonId: 's1-01', outOfLessons: false });
    const later = await d.driver().begin();
    expect(later.current()).toMatchObject({ type: 'done', outcome: 'passed', cents: 300 });
    expect(await results(d.db)).toHaveLength(1);
    expect(await earned(d.db)).toEqual([300, 300]);
    old = (await d.db.getLessonProgress(old.uid))!;
    expect(old.completedDay).toBe('2027-01-04');
  });
});

describe('checks', () => {
  const wrongInCheck = (ex: Exercise) => (ex.graded === 'check' ? null : ex.answer);

  it('retakes a failed check on a later day, with nothing new', async () => {
    const d = await device();
    expect(done(await play(await d.driver().begin(), wrongInCheck))).toMatchObject({ outcome: 'failed', cents: 300 });
    await expect(d.driver().begin()).rejects.toThrow(DayDoneError);
    d.nextDay();
    expect(await d.driver().home()).toMatchObject({ lessonId: 's1-01', type: 'practice', open: false, retake: true });
    const retake = await d.driver().begin();
    const screens = await play(retake);
    expect(exerciseOf(screens[0]!).graded).toBe('check'); // the check comes first
    expect(screens.some((s) => s.type === 'page')).toBe(false);
    expect(done(screens)).toMatchObject({ outcome: 'passed', cents: 300 });
  });

  it('adds practice of the misses to a retake, after the last check answer', async () => {
    const d = await device();
    await play(await d.driver().begin(), wrongInCheck);
    d.nextDay();
    const screens = await play(await d.driver().begin(), wrongInCheck);
    const check = screens.filter((s) => s.type === 'exercise' && s.exercise.graded === 'check');
    const practice = screens.filter((s) => s.type === 'exercise' && s.exercise.id.startsWith('practice|spell|') && s.exercise.id.includes('?'));
    expect(check).toHaveLength(10);
    expect(practice.length).toBeGreaterThan(0);
    expect(done(screens).outcome).toBe('failed');
  });

  it('saves "waiting" when only this check cannot play, and "Not tested" after three days', async () => {
    const d = await device();
    d.sound.can = (text) => text === '아이' || text === '오이';
    const outcomes: unknown[] = [];
    for (let day = 0; day < 3; day++) {
      const sitting = await d.driver().begin();
      await play(sitting, right, (s) => s.type === 'exercise');
      // Closed and opened again in the middle: the check is still judged.
      outcomes.push(done(await play(await d.driver().begin())).outcome);
      d.nextDay();
    }
    expect(outcomes).toEqual(['waiting', 'waiting', 'sounds']);
    expect((await results(d.db)).every((r) => r.missed.includes('silent:check'))).toBe(true);
    expect((await d.driver().home()).lessonId).toBe('s1-02');
  });

  it('sets aside only what cannot play, swapping a check question', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise' && s.exercise.graded === 'check');
    const first = exerciseOf(sitting.current());
    expect(sitting.canSetAside()).toBe(false);
    await sitting.setAside();
    expect(idOf(sitting.current())).toBe(first.id);
    expect(await sitting.play()).toBe('device');
    d.sound.plays = false;
    expect(await sitting.play()).toBe('unavailable');
    expect(sitting.canSetAside()).toBe(true);
    await sitting.setAside();
    d.sound.plays = true;
    const other = exerciseOf(sitting.current());
    expect(other.graded).toBe('check');
    expect(other.answer).not.toBe(first.answer);
    const screens = await play(await d.driver().begin());
    expect(screens.some((s) => s.type === 'exercise' && s.exercise.answer === first.answer && s.exercise.graded === 'check')).toBe(false);
    expect(done(screens).outcome).toBe('passed');
  });

  it('reports a play() stopped on purpose as stopped, not failed', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise' && s.exercise.graded === 'check');
    d.sound.plays = false;
    const playing = sitting.play();
    sitting.stop();
    expect(await playing).toBe('stopped');
    expect(sitting.canSetAside()).toBe(false);
  });

  it('takes a disputed English answer back, once, and asks another', async () => {
    const d = await device(LATER);
    await passed(d.db, LATER, 's3-01');
    const earlier = addDays(START, -5);
    for (const item of words) {
      await d.db.putCard({
        ...newStepCard(item.id, earlier), step: 5, introducedAt: earlier, lastPass: dayKey(earlier), everLearned: true,
        fsrs: { ...newStepCard(item.id, earlier).fsrs, due: addDays(START, 30), last_review: earlier, reps: 1, stability: 5, difficulty: 5, state: 2 },
      });
    }
    const before = new Map((await d.db.getCards()).map((c) => [c.phraseId, c]));
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise' && s.exercise.graded === 'check' && s.exercise.kind === 'english');
    const disputed = exerciseOf(sitting.current());
    expect(sitting.canDispute()).toBe(false);
    expect((await sitting.answer('아니')).ok).toBe(false);
    expect(sitting.canDispute()).toBe(true);
    expect((await d.db.getCards()).find((c) => c.phraseId === disputed.itemId)!.step).toBe(4);
    expect(await sitting.mayBeRight()).toBe(true);
    expect(sitting.canDispute()).toBe(false);
    const card = (await d.db.getCards()).find((c) => c.phraseId === disputed.itemId)!;
    expect(card.step).toBe(5);
    expect(card.fsrs.stability).toBe(before.get(disputed.itemId)!.fsrs.stability);
    expect(dayKey(card.fsrs.due)).toBe('2027-01-05');
    expect((await d.db.getAsks()).map((a) => [a.phraseId, a.answer])).toEqual([[disputed.itemId, '아니']]);
    await sitting.next();
    let again = false;
    const screens = await play(sitting, (ex) => (ex.graded === 'check' && ex.kind === 'english' && !again ? (again = true, '아니') : ex.answer));
    expect(again).toBe(true);
    expect(screens.filter((s) => s.type === 'exercise' && s.exercise.id === disputed.id)).toEqual([]);
    expect((await d.db.getAsks())).toHaveLength(1);
    const result = (await results(d.db)).find((r) => !r.id.startsWith('seed'))!;
    expect(result.missed.filter((k) => k.startsWith('disputed:'))).toHaveLength(1);
  });
});

describe('review', () => {
  const dueCards = async (db: AppDb, ids: string[], step: Card['step'] = 2) => {
    const earlier = addDays(START, -3);
    for (const id of ids) {
      const card = newStepCard(id, earlier);
      await db.putCard({ ...card, step, introducedAt: earlier, fsrs: { ...card.fsrs, due: addDays(START, -1) } });
    }
  };
  const wordIds = STAGE1.items.filter((i) => i.kind === 'word').slice(0, 12).map((i) => i.id);

  it('alone resumes where it stopped, keeps both halves of a step 2 card, and never pays', async () => {
    const d = await device();
    await passed(d.db, STAGE1, 's1-05');
    await dueCards(d.db, wordIds.slice(0, 3));
    let sitting = await d.driver().review(false);
    const first = exerciseOf(sitting.current());
    expect(first.kind).toBe('blankChoice');
    await sitting.answer(first.answer);
    sitting = await d.driver().review(false);
    expect(exerciseOf(sitting.current())).toMatchObject({ kind: 'blankType', itemId: first.itemId });
    const screens = await play(sitting);
    expect(screens).toHaveLength(6);
    expect(done(screens).cents).toBe(0);
    expect(await d.db.getReviews()).toHaveLength(6);
    expect((await d.db.getCards()).filter((c) => c.step === 3)).toHaveLength(3);
    expect(await stored(d.db)).toHaveLength(1); // only the seeded row
    expect(await earned(d.db)).toEqual([]);
    expect(await d.db.getLessons()).toHaveLength(1);
    expect((await d.driver().review(false)).current()).toEqual({ type: 'done', cents: 0 });
    expect(await d.driver().home()).toMatchObject({ doneToday: false });
  });

  it('past seven minutes adds nothing new, even across reloads, and judges nothing', async () => {
    const d = await device();
    await passed(d.db, STAGE1, 's1-05');
    await dueCards(d.db, wordIds, 1);
    let sitting = await d.driver().begin();
    let reviewed = 0;
    while (exerciseOf(sitting.current()).id.startsWith('review|')) {
      d.clock.at = new Date(d.clock.at.getTime() + 80_000);
      await sitting.answer(exerciseOf(sitting.current()).answer);
      reviewed++;
      await sitting.next();
      if (sitting.current().type === 'done') break;
      sitting = await d.driver().begin();
      if (sitting.current().type !== 'exercise') break;
    }
    expect(reviewed).toBe(6); // 480 seconds is past the limit of 420
    const screens = await play(sitting);
    expect(screens.some((s) => s.type === 'exercise' && s.exercise.id.startsWith('new|'))).toBe(false);
    expect(done(screens)).toEqual({ type: 'done', cents: 300 });
    expect((await results(d.db)).filter((r) => !r.id.startsWith('seed'))).toEqual([]);
    expect((await stored(d.db))[0]!.reviewSecondsUsed).toBe(0); // kept on the device, not in synced data
  });

  it('asks a Fix card only once its letters have been taught', async () => {
    const d = await device();
    const fix = async (id: string, korean: string) => {
      const phrase = {
        id, group: 0, pattern: 'Fixes', korean, cue: 'x', style: 'C' as const, level: 1 as const, source: 'Fix list',
        status: 'unchecked' as const, accepted: [], wrongStyle: [],
      };
      await d.db.putItem({ id, phrase });
      await d.db.putCard(createFixCard(id, addDays(START, -3)));
    };
    await fix('fix-known', '아이');
    await fix('fix-unknown', '닭');
    expect(unitsOf('닭').length).toBeGreaterThan(0);
    expect((await d.driver().review(false)).current().type).toBe('done'); // nothing taught yet
    await passed(d.db, STAGE1, 's1-02');
    const sitting = await d.driver().review(false);
    expect(exerciseOf(sitting.current())).toMatchObject({ itemId: 'fix-known', kind: 'english' });
    await sitting.answer('아이');
    await sitting.next();
    expect(sitting.current().type).toBe('done');
    const cards = await d.db.getCards();
    expect(cards.find((c) => c.phraseId === 'fix-known')!.confirmed).toBe(true);
    expect(cards.find((c) => c.phraseId === 'fix-unknown')!.confirmed).toBe(false);
  });
});

describe('old records', () => {
  it('stay byte-identical after several sittings', async () => {
    const d = await device();
    const then = new Date(2026, 11, 20, 9);
    await d.db.putCard({ ...createCard('p001', then), introducedAt: then });
    await d.db.addReview({ phraseId: 'p001', at: then, correct: true, mode: 'tiles', answer: 'x' });
    let old = await d.db.putProgress({ ...startProgress(1, 1, then), step: 'take' });
    await d.db.completeLesson(old, then);
    await d.db.putItem({ id: 'p002', hidden: true, hiddenAt: 1 });
    await d.db.putSetting('skipDays', 2);
    old = (await d.db.getLessonProgress(old.uid))!;
    const snapshot = async () => JSON.parse(JSON.stringify((await d.db.exportAll()).stores)) as Record<string, object[]>;
    const before = await snapshot();
    for (let day = 0; day < 4; day++) {
      await play(await d.driver().begin());
      await play(await d.driver().review(false));
      d.nextDay();
    }
    const after = await snapshot();
    expect(after.cards!.length).toBeGreaterThan(before.cards!.length);
    for (const store of STORES) {
      const now = new Set(after[store]!.map((r) => JSON.stringify(r)));
      for (const row of before[store]!) expect(now.has(JSON.stringify(row)), `${store} ${JSON.stringify(row)}`).toBe(true);
    }
  });
});

describe('out of lessons', () => {
  it('says so after Stage 1, keeps review open, and moves on when Stage 2 arrives', async () => {
    const d = await device();
    await passed(d.db, STAGE1);
    expect(await d.driver().home()).toEqual({ started: true, doneToday: false, outOfLessons: true, open: false, retake: false });
    await expect(d.driver().begin()).rejects.toThrow(OutOfLessonsError);
    expect((await d.driver().review(false)).current().type).toBe('done');
    expect(await d.driver(LATER).home()).toMatchObject({ outOfLessons: false, lessonId: 's2-01', type: 'lesson' });
    expect((await d.driver(LATER).begin()).lessonId).toBe('s2-01');
  });

  it('neither crashes nor repeats lessons when a Stage 1 build holds Stage 2 records', async () => {
    const d = await device(LATER);
    await passed(d.db, LATER, 's2-01');
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise');
    await sitting.answer(exerciseOf(sitting.current()).answer);
    const before = await stored(d.db);
    expect(await d.driver(STAGE1).home()).toMatchObject({ outOfLessons: true });
    await expect(d.driver(STAGE1).begin()).rejects.toThrow(OutOfLessonsError);
    await play(await d.driver(STAGE1).review(false));
    expect(await stored(d.db)).toEqual(before);
    expect((await d.driver(LATER).begin()).lessonId).toBe('s2-01');
  });
});

describe('a check the sitting was planned without', () => {
  const judged = async (db: AppDb) => (await results(db)).filter((r) => !r.id.startsWith('seed'));
  const checkIds = (screens: Screenful[]) => screens.flatMap((s) =>
    (s.type === 'exercise' && s.exercise.graded === 'check' ? [s.exercise.id] : []));

  for (const lessonId of ['s1-01', 's1-05']) {
    it(`is asked in full when the voice arrives late, in ${lessonId}`, async () => {
      const d = await device();
      if (lessonId !== 's1-01') await passed(d.db, STAGE1, lessonId);
      d.sound.can = () => false;
      const sitting = await d.driver().begin();
      d.sound.can = () => true;
      const screens = await play(sitting);
      expect(checkIds(screens)).toHaveLength(10);
      expect(done(screens)).toMatchObject({ outcome: 'passed', cents: 300 });
    });
  }

  it('is completed when only part of it could be planned', async () => {
    const d = await device();
    const some = new Set(['아', '이', '오', '우', '아이', '오이']);
    d.sound.can = (text) => some.has(text);
    const sitting = await d.driver().begin();
    d.sound.can = () => true;
    const screens = await play(sitting);
    expect(checkIds(screens)).toHaveLength(10);
    expect(new Set(screens.flatMap((s) => (s.type === 'exercise' && s.exercise.graded === 'check' ? [s.exercise.answer] : []))).size).toBe(10);
    expect(done(screens).outcome).toBe('passed');
  });

  it('is asked for a stage check once the voice is there, and never saved as failed without it', async () => {
    const d = await device();
    await passed(d.db, STAGE1, 's1-18');
    d.sound.can = () => false;
    const early = await d.driver().begin();
    d.sound.can = () => true;
    let screens = await play(early);
    if (done(screens).outcome === 'waiting') screens = await play(await d.driver().begin());
    expect(checkIds(screens)).toHaveLength(20);
    expect(done(screens)).toMatchObject({ outcome: 'passed', cents: 300 });
    expect((await judged(d.db)).filter((r) => r.outcome === 'failed')).toEqual([]);
  });

  it('is asked on a phone that finishes what a laptop with no Korean voice began', async () => {
    const laptop = await device();
    const phone = await device();
    laptop.sound.can = () => false;
    const sitting = await laptop.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise' && s.exercise.graded === 'step');
    await sitting.answer(exerciseOf(sitting.current()).answer);
    await phone.db.mergeIn((await laptop.db.exportAll()).stores);
    const screens = await play(await phone.driver().begin());
    expect(checkIds(screens)).toHaveLength(10);
    expect(done(screens)).toMatchObject({ outcome: 'passed', cents: 300 });
  });
});

describe('a voice that drops out during a check', () => {
  const inCheck = (s: Screenful) => s.type === 'exercise' && s.exercise.graded === 'check';
  const asideThree = async (sitting: CourseSitting) => {
    for (let i = 0; i < 3; i++) {
      expect(sitting.canSetAside()).toBe(true);
      await sitting.setAside();
    }
  };

  it('does not count the questions set aside meanwhile as wrong', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, inCheck);
    d.sound.can = () => false;
    await asideThree(sitting);
    d.sound.can = () => true;
    expect(done(await play(sitting))).toMatchObject({ outcome: 'passed', cents: 300 });
  });

  it('nor on a phone finishing what a laptop with no voice set aside', async () => {
    const phone = await device();
    const laptop = await device();
    await play(await phone.driver().begin(), right, inCheck);
    await laptop.db.mergeIn((await phone.db.exportAll()).stores);
    laptop.sound.can = () => false;
    await asideThree(await laptop.driver().begin());
    await phone.db.mergeIn((await laptop.db.exportAll()).stores);
    expect(done(await play(await phone.driver().begin()))).toMatchObject({ outcome: 'passed', cents: 300 });
  });

  it('keeps finished practice in the queue when late questions add more', async () => {
    const d = await device();
    const missed: string[] = [];
    await play(await d.driver().begin(), (ex) => (ex.graded === 'check' ? (missed.push(ex.answer), null) : ex.answer));
    d.nextDay();
    const some = new Set([...missed.slice(0, 5), '아이', '오이']);
    d.sound.can = (text) => some.has(text);
    const sitting = await d.driver().begin();
    const practiced: string[] = [];
    const screens = await play(sitting, (ex) => {
      if (ex.graded === 'check') return null;
      if (ex.id.startsWith('practice|') && ex.id.includes('?')) {
        practiced.push(ex.id);
        d.sound.can = () => true;
      }
      return ex.answer;
    });
    expect(screens.filter(inCheck).length).toBeGreaterThan(5); // late ones were added
    const row = (await stored(d.db)).find((p) => p.uid === 'u3001-l2')!;
    expect(practiced.length).toBeGreaterThan(0);
    // Set aside or answered, every finished practice step is still there.
    const finished = row.k!.done.filter((id) => id.startsWith('practice|') && id.includes('?'));
    expect(finished.length).toBeGreaterThanOrEqual(practiced.length);
    for (const id of finished) expect(row.k!.queue).toContain(id);
  });
});

describe('content an update removed', () => {
  it('is skipped, without stranding the sitting or losing answers', async () => {
    const d = await device();
    const sitting = await d.driver().begin();
    await play(sitting, right, (s) => s.type === 'exercise' && s.exercise.graded === 'check');
    const answered = (await d.db.getReviews()).length;
    const gone = 'kl-01';
    const less: Curriculum = {
      ...STAGE1, items: STAGE1.items.filter((i) => i.id !== gone),
      lessons: STAGE1.lessons.map((l) => ({ ...l, items: l.items.filter((i) => i !== gone) })),
    };
    const reopened = await d.driver(less).begin();
    const first = exerciseOf(reopened.current());
    d.sound.plays = false;
    await reopened.play();
    await reopened.setAside();
    d.sound.plays = true;
    expect(exerciseOf(reopened.current()).answer).not.toBe(first.answer);
    await d.db.putItem({ id: exerciseOf(reopened.current()).answer, hidden: true, hiddenAt: 1 });
    expect(done(await play(await d.driver(less).begin()))).toMatchObject({ outcome: 'passed', cents: 300 });
    expect(await d.db.getReviews()).toHaveLength(answered);
  });
});

describe('review alone', () => {
  const due = async (db: AppDb) => {
    const earlier = addDays(START, -3);
    for (const item of STAGE1.items.filter((i) => i.kind === 'word').slice(0, 2)) {
      const card = newStepCard(item.id, earlier);
      await db.putCard({ ...card, step: 4, introducedAt: earlier, fsrs: { ...card.fsrs, due: addDays(START, -1) } });
    }
  };

  it('saves each answer once with two tabs open', async () => {
    const d = await device();
    await passed(d.db, STAGE1, 's1-05');
    await due(d.db);
    const a = await d.driver().review(false);
    const b = await d.driver().review(false);
    expect(idOf(b.current())).toBe(idOf(a.current()));
    await a.answer(exerciseOf(a.current()).answer);
    await expect(b.answer(null)).rejects.toThrow(StaleLessonError);
    expect(await d.db.getReviews()).toHaveLength(1);
    await a.next();
    await play(await d.driver().review(false));
    expect(await d.db.getReviews()).toHaveLength(2);
    expect((await d.db.getCards()).map((c) => c.step)).toEqual([5, 5]);
  });

  it('sets aside what cannot play, leaving its card as it was', async () => {
    const d = await device();
    await passed(d.db, STAGE1, 's1-05');
    await due(d.db);
    const before = await d.db.getCards();
    const sitting = await d.driver().review(false);
    const first = exerciseOf(sitting.current());
    expect(first.kind).toBe('spell');
    d.sound.can = (text) => text !== first.answer;
    expect(sitting.canSetAside()).toBe(true);
    await sitting.setAside();
    expect(exerciseOf(sitting.current()).itemId).not.toBe(first.itemId);
    await play(sitting);
    expect((await d.db.getCards()).find((c) => c.phraseId === first.itemId)).toEqual(before.find((c) => c.phraseId === first.itemId));
    expect((await d.db.getReviews()).map((r) => r.phraseId)).not.toContain(first.itemId);
  });
});
