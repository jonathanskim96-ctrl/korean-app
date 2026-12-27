import { describe, expect, it } from 'vitest';
import { blocked } from '../src/course2/blocked';
import { grade, judge } from '../src/course2/checks';
import { CURRICULUM } from '../src/course2/content';
import s1a from '../src/course2/content/s1a';
import s1b from '../src/course2/content/s1b';
import s2a from '../src/course2/content/s2a';
import s2b from '../src/course2/content/s2b';
import s3 from '../src/course2/content/s3';
import type { Exercise } from '../src/course2/driver-types';
import { joinParts } from '../src/course2/join';
import { checkFor, completed, judgeExercise, parseStep, planSitting, screenFor, taughtTexts } from '../src/course2/session';
import { newStepCard } from '../src/course2/steps';
import type { Item, Result } from '../src/course2/types';
import { validate } from '../src/course2/validate';
import { addDays } from '../src/dates';
import { decompose } from '../src/hangul/jamo';
import { normalize } from '../src/judge';
import type { Card } from '../src/schedule';

const parts = [s1a, s1b, s2a, s2b, s3];
const course = joinParts(parts);
const NOW = new Date(2027, 2, 1, 9);
const lesson = (id: string) => s3.lessons.find((l) => l.id === id)!;
const items = (id: string) => lesson(id).items.map((x) => s3.items.find((i) => i.id === x)!);
type Sentence = Extract<Item, { kind: 'sentence' }>;
const sentences = s3.items.filter((i): i is Sentence => i.kind === 'sentence');
const teaching = s3.lessons.filter((l) => l.type !== 'check');
const checks = s3.checks;
const questions = checks.flatMap((c) => c.parts.flatMap((p) => p.pool.map((q) => ({ check: c.id, part: p, q }))));

/** Every prompt of the stage, and its answers. */
const prompts = [
  ...sentences.map((i) => ({ english: i.english, korean: i.korean, accepted: i.accepted })),
  ...questions.map(({ q }) => ({ english: q.english!, korean: q.korean, accepted: q.accepted })),
];
const answersOf = (english: string) => {
  const found = prompts.filter((p) => p.english === english);
  expect(found, english).toHaveLength(1);
  return [found[0]!.korean, ...found[0]!.accepted];
};
/** As the app grades it: a check question by grade(), and a lesson's sentence by judgeExercise(). */
function right(english: string, typed: string): boolean {
  const asked = questions.find(({ q }) => q.english === english);
  if (asked) return grade(asked.part, asked.q, typed).ok;
  const item = sentences.find((i) => i.english === english)!;
  const screen = screenFor({ curriculum: course }, 1, ['review', 'english', 5, 's', 's3-27', item.id, 0].join('|'));
  return judgeExercise((screen as { exercise: Exercise }).exercise, typed);
}

/** The first sitting of a lesson, with everything earlier learned and none of it due. */
function firstSitting(id: string, seed: number, earlier: Result[] = []) {
  const done = course.lessons.slice(0, course.lessons.findIndex((l) => l.id === id));
  const results = [...done.map((x): Result =>
    ({ id: x.id, lessonId: x.id, day: '2027-01-01', outcome: 'passed', right: [], missed: [], sets: [] })), ...earlier];
  const cards = new Map<string, Card>(done.flatMap((x) => x.items).map((itemId) => {
    const card = newStepCard(itemId, addDays(NOW, -30));
    return [itemId, { ...card, step: 5, introducedAt: addDays(NOW, -30), fsrs: { ...card.fsrs, due: addDays(NOW, 90) } }];
  }));
  return planSitting({ curriculum: course, results, cards, now: NOW, seed })!;
}

