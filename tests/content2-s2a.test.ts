import { describe, expect, it } from 'vitest';
import { blocked } from '../src/course2/blocked';
import { CURRICULUM } from '../src/course2/content';
import s1a from '../src/course2/content/s1a';
import s1b from '../src/course2/content/s1b';
import s2a from '../src/course2/content/s2a';
import type { Exercise } from '../src/course2/driver-types';
import { joinParts } from '../src/course2/join';
import { completed, planSitting, screenFor, taughtTexts } from '../src/course2/session';
import { newStepCard } from '../src/course2/steps';
import type { Item } from '../src/course2/types';
import { validate } from '../src/course2/validate';
import { addDays } from '../src/dates';
import { decompose, unitsOf } from '../src/hangul/jamo';
import type { Card } from '../src/schedule';

const course = joinParts([s1a, s1b, s2a]);
const items = new Map(course.items.map((i) => [i.id, i]));
const wordsOf = (lesson: (typeof s2a.lessons)[number]) => lesson.items.map((id) => items.get(id)!.korean);
const answersTo = (korean: string) => {
  const item = s2a.items.find((i) => i.korean === korean)!;
  return [item.korean, ...item.accepted];
};

/** The sound rules at work inside a text, read syllable by syllable. */
function rulesIn(text: string): Set<string> {
  const found = new Set<string>();
  const parts = [...text.replace(/\s/g, '')].map((ch) => decompose(ch)!);
  parts.slice(0, -1).forEach((s, i) => {
    const next = parts[i + 1]!.initial;
    if (!s.final) return;
    if (next === 'ㅇ' && s.final !== 'ㅇ') found.add('rule:link');
    if (!'ㄱㄲㅋㄷㅅㅆㅈㅊㅌㅂㅍ'.includes(s.final)) return;
    if ('ㄴㅁ'.includes(next)) found.add('rule:nasal');
    if ('ㄱㄷㅂㅅㅈ'.includes(next)) found.add('rule:tight');
  });
  return found;
}

