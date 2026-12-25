import { describe, expect, it } from 'vitest';
import { NO_NEW_AFTER_SECONDS } from '../src/away';
import { finishCheck, startCheck, type CheckRating } from '../src/check';
import { UNITS } from '../src/content';
import type { Unit } from '../src/content/types';
import {
  advanceStep, answerCheck, catchUpSlot, checkItems, confirmedToday, confirmOptions, newPicks, nextQuizId, pairsOf, position,
  quizAnswer, quizPicks, reviewLimitMinutes, SEASON_CHECK_LESSON, SEASON_CHECK_UNIT, startProgress, UNIT_COUNT, unitPhrases,
  untaught, type LessonProgress,
} from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { addDays, dayKey } from '../src/dates';
import type { ReviewRecord } from '../src/db';
import { buildQueue, Lesson, MAX_NEW } from '../src/lesson';
import { countStages } from '../src/levels';
import { applyAnswer, createCard, type Card } from '../src/schedule';
import { seasonCounts, seasonSpan } from '../src/season';

/**
 * Whole seasons with the real course, one lesson a day. Each day uses the app's own rules, in the order that
 * the lesson screen does.
 */

const START = new Date(2027, 0, 4, 9);
const ALL = [...PHRASES, ...unitPhrases(UNITS)];
const NEWEST = new Set(UNITS.flatMap((u) => u.items).filter((i) => Number(i.id.slice(5)) >= 17).map((i) => i.id));
/** The course as it was before the 38 basics. */
const EARLIER: Unit[] = UNITS.map((u) => ({ ...u, items: u.items.filter((i) => !NEWEST.has(i.id)) }));

interface Pace { seconds: number; missEvery: number; knows?: (id: string) => boolean }
const AVERAGE: Pace = { seconds: 20, missEvery: 7 };
/** Every card takes the longest that one can count for, so reviews run over whenever many are due. */
const SLOW: Pace = { seconds: 90, missEvery: 3 };

class Learner {
  units: readonly Unit[];
  day = 0;
  cards: Map<string, Card>;
  progress = new Map<string, LessonProgress>();
  reviews: ReviewRecord[] = [];
  /** What each finished lesson was, and what it taught. */
  log: { day: number; kind: string; uid: string; ids: string[]; over: boolean }[] = [];
  private answers = 0;

  constructor(units: readonly Unit[], readonly pace: Pace) {
    this.units = units;
    const check = startCheck(PHRASES, 7);
    const ratings = Object.fromEntries(check.order.map((id, i): [string, CheckRating] => [id, i % 2 ? 'understand' : 'new']));
    this.cards = new Map(finishCheck({ ...check, ratings, spot: [] }, PHRASES, START).cards.map((c) => [c.phraseId, c]));
  }

  now = () => addDays(START, this.day);
  list = () => [...this.cards.values()];
  waiting = () => untaught(this.units, this.list());
  where = () => position(this.units, [...this.progress.values()], dayKey(this.now()), [], this.waiting());
  missing = () => this.units.flatMap((u) => u.items).filter((i) => !this.cards.get(i.id)?.introducedAt).map((i) => i.id);

  private answer(id: string, context: 'review' | 'new' | 'quiz', change?: (card: Card, correct: boolean) => Card): void {
    const card = this.cards.get(id) ?? createCard(id, this.now());
    const correct = context === 'new' || ++this.answers % this.pace.missEvery !== 0;
    this.reviews.push({
      phraseId: id, at: this.now(), correct, mode: card.mode, answer: '', context, ...(card.confirm ? { confirm: true } : {}),
    });
    this.cards.set(id, change ? change(card, correct) : applyAnswer(card, correct, card.mode, this.now()));
  }

  private save(progress: LessonProgress): LessonProgress {
    this.progress.set(progress.uid, progress);
    return progress;
  }

  /** Whatever Home offers today. False once the season is over. */
  live(): boolean {
    const at = this.where();
    if (at.kind === 'season-done') return false;
    if (at.kind === 'season-check') this.seasonCheck();
    else if (at.kind === 'lesson') this.lesson(at.kind, at.unit.number, at.lesson, at.unit);
    else if (at.kind === 'catchup' && at.lesson) {
      const slot = catchUpSlot(at.lesson);
      this.lesson(at.kind, slot.unit, slot.lesson);
    }
    this.day++;
    return true;
  }

