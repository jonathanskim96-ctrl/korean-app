import { daysBetween } from './dates';
import { effectiveDue, pausedRanges, type Pause } from './pause';
import type { Card } from './schedule';

/** Coming back after a break. All of it is worked out from the lessons and cards, and nothing is stored. */

export const BREAK_DAYS = 3;
export const CATCH_UP_MINUTES = 10;
export const CATCH_UP_FIRST_LESSON_MINUTES = 8;
/** A lesson review that runs longer than this while catching up adds nothing new. */
export const NO_NEW_AFTER_SECONDS = 7 * 60;

/**
 * The day of coming back from the latest break: BREAK_DAYS or more unpaused days with no lesson, between
 * two lesson days or between the last one and today. Lessons dated after today are ignored.
 */
export function returnDay(lessonDays: readonly string[], today: string, pauses: readonly Pause[] = []): string | undefined {
  const days = [...new Set(lessonDays)].filter((d) => d <= today).sort();
  if (!days.length) return undefined;
  if (days.at(-1) !== today) days.push(today);
  const paused = pausedRanges(pauses, today);
  for (let i = days.length - 1; i > 0; i--) {
    const first = days[i - 1]!;
    const back = days[i]!;
    let away = daysBetween(first, back) - 1;
    for (const [start, end] of paused) {
      // The part of the pause strictly between the two days.
      const from = daysBetween(first, start) > 0 ? daysBetween(first, start) : 1;
      const to = Math.min(daysBetween(first, end), daysBetween(first, back));
      away -= Math.max(0, to - from);
    }
    if (away >= BREAK_DAYS) return back;
  }
  return undefined;
}

/** True while a card that was due by the day of coming back is still due. Pass only cards the app knows. */
export function catchingUp(
  cards: readonly Card[], lessonDays: readonly string[], today: string, pauses: readonly Pause[],
  hidden: ReadonlySet<string>,
): boolean {
  const back = returnDay(lessonDays, today, pauses);
  if (back === undefined) return false;
  const paused = pausedRanges(pauses, today);
  return cards.some((c) => c.introducedAt !== null && !hidden.has(c.phraseId) && effectiveDue(c, paused) <= back);
}
