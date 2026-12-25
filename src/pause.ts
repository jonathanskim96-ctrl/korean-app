import { addDayKey, dayKey, daysBetween } from './dates';
import type { Card } from './schedule';

/**
 * Pauses freeze time. Cards are never rewritten: the day a card is due is worked out from the pauses each
 * time it is asked. Everything here is pure, and days are local day keys.
 */

export interface Pause {
  id: string;
  start: string;
  end?: string; // the first day back. None means until resumed.
  updatedAt: number; // the later one wins when two devices have the same pause
}

/** Paused days, `[first, after)`, combined so none is counted twice. */
export type Ranges = readonly (readonly [string, string])[];

/** An open pause counts up to today. A pause that ends on or before its start counts as nothing. */
export function pausedRanges(pauses: readonly Pause[], today: string): Ranges {
  const out: [string, string][] = [];
  const found = pauses.map((p): [string, string] => [p.start, p.end ?? today])
    .filter(([start, end]) => end > start)
    .sort(([a], [b]) => a.localeCompare(b));
  for (const [start, end] of found) {
    const last = out.at(-1);
    if (!last || start > last[1]) out.push([start, end]);
    else if (end > last[1]) last[1] = end;
  }
  return out;
}

/**
 * On today. An open pause is on even if the clock says it hasn't started (a changed time zone, or a corrected
 * clock). A planned one is on until its return day.
 */
export const isActive = (p: Pause, today: string): boolean => p.end === undefined || (p.end > p.start && today < p.end);

/** What the screens show while paused. No `back` means until resumed. */
export function activePause(pauses: readonly Pause[], today: string): { since: string; back?: string } | undefined {
  const on = pauses.filter((p) => isActive(p, today));
  if (!on.length) return undefined;
  const first = on.map((p) => p.start).sort()[0]!;
  const since = pausedRanges(pauses, today).find(([a, b]) => a <= first && first <= b)?.[0] ?? first;
  const open = on.some((p) => p.end === undefined);
  return { since, ...(open ? {} : { back: on.map((p) => p.end!).sort().at(-1)! }) };
}

/** Whether a day of the calendar is, or is planned to be, paused. */
export function isPausedDay(pauses: readonly Pause[], day: string, today: string): boolean {
  if (day === today) return pauses.some((p) => isActive(p, today));
  if (day < today) return pausedRanges(pauses, today).some(([a, b]) => a <= day && day < b);
  return pauses.some((p) => p.end !== undefined && p.start <= day && day < p.end);
}

/**
 * The day a card is due once pauses are added. A pause moves it only if it was not yet due when the pause
 * (or the card's own schedule, if later) began.
 */
export function effectiveDue(card: Card, paused: Ranges): string {
  let due = dayKey(card.fsrs.due);
  // The later of the two: a card taught again after a reset keeps its old last_review.
  const anchor = [card.fsrs.last_review, card.introducedAt].flatMap((d) => (d ? [dayKey(d)] : [])).sort().at(-1) ?? '';
  for (const [start, end] of paused) {
    const from = start > anchor ? start : anchor;
    if (end > from && from < due) due = addDayKey(due, daysBetween(from, end));
  }
  return due;
}
