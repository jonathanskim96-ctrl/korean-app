import type { Level } from './content/types';
import { daysBetween } from './dates';
import { pausedRanges, type Pause } from './pause';
import type { Card } from './schedule';
import type { Phrase, Stage } from './types';

/** The four stages, and when the level map opens. All of it is worked out, and nothing is stored. */

export const STAGES: readonly Stage[] = ['new', 'understand', 'recall', 'used'];
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5, 6];
/** The first 10 weeks show only whether you showed up. */
export const MAP_OPENS_AFTER_DAYS = 70;

/**
 * The card's stored stage decides, and an item with no card is New. Review moves it (schedule.ts): correct
 * tiles to Understand, a correct typed answer to Recall, "Did you use it?" yes to Used, and a missed
 * "I can say it" item back to New.
 */
export const stageOf = (card: Pick<Card, 'stage'> | undefined): Stage => card?.stage ?? 'new';

export type StageCounts = Record<Stage, number>;

export interface MapCounts {
  levels: Record<Level, StageCounts>; // built-in phrases and course items
  fixes: StageCounts; // Fix list cards, whose level is only a placeholder
}

const none = (): StageCounts => ({ new: 0, understand: 0, recall: 0, used: 0 });

/** Each item that isn't hidden counts once, in one stage. A card with no item here is left out. */
export function countStages(
  items: Iterable<Phrase>, cards: readonly Card[], hidden: ReadonlySet<string>,
): MapCounts {
  const card = new Map(cards.map((c) => [c.phraseId, c]));
  const levels = Object.fromEntries(LEVELS.map((l) => [l, none()])) as MapCounts['levels'];
  const fixes = none();
  for (const item of items) {
    if (hidden.has(item.id)) continue;
    (item.group === 0 ? fixes : levels[item.level])[stageOf(card.get(item.id))]++;
  }
  return { levels, fixes };
}

/**
 * Whether MAP_OPENS_AFTER_DAYS days that weren't paused have passed since first use. A clock set back
 * before that day, or no first-use date, keeps the map closed.
 */
export function mapIsOpen(firstUse: string | undefined, today: string, pauses: readonly Pause[] = []): boolean {
  if (firstUse === undefined) return false;
  let days = daysBetween(firstUse, today);
  for (const [start, end] of pausedRanges(pauses, today)) {
    // The part of the pause between first use and today. A planned one can reach past today.
    days -= Math.max(0, daysBetween(start > firstUse ? start : firstUse, end < today ? end : today));
  }
  return days >= MAP_OPENS_AFTER_DAYS;
}