  private lesson(kind: string, number: number, lesson: 1 | 2 | 3 | 4 | 5, unit?: Unit): void {
    let p = startProgress(number, lesson, this.now());
    if (p.step === 'check') {
      for (const item of checkItems(unit!, this.list())) {
        const done = answerCheck(p, item.id, !!this.pace.knows?.(item.id), 0, this.now(), this.cards.get(item.id));
        p = done.progress;
        if (done.card) this.cards.set(item.id, done.card);
      }
      p = advanceStep(p, this.now());
    }

    let time = this.now().getTime();
    const review = new Lesson(this.list(), 'full', () => new Date(time), undefined, {
      ...confirmOptions(this.units, this.reviews, this.now()), noNew: true, limitMinutes: reviewLimitMinutes(unit ? lesson : 2), usedSeconds: 0,
    });
    for (let id = review.next(); id !== null; id = review.next()) {
      time += this.pace.seconds * 1000;
      this.answer(id, 'review');
    }
    const over = review.dueRemaining() > 0;
    expect(review.countedSeconds()).toBeLessThan(NO_NEW_AFTER_SECONDS + 90);
    p = advanceStep({ ...p, reviewOver: over }, this.now());

    let ids: string[] = [];
    if (p.step === 'new') {
      ids = newPicks({
        units: this.units, ...(unit ? { unit: number, lesson } : { unit: UNIT_COUNT, lesson: 4 as const }),
        cards: this.list(), phrases: PHRASES, reviewOver: !!unit && over,
        askedToday: confirmedToday(this.reviews, [], this.list(), this.now()),
      });
      for (const id of ids) this.answer(id, 'new');
    }
    if (p.step === 'quiz') this.quiz(quizPicks(unit!, this.list(), undefined, this.day), 15);
    this.save({ ...p, step: 'done', newIds: ids, completedDay: dayKey(this.now()) });
    this.log.push({ day: this.day, kind, uid: p.uid, ids, over });
  }

  private quiz(quizIds: string[], limit: number): void {
    for (const id of quizIds.slice(0, limit)) this.answer(id, 'quiz', (card, correct) => quizAnswer(card, correct, this.now()));
  }

  private seasonCheck(): void {
    const quizIds = quizPicks({ items: this.units.flatMap((u) => u.items) }, this.list(), undefined, 1);
    expect(nextQuizId({ ...startProgress(SEASON_CHECK_UNIT, SEASON_CHECK_LESSON, this.now()), quizIds })).toBe(quizIds[0]);
    this.quiz(quizIds, 15);
    this.save(advanceStep(startProgress(SEASON_CHECK_UNIT, SEASON_CHECK_LESSON, this.now()), this.now()));
    this.log.push({ day: this.day, kind: 'season-check', uid: 'check', ids: quizIds, over: false });
  }

  /** Live until `stop`, or until the season is over. */
  until(stop: () => boolean = () => false): this {
    for (let i = 0; i < 400; i++) if (stop() || !this.live()) return this;
    throw new Error(`Not finished after 400 days: ${JSON.stringify(this.where().kind)}`);
  }
  of = (kind: string) => this.log.filter((l) => l.kind === kind);
}

/** What must hold at the end of any season, whatever the pace. */
function finished(learner: Learner): void {
  expect(learner.where().kind).toBe('season-done');
  expect(learner.missing()).toEqual([]);
  const apart = pairsOf(UNITS);
  for (const { uid, ids } of learner.log.filter((l) => l.kind !== 'season-check')) {
    expect(ids.length, uid).toBeLessThanOrEqual(MAX_NEW);
    for (const id of ids) expect(ids.some((other) => apart.get(id)?.has(other)), `${uid} ${id}`).toBe(false);
  }
  // The free week is seven whole days between the last catch-up day and the check.
  expect(learner.of('season-check')).toHaveLength(1);
  const last = learner.log.filter((l) => l.kind !== 'season-check').at(-1)!.day;
  expect(learner.of('season-check')[0]!.day - last).toBeGreaterThanOrEqual(8);
  // The check asks from every item of the course, and the map and the summary count each one once.
  expect(learner.of('season-check')[0]!.ids).toHaveLength(198);
  const { levels } = countStages(ALL, learner.list(), new Set());
  expect(Object.values(levels).flatMap((s) => Object.values(s)).reduce((a, b) => a + b)).toBe(298);
  const span = seasonSpan([...learner.progress.values()], dayKey(START))!;
  const typed = new Set(learner.reviews.filter((r) => r.correct && r.mode === 'keyboard' && r.context !== 'quiz').map((r) => r.phraseId));
  expect(seasonCounts(span, learner.reviews, []).recall).toBe(typed.size);
}
const taught = (learner: Learner, kind: string) =>
  learner.of(kind).flatMap((l) => l.ids).filter((id) => id.startsWith('u')).length;

