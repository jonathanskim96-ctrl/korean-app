import { toPhrase } from './content/adapt';
import type { LessonNo, Unit, UnitItem } from './content/types';
import type { KRow } from './course2/types';
import { CATCH_UP_FIRST_LESSON_MINUTES, CATCH_UP_MINUTES } from './away';
import { addDayKey, addDays, dayKey, daysBetween } from './dates';
import type { AskRecord, ReviewRecord } from './db';
import { MAX_CONFIRM, MAX_NEW } from './lesson';
import { pausedRanges, type Pause } from './pause';
import { shuffle } from './random';
import { applyAnswer, createConfirmCard, type Card } from './schedule';
import type { Mode, Phrase } from './types';

/** The course: where the user is, what each lesson holds, and how its progress moves. Nothing here is saved. */

export const UNIT_COUNT = 10;
export const LESSONS: readonly LessonNo[] = [1, 2, 3, 4, 5];
export const CHECK_SECONDS = 180;
export const QUIZ_SECONDS = 300;

/** After the units: catch-up, a free week, and then the season check. */
export const SEASON = 1;
export const CATCH_UP_DAYS = 7;
export const FREE_DAYS = 7;
/** Progress rows use unit numbers that no course unit will: 100 plus the season, and 200 plus it. */
export const CATCH_UP_UNIT = 100 + SEASON;
export const SEASON_CHECK_UNIT = 200 + SEASON;
export const SEASON_CHECK_LESSON: LessonNo = 5;
/** Catch-up can go past five lessons, so each further five take a unit number 1000 higher. */
export const isCatchUp = (unit: number) => unit % 1000 > 100 && unit % 1000 < 200;
/** The row of the nth catch-up lesson, and back. Every one has a lesson number from 1 to 5, as imports require. */
export const catchUpSlot = (n: number): { unit: number; lesson: LessonNo } =>
  ({ unit: CATCH_UP_UNIT + 1000 * Math.floor((n - 1) / 5), lesson: ((n - 1) % 5 + 1) as LessonNo });
export const catchUpNumber = (unit: number, lesson: number) => Math.floor(unit / 1000) * 5 + lesson;
export const isSeasonCheck = (unit: number) => unit > 200 && unit < 300;

/** In the order they can occur, which merging relies on. */
export const STEP_ORDER = ['check', 'review', 'new', 'quiz', 'read', 'take', 'done'] as const;
export type Step = (typeof STEP_ORDER)[number];

export interface LessonProgress {
  uid: string; // 'u01-l1'
  unit: number;
  lesson: LessonNo;
  step: Step;
  startedDay: string;
  completedDay?: string;
  updatedAt: Date;
  check?: { answers: Record<string, boolean>; secondsUsed: number };
  reviewSecondsUsed: number;
  reviewOver: boolean; // due cards were left at the limit, so nothing new is added
  newIds?: string[]; // fixed when the step starts
  newDone: string[];
  quizIds?: string[];
  quizDone: string[];
  quizSecondsUsed: number;
  picks: Record<number, number>; // reading question -> chosen option
  version?: string; // new on every save, so a screen holding an older copy is refused
  /** An answer on screen, not yet saved to its card. */
  pending?: PendingAnswer;
  introPages?: number; // explanation pages passed in lesson 1
  ruleSeen?: boolean; // the sound rule page has been passed
  exampleFor?: string; // the new word whose example phrase comes next
  quizMissed?: string[]; // quiz items that come back to Review
  disputed?: string[]; // review ids, once for each "Mine may be right"
  k?: KRow; // set on the new course's rows
}

export interface PendingAnswer {
  uid: string; // becomes the review's uid, so it can never be added twice
  id: string;
  answer: string; // empty is "I don't know"
  correct?: boolean; // judged when it was given, so a merge can save its review
  mode: Mode;
  at: number; // when it was answered
  confirm: boolean; // how the card stood then
  introduced: boolean;
}

export const lessonUid = (unit: number, lesson: LessonNo) => `u${String(unit).padStart(2, '0')}-l${lesson}`;

export type Position =
  | { kind: 'none' } // no units at all
  | { kind: 'unwritten'; unit: number; doneToday: boolean }
  | { kind: 'lesson'; unit: Unit; lesson: LessonNo; progress?: LessonProgress; doneToday: boolean }
  /**
   * `lesson` counts catch-up lessons from 1. None means no more are offered. `over` means the week has passed
   * and it is still going.
   */
  | { kind: 'catchup'; lesson?: number; progress?: LessonProgress; over?: true; doneToday: boolean }
  /** A `lesson` here is a catch-up lesson that was started and can still be finished. */
  | { kind: 'free'; lesson?: number; progress?: LessonProgress; doneToday: boolean }
  | { kind: 'season-check'; progress?: LessonProgress; doneToday: boolean }
  | { kind: 'season-done'; doneToday: boolean };

