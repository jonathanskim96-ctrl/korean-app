import { createEmptyCard, fsrs, Rating, type Card as FsrsCard } from 'ts-fsrs';
import { addDays, dayKey } from './dates';
import { effectiveDue, pausedRanges, type Pause } from './pause';
import type { Mode, Stage } from './types';

export const TILES_NEEDED = 3;
/** Longest wait, in days, after the 1st, 2nd, and 3rd correct tile answer in a row. */
const TILE_CAPS = [1, 3, 3];

export interface Card {
  phraseId: string;
  stage: Stage;
  tileStreak: number; // consecutive correct tile answers
  mode: Mode;
  confirmed: boolean; // true once typed correctly
  introducedAt: Date | null; // null until it has entered review
  confirm?: boolean; // marked "I can say it" in the skip-ahead check, and not yet typed correctly
  fsrs: FsrsCard;
  // Set only by the new course (src/course2).
  step?: 1 | 2 | 3 | 4 | 5;
  half?: true;
  stepAt?: number;
  lastPass?: string;
  everLearned?: true;
}

// Short-term (minute) steps are off, so every interval is in whole days.
const scheduler = fsrs({ enable_short_term: false, enable_fuzz: false });

export function createCard(phraseId: string, now: Date, stage: Stage = 'new', mode: Mode = 'tiles'): Card {
  return { phraseId, stage, mode, tileStreak: 0, confirmed: false, introducedAt: null, fsrs: createEmptyCard(now) };
}

/** A Fix list card: already in review, first due tomorrow (local day). */
export function createFixCard(phraseId: string, now: Date): Card {
  const card = createCard(phraseId, now, 'understand');
  return { ...card, introducedAt: now, fsrs: { ...card.fsrs, due: addDays(now, 1) } };
}

/** Skip-ahead "I can say it": in review, typed, and first due tomorrow (local day). */
export function createConfirmCard(phraseId: string, now: Date): Card {
  const card = createCard(phraseId, now, 'understand', 'keyboard');
  return { ...card, introducedAt: now, confirm: true, fsrs: { ...card.fsrs, due: addDays(now, 1) } };
}

/** "Mine may be right" on a new item: it enters review, due tomorrow, with no rating. */
export function introduceUnrated(card: Card, now: Date): Card {
  return { ...card, introducedAt: card.introducedAt ?? now, fsrs: { ...card.fsrs, due: addDays(now, 1) } };
}

/** Due by local calendar day, after any pauses. Cards not yet introduced are never "due". */
export function isDue(card: Card, now: Date, pauses: readonly Pause[] = []): boolean {
  const today = dayKey(now);
  return card.introducedAt !== null && effectiveDue(card, pausedRanges(pauses, today)) <= today;
}

/**
 * Apply one judged answer. "I don't know" and wrong style are correct = false.
 * Do not call this for "Mine may be right": the card must stay unchanged.
 * A missed "confirm" card goes back to being new, so it is taught again.
 */
export function applyAnswer(card: Card, correct: boolean, mode: Mode, now: Date): Card {
  // A clock behind the last review (another device, or a changed date) would make the scheduler throw.
  const last = card.fsrs.last_review;
  const at = last && last > now ? last : now;
  const next: Card = {
    ...card,
    introducedAt: card.introducedAt ?? now,
    fsrs: scheduler.next(card.fsrs, at, correct ? Rating.Good : Rating.Again).card,
  };
  if (card.confirm) {
    // The new last_review is kept on a reset, so merging with an older copy can't undo it.
    if (!correct) {
      delete next.confirm;
      return { ...next, stage: 'new', mode: 'tiles', tileStreak: 0, confirmed: false, introducedAt: null };
    }
    if (mode === 'keyboard') delete next.confirm;
  }
  if (mode === 'tiles') {
    next.tileStreak = correct ? card.tileStreak + 1 : 0;
    if (next.tileStreak >= TILES_NEEDED) next.mode = 'keyboard';
    if (correct && card.stage === 'new') next.stage = 'understand';
    if (correct) {
      const days = TILE_CAPS[Math.min(next.tileStreak, TILE_CAPS.length) - 1]!;
      const latest = addDays(at, days);
      latest.setHours(at.getHours(), at.getMinutes(), at.getSeconds());
      if (dayKey(next.fsrs.due) > dayKey(latest)) next.fsrs = { ...next.fsrs, due: latest, scheduled_days: days };
    }
  } else if (correct) {
    next.confirmed = true;
    if (card.stage === 'new' || card.stage === 'understand') next.stage = 'recall';
  }
  return next;
}

/** Only for a "Did you use it?" yes. The card keeps being reviewed. */
export function markUsed(card: Card, now: Date): Card {
  return { ...card, stage: 'used', introducedAt: card.introducedAt ?? now };
}
