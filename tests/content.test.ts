import { describe, expect, it } from 'vitest';
import plan from './data/season-table.md?raw';
import { examplePhrase, toPhrase } from '../src/content/adapt';
import { UNITS } from '../src/content';
import type { LessonNo, Unit, UnitItem, WordItem } from '../src/content/types';
import { readSeasonTable, validateUnits } from '../src/content/validate';
import { estimate, LESSONS, newPicks, pairsOf } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { judge } from '../src/judge';
import { createCard } from '../src/schedule';
import { FIX_STYLES } from '../src/screens/fixes';
import { STYLE_NAMES } from '../src/ui';
import { FIXTURE_UNITS } from './unit-fixture';

const options = { table: readSeasonTable(plan), phrases: PHRASES };

describe('season table', () => {
  it('reads the ten units from the plan', () => {
    expect([...options.table.keys()]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(options.table.get(1)).toEqual({ theme: 'Introductions', pattern: '은/는 and 이/가 (topic and subject)' });
  });
});

describe('units', () => {
  it('real units are valid', () => expect(validateUnits(UNITS, options)).toEqual([]));
  it('the fixture is valid', () => expect(validateUnits(FIXTURE_UNITS, options)).toEqual([]));
});

/** The basics that fill the fifth places, in lesson order. */
const BASICS: Record<number, [LessonNo, string][]> = {
  1: [[1, '오'], [2, '아니요'], [3, '구'], [4, '이']],
  2: [[1, '넷'], [2, '뭐'], [3, '여덟'], [4, '다섯']],
  3: [[1, '가다'], [2, '오전'], [3, '여섯'], [4, '사']],
  4: [[1, '팔'], [2, '하다'], [3, '일곱'], [4, '좋아하다']],
  5: [[1, '수요일'], [2, '칠'], [3, '금요일'], [4, '토요일']],
  6: [[1, '자다'], [2, '아홉'], [3, '오늘'], [4, '왜']],
  7: [[1, '어떻게'], [2, '오다'], [3, '누구'], [4, '사다']],
  8: [[1, '보다'], [2, '저도 알아요.'], [3, '저는 잘 몰라요.'], [4, '영']],
  9: [[1, '어디'], [2, '몇'], [3, '지금']],
  10: [[1, '언제'], [2, '내일'], [3, '만나다']],
};
/** Two words that must not be newly taught on one day. */
const APART: [string, string][] = [
  ['이', '일'], ['사', '삼'], ['칠', '육'], ['칠', '일'], ['칠', '팔'],
  ['넷', '셋'], ['다섯', '여섯'], ['여섯', '여덟'], ['일곱', '여덟'], ['여덟', '열'],
  ['수요일', '목요일'], ['금요일', '토요일'], ['오전', '오후'], ['오늘', '어제'], ['오늘', '내일'], ['어제', '내일'],
  ['가다', '오다'], ['저도 알아요.', '저는 잘 몰라요.'], ['자다', '일어나다'], ['자다', '주무시다'], ['사다', '싸다'],
  ['어디', '언제'], ['아니요', '저는 회사원이 아니에요.'],
];

describe('the basics', () => {
  const found = UNITS.flatMap((u) => u.items.map((item) => ({ unit: u.number, item })));
  const byKorean = (korean: string) => found.find((x) => x.item.korean === korean)!;

  it('has all 38, each in its lesson, last in it, with ids from i17 up', () => {
    expect(Object.values(BASICS).flat()).toHaveLength(38);
    for (const unit of UNITS) {
      const added = unit.items.filter((i) => Number(i.id.slice(5)) >= 17);
      expect(added.map((i) => [i.lesson, i.korean]), unit.id).toEqual(BASICS[unit.number]);
      expect(added.map((i) => i.id)).toEqual(added.map((_, n) => `${unit.id}-i${17 + n}`));
      for (const i of added) {
        expect(unit.items.filter((x) => x.lesson === i.lesson).at(-1), i.id).toBe(i);
        expect([i.level, i.source, i.status, i.politeness], i.id)
          .toEqual([1, 'AI-written', 'unchecked', i.kind === 'phrase' || i.korean === '아니요' ? 'P' : 'N']);
      }
      // The first 16 stay as they were, in order.
      expect(unit.items.filter((i) => !added.includes(i)).map((i) => i.id))
        .toEqual(Array.from({ length: 16 }, (_, n) => `${unit.id}-i${String(n + 1).padStart(2, '0')}`));
    }
  });
  it('has at most five items a lesson, and every lesson takes 18 to 22 minutes', () => {
    for (const unit of UNITS) for (const lesson of LESSONS) {
      expect(unit.items.filter((i) => i.lesson === lesson).length, `${unit.id} ${lesson}`).toBeLessThanOrEqual(5);
      expect(estimate(unit, lesson), `${unit.id} ${lesson}`).toBeGreaterThanOrEqual(18);
      expect(estimate(unit, lesson), `${unit.id} ${lesson}`).toBeLessThanOrEqual(22);
    }
  });
  it.each(APART)('keeps %s and %s out of one lesson, and off one day', (a, b) => {
    const [x, y] = [byKorean(a), byKorean(b)];
    expect([x.unit, x.item.lesson]).not.toEqual([y.unit, y.item.lesson]);
    expect(pairsOf(UNITS).get(x.item.id)?.has(y.item.id)).toBe(true);
  });
  it('declares no other pair on a new item', () => {
    const pairs = found.filter((x) => Number(x.item.id.slice(5)) >= 17).flatMap((x) => x.item.notSameDayAs ?? []);
    expect(pairs).toHaveLength(APART.length);
  });
  it('gives a learner in Unit 3 the new Unit 1 and 2 items first', () => {
    const old = found.filter((x) => Number(x.item.id.slice(5)) < 17 && (x.unit < 3 || (x.unit === 3 && x.item.lesson < 3)));
    const now = new Date(2027, 0, 4, 9);
    const known = (ids: string[]) => ids.map((id) => ({ ...createCard(id, now, 'understand'), introducedAt: now }));
    const ids = old.map((x) => x.item.id);
    const pick = (cards: string[], lesson: LessonNo) =>
      newPicks({ units: UNITS, unit: 3, lesson, cards: known(cards), phrases: PHRASES, reviewOver: false });
    const first = pick(ids, 3);
    expect(first).toEqual(['u01-i17', 'u01-i18', 'u01-i19', 'u01-i20', 'u02-i17']);
    expect(pick([...ids, ...first], 4).slice(0, 3)).toEqual(['u02-i18', 'u02-i19', 'u02-i20']);
  });
  it.each([
    ['아니요', '아뇨', 'match'], ['아니요', '아니', 'wrongStyle'], ['아니요', '아니에요', 'notMatched'],
    ['뭐', '무엇', 'match'], ['영', '공', 'match'], ['누구', '누가', 'notMatched'], ['오전', '아침', 'notMatched'],
    ['넷', '사', 'notMatched'], ['사', '넷', 'notMatched'],
    ['저도 알아요.', '나도 알아', 'wrongStyle'], ['저도 알아요.', '저도 그 노래 알아요', 'match'],
    ['저도 알아요.', '저도 그거 알고 있어요', 'match'], ['저는 잘 몰라요.', '잘 모르겠어요', 'match'],
  ])('judges, for %s, %s as %s', (korean, input, result) => {
    const { unit, item } = byKorean(korean);
    expect(judge(input, toPhrase(UNITS[unit - 1]!, item)).result).toBe(result);
  });
  it.each([
    ['아니요', 'To someone you just met, answering a question: "No." (not 아니에요)'],
    ['영', 'zero (Sino-Korean)'],
    ['저도 알아요.', 'To an aunt who mentions a song: "I know it, too." (use 알다)'],
  ])('asks for %s with a clear cue', (korean, cue) => expect(byKorean(korean).item.cue).toBe(cue));
  it('has the reviewed examples for 만나다 and 사다', () => {
    const { unit, item: meet } = byKorean('만나다');
    expect(examplePhrase(UNITS[unit - 1]!, meet as WordItem)).toMatchObject({
      korean: '우리 일곱 시에 만나요.', cue: 'Let\'s meet at seven. (The same words can also mean "We\'re meeting at seven.")',
    });
    const buy = byKorean('사다');
    const phrase = examplePhrase(UNITS[buy.unit - 1]!, buy.item as WordItem);
    expect(phrase).toMatchObject({ korean: '편의점에서 물을 샀어요.', cue: 'I bought water at a convenience store.' });
    expect(judge('저는 편의점에서 물 샀어요', phrase).result).toBe('match');
    expect(judge('편의점에서 우산을 샀어요', phrase).result).toBe('notMatched');
  });
  it.each([
    [1, '일, 이, 삼, 사, 오, 육, 칠, 팔, 구, and 십.'],
    [2, '하나, 둘, 셋, 넷, 다섯, 여섯, 일곱, 여덟, 아홉, and 열.'],
    [3, '월요일, 화요일, 수요일, 목요일, 금요일, 토요일, and 일요일.'],
    [5, '일월, 이월, 삼월, 사월, 오월, 유월, 칠월, 팔월, 구월, 시월, 십일월, and 십이월.'],
  ])('lists a whole set in order in unit %i', (n, list) => {
    const unit = UNITS[n - 1]!;
    expect([unit.pattern.text, unit.basic?.text ?? ''].some((text) => text.includes(list))).toBe(true);
  });
});

type Draft = Unit[];
const item = (u: Draft, n: number) => u[0]!.items[n - 1]!;
const wordAt = (u: Draft, n: number) => item(u, n) as WordItem;
const set = (target: object, values: Record<string, unknown>) => Object.assign(target, values);

/** Each case breaks a copy of the fixture, and names the start of the error it must produce. */
const cases: [string, (u: Draft) => unknown, string][] = [
  ['repeated unit number', (u) => set(u[1]!, { number: 1 }), 'u02 | unit | unit-number:'],
  ['wrong unit id', (u) => set(u[0]!, { id: 'u1' }), 'u1 | unit | id-format:'],
  ['built-in style item id', (u) => set(item(u, 1), { id: 'p001' }), 'u01 | p001 | id-format:'],
  ['Fix list style item id', (u) => set(item(u, 1), { id: 'fix-1' }), 'u01 | fix-1 | id-format:'],
  ['repeated item id', (u) => set(item(u, 2), { id: 'u01-i01' }), 'u01 | u01-i01 | id-unique:'],
  ['wrong theme', (u) => set(u[0]!, { theme: 'Hello' }), 'u01 | unit | season-table: theme'],
  ['wrong pattern', (u) => set(u[0]!, { mainPattern: 'x' }), 'u01 | unit | season-table: mainPattern'],
  ['Korean repeated across units', (u) => set(u[1]!.items[1]!, { korean: '저는 회사원이에요' }), 'u02 | u02-i02 | duplicate:'],
  ['accepted answer repeated', (u) => set(item(u, 7), { accepted: ['저는 회사원이에요.'] }), 'u01 | u01-i07 | duplicate:'],
  ['built-in phrase repeated', (u) => set(item(u, 4), { korean: PHRASES[3]!.korean }), 'u01 | u01-i04 | duplicate:'],
  ['empty cue', (u) => set(item(u, 1), { cue: ' ' }), 'u01 | u01-i01 | empty: cue'],
  ['empty reading line', (u) => set(u[0]!.readings[1].lines[0]!, { english: '' }), 'u01 | reading 2 line 1 | empty:'],
  ['bad item level', (u) => set(item(u, 1), { level: 7 }), 'u01 | u01-i01 | meta: level'],
  ['missing example source', (u) => set(wordAt(u, 1).example, { source: undefined }), 'u01 | u01-i01 example | meta: source'],
  ['bad line politeness', (u) => set(u[0]!.pattern.examples[0]!, { politeness: 'X' }), 'u01 | pattern example 1 | meta: politeness'],
  ['bad reading line status', (u) => set(u[0]!.readings[0].lines[1]!, { status: 'ok' }), 'u01 | reading 1 line 2 | meta: status'],
  ['sound rule without a level', (u) => set(u[0]!.soundRule!, { level: undefined }), 'u01 | sound rule | meta: level'],
  ['bad kind', (u) => set(item(u, 4), { kind: 'idiom' }), 'u01 | u01-i04 | enum: kind'],
  ['bad item lesson', (u) => set(item(u, 4), { lesson: 6 }), 'u01 | u01-i04 | enum: lesson'],
  ['empty lesson', (u) => { u[1]!.items = u[1]!.items.filter((i: { lesson: number }) => i.lesson !== 1); }, 'u02 | lesson 1 | items-per-lesson:'],
  ['six items in a lesson', (u) => set(item(u, 7), { lesson: 1 }), 'u01 | lesson 1 | items-per-lesson:'],
  ['item in lesson 5', (u) => set(item(u, 11), { lesson: 5 }), 'u01 | lesson 5 | items-per-lesson:'],
  ['one-word phrase', (u) => set(item(u, 4), { korean: '회사원이에요.' }), 'u01 | u01-i04 | phrase-words:'],
  ['word with a space', (u) => set(item(u, 3), { korean: '대 학생' }), 'u01 | u01-i03 | word-spaces:'],
  ['neutral phrase', (u) => set(item(u, 4), { politeness: 'N' }), 'u01 | u01-i04 | neutral-word:'],
  ['neutral multi-word line', (u) => set(wordAt(u, 1).example, { politeness: 'N' }), 'u01 | u01-i01 example | neutral-word:'],
  ['unbuildable item', (u) => set(item(u, 3), { korean: '...' }), 'u01 | u01-i03 | tiles:'],
  ['unbuildable example', (u) => set(wordAt(u, 6).example, { korean: '...' }), 'u01 | u01-i06 example | tiles:'],
  ['example without its word', (u) => set(wordAt(u, 2).example, { korean: '좀 주세요.' }), 'u01 | u01-i02 example | example-word:'],
  ['polite answer without 요', (u) => set(item(u, 4), { accepted: ['나는 회사원이야.'] }), 'u01 | u01-i04 | politeness-ending:'],
  ['casual answer with 요', (u) => set(item(u, 5), { politeness: 'C', korean: '정말 반가워요.' }), 'u01 | u01-i05 | politeness-ending:'],
  ['honorific example without 요', (u) => set(wordAt(u, 1).example, { politeness: 'H', korean: '안녕하세요 선생님.' }), 'u01 | u01-i01 example | politeness-ending:'],
  ['wrongStyle also accepted', (u) => set(item(u, 5), { accepted: ['만나서 정말 반가워요'] }), 'u01 | u01-i05 | wrong-style:'],
  ['unknown notSameDayAs', (u) => set(item(u, 6), { notSameDayAs: ['u01-i99'] }), 'u01 | u01-i06 | not-same-day:'],
  ['notSameDayAs in one lesson', (u) => set(item(u, 8), { lesson: 2 }), 'u01 | u01-i06 | not-same-day:'],
  ['four readings', (u) => (u[0]!.readings as unknown[]).pop(), 'u01 | readings | readings:'],
  ['reading lessons out of order', (u) => set(u[0]!.readings[1], { lesson: 1 }), 'u01 | readings | readings:'],
  ['one-line reading', (u) => u[0]!.readings[2].lines.pop(), 'u01 | reading 3 | reading-lines:'],
  ['one question', (u) => (u[0]!.readings[3].questions as unknown[]).pop(), 'u01 | reading 4 | question-count:'],
  ['one option', (u) => set(u[0]!.readings[0].questions[0], { options: ['Me'] }), 'u01 | reading 1 question 1 | options:'],
  ['five options', (u) => set(u[0]!.readings[0].questions[0], { options: ['a', 'b', 'c', 'd', 'e'] }), 'u01 | reading 1 question 1 | options:'],
  ['repeated option', (u) => set(u[0]!.readings[0].questions[0], { options: ['Me', 'Me'] }), 'u01 | reading 1 question 1 | options:'],
  ['answer out of range', (u) => set(u[0]!.readings[0].questions[1], { answer: 3 }), 'u01 | reading 1 question 2 | answer:'],
  ['fractional answer', (u) => set(u[0]!.readings[0].questions[1], { answer: 0.5 }), 'u01 | reading 1 question 2 | answer:'],
  ['sound rule on an even unit', (u) => set(u[1]!, { soundRule: u[0]!.soundRule }), 'u02 | sound rule | sound-rule:'],
  ['odd unit without a sound rule', (u) => set(u[0]!, { soundRule: null }), 'u01 | sound rule | sound-rule:'],
  ['missing basic', (u) => set(u[0]!, { basic: null }), 'u01 | basic | basic-null:'],
  ['basic on unit 5', (u) => set(u[0]!, { number: 5, id: 'u05' }), 'u05 | basic | basic-null:'],
  ['Latin letters', (u) => set(item(u, 4), { korean: '저는 IT 회사원이에요.' }), 'u01 | u01-i04 | latin:'],
];

describe('validator rules', () => {
  it.each(cases)('rejects: %s', (_, breakIt, expected) => {
    const units = structuredClone(FIXTURE_UNITS);
    breakIt(units);
    const errors = validateUnits(units, options);
    expect(errors.some((e) => e.startsWith(expected)), errors.join('\n')).toBe(true);
  });
  it('allows an example without its word when the word ends in 다', () => {
    expect(wordAt(FIXTURE_UNITS, 6).example.korean).not.toContain('있다');
  });
  it('skips the season table unless it is given', () => {
    const units = structuredClone(FIXTURE_UNITS);
    set(units[0]!, { theme: 'Made up' });
    expect(validateUnits(units)).toEqual([]);
  });
});

const ENDING = 'politeness-ending';
/** Ending errors when a fixture word item (an answer) or a reading line is given this text and label. */
function endingErrors(where: 'answer' | 'line' | 'explanation' | 'example', korean: string, politeness: string): string[] {
  const units = structuredClone(FIXTURE_UNITS);
  const [target, place] = {
    answer: [item(units, 2), 'u01 | u01-i02'],
    line: [units[0]!.readings[0].lines[1]!, 'u01 | reading 1 line 2'],
    explanation: [units[0]!.pattern.examples[0]!, 'u01 | pattern example 1'],
    example: [wordAt(units, 2).example, 'u01 | u01-i02 example'],
  }[where] as [object, string];
  set(target, { korean, politeness });
  return validateUnits(units).filter((e) => e.startsWith(`${place} | ${ENDING}:`));
}

describe('politeness endings', () => {
  it.each(['처음 뵙겠습니다.', '만나서 반갑습니다.', '정말 감사합니다.', '아, 그렇죠?', '어디 가십니까?', '어서 오십시오.'])(
    'accepts %s as P and H, and rejects it as C', (text) => {
      for (const where of ['answer', 'example'] as const) {
        expect(endingErrors(where, text, 'P')).toEqual([]);
        expect(endingErrors(where, text, 'H')).toEqual([]);
        expect(endingErrors(where, text, 'C')).toHaveLength(1);
      }
    });
  it.each(['저는 학생입니다.', '너 학생이죠?'])('rejects %s as C everywhere', (text) => {
    for (const where of ['answer', 'line', 'explanation', 'example'] as const) {
      expect(endingErrors(where, text, 'C'), where).toHaveLength(1);
    }
  });
  it.each(['나는 학생이 아니다.', '추우니까', '필요', '이거 중요', '담요', '수요', '주요'])('allows %s as C', (text) => {
    expect(endingErrors('answer', text, 'C')).toEqual([]);
  });
  it('does not take 아니다 or a 요 noun for polite speech', () => {
    expect(endingErrors('answer', '학생이 아니다.', 'P')).toHaveLength(1);
    expect(endingErrors('answer', '이거 필요', 'P')).toHaveLength(1);
  });
  it('leaves 가요 counted as polite', () => expect(endingErrors('answer', '가요', 'C')).toHaveLength(1));
  it.each(['네', '감사합니다', '아니요', '선생님, 네.', '네, 선생님.', '아니요, 김 선생님.', '안녕하세요, 민수 씨.', '선생님', '민수 씨'])(
    'allows %s as P', (text) => expect(endingErrors('answer', text, 'P')).toEqual([]));
  it.each([['네', 'C'], ['네, 선생님.', 'C'], ['좋아, 선생님.', 'P'], ['안녕, 선생님.', 'P'], ['오늘은 좋네.', 'P'], ['안녕하세요 선생님.', 'P']])(
    'still judges %s as %s', (text, label) => expect(endingErrors('answer', text, label)).toHaveLength(1));
  it('judges every sentence, not only the last', () => {
    expect(endingErrors('line', '좋아요. 가자.', 'C')).toHaveLength(1);
    expect(endingErrors('line', '밥 먹었어? 좋아요.', 'P')).toHaveLength(1);
    expect(endingErrors('answer', '밥 먹었어? 좋아요.', 'P')).toHaveLength(1);
    expect(endingErrors('explanation', '갈게. 안녕히 계세요.', 'H')).toHaveLength(1);
  });
  it.each(['세 시.', '민수!', '지금 2.5', '올해', '한국어', '샤워', '빨래'])(
    'does not reject the fragment %s', (text) => {
      expect(endingErrors('line', text, 'P')).toEqual([]);
      expect(endingErrors('line', text, 'C')).toEqual([]);
    });
  it('does not reject a fragment before a polite sentence', () => {
    expect(endingErrors('line', '내일? 좋아요.', 'P')).toEqual([]);
    expect(endingErrors('answer', '내일? 좋아요.', 'P')).toEqual([]);
  });
  it.each(['시간이 있어.', '집에 갔지.', '괜찮아.', '내가 할게.', '뭐 해?', '내 친구야. 반가워.', '가고 싶어.', '여기 앉아.', '좀 어때?'])(
    'reports the casual line %s under P', (text) => expect(endingErrors('line', text, 'P')).not.toEqual([]));
  it('raises nothing for any built-in phrase under its own label', () => {
    const units = structuredClone(FIXTURE_UNITS);
    const spoken = PHRASES.flatMap((p) => [p.korean, ...p.accepted].map((korean) => ({ korean, politeness: p.style })));
    // As lines (lenient), then as answers (strict).
    units[0]!.pattern.examples = spoken.map((s) => ({ ...units[0]!.pattern.examples[0]!, ...s }));
    for (const [n, casual] of [[1, false], [2, true]] as const) {
      const texts = spoken.filter((s) => (s.politeness === 'C') === casual).map((s) => s.korean);
      set(item(units, n), { politeness: casual ? 'C' : 'P', korean: texts[0], accepted: texts.slice(1) });
    }
    expect(validateUnits(units).filter((e) => e.includes(ENDING))).toEqual([]);
  });
});

describe('family addresses, 예, and exclamations', () => {
  it.each(['엄마', '아빠', '이모', '고모', '삼촌', '누나', '형', '오빠', '언니'])('sets aside a trailing %s', (who) => {
    expect(endingErrors('answer', `밥 좀 주세요, ${who}`, 'P')).toEqual([]);
    expect(endingErrors('answer', `밥 좀 줘, ${who}`, 'P')).toHaveLength(1);
  });
  it.each(['예', '예.', '예, 선생님.', '아뇨', '아뇨.', '아뇨, 선생님.'])('counts %s as polite', (text) => {
    expect(endingErrors('answer', text, 'P')).toEqual([]);
    expect(endingErrors('answer', text, 'C')).toHaveLength(1);
  });
  it.each(['맛있겠다! 잘 먹겠습니다.', '재미있겠다! 저도 가고 싶어요.', '생일이다! 축하해요, 언니.'])(
    'allows the exclamation in %s', (text) => {
      expect(endingErrors('line', text, 'P')).toEqual([]);
      expect(endingErrors('answer', text, 'P')).toEqual([]);
    });
  it.each(['맛있겠다!', '맛있겠다. 잘 먹겠습니다.', '맛있겠다! 가자.', '저는 학생이다.', '저는 학생이다!', '좋아요. 저는 학생이다.'])(
    'still flags %s under P', (text) => {
      expect(endingErrors('line', text, 'P')).not.toEqual([]);
      expect(endingErrors('answer', text, 'P')).not.toEqual([]);
    });
  it('does not take 사이다 for a sentence', () => expect(endingErrors('line', '사이다.', 'P')).toEqual([]));
});

describe('question options', () => {
  const errors = (options: string[]) => {
    const units = structuredClone(FIXTURE_UNITS);
    set(units[0]!.readings[0].questions[0], { options });
    return validateUnits(units).filter((e) => e.startsWith('u01 | reading 1 question 1 | options:'));
  };
  it('keeps punctuation, so 2.5 and 25 differ', () => expect(errors(['2.5', '25'])).toEqual([]));
  it('ignores case and outer spaces', () => expect(errors(['Me', ' me '])).toHaveLength(1));
});

describe('exampleForm', () => {
  const errors = (values: Record<string, unknown>, korean: string) => {
    const units = structuredClone(FIXTURE_UNITS);
    set(item(units, 2), { korean: '나', ...values });
    set(wordAt(units, 2).example, { korean, politeness: 'P' });
    return validateUnits(units).filter((e) => /example-word|exampleForm/.test(e));
  };
  it('accepts a changed form that the example contains', () => {
    expect(errors({}, '내가 할게요.')).toHaveLength(1);
    expect(errors({ exampleForm: '내가' }, '내가 할게요.')).toEqual([]);
  });
  it('requires the example to contain the form, even for a word ending in 다', () => {
    expect(errors({ exampleForm: '내가' }, '나 할게요.')).toHaveLength(1);
    expect(errors({ korean: '있다', exampleForm: '있어' }, '시간이 없어요.')).toHaveLength(1);
    expect(errors({ exampleForm: ' ' }, '내가 할게요.')).not.toEqual([]);
  });
});

describe('adapt', () => {
  const unit = FIXTURE_UNITS[0]!;
  const find = (id: string): UnitItem => unit.items.find((i) => i.id === id)!;
  it('turns an item into a phrase', () => {
    expect(toPhrase(unit, find('u01-i05'))).toEqual({
      id: 'u01-i05', group: 1, pattern: unit.mainPattern, korean: '만나서 정말 반가워.', cue: 'cue for u01-i05',
      style: 'C', level: 1, source: 'test fixture', status: 'unchecked', accepted: [],
      wrongStyle: ['만나서 정말 반가워요.'], kind: 'phrase',
    });
    expect(toPhrase(unit, find('u01-i02'))).toMatchObject({ kind: 'word', style: 'N', wrongStyle: [] });
  });
  it('turns a word example into a practice phrase', () => {
    expect(examplePhrase(unit, find('u01-i02') as WordItem)).toMatchObject({
      id: 'u01-i02-example', korean: '물 좀 주세요.', cue: 'Some water, please.', style: 'P', kind: 'phrase',
    });
  });
});

describe('neutral label', () => {
  it('names N, and keeps it out of the Fix list choices', () => {
    expect(STYLE_NAMES.N).toBe('Neutral');
    expect(FIX_STYLES).toEqual(['C', 'P', 'H']);
  });
});