describe('a whole season with the real course', () => {
  it('teaches an average learner all 198 items, most of them in the units', () => {
    const learner = new Learner(UNITS, AVERAGE).until();
    finished(learner);
    expect(taught(learner, 'lesson') + taught(learner, 'catchup')).toBe(198);
    expect(taught(learner, 'lesson')).toBeGreaterThan(99);
    expect(learner.of('catchup').length).toBeLessThanOrEqual(20);
  });
  it('teaches everything to someone whose reviews run long, in more catch-up lessons', () => {
    const learner = new Learner(UNITS, SLOW).until();
    finished(learner);
    expect(learner.of('lesson').filter((l) => l.over).length).toBeGreaterThan(40);
    expect(taught(learner, 'lesson') + taught(learner, 'catchup')).toBe(198);
    // With 198 items at five a lesson, 40 catch-up lessons could teach the whole course.
    expect(learner.of('catchup').length).toBeGreaterThan(new Learner(UNITS, AVERAGE).until().of('catchup').length);
    expect(learner.of('catchup').length).toBeLessThanOrEqual(40);
  });
  it('gives everything to someone who can already say a third of it', () => {
    finished(new Learner(UNITS, { ...AVERAGE, knows: (id) => Number(id.slice(5)) % 3 === 0 }).until());
  });
});

describe('opening this version partway through the season', () => {
  /** Someone on the 160-item course, moved to this version once `stop` is true. */
  const moved = (stop: (learner: Learner) => boolean): Learner => {
    const learner = new Learner(EARLIER, AVERAGE);
    learner.until(() => stop(learner));
    learner.units = UNITS;
    return learner;
  };
  const newest = (learner: Learner) => learner.missing().filter((id) => NEWEST.has(id));

  it('counts 160 items before, and 38 new ones', () => {
    expect([EARLIER, UNITS].map((units) => units.flatMap((u) => u.items).length)).toEqual([160, 198]);
    expect(NEWEST.size).toBe(38);
  });
  it.each<[string, (learner: Learner) => boolean, string]>([
    ['in Unit 3', (l) => l.progress.has('u03-l2'), 'lesson'],
    ['in the catch-up week', (l) => l.of('catchup').length === 2, 'catchup'],
    ['in the free week', (l) => l.where().kind === 'free', 'catchup'],
    ['with the season check waiting', (l) => l.where().kind === 'season-check', 'catchup'],
  ])('%s, teaches all 38, and then gives a whole free week and the check', (_, stop, kind) => {
    const learner = moved(stop);
    const reviews = learner.reviews.length;
    const uids = [...learner.progress.keys()];
    expect(learner.where().kind).toBe(kind);
    expect(newest(learner)).toHaveLength(38);
    learner.until();
    finished(learner);
    expect(learner.reviews.length).toBeGreaterThan(reviews);
    expect([...learner.progress.keys()].slice(0, uids.length)).toEqual(uids);
  });
  it('after the season check, stays finished, and leaves the 38 as New', () => {
    const learner = moved((l) => l.where().kind === 'season-done');
    expect(learner.where()).toEqual({ kind: 'season-done', doneToday: false });
    expect(newest(learner)).toHaveLength(38);
    // No lesson is offered, and a review asks only for items that have a card, so nothing teaches them.
    expect(buildQueue(learner.list(), addDays(learner.now(), 400)).filter((id) => NEWEST.has(id))).toEqual([]);
    const news = (units: readonly Unit[]) => Object.values(countStages(unitPhrases(units), learner.list(), new Set()).levels)
      .reduce((sum, level) => sum + level.new, 0);
    expect(news(UNITS) - news(EARLIER)).toBe(38);
  });
  it('in the middle of the season check, finishes that check', () => {
    const learner = moved((l) => l.where().kind === 'season-check');
    const check = startProgress(SEASON_CHECK_UNIT, SEASON_CHECK_LESSON, learner.now());
    learner.progress.set(check.uid, { ...check, quizIds: ['u01-i01'] });
    expect(learner.where().kind).toBe('season-check');
  });
});
