import { expect, it } from 'vitest';
import { PARTS } from '../src/course2/content';
import { joinParts } from '../src/course2/join';
import type { Question } from '../src/course2/types';
import { normalize } from '../src/judge';

// Pages must not show the answers of a check still to come. Hidden stages are covered too.
const course = joinParts(PARTS);
const taught = new Set(course.items.map((i) => normalize(i.korean)));

/** Every run of Korean words in a page, each written without spaces, so 저는 학생이에요 also gives 학생이에요. */
function shownIn(page: string): Set<string> {
  const runs = new Set<string>();
  // Anything but a space between two words, such as a comma or English, ends a run.
  for (const text of page.match(/[가-힣]+(?: [가-힣]+)*/g) ?? []) {
    const words = text.split(' ');
    words.forEach((_, from) => words.slice(from).forEach((_w, n) => runs.add(words.slice(from, from + n + 1).join(''))));
  }
  return runs;
}

/** What a page may not show: every answer to a sentence, and syllables that are to be new. Taught words are fine. */
const secret = (q: Question): string[] => (q.unpracticed ? [q.korean]
  : q.english && !taught.has(normalize(q.korean)) ? [q.korean, ...q.accepted] : []).map(normalize);

it('finds a sentence, or part of one, inside a page', () => {
  expect([...shownIn('Say 뭐 마셔요? Or 저는 물을, then 마셔요.')]).toEqual(['뭐', '뭐마셔요', '마셔요', '저는', '저는물을', '물을']);
});

it('no page up to a check shows an answer that check asks as new', () => {
  const found: string[] = [];
  let compared = 0;
  course.lessons.forEach((lesson, at) => {
    const check = course.checks.find((c) => c.id === lesson.checkId);
    if (!check) return;
    const pages = course.lessons.slice(0, at + 1).flatMap((l) => l.pages.map((page, n) => ({ where: `${l.id} page ${n + 1}`, shown: shownIn(page) })));
    for (const q of check.parts.flatMap((p) => p.pool)) {
      for (const answer of secret(q)) {
        compared++;
        for (const p of pages) if (p.shown.has(answer)) found.push(`${p.where} shows ${answer}, asked in ${check.id}`);
      }
    }
  });
  expect(found).toEqual([]);
  expect(compared).toBeGreaterThan(1000);
});

it('a check\'s own pages never show any answer, taught or not', () => {
  for (const lesson of course.lessons.filter((l) => l.checkId)) {
    const pool = course.checks.find((c) => c.id === lesson.checkId)!.parts.flatMap((p) => p.pool);
    const shown = new Set(lesson.pages.flatMap((page) => [...shownIn(page)]));
    expect(pool.filter((q) => [q.korean, ...q.accepted].some((a) => shown.has(normalize(a)))).map((q) => q.korean), lesson.id).toEqual([]);
  }
});
