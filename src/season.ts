import type { CheckState } from './check';
import { lessonUid, SEASON_CHECK_LESSON, SEASON_CHECK_UNIT, type LessonProgress } from './course';
import { dayKey } from './dates';
import type { ReviewRecord, TalkRecord } from './db';

/** What moved during the season. It is worked out from the history each time, and nothing is stored. */

export interface Season {
  from: string; // first use
  to: string; // the day the season check was finished
}

export interface SeasonCounts {
  recall: number;
  used: number;
}

/** Undefined until the season check is done. */
export function seasonSpan(progress: readonly LessonProgress[], firstUse: string): Season | undefined {
  const uid = lessonUid(SEASON_CHECK_UNIT, SEASON_CHECK_LESSON);
  const check = progress.find((p) => p.uid === uid && p.step === 'take');
  return check && { from: firstUse, to: dayKey(check.updatedAt) };
}

/**
 * Recall: items whose first correct typed answer, quizzes aside, falls in the season. One that passed the
 * starting spot check was at Recall already. Used: items whose first "yes, I used it" falls in the season.
 * Each item counts once. A hidden item still counts, as this is what happened.
 */
export function seasonCounts(
  { from, to }: Season, reviews: readonly ReviewRecord[], talks: readonly TalkRecord[], check?: CheckState,
): SeasonCounts {
  /** How many ids have their earliest day inside the season, whatever order the records are in. */
  const within = (found: readonly { id: string; day: string }[]) => {
    const first = new Map<string, string>();
    for (const { id, day } of found) if (day < (first.get(id) ?? '9999')) first.set(id, day);
    return [...first.values()].filter((day) => day >= from && day <= to).length;
  };
  return {
    recall: within(reviews
      .filter((r) => r.correct && r.mode === 'keyboard' && r.context !== 'quiz' && check?.spotResults[r.phraseId] !== true)
      .map((r) => ({ id: r.phraseId, day: dayKey(r.at) }))),
    used: within(talks.filter((t) => t.used === true).map((t) => ({ id: t.phraseId, day: t.day }))),
  };
}

export const recallLine = (n: number) => `Moved to Recall: ${n} ${n === 1 ? 'word or phrase' : 'words and phrases'}`;
export const usedLine = (n: number) => `Moved to Used: ${n} ${n === 1 ? 'word or phrase' : 'words and phrases'}`;
