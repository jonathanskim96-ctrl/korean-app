import { describe, expect, it } from 'vitest';
import s1b from '../src/course2/content/s1b';
import { joinParts } from '../src/course2/join';
import type { Item, Question } from '../src/course2/types';
import { stubStage1, validate } from '../src/course2/validate';
import { decompose, unitsOf } from '../src/hangul/jamo';
import { SOUND_SETS, soundsSame } from '../src/hangul/sounds';

const before = stubStage1(9); // lessons 1 to 9 are written in s1a, at the same time as this part
const course = joinParts([before, s1b]);
const words = (items: readonly Item[]) => items.filter((i) => i.kind === 'word');
const lessons = s1b.lessons.filter((l) => l.type !== 'check');
const lists = [...lessons.flatMap((l) => l.syllables), ...s1b.items.flatMap((i) => (i.kind === 'letter' ? i.syllables : []))];
const spelling = s1b.checks[0]!.parts[0]!.pool;
const ears = s1b.checks.flatMap((c) => c.parts).filter((p) => p.mode === 'ear');

describe('lessons s1-10 to s1-21', () => {
  it('finish a valid Stage 1', () => {
    expect(validate([before, s1b], 1)).toEqual([]);
  });

  it('teach the letters and words of the approved table, in its order', () => {
    const table = joinParts([stubStage1()]);
    const kept = (i: Item) => [i.id, i.korean, i.english];
    expect(words(s1b.items).map(kept)).toEqual(words(table.items.slice(before.items.length)).map(kept));
    for (const lesson of lessons.filter((l) => l.id !== 's1-17')) {
      const row = table.lessons.find((l) => l.id === lesson.id)!;
      expect(lesson.units).toEqual(row.units);
      expect(words(s1b.items.filter((i) => lesson.items.includes(i.id))).map((i) => i.id))
        .toEqual(row.items.filter((id) => id.startsWith('kw-')));
    }
    expect(s1b.lessons.map((l) => l.id)).toEqual(Array.from({ length: 12 }, (_, i) => `s1-${i + 10}`));
  });

  it('give every new letter and final its own item, taught in a syllable that uses it there', () => {
    for (const lesson of lessons) {
      const own = s1b.items.filter((i) => lesson.items.includes(i.id)).flatMap((i) => (i.kind === 'letter' ? [i] : []));
      expect(own.map((i) => i.unit)).toEqual(lesson.units.filter((u) => !u.startsWith('rule:')));
      for (const item of own) {
        expect(item.syllables.every((s) => s.length === 1 && unitsOf(s).includes(item.unit)), item.id).toBe(true);
      }
    }
  });

  it('label every item in full', () => {
    for (const item of s1b.items) {
      // 엄마 is casual, as 아빠 is in s1a.
      expect(item).toMatchObject({ level: 1, politeness: item.korean === '엄마' ? 'C' : 'N', source: 'AI-written', status: 'unchecked' });
    }
  });

  it('use no syllable twice in a list', () => {
    for (const lesson of lessons) expect(new Set(lesson.syllables).size, lesson.id).toBe(lesson.syllables.length);
  });

  it('keep syllables that link out of the lists that are spelled with no meaning', () => {
    // Typing what is heard (오시 for 옷이) isn't accepted, so these are only heard and said, in lesson 16.
    for (const lesson of lessons.filter((l) => l.id !== 's1-16')) {
      expect(lesson.syllables.every((s) => s.length === 1), lesson.id).toBe(true);
    }
  });
});

describe('the spelling check', () => {
  const fresh = spelling.filter((q) => q.unpracticed);

  it('has unpracticed syllables no earlier file could already use', () => {
    const taught = new Set(before.lessons.flatMap((l) => l.units));
    for (const q of fresh) {
      expect(unitsOf(q.korean).some((u) => !taught.has(u)), q.korean).toBe(true);
      expect(lists).not.toContain(q.korean);
    }
  });

  it('asks unpracticed syllables that all sound different', () => {
    for (const [i, a] of fresh.entries()) {
      for (const b of fresh.slice(i + 1)) expect(soundsSame(a.korean, b.korean), `${a.korean} ${b.korean}`).toBe(false);
    }
  });

  it('gives no meaning only where no later stage teaches the text as a word', () => {
    // The one-syllable words of Stage 2, and of the old units that Stage 4 is made from.
    const later = [...'네저일삼사육칠팔구십백원형딸빵국둘셋넷개명열몇살차밤시봄비배표방영천만'];
    for (const q of spelling.filter((x) => !x.english)) expect(later, q.korean).not.toContain(q.korean);
  });

  it('has practiced questions that really were practiced, with the meaning of each word', () => {
    const seen = new Set([...lists, ...before.lessons.flatMap((l) => l.syllables)]);
    for (const q of spelling.filter((x) => !x.unpracticed)) {
      const word = words(course.items).find((i) => i.korean === q.korean);
      expect(q.english, q.korean).toBe(word?.english);
      expect(!!word || seen.has(q.korean), q.korean).toBe(true);
    }
  });
});

describe('the ear checks', () => {
  /** The letter of the part's set that a question asks about, and the rest of the question. */
  const asked = (q: Question) => {
    const letters = SOUND_SETS[q.set!];
    let letter = '';
    const frame = [...q.korean].map((ch) => {
      const s = decompose(ch)!;
      const slots = [s.initial, s.vowel, s.final ?? ''];
      const at = letter ? -1 : slots.findIndex((x, i) => i < 2 && letters.includes(x));
      if (at >= 0) [letter] = slots.splice(at, 1, '*');
      return slots.join('');
    }).join('|');
    return { letter, frame };
  };

  it('ask each letter of a set equally often, in the same surroundings', () => {
    expect(ears.map((p) => p.set).sort()).toEqual(Object.keys(SOUND_SETS).sort());
    for (const part of ears) {
      const frames = new Map<string, string[]>();
      for (const q of part.pool) {
        const { letter, frame } = asked(q);
        frames.set(frame, [...(frames.get(frame) ?? []), letter]);
      }
      for (const [frame, letters] of frames) expect(letters.sort(), `${part.id} ${frame}`).toEqual([...SOUND_SETS[part.set!]].sort());
    }
  });

  it('never ask ㅡ against ㅜ after a lip consonant', () => {
    const flat = ears.find((p) => p.set === 'eu-u')!.pool;
    expect(flat.filter((q) => 'ㅁㅂㅃㅍ'.includes(decompose(q.korean)!.initial))).toEqual([]);
  });
});

it('the last check needs every Stage 1 word, once', () => {
  expect(s1b.checks.at(-1)!.words).toEqual({ ids: words(course.items).map((i) => i.id), everPassed: 1, learnedNow: 0 });
});