describe('Stage 3', () => {
  it('is valid after Stages 1 and 2', () => {
    expect(validate(parts, 3)).toEqual([]);
  });

  it('teaches the words and patterns of the approved outline, one pattern at a time', () => {
    const words = (id: string) => items(id).filter((i) => i.kind === 'word').map((i) => i.korean).join(', ');
    expect(s3.lessons.map((l) => [l.id, l.type, l.units.join(' '), words(l.id)])).toEqual([
      ['s3-01', 'sentences', 'pat:be', '회사원, 의사'],
      ['s3-02', 'sentences', '', '한국, 미국, 일본'],
      ['s3-03', 'check', '', ''],
      ['s3-04', 'sentences', 'pat:this', '이거, 그거, 저거'],
      ['s3-05', 'check', '', ''],
      ['s3-06', 'sentences', 'pat:have', '있다, 시간, 우산'],
      ['s3-07', 'sentences', 'pat:not-have -ㅄ', '없다, 약속, 문제'],
      ['s3-08', 'check', '', ''],
      ['s3-09', 'sentences', 'pat:object', '먹다, 마시다'],
      ['s3-10', 'sentences', '', '보다, 사다, 영화'],
      ['s3-11', 'sentences', '-ㄺ -ㅎ', '읽다, 좋아하다, 배우다'],
      ['s3-12', 'check', '', ''],
      ['s3-13', 'sentences', 'pat:not', '술, 드라마'],
      ['s3-14', 'check', '', ''],
      ['s3-15', 'sentences', 'pat:to', '가다, 학교, 식당'],
      ['s3-16', 'sentences', 'pat:at', '카페, 만나다'],
      ['s3-17', 'check', '', ''],
      ['s3-18', 'sentences', 'pat:question', '어디, 화장실'],
      ['s3-19', 'sentences', '', '누구, 언제, 오다'],
      ['s3-20', 'check', '', ''],
      ['s3-21', 'sentences', 'pat:want -ㅍ', '쉬다, 자다'],
      ['s3-22', 'check', '', ''],
      ['s3-23', 'sentences', 'pat:past', '시장, 많이'],
      ['s3-24', 'sentences', '', '음식, 재미있다'],
      ['s3-25', 'check', '', ''],
      ['s3-26', 'mixed', '', ''],
      ['s3-27', 'check', '', ''],
    ]);
  });

  it('labels every item in full', () => {
    for (const i of s3.items) {
      expect(i, i.id).toMatchObject({ level: 1, politeness: i.kind === 'sentence' ? 'P' : 'N', source: 'AI-written', status: 'unchecked' });
    }
  });

  it('keeps opposites on different days', () => {
    const id = (korean: string) => s3.items.find((i) => i.korean === korean)!;
    expect(id('없다').notSameDayAs).toEqual([id('있다').id]);
    expect(id('오다').notSameDayAs).toEqual([id('가다').id]);
  });

  it('says every sentence politely, and is never about someone who needs an honorific verb', () => {
    for (const p of prompts) {
      for (const a of [p.korean, ...p.accepted]) {
        expect(a, a).toMatch(/요[.?]?$/);
        expect(a, a).not.toMatch(/(^|\s)(나는|난|내|내가)(\s|$)/);
        expect(a, a).not.toMatch(/(어머니|아버지|할머니|할아버지|부모님)/);
        // The teacher is only ever named by 이에요 or 누구예요.
        if (/선생님[은이]?(\s|$)/.test(a)) expect(a, a).toMatch(/누구예요/);
      }
    }
  });

  it('never asks a word of Stage 3 as a meaning-free syllable in the Stage 1 check', () => {
    const plain = s1b.checks.flatMap((c) => c.parts.filter((p) => p.mode === 'spell').flatMap((p) => p.pool))
      .filter((q) => !q.english).map((q) => q.korean);
    expect(s3.items.filter((i) => plain.includes(i.korean)).map((i) => i.korean)).toEqual([]);
  });

  it('needs no sound rule that has not been explained', () => {
    for (const text of prompts.map((p) => p.korean)) {
      for (const token of text.replace(/[.?]/g, '').split(' ')) {
        const syllables = [...token].map((ch) => decompose(ch)!);
        syllables.slice(0, -1).forEach((s, i) => {
          const next = syllables[i + 1]!.initial;
          // A stop beside ㅎ is breathy, and ㄴ beside ㄹ changes. Neither has a page yet.
          expect(next === 'ㅎ' && /[ㄱㄷㅂㅅㅈㅊㅌㅍㄺㅄ]/.test(s.final ?? ''), text).toBe(false);
          expect((s.final === 'ㄴ' && next === 'ㄹ') || (s.final === 'ㄹ' && next === 'ㄴ'), text).toBe(false);
          expect(!!s.final && 'ㅁㅇㄱㅂ'.includes(s.final) && next === 'ㄹ', text).toBe(false);
          expect((s.final === 'ㄷ' || s.final === 'ㅌ') && next === 'ㅇ' && syllables[i + 1]!.vowel === 'ㅣ', text).toBe(false);
        });
      }
    }
  });

  it('never offers a barred spelling as a choice, and always at least two', () => {
    const known = taughtTexts(course);
    for (const l of teaching) {
      for (let seed = 1; seed <= 6; seed++) {
        for (const id of firstSitting(l.id, seed).queue.filter((q) => /\|(match|blankChoice|ear)\|/.test(q))) {
          const ex = (screenFor({ curriculum: course }, seed, id) as { exercise: Exercise }).exercise;
          expect(ex.choices!.length, `${id} ${ex.answer}`).toBeGreaterThanOrEqual(2);
          for (const c of ex.choices!.filter((x) => x !== ex.answer)) {
            const made = ex.masked ? completed(ex, c) : c;
            // A sentence with a whole wrong word in it is made of taught words only.
            if (!made.includes(' ')) expect(blocked(made, known), `${id} ${made}`).toBe(false);
          }
        }
      }
    }
  });

  it('plans each lesson with five typed answers, in at most 45 screens besides review', () => {
    for (const l of teaching) {
      const { lessonId, queue } = firstSitting(l.id, 3);
      expect(lessonId).toBe(l.id);
      expect(queue.filter((id) => id.startsWith('check|')).length, l.id).toBe(5);
      expect(queue.length, l.id).toBeLessThanOrEqual(45);
    }
  });

  it('is in the app, with nothing after it yet', () => {
    expect(CURRICULUM.lessons.at(-1)!.id).toBe(s3.lessons.at(-1)!.id);
    for (const x of s3.items) expect(CURRICULUM.items.map((i) => i.id)).toContain(x.id);
    expect(CURRICULUM.lessons.filter((l) => l.stage === 4)).toEqual([]);
  });
});