/**
 * The first lesson not completed. Units depend only on completions, so missed days change nothing. Once they
 * are all done, catch-up lasts a week of unpaused days, and longer while any item is `untaught`. The free
 * week and the season check follow.
 */
export function position(
  units: readonly Unit[], progress: readonly LessonProgress[], today: string, pauses: readonly Pause[] = [],
  waiting = false,
): Position {
  if (!units.length) return { kind: 'none' };
  const byUid = new Map(progress.map((p) => [p.uid, p]));
  const doneToday = progress.some((p) => p.completedDay === today);
  let last = today; // the day the latest unit lesson looked at was completed
  for (let number = 1; number <= UNIT_COUNT; number++) {
    for (const lesson of LESSONS) {
      const found = byUid.get(lessonUid(number, lesson));
      if (found?.completedDay) {
        last = found.completedDay;
        continue;
      }
      const unit = units.find((u) => u.number === number);
      if (!unit?.items.length) return { kind: 'unwritten', unit: number, doneToday };
      return { kind: 'lesson', unit, lesson, ...(found ? { progress: found } : {}), doneToday };
    }
  }

  // A season check that was started or finished is kept to, whatever the clock says now.
  const check = byUid.get(lessonUid(SEASON_CHECK_UNIT, SEASON_CHECK_LESSON));
  if (check?.step === 'take') return { kind: 'season-done', doneToday };
  const days = unpausedDaysAfter(last, today, pauses);
  // The free week starts on day 8, or the day after catch-up lessons were last worked on if that is later.
  // A date past today (a clock that was wrong) is ignored, so it can't hold anyone there.
  const worked = progress.filter((p) => isCatchUp(p.unit))
    .map((p) => p.completedDay ?? dayKey(p.updatedAt))
    .filter((day) => day <= today).sort().at(-1);
  const freeFrom = Math.max(
    CATCH_UP_DAYS + 1, worked ? days - unpausedDaysAfter(worked, today, pauses) + 1 : 0);
  if (check || (!waiting && days >= freeFrom + FREE_DAYS)) {
    return { kind: 'season-check', ...(check ? { progress: check } : {}), doneToday };
  }

  const row = (n: number) => {
    const slot = catchUpSlot(n);
    return byUid.get(lessonUid(slot.unit, slot.lesson));
  };
  let n = 1;
  while (row(n)?.completedDay) n++;
  const found = row(n);
  const started = found ? { lesson: n, progress: found } : {};
  if (!waiting && days >= freeFrom) return { kind: 'free', ...started, doneToday };
  const over = days > CATCH_UP_DAYS;
  // In the week itself there are up to five. While items wait, there are as many as it takes.
  const next = found ? started : waiting || (!over && n <= 5) ? { lesson: n } : {};
  return { kind: 'catchup', ...next, ...(over ? { over } : {}), doneToday };
}

/** Whether any item of the units, hidden ones aside, has never been introduced. */
export function untaught(
  units: readonly Unit[], cards: readonly Card[], hidden: ReadonlySet<string> = new Set(),
): boolean {
  const introduced = new Set(cards.filter((c) => c.introducedAt).map((c) => c.phraseId));
  return units.some((u) => u.items.some((i) => !hidden.has(i.id) && !introduced.has(i.id)));
}

/** Days after `from`, up to and including today, that weren't paused. A clock set back gives 0. */
export function unpausedDaysAfter(from: string, today: string, pauses: readonly Pause[] = []): number {
  let days = daysBetween(from, today);
  if (days <= 0) return 0;
  const first = addDayKey(from, 1);
  const end = addDayKey(today, 1);
  for (const [start, stop] of pausedRanges(pauses, today)) {
    days -= Math.max(0, daysBetween(start > first ? start : first, stop < end ? stop : end));
  }
  return days;
}

/** The steps of a lesson, in order. */
export function stepsFor(lesson: LessonNo, unit = 1): Step[] {
  if (isCatchUp(unit)) return ['review', 'new', 'take'];
  if (isSeasonCheck(unit)) return ['quiz', 'take']; // reaching 'take' means done, and it is never completed
  if (lesson === 5) return ['review', 'quiz', 'read', 'take'];
  return lesson === 1 ? ['check', 'review', 'new', 'read', 'take'] : ['review', 'new', 'read', 'take'];
}

