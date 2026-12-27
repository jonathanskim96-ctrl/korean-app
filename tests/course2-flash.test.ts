import { describe, expect, it } from 'vitest';
import type { LessonProgress } from '../src/course';
import { canRead, readTaught, taughtUnits } from '../src/course2/taught';
import type { Curriculum, LessonDef, Result } from '../src/course2/types';
import { courseMarks, hiddenWords, hideId, visibleCards, type FlashCard } from '../src/flashcards/resolve';

const lesson = (id: string, units: string[]) => ({ id, units, type: 'letters' }) as LessonDef;
const course: Curriculum = {
  items: [], checks: [],
  lessons: [lesson('s1-01', ['ㅇ', 'ㅏ']), lesson('s1-02', ['ㅣ']), lesson('s1-03', ['-ㄴ'])],
};
const result = (lessonId: string, outcome: Result['outcome']): Result =>
  ({ id: `${lessonId}-${outcome}`, lessonId, day: '2026-12-01', outcome, right: [], missed: [], sets: [] });
const units = (...results: Result[]) => [...taughtUnits(course, results)];

describe('taught letters', () => {
  it('has none before the first lesson is finished', () => {
    expect(units()).toEqual([]);
  });

  it('takes the cleared lessons, and the one at the learner\'s place once it has been sat', () => {
    expect(units(result('s1-01', 'passed'))).toEqual(['ㅇ', 'ㅏ']);
    expect(units(result('s1-01', 'sounds'), result('s1-02', 'failed'))).toEqual(['ㅇ', 'ㅏ', 'ㅣ']);
    expect(units(result('s1-01', 'waiting'))).toEqual(['ㅇ', 'ㅏ']);
  });

  it('has them all once the lessons run out', () => {
    expect(units(...course.lessons.map((l) => result(l.id, 'passed')))).toEqual(['ㅇ', 'ㅏ', 'ㅣ', '-ㄴ']);
  });

  it('reads the results in the saved progress rows', async () => {
    const rows = [{ uid: 'u01-l1' }, { uid: 'u3001-l1', k: { results: [result('s1-01', 'passed')] } }];
    const db = { getProgress: async () => rows as unknown as LessonProgress[] };
    expect([...await readTaught(db, course)]).toEqual(['ㅇ', 'ㅏ']);
  });

  it('needs every letter of a text, finals included', () => {
    const taught = new Set(['ㅇ', 'ㅏ', 'ㅣ']);
    expect(canRead('아이', taught)).toBe(true);
    expect(canRead('아 이?', taught)).toBe(true);
    expect(canRead('안', taught)).toBe(false); // the final ㄴ is its own unit
    expect(canRead('나', taught)).toBe(false);
  });
});

describe('flashcards in the new course', () => {
  it('reads only its own marks', () => {
    const marks = { 'a:ke': { got: true, at: 1 }, 'new:a:ek': { got: false, at: 2 }, 'new:b:ke': { got: true, at: 3 } };
    expect(courseMarks(marks)).toEqual({ 'a:ek': { got: false, at: 2 }, 'b:ke': { got: true, at: 3 } });
  });

  it('hides a card with the same words as a hidden course item', () => {
    const card = { id: 'fc-x-001', korean: '아이 오이' } as FlashCard;
    const items = [{ id: 'ks-1-001', hidden: true }];
    const more = [{ id: 'ks-1-001', korean: '아이 오이.' }];
    expect(visibleCards([card], hiddenWords(items, []))).toEqual([card]);
    expect(visibleCards([card], hiddenWords(items, [], more))).toEqual([]);
    expect(visibleCards([card], hiddenWords([{ id: hideId(card.id), hidden: true }], [], more))).toEqual([]);
  });
});
