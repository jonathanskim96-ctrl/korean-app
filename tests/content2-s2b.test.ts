import { describe, expect, it } from 'vitest';
import { blocked } from '../src/course2/blocked';
import { CURRICULUM } from '../src/course2/content';
import s1a from '../src/course2/content/s1a';
import s1b from '../src/course2/content/s1b';
import s2a from '../src/course2/content/s2a';
import s2b from '../src/course2/content/s2b';
import type { Exercise } from '../src/course2/driver-types';
import { joinParts } from '../src/course2/join';
import { checkFor, completed, parseStep, planSitting, screenFor, taughtTexts } from '../src/course2/session';
import { newStepCard } from '../src/course2/steps';
import { validate } from '../src/course2/validate';
import { addDays } from '../src/dates';
import { decompose } from '../src/hangul/jamo';
import type { Card } from '../src/schedule';

const course = joinParts([s1a, s1b, s2a, s2b]);
const byKorean = (korean: string) => s2b.items.find((i) => i.korean === korean)!;
const lesson = (id: string) => s2b.lessons.find((l) => l.id === id)!;
const NOW = new Date(2027, 0, 4, 9);

/** The first sitting of a lesson, with everything earlier learned and none of it due. */
function firstSitting(id: string, seed: number) {
  const done = course.lessons.slice(0, course.lessons.findIndex((l) => l.id === id));
  const results = done.map((x) =>
    ({ id: x.id, lessonId: x.id, day: '2026-12-01', outcome: 'passed' as const, right: [], missed: [], sets: [] }));
  const cards = new Map<string, Card>(done.flatMap((x) => x.items).map((itemId) => {
    const card = newStepCard(itemId, addDays(NOW, -30));
    return [itemId, { ...card, step: 5, introducedAt: addDays(NOW, -30), fsrs: { ...card.fsrs, due: addDays(NOW, 90) } }];
  }));
  return planSitting({ curriculum: course, results, cards, now: NOW, seed })!;
}

describe('Stage 2, lessons 15 to 28', () => {
  it('finish a valid Stage 2', () => {
    expect(validate([s1a, s1b, s2a, s2b], 2)).toEqual([]);
  });

  it('teach the words of the approved outline', () => {
    const words = (l: (typeof s2b.lessons)[number]) => l.items.map((id) => s2b.items.find((i) => i.id === id)!.korean).join(', ');
    expect(s2b.lessons.map((l) => [l.id, l.type, words(l)])).toEqual([
      ['s2-15', 'words', '화요일, 금요일, 내일'],
      ['s2-16', 'words', '목요일, 토요일, 어제'],
      ['s2-17', 'words', '과일, 달걀, 생선, 채소'],
      ['s2-18', 'words', '차, 주스, 맥주'],
      ['s2-19', 'words', '안녕히 계세요, 잘 먹었습니다, 또 만나요'],
      ['s2-20', 'words', '맛있어요, 주세요, 배고파요'],
      ['s2-21', 'words', '삼촌, 고모, 손자'],
      ['s2-22', 'words', '오빠, 언니'],
      ['s2-23', 'words', '지금, 아침, 저녁, 주말'],
      ['s2-24', 'words', '점심, 밤, 매일, 시'],
      ['s2-25', 'mixed', ''],
      ['s2-26', 'mixed', ''],
      ['s2-27', 'mixed', ''],
      ['s2-28', 'check', ''],
    ]);
  });

  it('label every item in full', () => {
    for (const i of s2b.items) {
      const politeness = i.korean === '안녕히 계세요' ? 'H' : /[요다]$/.test(i.korean) ? 'P' : 'N';
      expect(i, i.id).toMatchObject({ level: 1, politeness, source: 'AI-written', status: 'unchecked' });
    }
  });

  it('explain what to say when he is the one leaving, and keep the two goodbyes on different days', () => {
    expect(lesson('s2-19').pages[0]).toContain('When you leave and the other person stays, say 안녕히 계세요');
    expect(byKorean('안녕히 계세요').english).toContain('someone who is staying');
    expect(byKorean('안녕히 계세요').notSameDayAs).toEqual([s2a.items.find((i) => i.korean === '안녕히 가세요')!.id]);
    expect(byKorean('잘 먹었습니다').notSameDayAs).toEqual([s2a.items.find((i) => i.korean === '잘 먹겠습니다')!.id]);
  });

  it('only have 오빠 and 언니 recognized, and never test them', () => {
    expect(s2b.items.filter((i) => i.recognizeOnly).map((i) => i.korean)).toEqual(['오빠', '언니']);
    const [check] = s2b.checks;
    for (const part of check!.parts) expect(part.pool.filter((q) => ['오빠', '언니'].includes(q.korean))).toEqual([]);
    expect(check!.words!.ids).not.toContain(byKorean('오빠').id);
  });

  it('never ask a Stage 2 word as a meaning-free syllable in a Stage 1 stage check', () => {
    const plain = s1b.checks.flatMap((c) => c.parts.filter((p) => p.mode === 'spell').flatMap((p) => p.pool))
      .filter((q) => !q.english).map((q) => q.korean);
    expect(s2b.items.filter((i) => plain.includes(i.korean)).map((i) => i.korean)).toEqual([]);
  });

  it('never offer a barred spelling as a choice, and always offer at least two', () => {
    const known = taughtTexts(course);
    const choices = (id: string, seed: number) => {
      const ex = (screenFor({ curriculum: course }, seed, id) as { exercise: Exercise }).exercise;
      expect(ex.choices!.length, `${id} ${ex.answer}`).toBeGreaterThanOrEqual(2);
      for (const c of ex.choices!.filter((x) => x !== ex.answer)) {
        const made = ex.masked ? completed(ex, c) : c;
        expect(blocked(made, known), `${id} ${made}`).toBe(false);
      }
    };
    for (const l of s2b.lessons) {
      for (let seed = 1; seed <= 6; seed++) {
        for (const id of l.items) {
          choices(['new', 'match', 1, 's', l.id, id, 0].join('|'), seed);
          if (!s2b.items.find((i) => i.id === id)!.recognizeOnly) choices(['new', 'blankChoice', 2, 's', l.id, id, 0].join('|'), seed);
        }
        if (l.earSets.length) firstSitting(l.id, seed).queue.filter((id) => parseStep(id).kind === 'ear').forEach((id) => choices(id, seed));
      }
    }
  });

  it('let 안녕히 계세요 have wrong choices, though 계세 sounds like a barred word', () => {
    expect(blocked('안녕히 계세료')).toBe(false);
    expect(blocked('계세')).toBe(true); // alone, as a made-up pair
    for (const text of ['개새', '게세', '안녕히 개새요', '계세 시발']) expect(blocked(text), text).toBe(true);
  });

  it('never offer 딸 for 잘 before 먹다, which would be coarse', () => {
    for (const text of ['딸 먹었습니다', '딸 먹겠습니다']) expect(blocked(text, taughtTexts(course)), text).toBe(true);
  });

  it('plan each lesson with five typed words, in at most 45 screens besides review', () => {
    for (const l of s2b.lessons.filter((x) => x.type !== 'check')) {
      const { lessonId, queue } = firstSitting(l.id, 3);
      expect(lessonId).toBe(l.id);
      expect(queue.filter((id) => id.startsWith('check|')).length, l.id).toBe(5);
      expect(queue.length, l.id).toBeLessThanOrEqual(45);
    }
  });

  it('are in the app, ending with the Stage 2 check', () => {
    expect(CURRICULUM.lessons.filter((l) => l.stage === 2).at(-1)!.id).toBe('s2-28');
    for (const l of s2b.lessons) expect(CURRICULUM.lessons.map((x) => x.id)).toContain(l.id);
  });
});

