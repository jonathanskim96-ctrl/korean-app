import { dayKey } from './dates';
import type { TalkRecord } from './db';

/** Call the returned function whenever the tab may have been away. */
export function newDayWatcher(now: () => Date, onNewDay: () => unknown): () => void {
  let day = dayKey(now());
  return () => {
    const today = dayKey(now());
    if (today === day) return;
    day = today;
    void onNewDay();
  };
}

/** The talk to ask "Did you use it?" about: the latest one from before today, if unanswered. */
export function pendingTalk(talks: readonly TalkRecord[], today: string): number | undefined {
  const last = [...talks].reverse().find((t) => t.day < today);
  return last && last.used === null ? last.id : undefined;
}
