import { addDays, dayKey, weekStart } from './dates';
import type { LessonKind } from './lesson';
import { isPausedDay, type Pause } from './pause';

export type DayStatus = 'done' | 'skip' | 'missed' | 'today' | 'upcoming' | 'before' | 'paused';

export interface WeekView {
  days: { day: string; status: DayStatus }[]; // Monday to Sunday
  skipsUsed: number;
  skipsLeft: number;
}

/** Lines said to her, among those chosen from Monday to Sunday of this week. */
export function linesUsed(talks: readonly { day: string; used: boolean | null }[], now: Date): number {
  const monday = weekStart(now);
  const [first, last] = [dayKey(monday), dayKey(addDays(monday, 6))];
  return talks.filter((t) => t.used === true && t.day >= first && t.day <= last).length;
}

/**
 * Worked out from the lessons each time, never stored.
 * firstUse defaults to the earliest lesson; days before it don't count.
 */
export function weekView(
  lessons: readonly { day: string; kind: LessonKind }[],
  now: Date,
  skipDays = 2,
  firstUse?: string,
  pauses: readonly Pause[] = [],
): WeekView {
  const done = new Set(lessons.map((l) => l.day));
  const today = dayKey(now);
  const first = firstUse ?? [...done].sort()[0] ?? today;
  const monday = weekStart(now);
  let skipsUsed = 0;
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = dayKey(addDays(monday, i));
    let status: DayStatus;
    if (done.has(day)) status = 'done';
    else if (isPausedDay(pauses, day, today)) status = 'paused'; // uses no skip day, and is never missed
    else if (day > today) status = 'upcoming';
    else if (day === today) status = 'today';
    else if (day < first) status = 'before';
    else if (skipsUsed < skipDays) { status = 'skip'; skipsUsed++; }
    else status = 'missed';
    return { day, status };
  });
  return { days, skipsUsed, skipsLeft: Math.max(0, skipDays - skipsUsed) };
}