export function startProgress(unit: number, lesson: LessonNo, now: Date): LessonProgress {
  return {
    uid: lessonUid(unit, lesson), unit, lesson, step: stepsFor(lesson, unit)[0]!, startedDay: dayKey(now), updatedAt: now,
    reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {},
  };
}

/** Move to the following step. The last one, 'take', is left only by db.completeLesson. */
export function advanceStep(progress: LessonProgress, now: Date): LessonProgress {
  const steps = stepsFor(progress.lesson, progress.unit);
  const next = steps[steps.indexOf(progress.step) + 1];
  if (!steps.includes(progress.step) || !next) throw new Error(`No step after ${progress.step}.`);
  return { ...progress, step: next, updatedAt: now };
}

/** Every unit item as a phrase, for cards, review, and judging. */
export const unitPhrases = (units: readonly Unit[]): Phrase[] =>
  units.flatMap((u) => u.items.map((i) => toPhrase(u, i)));

// Skip-ahead check

/** The items to ask about: not hidden, and without a card. */
export function checkItems(unit: Unit, cards: readonly Card[], hidden: ReadonlySet<string> = new Set()): UnitItem[] {
  const carded = new Set(cards.map((c) => c.phraseId));
  return unit.items.filter((i) => !hidden.has(i.id) && !carded.has(i.id));
}

/**
 * One "I can say it" (known) or "Not yet". A known item gets a card to confirm later.
 * Items never answered count as "Not yet". An existing card is left alone.
 */
export function answerCheck(
  progress: LessonProgress, itemId: string, known: boolean, secondsUsed: number, now: Date, existing?: Card,
): { progress: LessonProgress; card?: Card } {
  if (progress.step !== 'check') throw new Error('The check is finished.');
  const check = { answers: { ...progress.check?.answers, [itemId]: known }, secondsUsed };
  return {
    progress: { ...progress, check, updatedAt: now },
    ...(known && !existing ? { card: createConfirmCard(itemId, now) } : {}),
  };
}

/** Each item's notSameDayAs partners, in both directions. */
export function pairsOf(units: readonly Unit[]): Map<string, Set<string>> {
  const apart = new Map<string, Set<string>>();
  const pair = (a: string, b: string) => apart.set(a, (apart.get(a) ?? new Set()).add(b));
  for (const item of units.flatMap((u) => u.items)) {
    for (const other of item.notSameDayAs ?? []) { pair(item.id, other); pair(other, item.id); }
  }
  return apart;
}

/** What Review needs to limit today's confirm cards. Pass it to every Lesson. */
export function confirmOptions(units: readonly Unit[], reviews: readonly ReviewRecord[], now: Date) {
  const today = dayKey(now);
  return {
    confirmLimit: confirmLimit(reviews, now),
    apart: pairsOf(units),
    askedToday: new Set(reviews.filter((r) => dayKey(r.at) === today).map((r) => r.phraseId)),
  };
}

/**
 * The confirm cards answered today, including one disputed with "Mine may be right". New must not teach
 * their partners today.
 */
export function confirmedToday(
  reviews: readonly ReviewRecord[], asks: readonly AskRecord[], cards: readonly Card[], now: Date,
): Set<string> {
  const today = dayKey(now);
  const waiting = new Set(cards.filter((c) => c.confirm).map((c) => c.phraseId));
  return new Set([
    ...reviews.filter((r) => r.confirm && dayKey(r.at) === today).map((r) => r.phraseId),
    ...asks.filter((a) => waiting.has(a.phraseId) && dayKey(a.at) === today).map((a) => a.phraseId),
  ]);
}

/** How many more confirm cards Review may ask today. */
export function confirmLimit(reviews: readonly ReviewRecord[], now: Date): number {
  const today = dayKey(now);
  const asked = reviews.filter((r) => r.confirm && r.context !== 'quiz' && dayKey(r.at) === today);
  return Math.max(0, MAX_CONFIRM - new Set(asked.map((r) => r.phraseId)).size);
}

// Review

/** Shorter in lesson 1, which also has the check. Longer while catching up after a break. */
export function reviewLimitMinutes(lesson: LessonNo, catchingUp = false): number {
  if (catchingUp) return lesson === 1 ? CATCH_UP_FIRST_LESSON_MINUTES : CATCH_UP_MINUTES;
  return lesson === 1 ? 5 : 7;
}

