import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import { addDays, dayKey } from '../dates';
import { FLASH_AT_MAX } from '../db';
import type { Card } from '../schedule';
import type { Exercise } from './driver-types';

/**
 * The new course's five steps and their schedule. Pure: the card passed in is
 * never changed.
 *
 * A pass counts only when the exercise is for the card's own step AND is one of these kinds:
 *
 *   step 1  match, ear           hear it, and pick
 *   step 2  blankChoice, then blankType (both halves, in that order)
 *   step 3  buildLetters, buildWords
 *   step 4  spell                from sound, no hints. Passing it makes the item learned
 *   step 5  english              words and sentences
 *   step 5  spell                letters only (ids 'kl-'), which have no English. Exercise step 4 or 5
 *
 * Any miss ("I don't know" too) moves down one step, whatever its kind or step. Choices and tiles exist only
 * at steps 1 to 3, so they never make an item learned.
 *
 * The spaced-review schedule takes the day's first answer, plus one Again for a first miss after a good rating.
 *
 * The caller must:
 * - for a card at step 4 or 5, grade that step's exercise as the item's first graded answer of the day, checks
 *   included, or the card can stall;
 * - call gradeStep only for the first try of each exercise in a sitting, and not for one set aside with
 *   "Mine may be right" or one that is only practice after the solution was shown;
 * - offer recognize-only items step 1 exercises only, as a card can't tell that it is one.
 */

type Step = NonNullable<Card['step']>;
export type StepAnswer = Pick<Exercise, 'step' | 'kind'> & { ok: boolean };

const KINDS: Record<Step, readonly Exercise['kind'][]> = {
  1: ['match', 'ear'],
  2: ['blankChoice', 'blankType'],
  3: ['buildLetters', 'buildWords'],
  4: ['spell'],
  5: ['english'],
};

// As in src/schedule.ts: whole days only.
const scheduler = fsrs({ enable_short_term: false, enable_fuzz: false });

export function newStepCard(id: string, now: Date): Card {
  return {
    phraseId: id, stage: 'new', mode: 'tiles', tileStreak: 0, confirmed: false, introducedAt: null,
    fsrs: createEmptyCard(now), step: 1, stepAt: now.getTime(),
  };
}

export const isLearned = (card: Card): boolean => card.step === 5;

/**
 * Whether a step 4 or 5 pass would count now: today is later than the last counting pass, and the card has
 * not been answered at all today (so the solution can't just have been seen). A clock set back gives false
 * until the date catches up.
 */
export function laterDay(card: Card, now: Date): boolean {
  const today = dayKey(now);
  const answered = card.fsrs.last_review;
  return today > (card.lastPass ?? '') && (!answered || today > dayKey(answered));
}

function passes(card: Card, step: Step, answer: StepAnswer): boolean {
  if (step === 5 && card.phraseId.startsWith('kl-')) {
    return answer.kind === 'spell' && answer.step >= 4;
  }
  return answer.step === step && KINDS[step].includes(answer.kind);
}

export function gradeStep(card: Card, answer: StepAnswer, now: Date): Card {
  const today = dayKey(now);
  const step: Step = card.step ?? 1;
  // A clock behind the last review would make the scheduler throw.
  const last = card.fsrs.last_review;
  const at = last && last > now ? last : now;
  const next: Card = {
    ...card,
    step,
    introducedAt: card.introducedAt ?? now,
    // No later than an imported file may hold (see importfile.ts).
    stepAt: Math.min(Math.max(now.getTime(), (card.stepAt ?? -Infinity) + 1), FLASH_AT_MAX),
  };

  // Whether this is a correct answer for the card's own step, on a day when it may count.
  const counts = answer.ok && passes(card, step, answer) && (step < 4 || laterDay(card, now));
  if (!answer.ok) {
    next.step = Math.max(1, step - 1) as Step;
    delete next.half;
  // At step 2 the choice half comes first. A typed half before it changes nothing.
  } else if (counts && (step !== 2 || answer.kind === 'blankChoice' || card.half)) {
    if (step === 2 && answer.kind === 'blankChoice') next.half = true;
    else {
      next.step = Math.min(5, step + 1) as Step;
      delete next.half;
      if (step === 4) next.everLearned = true;
    }
    if (today > (card.lastPass ?? '')) next.lastPass = today;
  }

  // Stage, mode, and the spaced-review schedule follow from the new step. Each day takes at most one good
  // rating and one Again. A day before the last rating (clock set back) is treated as that same day.
  const first = !last || dayKey(at) > dayKey(last);
  // A step 5 card is rated good only by an answer that counts, never by an easier question.
  const good = answer.ok && first && (step < 5 || counts);
  // A miss after a good rating is a real lapse. Below step 5, scheduled_days 0 records that today had its Again.
  const again = !answer.ok && (first || card.fsrs.scheduled_days !== 0);
  if (good || again) next.fsrs = scheduler.next(card.fsrs, at, good ? Rating.Good : Rating.Again).card;
  if (next.stage !== 'used') next.stage = next.step === 5 ? 'recall' : 'understand';
  next.mode = next.step! >= 4 ? 'keyboard' : 'tiles';
  if (next.step! < 5) {
    const missed = !answer.ok || (!first && card.fsrs.scheduled_days === 0);
    next.fsrs = { ...next.fsrs, due: addDays(at, 1), scheduled_days: missed ? 0 : 1 };
  }
  return next;
}