describe('the Stage 2 check', () => {
  const check = checkFor(course, lesson('s2-28'));

  it('has 15 questions from sound and 15 from English, passing at 27 in total', () => {
    expect(check.parts.map((p) => [p.mode, p.count])).toEqual([['spell', 15], ['english', 15]]);
    expect(check.total).toBe(27);
  });

  it('can ask every tested word of the stage, always with its meaning', () => {
    const tested = [...s2a.items, ...s2b.items].filter((i) => !i.recognizeOnly);
    for (const part of check.parts) {
      expect(part.pool.map((q) => [q.korean, q.english])).toEqual(tested.map((i) => [i.korean, i.english]));
    }
    expect(check.words).toEqual({ ids: tested.map((i) => i.id), everPassed: 1, learnedNow: 0.9 });
  });

  it('asks 30 different words, and shows its page first', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const queue = firstSitting('s2-28', seed).queue;
      expect(parseStep(queue[0]!).kind).toBe('page');
      const asked = queue.filter((id) => id.startsWith('check|')).map((id) => parseStep(id).key!.replace(/^s2-(sound|english)-/, ''));
      expect(asked).toHaveLength(30);
      expect(new Set(asked).size).toBe(30);
    }
  });
});

it('no text needs a sound rule Stage 2 has not explained', () => {
  const taught = new Set(course.lessons.flatMap((l) => l.units));
  for (const text of [...s2b.items.map((i) => i.korean), ...s2b.lessons.flatMap((l) => l.syllables)]) {
    const parts = [...text.replace(/\s/g, '')].map((ch) => decompose(ch)!);
    parts.slice(0, -1).forEach((s, i) => {
      const next = parts[i + 1]!.initial;
      // Final ㅎ, and a stop beside ㅎ, make a breathy sound that has no page yet.
      expect(s.final === 'ㅎ' || (next === 'ㅎ' && 'ㄱㄷㅂㅅㅈ'.includes(s.final ?? '-')), text).toBe(false);
      if (s.final && next === 'ㅇ' && s.final !== 'ㅇ') expect(taught.has('rule:link'), text).toBe(true);
    });
  }
});
