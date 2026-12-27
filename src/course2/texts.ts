// Every string of the course that needs audio. An audio script would read nothing else.
import type { Curriculum } from './types';

const unique = (list: readonly string[]) => [...new Set(list.map((s) => s.normalize('NFC').trim()).filter(Boolean))];

/** Syllables of ear lessons and ear-test questions, which get two voices. */
export function earTexts(curriculum: Curriculum): string[] {
  return unique([
    ...curriculum.lessons.filter((l) => l.earSets.length > 0).flatMap((l) => l.syllables),
    ...curriculum.checks.flatMap((c) => c.parts.filter((p) => p.mode === 'ear').flatMap((p) => p.pool.map((q) => q.korean))),
  ]);
}

/**
 * Syllables, words, sentences, and check questions, once each, in course order. A letter item is heard
 * through its syllables, because a lone letter can't be spoken.
 */
export function texts(curriculum: Curriculum): string[] {
  return unique([
    ...curriculum.lessons.flatMap((l) => l.syllables),
    ...curriculum.items.flatMap((i) => (i.kind === 'letter' ? i.syllables : [i.korean])),
    ...curriculum.checks.flatMap((c) => c.parts.flatMap((p) => p.pool.map((q) => q.korean))),
  ]);
}
