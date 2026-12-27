// Where the learner is in the new course, worked out from the results alone.
//
// Everything here treats the results as a set: it asks whether any result says something, on which
// different days, or what all of them add up to. So two devices that hold the same results agree, whatever
// order the results arrived in, and a result that is there twice changes nothing.
import type { Curriculum, KRow, LessonDef, Result, SoundSet } from './types';
import { SOUND_SETS } from '../hangul/sounds.ts';
import { addDayKey } from '../dates.ts';

/** The three-try rule, and the days a test waits for audio before it is "Not tested". */
export const SOUND_DAYS = 3;

/** Result.right also holds 'build:<word id>' for a new word built. */
export const BUILD = 'build:';
/** Result.missed also holds 'silent:<part id>' (or 'silent:words') for what audio alone held back. */
export const SILENT = 'silent:';
/** Result.missed also holds 'hidden:<part id>' when hidden items left too few questions to pass. */
export const HIDDEN = 'hidden:';
/** Result.missed also holds 'disputed:<key>' for the question swapped out by "Mine may be right". */
export const DISPUTED = 'disputed:';

/** Whether an entry of Result.right or Result.missed is a question, and not one of the markers above. */
export const isQuestionKey = (key: string): boolean =>
  ![BUILD, SILENT, HIDDEN, DISPUTED].some((marker) => key.startsWith(marker));

/** Every result saved in the progress rows of both devices, in no particular order. */
export const allResults = (rows: readonly { k?: KRow }[]): Result[] => rows.flatMap((row) => row.k?.results ?? []);

export const resultsFor = (results: readonly Result[], lessonId: string): Result[] =>
  results.filter((r) => r.lessonId === lessonId);

/** Lessons that are done with: passed, or moved past ('sounds'). */
export const clearedLessons = (results: readonly Result[]): Set<string> =>
  new Set(results.filter((r) => r.outcome === 'passed' || r.outcome === 'sounds').map((r) => r.lessonId));

/** Sound sets in their usual order, once each. */
export function sortSets(sets: Iterable<SoundSet>): SoundSet[] {
  const have = new Set(sets);
  return (Object.keys(SOUND_SETS) as SoundSet[]).filter((s) => have.has(s));
}

/** Sets passed over by the three-try rule. With `before`, only by lessons earlier than that one. */
export function passedSets(results: readonly Result[], before?: { curriculum: Curriculum; lessonId: string }): SoundSet[] {
  let counted = results.filter((r) => r.outcome === 'sounds');
  if (before) {
    const order = before.curriculum.lessons.map((l) => l.id);
    const here = order.indexOf(before.lessonId);
    counted = counted.filter((r) => order.indexOf(r.lessonId) >= 0 && order.indexOf(r.lessonId) < here);
  }
  return sortSets(counted.flatMap((r) => r.sets));
}

export interface Position {
  outOfLessons: boolean;
  lesson?: LessonDef; // the next one; absent when out of lessons
  /** 'practice' is a lesson that was failed: nothing new, and its check again. A check stays 'check'. */
  type?: KRow['type'];
  retake: boolean; // this lesson's check has been failed before
  notBefore?: string; // the first day the check may be taken again
  missed: string[]; // question keys missed and never yet right, to practice first
}

export function position(curriculum: Curriculum, results: readonly Result[]): Position {
  const cleared = clearedLessons(results);
  const lesson = curriculum.lessons.find((l) => !cleared.has(l.id));
  if (!lesson) return { outOfLessons: true, retake: false, missed: [] };
  const here = resultsFor(results, lesson.id);
  // A 'waiting' result isn't a try.
  const retake = here.some((r) => r.outcome === 'failed');
  // But once an answer has been missed or disputed, its solution has been seen, so it waits a day too.
  const seenDays = here
    .filter((r) => r.outcome === 'failed' ||
      (r.outcome === 'waiting' && r.missed.some((k) => isQuestionKey(k) || k.startsWith(DISPUTED))))
    .map((r) => r.day).sort();
  const right = new Set(here.flatMap((r) => r.right));
  const missed = [...new Set(here.flatMap((r) => r.missed))].filter((k) => isQuestionKey(k) && !right.has(k)).sort();
  return {
    outOfLessons: false,
    lesson,
    type: lesson.type === 'check' ? 'check' : retake ? 'practice' : 'lesson',
    retake,
    ...(seenDays.length ? { notBefore: addDayKey(seenDays[seenDays.length - 1]!, 1) } : {}),
    missed,
  };
}

/** Another go is on a later day than a failed try, or than one that showed a solution. A clock set back waits until the day comes round. */
export const canCheck = (pos: Position, today: string): boolean => !pos.notBefore || today >= pos.notBefore;