// New

export interface NewPickInput {
  units: readonly Unit[];
  unit: number;
  lesson: LessonNo;
  cards: readonly Card[];
  phrases: readonly Phrase[]; // the built-in phrases
  hidden?: ReadonlySet<string>;
  askedToday?: ReadonlySet<string>; // today's confirm answers, from confirmedToday
  reviewOver: boolean;
}

/**
 * Up to five ids: unit items from this or an earlier lesson that haven't been introduced, then, in any free
 * places, old New phrases from this unit's group and earlier ones. Never both halves of a notSameDayAs pair,
 * and never one whose partner was a confirm card today.
 */
export function newPicks(
  { units, unit, lesson, cards, phrases, hidden = new Set(), askedToday = new Set(), reviewOver }: NewPickInput,
): string[] {
  if (reviewOver || lesson === 5) return [];
  const card = new Map(cards.map((c) => [c.phraseId, c]));
  const items = [...units].sort((a, b) => a.number - b.number)
    .flatMap((u) => u.items.map((i) => ({ item: i, unit: u.number })));
  const apart = pairsOf(units);

  const picks: string[] = [];
  const take = (id: string) => {
    const clashes = [...(apart.get(id) ?? [])].some((other) => picks.includes(other) || askedToday.has(other));
    if (picks.length < MAX_NEW && !hidden.has(id) && !clashes) picks.push(id);
  };

  items.filter((x) => x.unit < unit || (x.unit === unit && x.item.lesson <= lesson))
    .sort((a, b) => a.unit - b.unit || a.item.lesson - b.item.lesson)
    .filter((x) => !card.get(x.item.id)?.introducedAt)
    .forEach((x) => take(x.item.id));

  const waiting = phrases.filter((p) => {
    const c = card.get(p.id);
    return !hidden.has(p.id) && !!c && c.introducedAt === null;
  });
  // Old New phrases still wait for every built-in Understand phrase.
  if (waiting.every((p) => card.get(p.id)!.stage === 'new')) {
    const rank = (p: Phrase) => (p.group === unit ? 0 : p.group);
    waiting.filter((p) => p.group <= unit)
      .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
      .forEach((p) => take(p.id));
  }
  return picks;
}

// Quiz

/** The introduced, unhidden items of a unit (or of the season's units together), shuffled. */
export function quizPicks(
  unit: Pick<Unit, 'items'>, cards: readonly Card[], hidden: ReadonlySet<string> = new Set(), seed = 0,
): string[] {
  const introduced = new Set(cards.filter((c) => c.introducedAt).map((c) => c.phraseId));
  return shuffle(unit.items.map((i) => i.id).filter((id) => introduced.has(id) && !hidden.has(id)), seed);
}

/** A correct answer leaves the card as it is. A miss sends it back to Review, due tomorrow. */
export function quizAnswer(card: Card, correct: boolean, now: Date): Card {
  if (correct) return card;
  const missed = applyAnswer(card, false, card.mode, now);
  // A reset "confirm" card is taught again instead. Otherwise a long history must not push the date out.
  if (!missed.introducedAt) return missed;
  return { ...missed, fsrs: { ...missed.fsrs, due: addDays(now, 1), scheduled_days: 1 } };
}

/** The next quiz item, or null when all are answered or the time is up. */
export function nextQuizId(progress: LessonProgress): string | null {
  if (progress.quizSecondsUsed >= QUIZ_SECONDS) return null;
  return progress.quizIds?.find((id) => !progress.quizDone.includes(id)) ?? null;
}

// Estimate

const SECONDS = { checkItem: 9, newItem: 60, quizItem: 20, read: 360, take: 120 };

/**
 * Rough minutes for a lesson with a full review. New counts this lesson's own items, plus any of
 * `oldPhrases` (waiting old phrases) that fit in the places left.
 */
export function estimate(unit: Unit, lesson: LessonNo, oldPhrases = 0): number {
  const check = lesson === 1 ? Math.min(CHECK_SECONDS, unit.items.length * SECONDS.checkItem) : 0;
  const added = Math.min(MAX_NEW, unit.items.filter((i) => i.lesson === lesson).length + oldPhrases);
  const middle = lesson === 5
    ? Math.min(QUIZ_SECONDS, unit.items.length * SECONDS.quizItem)
    : added * SECONDS.newItem;
  return reviewLimitMinutes(lesson) + (check + middle + SECONDS.read + SECONDS.take) / 60;
}