describe('the Stage 3 checks', () => {
  it('ask 10 for each pattern group with 9 right, and 30 at the end with 27', () => {
    const own = checks.filter((c) => c.id !== 's3-check');
    expect(own.map((c) => c.parts[0]!.id)).toEqual(['pat:be', 'pat:this', 'pat:have,not-have', 'pat:object', 'pat:not', 'pat:to,at',
      'pat:question', 'pat:want', 'pat:past']);
    for (const c of own) {
      expect(c.parts.map((p) => [p.mode, p.count, p.need]), c.id).toEqual([['english', 10, 9]]);
      expect(c.parts[0]!.pool.length, c.id).toBeGreaterThanOrEqual(30);
    }
    const final = checks.at(-1)!;
    expect(final.parts.reduce((n, p) => n + p.count, 0)).toBe(30);
    expect(final.total).toBe(27);
    expect(final.parts).toHaveLength(9);
  });

  it('never ask what a lesson teaches, or the same sentence in two checks', () => {
    const all = questions.map(({ q }) => normalize(q.korean));
    expect(new Set(all).size).toBe(all.length);
    const taught = new Set(sentences.map((i) => normalize(i.korean)));
    const taughtAnswers = new Set(sentences.flatMap((i) => i.accepted.map(normalize)));
    for (const { q } of questions) {
      expect([q.korean, ...q.accepted].filter((a) => taught.has(normalize(a))), q.english).toEqual([]);
      expect(taughtAnswers.has(normalize(q.korean)), q.korean).toBe(false);
    }
  });

  it('ask the past in the past check, not only a word with ㅆ in it', () => {
    for (const { q } of questions.filter((x) => x.check === 's3-past')) expect(q.korean).toMatch(/[었갔왔샀잤봤났셨웠였]어요[.?]$/);
  });

  it('have both 있어요 and 없어요, and both 에 and 에서', () => {
    const pool = (id: string) => checks.find((c) => c.id === id)!.parts[0]!.pool.map((q) => q.korean);
    expect(pool('s3-have').filter((k) => /있/.test(k))).toHaveLength(15);
    expect(pool('s3-have').filter((k) => /없/.test(k))).toHaveLength(15);
    expect(pool('s3-place').filter((k) => /에서 /.test(k)).length).toBeGreaterThanOrEqual(12);
    expect(pool('s3-place').filter((k) => /에 /.test(k)).length).toBeGreaterThanOrEqual(12);
  });

  it('show new sentences on a retake, besides the ones missed', () => {
    for (const c of checks) {
      const l = s3.lessons.find((x) => x.checkId === c.id)!;
      const asked = (earlier: Result[]) => firstSitting(l.id, 1, earlier).queue.filter((id) => id.startsWith('check|')).map((id) => parseStep(id).key!);
      const first = asked([]);
      expect(first).toHaveLength(c.id === 's3-check' ? 30 : 10);
      expect(new Set(first).size).toBe(first.length);
      // Half right the first day: the misses come back, and what was right isn't asked again.
      const half = first.length / 2;
      const result = judge(course, checkFor(course, l), {
        id: 'r1', lessonId: l.id, day: '2027-02-20', results: [], anyAudio: true,
        answers: first.map((key, i) => ({ key, typed: i < half ? questions.find(({ q }) => q.key === key)!.q.korean : '' })),
      });
      expect(result.outcome).toBe('failed');
      const second = asked([result]);
      expect(second.sort()).toEqual(first.slice(half).sort());
      // And there is a whole second sitting of sentences never seen.
      for (const p of c.parts) expect(p.pool.length - p.count).toBeGreaterThanOrEqual(p.count);
    }
  });

  it('pass when the taught answers are given', () => {
    for (const c of checks) {
      const l = s3.lessons.find((x) => x.checkId === c.id)!;
      const keys = firstSitting(l.id, 2).queue.filter((id) => id.startsWith('check|')).map((id) => parseStep(id).key!);
      const run = (wrong: number) => judge(course, checkFor(course, l), {
        id: 'r', lessonId: l.id, day: '2027-03-01', results: [], anyAudio: true,
        answers: keys.map((key, i) => ({ key, typed: i < wrong ? '몰라요' : questions.find(({ q }) => q.key === key)!.q.korean })),
      }).outcome;
      const allowed = c.id === 's3-check' ? 3 : 1;
      expect([run(0), run(allowed), run(allowed + 1)], c.id).toEqual(['passed', 'passed', 'failed']);
    }
  });
});

