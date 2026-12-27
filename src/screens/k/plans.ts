import { allResults } from '../../course2/position';
import { missedToday, needsAudio, planReview, planSitting, screenFor, type SessionInput } from '../../course2/session';
import { canRead, taughtUnits } from '../../course2/taught';
import type { Curriculum } from '../../course2/types';
import { dayKey } from '../../dates';
import type { App } from '../../ui';

/**
 * Whether a new sitting, and a review, would ask anything that can be answered now: without sound, or with
 * sound that there is. Nothing is saved.
 */
export async function plansNow(app: App, course: Curriculum): Promise<{ lesson: boolean; review: boolean }> {
  const { db } = app;
  const [progress, cards, items, pauses] = await Promise.all(
    [db.getProgress(), db.getCards(), db.getItems(), db.getPauses()]);
  const results = allResults(progress);
  const taught = taughtUnits(course, results);
  const hidden = new Set(items.filter((r) => r.hidden).map((r) => r.id));
  const ids = new Set(course.items.map((i) => i.id));
  const input: SessionInput = {
    curriculum: course, results, now: app.now(), seed: 1, pauses, hidden,
    cards: new Map(cards.filter((c) => ids.has(c.phraseId) || c.phraseId.startsWith('fix-')).map((c) => [c.phraseId, c])),
    fixes: items.flatMap((r) => (r.phrase && r.id.startsWith('fix-') && !hidden.has(r.id) && canRead(r.phrase.korean, taught)
      ? [{ id: r.id, korean: r.phrase.korean, english: r.phrase.cue, accepted: r.phrase.accepted }] : [])),
    playable: (text) => app.audio.source(text) !== null,
    shown: missedToday(course, progress, dayKey(app.now())),
  };
  // Pages alone, or exercises that can only be set aside, are nothing to do.
  const asks = (queue: readonly string[] = []) => queue.some((id) => {
    const screen = screenFor(input, input.seed, id);
    return screen.type === 'exercise'
      && (!needsAudio(screen.exercise) || app.audio.source(screen.exercise.audio!) !== null);
  });
  return { lesson: asks(planSitting(input)?.queue), review: asks(planReview(input, false).queue) };
}
