import { describe, expect, it } from 'vitest';
import s1a, { UNPRACTICED } from '../src/course2/content/s1a';
import type { Question, StagePart } from '../src/course2/types';
import { stubStage1, validate } from '../src/course2/validate';
import { unitsOf } from '../src/hangul/jamo';
import { SOUND_SETS, soundsSame } from '../src/hangul/sounds';

const stub = stubStage1(9);
const lesson = (n: number) => s1a.lessons[n - 1]!;

describe('Stage 1, lessons 1 to 9', () => {
  it('follows every content rule', () => {
    expect(validate([s1a], 's1-09')).toEqual([]);
  });

  it('teaches exactly the letters and words of rebuild-plan.md, under their permanent ids', () => {
    const facts = (part: StagePart) => part.items.map((i) => [i.id, i.kind, i.korean, i.english]);
    expect(facts(s1a)).toEqual(facts(stub));
    const plan = (part: StagePart) => part.lessons.map((l) => [l.id, l.type, l.units, l.items, l.earSets]);
    expect(plan(s1a)).toEqual(plan(stub));
  });

  it('has exactly the syllables of the first-week table in lessons 1 to 5', () => {
    for (const n of [1, 2, 3, 4, 5]) expect(lesson(n).syllables, `lesson ${n}`).toEqual(stub.lessons[n - 1]!.syllables);
  });

  it('labels every item, with the two casual words and the polite one marked', () => {
    for (const i of s1a.items) expect([i.level, i.source, i.status], i.id).toEqual([1, 'AI-written', 'unchecked']);
    expect(s1a.items.filter((i) => i.politeness !== 'N').map((i) => [i.korean, i.politeness]))
      .toEqual([['나', 'C'], ['아빠', 'C'], ['비싸요', 'P']]);
  });

  it('practices each letter in syllables its lesson lists', () => {
    for (const l of s1a.lessons) {
      expect(new Set(l.syllables).size, l.id).toBe(l.syllables.length);
      for (const i of s1a.items) {
        if (i.kind === 'letter' && l.items.includes(i.id)) {
          expect(i.syllables.filter((s) => !l.syllables.includes(s)), i.korean).toEqual([]);
        }
      }
    }
  });

  it('keeps hints to one or two sentences', () => {
    for (const i of s1a.items) {
      if (i.kind !== 'letter') continue;
      expect(i.hint.match(/[.?!]"?(?=\s|$)/g)?.length, i.hint).toBeLessThanOrEqual(2);
      expect(i.hint, i.korean).toMatch(/[.?!]"?$/);
    }
  });

  it('has no two syllables in a lesson that sound the same', () => {
    for (const l of s1a.lessons) {
      l.syllables.forEach((a, x) => {
        expect(l.syllables.slice(x + 1).filter((b) => soundsSame(a, b)), `${l.id} ${a}`).toEqual([]);
      });
    }
  });

  it('gives ear lessons a syllable for every letter of their sets', () => {
    for (const n of [7, 9]) {
      const used = new Set(lesson(n).syllables.flatMap((s) => unitsOf(s)));
      const taught = new Set(s1a.lessons.slice(0, n).flatMap((l) => l.units));
      const wanted = lesson(n).earSets.flatMap((set) => SOUND_SETS[set].filter((u) => taught.has(u)));
      expect(wanted.filter((u) => !used.has(u)), `lesson ${n}`).toEqual([]);
    }
  });

  it('explains blocks, silent ㅇ, and that the app cannot judge pronunciation, in lesson 1', () => {
    const text = lesson(1).pages.join('\n');
    expect(text).toContain('ㅇ and ㅏ make 아');
    expect(text).toContain('it has no sound');
    expect(text).toContain("can't judge your pronunciation");
  });

  it('compares ㅗ with ㅜ in lesson 1, and gives pitch as a clue in lesson 9', () => {
    expect(lesson(1).pages.some((p) => p.startsWith('오 and 우 can sound close'))).toBe(true);
    expect(lesson(9).pages[0]).toContain('the pitch, the air, and the throat');
  });

  it('offers 40 to 60 syllables that a Stage 1 spelling check may use as unpracticed', () => {
    expect(UNPRACTICED.length).toBeGreaterThanOrEqual(40);
    expect(UNPRACTICED.length).toBeLessThanOrEqual(60);
    const practiced: Question[] = lesson(3).syllables.concat(lesson(4).syllables)
      .map((korean) => ({ key: `old-${korean}`, korean, accepted: [] }));
    const check: StagePart = {
      items: [],
      lessons: [{ id: 's1-10', stage: 1, title: 'Spelling', type: 'check', units: [], items: [], syllables: [], pages: [], earSets: [], checkId: 'try' }],
      checks: [{ id: 'try', parts: [{ id: 'spell', mode: 'spell', count: 20, need: 18, pool: [...practiced, ...UNPRACTICED] }] }],
    };
    expect(validate([s1a, check], 's1-09')).toEqual([]);
    UNPRACTICED.forEach((a, x) => {
      expect(UNPRACTICED.slice(x + 1).filter((b) => soundsSame(a.korean, b.korean)), a.korean).toEqual([]);
    });
  });
});