describe('answers', () => {
  // Written by hand, without looking at what the content builds: right answers, then wrong ones.
  it.each<[string, string[], string[]]>([
    ['I am a student.', ['저는 학생이에요', '학생이에요', '전 학생이에요', '저 학생이에요.', '저는학생이에요'],
      ['저는 학생예요', '저는 학생이예요', '나는 학생이에요', '저은 학생이에요', '저는 학생', '저는 학생이야', '저를 학생이에요']],
    ['I am a doctor.', ['저는 의사예요', '의사예요'], ['저는 의사이에요', '저는 의사에요', '저는 의사이예요']],
    ['I am an office worker.', ['회사원이에요', '저는 직장인이에요'], ['저는 회사예요', '저는 회사원예요']],
    ['I am American.', ['저는 미국 사람이에요', '미국인이에요'], ['저는 미국이에요', '저는 미국 사람예요']],
    ['My friend is Korean.', ['제 친구는 한국 사람이에요', '친구는 한국인이에요', '제 친구가 한국 사람이에요', '제 친구 한국 사람이에요'],
      ['저 친구는 한국 사람이에요', '한국 사람이에요', '제 친구은 한국 사람이에요', '저는 친구 한국 사람이에요']],
    ['My younger brother is a student.', ['제 동생은 학생이에요', '동생은 학생이에요', '우리 동생은 학생이에요', '저희 동생은 학생이에요'],
      ['제 형은 학생이에요', '제 동생는 학생이에요']],
    ['My older brother is a doctor.', ['형은 의사예요', '우리 형은 의사예요', '저희 형은 의사예요', '제 형은 의사예요', '우리 형이 의사예요'],
      ['누나는 의사예요', '형는 의사예요']],
    ['Today is Monday.', ['오늘은 월요일이에요', '오늘 월요일이에요'], ['오늘는 월요일이에요', '내일은 월요일이에요', '오늘은 월요일예요']],
    ['This is juice.', ['이거는 주스예요', '이거 주스예요', '이건 주스예요', '이것은 주스예요', '이게 주스예요'],
      ['그거는 주스예요', '이거은 주스예요', '이것는 주스예요', '이거는 주스이에요', '이거가 주스예요']],
    ['That is my coffee. (It\'s near the person you\'re talking to.)', ['그거는 제 커피예요', '그건 제 커피예요', '그거 제 커피예요'],
      ['저거는 제 커피예요', '이건 제 커피예요', '그거는 저 커피예요', '그거는 커피예요']],
    ['That is my bag. (It\'s far from both of you.)', ['저거는 제 가방이에요', '저건 제 가방이에요'], ['그거는 제 가방이에요']],
    ['There is bread.', ['빵이 있어요', '빵 있어요'], ['빵가 있어요', '빵을 있어요', '빵이에요', '빵이 없어요']],
    ['I have an umbrella.', ['저는 우산이 있어요', '우산 있어요', '전 우산이 있어요', '저는 우산 있어요'],
      ['저는 우산을 있어요', '저는 우산이에요', '저는 우산가 있어요', '저는 우산에 있어요']],
    ['I don\'t have time.', ['저는 시간이 없어요', '시간 없어요', '시간이 없어요'], ['저는 시간이 안 있어요', '시간을 없어요', '시간이 업어요']],
    ['There is no problem.', ['문제가 없어요', '문제없어요', '문제는 없어요'], ['문제이 없어요', '문제가 있어요', '문제를 없어요']],
    ['I don\'t have plans today.', ['저는 오늘 약속이 없어요', '오늘 저는 약속이 없어요', '오늘은 약속이 없어요', '오늘 약속 없어요', '저는 약속이 오늘 없어요'],
      ['오늘에 약속이 없어요', '내일 약속이 없어요', '저는 약속이 없어요']],
    ['I drink milk every day.', ['저는 매일 우유를 마셔요', '매일 우유 마셔요', '저는 우유를 매일 마셔요', '날마다 우유를 마셔요', '매일 저는 우유를 마셔요'],
      ['저는 매일 우유을 마셔요', '저는 매일 우유가 마셔요', '저는 우유를 마셔요', '저는 매일 우유를 먹어요', '저는 마셔요 매일 우유를', '매일에 우유를 마셔요']],
    ['My friend eats meat.', ['제 친구는 고기를 먹어요', '친구는 고기 먹어요', '제 친구가 고기를 먹어요'], ['고기를 먹어요', '제 친구를 고기는 먹어요', '제 친구는 고기을 먹어요']],
    ['I\'m learning Korean.', ['저는 한국어를 배워요', '한국어 배워요', '한국말을 배워요'], ['한국을 배워요', '한국어을 배워요', '한국말를 배워요', '저는 한국 사람을 배워요']],
    ['I like Korean music.', ['저는 한국 음악을 좋아해요', '한국 음악 좋아해요'], ['한국 음악이 좋아해요', '한국 음악를 좋아해요', '저는 한국 음악을 조아해요']],
    ['I eat eggs.', ['저는 달걀을 먹어요', '계란을 먹어요', '계란 먹어요'], ['계란를 먹어요', '달걀을 마셔요']],
    ['I don\'t eat meat.', ['저는 고기를 안 먹어요', '고기는 안 먹어요', '고기 안 먹어요', '저는 고기는 안 먹어요'],
      ['저는 안 고기를 먹어요', '고기를 먹어요', '저는 고기를 먹어요 안', '저는 고기를 없어요']],
    ['I go to school.', ['저는 학교에 가요', '학교에 가요', '학교 가요', '전 학교에 가요'], ['학교에서 가요', '저는 학교를 있어요', '학교가 가요', '학교에 와요']],
    ['I\'m at home.', ['저는 집에 있어요', '집에 있어요', '집이에요'], ['집에서 있어요', '집 있어요', '집이 있어요', '저는 집이에요', '집예요']],
    ['I\'m at school.', ['학교에 있어요', '학교예요'], ['저는 학교예요', '학교에서 있어요', '학교 있어요']],
    ['I meet a friend at a café.', ['저는 카페에서 친구를 만나요', '카페에서 친구 만나요', '친구를 카페에서 만나요', '커피숍에서 친구를 만나요'],
      ['카페에 친구를 만나요', '카페에서 친구가 만나요', '카페 친구를 만나요', '카페에서 친구를 봐요']],
    ['I eat meat at a restaurant.', ['식당에서 고기를 먹어요', '음식점에서 고기를 먹어요', '레스토랑에서 고기를 먹어요'], ['식당에 고기를 먹어요', '식당을 고기에서 먹어요']],
    ['The umbrella is in the bag.', ['우산은 가방에 있어요', '우산이 가방에 있어요', '가방에 우산이 있어요'], ['우산은 가방에서 있어요', '가방은 우산에 있어요', '우산을 가방에 있어요']],
    ['What is this?', ['이거 뭐예요', '이게 뭐예요?', '이건 뭐예요', '이거는 뭐예요', '이것은 무엇이에요'], ['이거 뭐에요', '뭐 이거예요', '이거 뭐이에요', '그거 뭐예요']],
    ['What are you eating?', ['뭐 먹어요?', '뭘 먹어요', '뭐를 먹어요', '무엇을 먹어요'], ['뭐가 먹어요', '먹어요 뭐', '뭐을 먹어요', '무엇를 먹어요']],
    ['Where is the bathroom?', ['화장실이 어디예요?', '화장실 어디예요', '화장실은 어디에 있어요', '화장실이 어디 있어요', '어디에 화장실이 있어요'],
      ['화장실이 어디에서 있어요', '어디 화장실이에요', '화장실을 어디예요', '화장실이 어디이에요']],
    ['Where is my bag?', ['제 가방이 어디 있어요', '제 가방 어디에 있어요', '제 가방은 어디 있어요'], ['저 가방이 어디 있어요', '어디 제 가방이 있어요', '제 가방이 어디서 있어요']],
    ['Where is the café?', ['카페가 어디예요', '커피숍이 어디예요', '카페 어디 있어요'], ['커피숍가 어디예요', '카페이 어디예요']],
    ['Where do you buy clothes?', ['어디서 옷을 사요', '어디에서 옷을 사요', '옷 어디서 사요', '옷을 어디에서 사요', '옷은 어디서 사요'],
      ['어디에 옷을 사요', '어디 옷을 사요', '옷는 어디서 사요', '옷이 어디서 사요', '옷은 어디에 사요']],
    ['Where do you learn Korean?', ['한국어는 어디서 배워요', '한국말은 어디서 배워요'], ['한국어은 어디서 배워요', '한국은 어디서 배워요']],
    ['When do you watch movies?', ['영화는 언제 봐요', '언제 영화 봐요'], ['영화가 언제 봐요', '언제에 영화를 봐요']],
    ['When do you have time?', ['언제 시간 있어요', '시간은 언제 있어요', '시간이 언제 있어요'], ['시간을 언제 있어요', '언제 시간이에요']],
    ['Who drinks coffee?', ['누가 커피를 마셔요', '커피는 누가 마셔요', '커피 누가 마셔요'], ['커피가 누가 마셔요', '누구가 커피를 마셔요', '커피는 누구 마셔요']],
    ['Who is learning Korean?', ['한국어는 누가 배워요', '한국말은 누가 배워요'], ['한국은 누가 배워요']],
    ['Who reads books?', ['누가 책을 읽어요', '책은 누가 읽어요'], ['누구를 책이 읽어요', '책이 누가 읽어요']],
    ['Who eats bread?', ['빵은 누가 먹어요', '빵 누가 먹어요'], ['빵는 누가 먹어요', '빵이 누가 먹어요']],
    ['When do you go to school?', ['학교는 언제 가요', '학교에는 언제 가요', '언제 학교 가요'], ['학교에서 언제 가요', '학교가 언제 가요']],
    ['Where did you buy it?', ['어디서 샀어요', '이거 어디서 샀어요', '그거 어디서 샀어요', '이건 어디서 샀어요', '그걸 어디서 샀어요', '어디서 이거를 샀어요'],
      ['어디 샀어요', '어디에 샀어요', '이거 어디서 사요', '이게 어디서 샀어요']],
    ['Where is the school?', ['학교가 어디예요', '어디에 학교가 있어요', '학교 어디 있어요'], ['어디에서 학교가 있어요', '어디에 학교를 있어요', '어디에 학교가 가요']],
    ['Where is your home?', ['집이 어디예요', '집은 어디예요'], ['집이 어디 가요', '집을 어디예요']],
    ['Who is coming?', ['누가 와요?'], ['누구 와요', '누구가 와요', '누구를 와요', '누가 가요']],
    ['Who is the teacher?', ['누가 선생님이에요', '선생님이 누구예요', '선생님은 누구예요'], ['누구가 선생님이에요', '누구 선생님이에요']],
    ['Who do you like?', ['누구를 좋아해요', '누구 좋아해요', '누굴 좋아해요'], ['누가 좋아해요']],
    ['When are you going to Korea?', ['언제 한국에 가요', '한국에 언제 가요', '한국 언제 가요', '한국은 언제 가요', '한국에는 언제 가요'], ['언제에 한국에 가요', '언제 한국에서 가요']],
    ['I want to drink water.', ['저는 물을 마시고 싶어요', '물 마시고 싶어요', '물이 마시고 싶어요'], ['물을 마셔고 싶어요', '물을 마시 싶어요', '물를 마시고 싶어요', '물을 마시고 시퍼요', '물을 마셔요']],
    ['I want to meet a friend.', ['친구를 만나고 싶어요', '친구 만나고 싶어요'], ['친구가 만나고 싶어요', '친구를 만나요 싶어요']],
    ['I want to watch a movie on the weekend.', ['주말에 영화를 보고 싶어요', '저는 주말에 영화 보고 싶어요', '영화를 주말에 보고 싶어요', '주말에는 영화가 보고 싶어요'],
      ['주말에서 영화를 보고 싶어요', '주말 영화를 보고 싶어요', '주말에 영화를 봐고 싶어요']],
    ['I met a friend yesterday.', ['어제 친구를 만났어요', '저는 어제 친구 만났어요', '어제 저는 친구를 만났어요', '어제는 친구를 만났어요'],
      ['어제 친구를 만나요', '어제 친구를 만나었어요', '어제에 친구를 만났어요', '내일 친구를 만났어요']],
    ['I went to the market yesterday.', ['어제 시장에 갔어요', '저는 어제 시장에 갔어요', '어제 시장 갔어요'], ['어제 시장에서 갔어요', '어제 시장에 가았어요', '어제 시장에 가요']],
    ['I was a doctor.', ['저는 의사였어요', '의사였어요'], ['저는 의사이었어요', '저는 의사예었어요', '저는 의사있었어요']],
    ['I was a student.', ['저는 학생이었어요', '학생이었어요'], ['저는 학생였어요', '저는 학생이였어요', '저는 학생이 있었어요']],
    ['The movie was fun.', ['영화가 재미있었어요', '영화 재밌었어요', '영화는 재미있었어요'], ['영화를 재미있었어요', '영화가 재미있어요', '영화가 재미었어요']],
    ['I\'m not drinking alcohol today.', ['오늘은 술을 안 마셔요', '저는 오늘은 술을 안 마셔요', '저는 오늘 술은 안 마셔요'], ['저는 오늘는 술을 안 마셔요', '오늘은 술을 마셔요']],
    ['I want to sleep now.', ['지금 자고 싶어요', '저는 지금은 자고 싶어요'], ['지금에 자고 싶어요', '지금 자요 싶어요']],
    ['I want to rest on Saturday.', ['토요일에 쉬고 싶어요', '저는 토요일에는 쉬고 싶어요'], ['토요일에서 쉬고 싶어요', '토요일을 쉬고 싶어요']],
    ['I ate a lot of fruit.', ['과일을 많이 먹었어요', '저는 과일 많이 먹었어요'], ['과일을 마니 먹었어요', '과일을 먹었어요 많이', '과일을 먹었어요']],
    ['I didn\'t go to work yesterday.', ['어제 회사에 안 갔어요', '저는 어제 회사에 안 갔어요', '어제 회사 안 갔어요', '어제 회사에는 안 갔어요', '회사는 어제 안 갔어요', '저는 어제는 회사에 안 갔어요'], ['어제 안 회사에 갔어요', '어제 회사에서는 안 갔어요', '어제 회사에 안 가요']],
    ['My friend came.', ['제 친구가 왔어요', '친구가 왔어요', '제 친구 왔어요'], ['친구를 왔어요', '제 친구가 갔어요']],
  ])('%s', (english, rights, wrongs) => {
    for (const typed of rights) expect(right(english, typed), `${typed} should be right`).toBe(true);
    for (const typed of wrongs) expect(right(english, typed), `${typed} should be wrong`).toBe(false);
  });

  it('let him leave out 저는, or shorten it, in every sentence that has it', () => {
    for (const p of prompts.filter((x) => /^저는 /.test(x.korean))) {
      const rest = p.korean.replace(/^저는 /, '');
      for (const start of ['', '전 ', '저 ']) expect(right(p.english, start + rest), start + p.korean).toBe(true);
    }
  });

  it('let him leave out 을, 를, 이, and 가 right before the verb, in every sentence', () => {
    for (const p of prompts) {
      for (const [re, verb] of [[/([가-힣])[을를] (?=\S+[.?]$|안 |많이 |\S+고 싶어요)/, ''], [/([가-힣])[이가] (?=[있없])/, '']] as const) {
        if (re.test(p.korean)) expect(right(p.english, p.korean.replace(re, `$1${verb} `)), p.korean).toBe(true);
      }
    }
  });

  it('take a time before or after 저는, and a place before or after the object', () => {
    for (const p of prompts) {
      const time = /^저는 (오늘|내일|어제|매일|주말에|토요일에|지금) (.+)$/.exec(p.korean);
      if (time) expect(right(p.english, `${time[1]} 저는 ${time[2]}`), p.korean).toBe(true);
      const place = /^(.*?)(\S+에서) ((?:\S+ )?\S+[을를]) (.+)$/.exec(p.korean);
      if (place) expect(right(p.english, `${place[1]}${place[3]} ${place[2]} ${place[4]}`), p.korean).toBe(true);
    }
  });

  it('take 은 or 는 on the thing, time, or place before a question word', () => {
    let tried = 0;
    for (const p of prompts.filter((x) => x.english.endsWith('?'))) {
      for (const a of [p.korean, ...p.accepted].map((x) => x.replace(/[.?]$/, ''))) {
        const m = /^((?:한국 |제 )?)(\S+?)(을|를|이|가|에|) ((?:언제|어디|어디서|어디에서|누가|누구|뭐)(?=예요$| ).*|(?:어디|누구)예요)$/.exec(a);
        if (!m || /^(이거|그거|저거|이것|그것|저것|이건|그건|저건|이걸|그걸|이게|그게|저게|제)$/.test(m[2]!)) continue;
        const noun = m[2]! + (m[3] === '에' ? '에' : '');
        if (/[은는]$/.test(noun)) continue;
        tried++;
        const topic = noun + (decompose(noun.at(-1)!)!.final ? '은' : '는');
        expect(right(p.english, `${m[1]}${topic} ${m[4]}`), `${p.english} ${m[1]}${topic} ${m[4]}`).toBe(true);
      }
    }
    expect(tried).toBeGreaterThan(60);
  });

  it('take 전 for 저는, or a noun without its particle, in a blank of the same sentence', () => {
    const blanked = (english: string, blank: string) => {
      const item = sentences.find((i) => i.english === english)!;
      for (let seed = 1; seed < 60; seed++) {
        const ex = (screenFor({ curriculum: course }, seed, ['new', 'blankType', 2, 's', 's3-26', item.id, 0].join('|')) as { exercise: Exercise }).exercise;
        if (ex.answer === blank) return ex;
      }
      throw new Error(`${blank} is never blanked`);
    };
    const me = blanked('I eat bread.', '저는');
    for (const typed of ['저는', '전', '저']) expect(judgeExercise(me, typed), typed).toBe(true);
    for (const typed of ['나는', '저은', '제', '제가']) expect(judgeExercise(me, typed), typed).toBe(false);
    const bread = blanked('I eat bread.', '빵을');
    for (const typed of ['빵을', '빵']) expect(judgeExercise(bread, typed), typed).toBe(true);
    for (const typed of ['빵를', '빵이', '밥을']) expect(judgeExercise(bread, typed), typed).toBe(false);
  });

  it('take 재밌다 for the word 재미있다', () => {
    const item = s3.items.find((i) => i.korean === '재미있다')!;
    const ex = (screenFor({ curriculum: course }, 1, ['review', 'english', 5, 's', 's3-27', item.id, 0].join('|')) as { exercise: Exercise }).exercise;
    expect(judgeExercise(ex, '재밌다')).toBe(true);
    expect(judgeExercise(ex, '재미다')).toBe(false);
  });

  it('are never asked with an English verb that could be present or past', () => {
    // "I read" is both. With a time or a negative, or when someone else reads, it is clear.
    for (const p of prompts.filter((x) => /\bread\b/.test(x.english) && !/(don't|do you|want to|doesn't) .*read/.test(x.english))) {
      expect(p.english).toMatch(/every day|yesterday|at home|at a café/);
    }
  });

  /** Wrong versions of an answer, made by one slip a beginner makes. */
  function slips(answer: string): string[] {
    const a = answer.replace(/[.?]/g, '');
    const final = (word: string) => decompose(word.at(-1)!)?.final;
    const tokens = a.split(' ');
    const at = (i: number, token: string) => tokens.map((t, n) => (n === i ? token : t)).join(' ');
    const verb = tokens.at(-1)!;
    const made: string[] = [
      a.replace(/요$/, ''), // casual
      a.replace(/^저는/, '나는'), a.replace(/^저는/, '저은'), a.replace(/^저는/, '저를'),
      a.replace(/^(제|우리|저희) /, '저는 '),
      a.replace(/이에요$/, '예요'), a.replace(/이에요$/, '이예요'), a.replace(/([^이])예요$/, '$1이에요'), a.replace(/([^이])예요$/, '$1에요'),
      a.replace(/이었어요$/, '이였어요'), a.replace(/([가-힣])였어요$/, '$1이었어요'),
      a.replace(/고 싶어요$/, '고 있어요'),
      ...(a.includes(' 안 ') ? [a.replace(' 안 ', ' '), `안 ${a.replace(' 안 ', ' ')}`] : []),
      ...(tokens.length > 1 ? [[verb, ...tokens.slice(0, -1)].join(' ')] : []), // the verb first
    ];
    tokens.slice(0, -1).forEach((t, i) => {
      const stem = t.slice(0, -1);
      if (!stem) return;
      // The other shape of a particle.
      if (/[을를]$/.test(t)) made.push(at(i, stem + (final(stem) ? '를' : '을')));
      if (/[은는]$/.test(t)) made.push(at(i, stem + (final(stem) ? '는' : '은')));
      if (/가$/.test(t) && !final(stem) && t !== '누가') made.push(at(i, `${stem}이`));
      if (/이$/.test(t) && final(stem) && t !== '많이') made.push(at(i, `${stem}가`));
      // The wrong particle.
      if (/[을를]$/.test(t) && !a.endsWith('싶어요')) made.push(at(i, stem + (final(stem) ? '이' : '가')));
      if (/[이가]$/.test(t) && /[있없]/.test(verb) && !/맛있|재미|재밌/.test(verb) && t !== '누가') made.push(at(i, stem + (final(stem) ? '을' : '를')));
      if (/에서$/.test(t)) made.push(at(i, t.slice(0, -1)), at(i, t.slice(0, -2)));
      else if (/에$/.test(t)) made.push(at(i, `${t}서`));
    });
    return made.filter((s) => normalize(s) !== normalize(a));
  }

  it('never take a slip in a particle, an ending, 안, or the word order', () => {
    let tried = 0;
    for (const p of prompts) {
      const all = new Set([p.korean, ...p.accepted].map(normalize));
      for (const answer of [p.korean, ...p.accepted]) {
        for (const wrong of slips(answer)) {
          tried++;
          expect(all.has(normalize(wrong)), `${p.english} ${wrong}, from ${answer}`).toBe(false);
        }
      }
    }
    expect(tried).toBeGreaterThan(5000);
  });

  it('never take the answer to another English prompt unless both say the same thing', () => {
    // "I have" without 저는 is the same Korean as "There is".
    for (const p of prompts) {
      for (const o of prompts) {
        if (p === o || !p.accepted.map(normalize).includes(normalize(o.korean))) continue;
        expect([p.english, o.english].sort().join(' | ')).toMatch(/I (have|had|don't have|didn't have) .*There (is|are|was)/);
      }
    }
  });

  it('explain "that" in every cue that has it', () => {
    for (const p of prompts.filter((x) => /\b(that|those)\b/i.test(x.english))) {
      expect(p.english).toMatch(/\((It's|They're) (near the person you're talking to|far from both of you)\.\)$/);
      expect(p.korean).toMatch(p.english.includes('near the person') ? /^그거/ : /^저거/);
    }
    expect(answersOf('This is juice.').every((a) => /^이/.test(a))).toBe(true);
  });
});
