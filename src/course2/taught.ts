// Which letters the learner has been taught, from their place in the new course.
import type { AppDb } from '../db';
import { unitsOf } from '../hangul/jamo.ts';
import { allResults, position, resultsFor } from './position.ts';
import type { Curriculum, Result, TaughtUnit } from './types';

/**
 * The units of every lesson before the learner's place, and of the lesson there once it has a result (it has
 * been sat, though not yet cleared). A lesson not yet finished once has taught nothing here.
 */
export function taughtUnits(curriculum: Curriculum, results: readonly Result[]): Set<TaughtUnit> {
  const { lesson } = position(curriculum, results);
  const here = lesson ? curriculum.lessons.indexOf(lesson) : curriculum.lessons.length;
  const sat = lesson && resultsFor(results, lesson.id).length ? 1 : 0;
  return new Set(curriculum.lessons.slice(0, here + sat).flatMap((l) => l.units));
}

/** The taught units, from what is saved now. */
export const readTaught = async (db: Pick<AppDb, 'getProgress'>, curriculum: Curriculum) =>
  taughtUnits(curriculum, allResults(await db.getProgress()));

/** Whether every letter of the text has been taught. */
export const canRead = (text: string, taught: ReadonlySet<TaughtUnit>): boolean =>
  unitsOf(text).every((unit) => taught.has(unit));