describe('Stage 2, lessons 1 to 14', () => {
  it('follows every content rule, after the real Stage 1', () => {
    expect(validate([s1a, s1b, s2a], 's2-14')).toEqual([]);
  });

  it('teaches the words of the approved outline, with 학생 moved to lesson 3', () => {
    expect(s2a.lessons.map((l) => [l.id, wordsOf(l).join(', ')])).toEqual([
      ['s2-01', '안녕하세요, 안녕, 네, 저, 이름'],
      ['s2-02', '감사합니다, 고마워, 아니요, 선생님'],
      ['s2-03', '죄송합니다, 미안해, 괜찮아요, 학생'],
      ['s2-04', '일, 삼, 사, 육, 칠'],
      ['s2-05', '팔, 구, 십, 백, 원'],
      ['s2-06', '만나서 반갑습니다, 안녕히 가세요, 잘 먹겠습니다'],
      ['s2-07', '가족, 부모님, 형, 아들'],
      ['s2-08', '누나, 동생, 할머니'],
      ['s2-09', '딸, 할아버지, 사람'],
      ['s2-10', '김치, 빵, 국, 라면'],
      ['s2-11', '둘, 셋, 넷, 개, 명'],
      ['s2-12', '다섯, 여섯, 일곱, 여덟, 아홉'],
      ['s2-13', '열, 몇, 살'],
      ['s2-14', '월요일, 수요일, 오늘'],
    ]);
  });

  it('teaches each sound rule no later than the first text that needs it', () => {
    const taught = new Set(s1b.lessons.flatMap((l) => l.units));
    for (const l of s2a.lessons) {
      l.units.forEach((u) => taught.add(u));
      for (const text of [...wordsOf(l), ...l.syllables]) {
        for (const rule of rulesIn(text)) expect(taught.has(rule), `${l.id} ${text} needs ${rule}`).toBe(true);
      }
    }
  });

  it('gives every new final a page that shows it in a syllable', () => {
    for (const l of s2a.lessons) {
      for (const unit of l.units.filter((u) => u.startsWith('-'))) {
        expect(l.pages.some((p) => p.includes(unit.slice(1)) && unitsOf(p).includes(unit)), `${l.id} ${unit}`).toBe(true);
      }
      expect(l.pages.length, l.id).toBeGreaterThan(0);
    }
  });

  it('labels every item in full', () => {
    for (const i of s2a.items) expect(i, i.id).toMatchObject({ level: 1, source: 'AI-written', status: 'unchecked' });
    const labelled = (p: Item['politeness']) => s2a.items.filter((i) => i.politeness === p).map((i) => i.korean);
    expect(labelled('C')).toEqual(['안녕', '고마워', '미안해']);
    expect(labelled('P')).toEqual(['안녕하세요', '네', '감사합니다', '아니요', '죄송합니다', '괜찮아요', '만나서 반갑습니다', '잘 먹겠습니다']);
    expect(labelled('H')).toEqual(['안녕히 가세요']);
  });

  it('says which set each number belongs to, and who each goodbye and sibling word is for', () => {
    const cue = (korean: string) => s2a.items.filter((i) => i.korean === korean).map((i) => i.english).join();
    for (const n of ['일', '삼', '사', '육', '칠', '팔', '구', '십']) expect(cue(n), n).toContain('(dates and prices)');
    for (const n of ['둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열']) expect(cue(n), n).toContain('(counting things)');
    expect(cue('안녕히 가세요')).toContain('someone who is leaving');
    expect([cue('형'), cue('누나')]).toEqual(['older brother (said by a man)', 'older sister (said by a man)']);
  });

  it('accepts other natural answers', () => {
    expect(answersTo('감사합니다')).toContain('고맙습니다');
    expect(answersTo('네')).toContain('예');
    expect(answersTo('아니요')).toContain('아뇨');
    expect(answersTo('만나서 반갑습니다')).toContain('반갑습니다');
  });

  it('never offers a barred spelling as a choice, and always offers at least two', () => {
    const known = taughtTexts(course);
    for (const l of s2a.lessons) {
      for (const id of l.items) {
        for (let seed = 1; seed <= 6; seed++) {
          for (const [kind, step] of [['match', 1], ['blankChoice', 2]] as const) {
            const ex = (screenFor({ curriculum: course }, seed, ['new', kind, step, 's', l.id, id, 0].join('|')) as { exercise: Exercise }).exercise;
            expect(ex.choices!.length, `${kind} ${ex.answer}`).toBeGreaterThanOrEqual(2);
            for (const c of ex.choices!.filter((x) => x !== ex.answer)) {
              const made = ex.masked ? completed(ex, c) : c;
              expect(blocked(made, known), `${kind} ${made}`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('bars 섹 as a wrong choice for 셋, but not inside a longer word', () => {
    expect(blocked('섹')).toBe(true);
    expect(blocked('섹터')).toBe(false);
  });

  it('plans each lesson with its five-word check, in at most 45 screens besides review', () => {
    const now = new Date(2027, 0, 4, 9);
    s2a.lessons.forEach((l, i) => {
      const done = [...s1a.lessons, ...s1b.lessons, ...s2a.lessons.slice(0, i)];
      const results = done.map((x) =>
        ({ id: x.id, lessonId: x.id, day: '2026-12-01', outcome: 'passed' as const, right: [], missed: [], sets: [] }));
      // Everything earlier is learned, and none of it is due.
      const cards = new Map<string, Card>(done.flatMap((x) => x.items).map((id) => {
        const card = newStepCard(id, addDays(now, -30));
        return [id, { ...card, step: 5, introducedAt: addDays(now, -30), fsrs: { ...card.fsrs, due: addDays(now, 90) } }];
      }));
      const plan = planSitting({ curriculum: course, results, cards, now, seed: i })!;
      expect(plan.lessonId).toBe(l.id);
      expect(plan.queue.filter((id) => id.startsWith('check|')).length, l.id).toBe(5);
      expect(plan.queue.length, l.id).toBeLessThanOrEqual(45);
    });
  });

  it('is in the app, right after Stage 1', () => {
    const ids = CURRICULUM.lessons.map((l) => l.id);
    expect(ids.slice(ids.indexOf('s1-21'), ids.indexOf('s1-21') + 2)).toEqual(['s1-21', 's2-01']);
    for (const l of s2a.lessons) expect(ids).toContain(l.id);
  });
});
