import { describe, expect, it } from 'vitest';
import { joinParts } from '../src/course2/join';
import { earTexts, texts } from '../src/course2/texts';
import type { CheckDef, Curriculum, Item, LessonDef, Question, SoundSet, StagePart } from '../src/course2/types';
import { ID_RANGES, PATTERNS, stubStage1, validate } from '../src/course2/validate';

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;
type Word = Extract<Item, { kind: 'word' }>;
type Sentence = Extract<Item, { kind: 'sentence' }>;
const word = (id: string, korean: string, english: string, more: Partial<Word> = {}): Item =>
  ({ ...meta, id, kind: 'word', korean, english, accepted: [], ...more });
const sentence = (id: string, korean: string, english: string, pattern: string, words: string[], more: Partial<Sentence> = {}): Item =>
  ({ ...meta, politeness: 'P', id, kind: 'sentence', korean, english, accepted: [], pattern, words, ...more });
const lesson = (id: string, more: Partial<LessonDef> = {}): LessonDef =>
  ({ id, stage: Number(id[1]) as LessonDef['stage'], title: 'A lesson', type: 'words', units: [], items: [],
    syllables: [], pages: [], earSets: [], ...more });
const q = (korean: string, english?: string, more: Partial<Question> = {}): Question =>
  ({ key: `q-${korean}`, korean, accepted: [], ...(english ? { english } : {}), ...more });

const join = (...parts: StagePart[]): Curriculum => ({
  items: parts.flatMap((p) => p.items), lessons: parts.flatMap((p) => p.lessons), checks: parts.flatMap((p) => p.checks),
});

/** A valid Stage 1 through lesson 16, then a made-up Stage 2 and 3 lesson or two. */
const base = () => structuredClone(join(stubStage1(), {
  items: [
    word('kw-2-001', '저', 'I (polite)', { forms: ['제'] }),
    word('kw-2-002', '학생', 'student'),
    word('kw-2-003', '선생님', 'teacher'),
  ],
  lessons: [lesson('s2-01', { units: ['-ㅎ'], items: ['kw-2-001', 'kw-2-002', 'kw-2-003'] })],
  checks: [],
}, {
  items: [
    word('kw-3-001', '먹다', 'to eat', { forms: ['먹어요', '먹었어요', '먹고', '먹어'] }),
    word('kw-3-002', '있다', 'to exist', { forms: ['있어요', '있었어요'] }),
    sentence('ks-3-001', '저는 학생이에요.', 'I am a student.', 'be', ['kw-2-001', 'kw-2-002']),
  ],
  lessons: [
    lesson('s3-01', { type: 'sentences', units: ['pat:be'], items: ['ks-3-001'] }),
    lesson('s3-02', { type: 'sentences', units: ['pat:object', '-ㅆ'], items: ['kw-3-001', 'kw-3-002'] }),
  ],
  checks: [],
}));

const item = (c: Curriculum, id: string) => c.items.find((i) => i.id === id)!;
const at = (c: Curriculum, id: string) => c.lessons.find((l) => l.id === id)!;
/** The errors after breaking the base course. */
const broken = (change: (c: Curriculum) => void) => {
  const c = base();
  change(c);
  return validate(c, 's3-02');
};
const add = (c: Curriculum, lessonId: string, ...items: Item[]) => {
  c.items.push(...items);
  at(c, lessonId).items.push(...items.map((i) => i.id));
};
const has = (errors: string[], ...parts: string[]) =>
  expect(errors.find((e) => parts.every((p) => e.includes(p))), `${parts.join(' + ')}\n${errors.join('\n')}`).toBeDefined();

describe('a good course', () => {
  it('has no errors: the bare rebuild-plan lessons, and a little of Stages 2 and 3', () => {
    expect(validate(stubStage1(), 's1-16')).toEqual([]);
    expect(validate(base(), 's3-02')).toEqual([]);
    expect(validate(base())).toEqual(validate(base(), 's3-02'));
  });

  it('includes an empty course that is not expected to have anything yet', () => {
    expect(validate({ items: [], lessons: [], checks: [] })).toEqual([]);
  });

  it('lists every error at once, each with its lesson and item', () => {
    const errors = broken((c) => {
      item(c, 'kw-1-001').level = 9 as never;
      item(c, 'kw-1-005').source = '';
      item(c, 'kw-2-002').english = '';
    });
    expect(errors).toHaveLength(3);
    has(errors, 's1-01 | kw-1-001 | meta: level must be 1 to 6, not 9');
    has(errors, 's1-02 | kw-1-005 | meta: source');
    has(errors, 's2-01 | kw-2-002 | empty: english');
  });
});

describe('ids and labels', () => {
  it('rejects repeated and malformed ids', () => {
    has(broken((c) => { c.items.push({ ...item(c, 'kw-1-001') }); }), 'kw-1-001 | id-unique');
    has(broken((c) => { add(c, 's2-01', word('kw-1-900', '사람', 'person')); }), 's2-01 | kw-1-900 | id-format', 'kw-2-001');
    has(broken((c) => { c.lessons.push(lesson('s3-2', {})); }), 's3-2 | lesson | id-format');
    has(broken((c) => { c.lessons.push(lesson('s3-02')); }), 's3-02 | lesson | id-unique');
    has(broken((c) => { c.lessons.push(lesson('s2-02')); }), 's2-02 | lesson | lesson-order');
  });

  it('rejects items in no lesson, two lessons, or a lesson that lists a missing item', () => {
    has(broken((c) => { c.items.push(word('kw-2-009', '사람', 'person')); }), 'no lesson | kw-2-009 | no-lesson');
    has(broken((c) => { at(c, 's2-01').items.push('kw-1-001'); }), 's2-01 | kw-1-001 | item-once', 's1-01');
    has(broken((c) => { at(c, 's2-01').items.push('kw-2-404'); }), 's2-01 | kw-2-404 | missing-item');
  });

  it('rejects a source or status that claims more than is true', () => {
    has(broken((c) => { item(c, 'kw-2-002').status = 'checked'; }), 'kw-2-002 | meta: status must be unchecked');
    has(broken((c) => { item(c, 'kw-2-002').politeness = 'X' as never; }), 'kw-2-002 | meta: politeness');
  });

  it('matches politeness to the ending', () => {
    has(broken((c) => { item(c, 'ks-3-001').politeness = 'C'; }), 'ks-3-001 | politeness-ending: politeness C');
    has(broken((c) => { item(c, 'kw-2-002').politeness = 'P'; }), 'kw-2-002 | politeness-ending');
    has(broken((c) => { item(c, 'ks-3-001').politeness = 'N'; }), 'ks-3-001 | neutral-word');
  });
});

describe('lesson limits and units', () => {
  it('allows five new words and letters, not six', () => {
    const extra = ['사람', '사이', '소리', '이마', '보리'].map((k, n) => word(`kw-2-01${n}`, k, `thing ${n}`));
    expect(broken((c) => add(c, 's2-01', ...extra.slice(0, 2)))).toEqual([]);
    has(broken((c) => add(c, 's2-01', ...extra.slice(0, 3))), 's2-01 | lesson | too-many: 6 new words');
    has(broken((c) => { at(c, 's2-01').units.push('-ㄲ', '-ㄳ', '-ㄵ', '-ㄶ', '-ㄺ'); }), 's2-01 | lesson | too-many: 6 new letters');
  });

  it('requires every Korean string to use taught units', () => {
    has(broken((c) => add(c, 's2-01', word('kw-2-010', '삶', 'life'))), 's2-01 | kw-2-010 | untaught-unit: "삶" uses -ㄻ');
    has(broken((c) => { at(c, 's1-01').syllables.push('가'); }), 's1-01 | syllables | untaught-unit');
    has(broken((c) => { at(c, 's1-01').pages.push('Later comes ㄱ.'); }), 's1-01 | page 1 | untaught-unit');
    has(broken((c) => { item(c, 'kw-1-001').accepted.push('아기'); }), 's1-01 | kw-1-001 | untaught-unit');
    has(broken((c) => { at(c, 's2-01').units.push('ㅏ'); }), 's2-01 | lesson | unit: "ㅏ" was already taught');
    has(broken((c) => { at(c, 's2-01').units.push('pat:nothing'); }), 's2-01 | lesson | unit', 'pat:nothing');
  });

  it('requires a letter item for a new letter, shaped like a letter item', () => {
    has(broken((c) => { at(c, 's1-01').items.shift(); c.items.shift(); }), 's1-01 | lesson | letter: new letter ㅇ');
    has(broken((c) => { item(c, 'kl-01').korean = '아'; }), 'kl-01 | letter: korean must be the letter ㅇ');
    has(broken((c) => { (item(c, 'kl-01') as { syllables: string[] }).syllables = ['가']; }), 'kl-01 | letter: syllable "가"');
    has(broken((c) => { item(c, 'kl-01').english = 'ng'; }), 'kl-01 | letter: a letter has english');
  });

  it('keeps notSameDayAs pairs and the two "there is" patterns apart', () => {
    expect(broken((c) => { item(c, 'kw-1-001').notSameDayAs = ['kw-1-005']; })).toEqual([]);
    has(broken((c) => { item(c, 'kw-1-001').notSameDayAs = ['kw-1-002']; }), 'kw-1-001 | not-same-day: kw-1-002 is in the same lesson');
    has(broken((c) => { item(c, 'kw-1-001').notSameDayAs = ['kw-9']; }), 'not-same-day: kw-9 does not exist');
    has(broken((c) => { at(c, 's3-02').units.push('pat:have', 'pat:not-have'); }), 's3-02 | lesson | not-same-day');
  });
});

describe('sentences: declared words, forms, and patterns', () => {
  const say = (korean: string, words: string[], pattern = 'object', more: Partial<Sentence> = {}) => (c: Curriculum) =>
    add(c, 's3-02', sentence('ks-3-009', korean, 'A made-up cue.', pattern, words, more));

  it('accepts a declared form and a particle in the right shape', () => {
    expect(broken(say('저는 먹어요.', ['kw-2-001', 'kw-3-001']))).toEqual([]);
    expect(broken(say('제 학생을 먹어요.', ['kw-2-001', 'kw-2-002', 'kw-3-001']))).toEqual([]);
    expect(broken(say('선생님이 있어요.', ['kw-2-003', 'kw-3-002']))).toContain(
      's3-02 | ks-3-009 | untaught-word: "선생님이" in "선생님이 있어요." uses an ending, particle, or word whose pattern is not taught yet');
  });

  it('accepts past, "want to", and "not" once their patterns are taught', () => {
    for (const [pattern, korean] of [['past', '먹었어요.'], ['want', '먹고 싶어요.'], ['not', '안 먹어요.']]) {
      const errors = broken((c) => {
        at(c, 's3-02').units.push(`pat:${pattern}`, '-ㅍ');
        say(korean, ['kw-3-001'], pattern)(c);
      });
      expect(errors, korean).toEqual([]);
    }
  });

  it('catches an untaught ending, particle, or free word', () => {
    has(broken(say('먹었어요.', ['kw-3-001'])), 'ks-3-009 | untaught-word: "먹었어요"', 'pattern is not taught');
    has(broken(say('안 먹어요.', ['kw-3-001'])), '"안"', 'pattern is not taught');
    has(broken(say('학생하고 먹어요.', ['kw-2-002', 'kw-3-001'])), '"학생하고"', 'pattern is not taught');
    has(broken(say('학생처럼 먹어요.', ['kw-2-002', 'kw-3-001'])), '"학생처럼"', 'not a taught word');
    has(broken(say('학생를 먹어요.', ['kw-2-002', 'kw-3-001'])), '"학생를"');
    has(broken(say('먹다 있어요.', ['kw-3-001', 'kw-3-002'])), '"먹다"');
    has(broken(say('먹을게요.', ['kw-3-001'])), '"먹을게요"');
  });

  it('catches an untaught word, one taught later, and a wrong words list', () => {
    has(broken(say('사과를 먹어요.', ['kw-3-001'])), '"사과를"', 'which is missing from words');
    has(broken(say('물고기를 먹어요.', ['kw-3-001'])), '"물고기를"', 'not a taught word');
    has(broken((c) => {
      c.lessons.push(lesson('s3-03', { items: ['kw-3-050'] }));
      c.items.push(word('kw-3-050', '물고기', 'fish'));
      say('물고기를 먹어요.', ['kw-3-001'])(c);
    }), '"물고기를"', 'taught later (s3-03)');
    has(broken(say('먹어요.', ['kw-3-001', 'kw-2-002'])), 'words: kw-2-002 (학생) is listed but');
    has(broken(say('먹어요.', ['kw-3-001', 'kl-01'])), 'words: kl-01 is not a word item');
  });

  it('rejects a pattern that is unknown, not taught, or used before Stage 3', () => {
    has(broken(say('먹어요.', ['kw-3-001'], 'nothing')), 'pattern: "nothing" is not in PATTERNS');
    has(broken(say('먹어요.', ['kw-3-001'], 'past')), 'pattern: pat:past is not taught yet');
    has(broken((c) => add(c, 's2-01', sentence('ks-2-001', '저는 학생이에요.', 'x', 'be', ['kw-2-001', 'kw-2-002']))), 'sentence-stage');
  });

  it('rejects a form with an ending the course never teaches', () => {
    const forms = (korean: string, list: string[]) => broken((c) => {
      add(c, 's3-02', word('kw-3-009', korean, 'to do a thing', { forms: list }));
    });
    for (const bad of ['갈게요', '갈까요', '가네요', '가지요', '가서요', '가겠어요', '가면', '갑니다', '간다', '가자', '가라', '가지만', '가게', '먹어요']) {
      has(forms('가다', [bad]), 'form-ending', `"${bad}"`);
    }
    expect(forms('가다', ['가요', '갔어요', '가고', '가', '갔어', '가세요', '가니까', '가서', '가러', '갈'])).toEqual([]);
    expect(forms('서다', ['서요', '서서'])).toEqual([]);
    expect(forms('세다', ['세요', '셌어요'])).toEqual([]);
    expect(forms('자다', ['자', '자요', '잤어요'])).toEqual([]);
    expect(forms('모르다', ['몰라', '몰라요', '몰랐어요'])).toEqual([]);
    has(forms('가다', ['서요']), 'form-ending');
    has(broken((c) => { (item(c, 'kw-2-002') as { forms?: string[] }).forms = ['학생요']; }), 'form-ending', 'on a noun');
  });

  it('knows which patterns there are', () => {
    expect(Object.keys(PATTERNS).slice(0, 11)).toEqual(
      ['be', 'this', 'have', 'not-have', 'object', 'not', 'to', 'at', 'question', 'want', 'past']);
  });
});

describe('cues, names, and romanization', () => {
  it('rejects two answers with one English cue, unless each accepts the other', () => {
    has(broken((c) => { item(c, 'kw-2-002').english = 'A nose'; }), 's2-01 | kw-2-002 | duplicate-cue', 'kw-1-');
    expect(broken((c) => {
      item(c, 'kw-2-002').english = 'teacher';
      item(c, 'kw-2-002').accepted = ['선생님'];
      item(c, 'kw-2-003').accepted = ['학생'];
    })).toEqual([]);
  });

  it('rejects the same word twice, and allows two words spelled alike that are told apart', () => {
    const again = (english: string, more: Partial<Word> = {}) => broken((c) => add(c, 's2-01', word('kw-2-010', '개', english, more)));
    const dog = base().items.find((i) => i.korean === '개')!.id;
    has(again('dog', { notSameDayAs: [dog] }), 'kw-2-010 | duplicate');
    has(again('counter for things'), 'kw-2-010 | duplicate');
    expect(again('counter for things', { notSameDayAs: [dog] })).toEqual([]);
  });

  it('rejects names of people in Korean and English', () => {
    has(broken((c) => add(c, 's2-01', word('kw-2-010', '민수', 'a friend of mine'))), 'kw-2-010 | name: "민수"');
    has(broken((c) => { at(c, 's2-01').pages.push('민수 씨'); }), 's2-01 | page 1 | name');
    for (const cue of ['This is Daniel.', 'Minsu eats.', 'Ask Mr. Smith.']) {
      has(broken((c) => { item(c, 'ks-3-001').english = cue; }), 'ks-3-001 | name');
    }
    for (const cue of ['I am in Korea on Monday.', "I'm a student. He's Korean.", 'Is it "New York"?',
      'I am from Italy.', 'I am from India.', 'I am from Thailand.', 'I am Russian.', 'I am from Mexico.']) {
      expect(broken((c) => { item(c, 'ks-3-001').english = cue; }), cue).toEqual([]);
    }
  });

  it('rejects romanization and Latin letters in Korean', () => {
    has(broken((c) => { at(c, 's1-01').pages.push('Say it like eo.'); }), 's1-01 | page 1 | romanization: "eo"');
    has(broken((c) => { (item(c, 'kl-01') as { hint: string }).hint = 'annyeonghaseyo'; }), 'kl-01 | romanization');
    has(broken((c) => { item(c, 'kw-1-001').accepted.push('ai'); }), 'kw-1-001 | latin');
    expect(broken((c) => { at(c, 's1-01').pages.push('People smile. 아 is as in "father".'); })).toEqual([]);
  });
});

describe('checks', () => {
  const SPELL = ['아', '이', '오', '우', '어', '으', '나', '너', '노', '누'];
  const checked = (check: CheckDef, lessonId = 's3-03', earlier: (c: Curriculum) => void = () => {}) => {
    const c = base();
    c.lessons.push(lesson(lessonId, { type: 'check', checkId: check.id }));
    c.lessons.sort((a, b) => a.id.localeCompare(b.id));
    c.checks.push(check);
    earlier(c);
    return validate(c, 's3-02');
  };
  const one = (mode: 'spell' | 'ear' | 'english', pool: Question[], more: Partial<CheckDef['parts'][number]> = {}): CheckDef =>
    ({ id: 'c', parts: [{ id: 'p', mode, count: 2, need: 2, pool, ...more }] });
  const sentences = ['저는 선생님이에요.', '선생님은 학생이에요.', '학생을 먹어요.', '선생님을 먹어요.']
    .map((s, n) => q(s, `New sentence ${n}.`));

  it('accepts new sentences made of taught words and patterns', () => {
    expect(checked(one('english', sentences))).toEqual([]);
  });

  it('needs a pool of twice count different questions', () => {
    has(checked(one('english', sentences.slice(0, 3))), 's3-03 | check c part p | pool-size: 3 different');
    has(checked(one('english', [...sentences.slice(0, 3), { ...sentences[0], key: 'again' }])), 'pool-size');
    has(checked(one('english', sentences, { need: 3 })), 'need (3) must be 1 to count (2)');
    has(checked(one('english', sentences, { need: 1 })), 'at least 9 of 10');
  });

  it('rejects untaught words and endings, lesson sentences, missing cues, and repeated cues', () => {
    has(checked(one('english', [...sentences, q('학생을 마셔요.', 'x')])), 'question q-학생을 마셔요. | untaught-word', '"마셔요"');
    has(checked(one('english', [...sentences, q('학생이 있었어요.', 'x')])), 'untaught-word', 'pattern is not taught');
    has(checked(one('english', [...sentences, q('저는 학생이에요.', 'x')])), 'seen-sentence');
    has(checked(one('english', [...sentences, q('저는 먹어요.')])), 'empty: a question typed from English');
    has(checked(one('english', [...sentences, q('저는 먹어요.', 'New sentence 1')])), 'duplicate-cue');
  });

  it('rejects a check that is missing, unused, or in a lesson that teaches', () => {
    has(broken((c) => { at(c, 's3-02').checkId = 'none'; }), 's3-02 | lesson | check: check none does not exist');
    has(broken((c) => { c.checks.push(one('english', sentences)); }), 'no lesson | check c | no-lesson');
    has(broken((c) => { at(c, 's3-02').type = 'check'; }), 's3-02 | lesson | check: a lesson has a checkId');
  });

  it('wants half of a Stage 1 spelling check to be unpracticed, and truly so', () => {
    const run = (pool: Question[]) => checked(one('spell', pool), 's1-18');
    const fresh = ['즈', '브', '프', '츠'].map((s) => q(s, undefined, { unpracticed: true }));
    const practiced = SPELL.slice(4, 6).map((s) => q(s));
    expect(run([...fresh, ...practiced])).toEqual([]);
    has(run([...fresh.slice(0, 1), ...SPELL.map((s) => q(s))]), 'pool-size: 1 unpracticed');
    has(run([...fresh, q('누')]), 'pool-size: 1 practiced');
    has(run([...fresh, ...practiced, q('나', undefined, { key: 'x', unpracticed: true })]), 'unpracticed: "나" is marked');
  });

  it('keeps ear choices from sounding the same', () => {
    const ear = (pool: string[], set: SoundSet, lessonId = 's1-18') =>
      checked(one('ear', pool.map((k) => q(k, undefined, { set })), { set }), lessonId);
    expect(ear(['가', '카', '고', '코'], 'g')).toEqual([]);
    has(ear(['가', '카', '고', '악'], 'g'), 'question q-악 | same-sound', 'finals');
    has(ear(['가', '카', '고', '나'], 'g'), 'question q-나 | same-sound');
    has(ear(['가', '카', '고', '코'], 'g', 's1-03'), 'fewer than two letters');
    has(checked(one('ear', ['가', '카', '고', '코'].map((k) => q(k))), 's1-18'), 'an ear part needs a set');
    has(checked(one('ear', ['가', '카', '고', '코'].map((k) => q(k, undefined, { accepted: ['카'] })), { set: 'g' }), 's1-18'),
      'accepted "카" does not sound like "가"');
    has(broken((c) => { at(c, 's1-07').earSets.push('s'); }), 's1-07 | ear sets | ear');
  });

  it('checks the words criterion, and never tests recognize-only items', () => {
    const words = (ids: string[], everPassed = 1): CheckDef => ({ ...one('english', sentences), words: { ids, everPassed, learnedNow: 0.9 } });
    expect(checked(words(['kw-2-002']))).toEqual([]);
    has(checked(words(['kl-01'])), 'check c words | check: kl-01 is not a word item');
    has(checked(words(['kw-2-002'], 2)), 'everPassed is a share');
    has(checked(words(['kw-2-002']), 's3-03', (c) => { item(c, 'kw-2-002').recognizeOnly = true; }), 'recognize-only: kw-2-002');
  });
});

describe('what the plan says must be there', () => {
  it('wants lessons 1 to 16 as rebuild-plan.md has them', () => {
    const run = (change: (c: Curriculum) => void) => {
      const c: Curriculum = stubStage1();
      change(c);
      return validate(c, 's1-16');
    };
    has(validate({ items: [], lessons: [], checks: [] }, 's1-01'), 's1-01 | lesson | required: this lesson is missing');
    has(run((c) => { c.lessons.splice(5, 1); }), 's1-06 | lesson | required');
    has(run((c) => { at(c, 's1-02').items = at(c, 's1-02').items.filter((id) => item(c, id).korean !== '이모'); }),
      's1-02 | 이모 | required');
    has(run((c) => { at(c, 's1-01').syllables.pop(); }), 's1-01 | 우 | required');
    has(run((c) => { at(c, 's1-13').units.pop(); }), 's1-13 | lesson | required: units must include -ㅇ');
    has(run((c) => { at(c, 's1-05').units.push('ㅋ'); }), 's1-05 | lesson | required', 'does not teach ㅋ');
    has(run((c) => { at(c, 's1-16').units = []; }), 'units must include rule:link');
    has(run((c) => { at(c, 's1-09').earSets.pop(); }), 's1-09 | ear sets | required: must include "eu-u"');
    has(run((c) => { at(c, 's1-07').type = 'letters'; }), 's1-07 | lesson | required', 'ear');
  });

  it('wants 형 and 누나 before 오빠 and 언니, which are only for recognizing', () => {
    const family = (order: string[], recognizeOnly: boolean) => broken((c) => {
      order.forEach((k, n) => {
        c.lessons.push(lesson(`s3-1${n}`, { items: [`kw-3-02${n}`] }));
        c.items.push(word(`kw-3-02${n}`, k, `relative ${n}`, k === '오빠' ? { recognizeOnly } : {}));
      });
    });
    expect(family(['형', '누나', '오빠'], true)).toEqual([]);
    has(family(['형', '누나', '오빠'], false), '오빠 must have recognizeOnly');
    has(family(['오빠', '형', '누나'], true), 'order: 형 must be taught before 오빠');
  });

  it('wants a finished stage to have its checks, so stages can arrive one at a time', () => {
    const stage1 = validate(stubStage1(), 1);
    has(stage1, 'stage 1 | check | stage-check: needs a spell part with count 20');
    has(stage1, 'stage 1 | check | stage-check: needs an ear part for set "eo-o"');
    has(stage1, 'stage 1 | kw-1-001 | stage-check: 아이');
    expect(validate(stubStage1(), 's1-16')).toEqual([]);
    has(validate(base(), 2), 'stage 2 | check | stage-check: needs one check with 15 spell');
    has(validate(base(), 3), 'stage 3 | check | stage-check: needs a final check');
    has(validate(base(), 3), 's3-01 | pat:be | stage-check');
    has(validate(base(), 3), 's3-02 | pat:object | stage-check');
    has(validate(base(), 4), 'stage 4 | lessons | required');
  });
});

describe('texts for audio', () => {
  it('lists syllables, words, sentences, and check questions once, without lone letters', () => {
    const c = base();
    c.checks.push({ id: 'c', parts: [
      { id: 'e', mode: 'ear', set: 'g', count: 1, need: 1, pool: [q('카'), q('가')] },
      { id: 't', mode: 'english', count: 1, need: 1, pool: [q('저는 먹어요.', 'x')] },
    ] });
    const all = texts(c);
    for (const s of ['아', '아이', '저는 학생이에요.', '카', '저는 먹어요.']) expect(all).toContain(s);
    expect(all).not.toContain('ㅇ');
    expect(new Set(all).size).toBe(all.length);
    expect(earTexts(c)).toEqual(['카', '가']);
  });
});

// ------------------------------------------------------------------------------------------------------------
// Cases found in review.

/** A word for the grammar tests: verbs are given as dictionary forms with their forms. */
const verb = (korean: string, forms: string[], english = 'to do something') => ({ korean, english, forms });
const noun = (korean: string, forms: string[] = []) => ({ korean, english: `thing ${korean}`, forms });

const VOCABULARY = [
  noun('저', ['제']), noun('학생'), noun('선생님'), noun('회사원'), noun('거'), noun('공부'), noun('일'), noun('밥'), noun('빵'),
  noun('우유'), noun('회사'), noun('집'), noun('커피'), noun('서울'), noun('어디', ['어디서']), noun('뭐', ['뭘']), noun('영화'),
  verb('먹다', ['먹어요', '먹었어요', '먹고', '먹지', '먹으러', '먹어서', '먹으니까', '먹을래요', '먹을', '먹는데', '먹어', '먹었어']),
  verb('가다', ['가요', '갔어요', '가고', '가서', '가니까', '가는데', '가세요', '가셨어요', '갈 거예요', '가러']),
  verb('좋다', ['좋아요', '좋지', '좋은데'], 'to be good'),
  verb('바쁘다', ['바빠요', '바빠서'], 'to be busy'),
  verb('아니다', ['아니에요', '아니라'], 'to not be'),
  verb('있다', ['있어요', '있었어요', '있는데', '있어']),
  verb('마시다', ['마셔요']),
  verb('보다', ['봐요', '보러', '볼']),
  verb('하다', ['해요', '했어요', '하세요']),
  verb('공부하다', ['공부해요'], 'to study'),
  verb('일하다', ['일해요'], 'to work'),
  verb('좋아하다', ['좋아해요'], 'to like'),
  verb('드시다', ['드세요', '드셨어요']),
  verb('계시다', ['계세요']),
  verb('주다', ['주세요', '줘요']),
  noun('지하철'), noun('길'), noun('학교'), noun('가방'), verb('크다', ['큰'], 'to be big'), verb('하얗다', ['하얀'], 'to be white'),
];

/** Says one sentence, using the listed words, with exactly the patterns named taught. Returns the errors. */
function said(text: string, using: string[], patterns: string[], politeness: 'P' | 'C' = 'P') {
  const items = VOCABULARY.map((w, n) => word(`kw-3-${String(n + 1).padStart(3, '0')}`, w.korean, w.english,
    w.forms.length ? { forms: w.forms } : {}));
  const ids = using.map((k) => items.find((i) => i.korean === k)!.id);
  const units = ['-ㅆ', '-ㄶ', '-ㅄ', '-ㅎ', '-ㅍ'];
  const chunks = items.flatMap((_, n) => (n % 5 ? [] : [items.slice(n, n + 5)]));
  const c = join(stubStage1(), {
    items: [...items, sentence('ks-3-001', text, 'A made-up cue.', patterns[0], ids, { politeness })],
    lessons: [
      lesson('s3-01', { units: [...units, ...patterns.map((p) => `pat:${p}`)], items: ['ks-3-001', ...chunks[0].map((i) => i.id)] }),
      ...chunks.slice(1).map((chunk, n) => lesson(`s3-${String(n + 2).padStart(2, '0')}`, { items: chunk.map((i) => i.id) })),
    ],
    checks: [],
  });
  // Everything is taught in the last lesson's scope: move the sentence there.
  c.lessons.find((l) => l.id === 's3-01')!.items.shift();
  c.lessons.at(-1)!.items.push('ks-3-001');
  return validate(c, 's3-99').filter((e) => e.includes('ks-3-001') || e.includes('form-ending'))
    .filter((e) => !e.includes('untaught-unit'));
}

describe('endings and particles from review', () => {
  const good: [string, string[], string[]][] = [
    ['저는 학생이 아니에요.', ['저', '학생', '아니다'], ['be', 'have']],
    ['저는 회사원이 아니라 학생이에요.', ['저', '회사원', '아니다', '학생'], ['be', 'have']],
    ['저도 학생이에요.', ['저', '학생'], ['be', 'also']],
    ['밥도 먹어요.', ['밥', '먹다'], ['also', 'object']],
    ['빵하고 우유를 먹어요.', ['빵', '우유', '먹다'], ['and', 'object']],
    ['회사에서는 커피를 마셔요.', ['회사', '커피', '마시다'], ['at', 'be', 'object']],
    ['어디서 있었어요?', ['어디', '있다'], ['past', 'at']],
    ['뭘 먹어요?', ['뭐', '먹다'], ['question', 'object']],
    ['못 가요.', ['가다'], ['cannot', 'present']],
    ['안 가요.', ['가다'], ['not', 'present']],
    ['공부 안 해요.', ['공부', '하다'], ['not', 'present']],
    ['안 좋아해요.', ['좋아하다'], ['not', 'present']],
    ['좋지 않아요.', ['좋다'], ['long-not']],
    ['좋지 않았어요.', ['좋다'], ['long-not', 'past']],
    ['가고 싶었어요.', ['가다'], ['want', 'past']],
    ['먹고 싶지 않아요.', ['먹다'], ['want', 'long-not']],
    ['밥을 먹으러 가요.', ['밥', '먹다', '가다'], ['go-to', 'object']],
    ['영화를 보러 가요.', ['영화', '보다', '가다'], ['go-to', 'object']],
    ['바빠서 못 가요.', ['바쁘다', '가다'], ['because', 'cannot', 'present']],
    ['학생이라서 못 가요.', ['학생', '가다'], ['because', 'cannot', 'present']],
    ['집에 가니까 좋아요.', ['집', '가다', '좋다'], ['since', 'to', 'present']],
    ['밥 먹을래요?', ['밥', '먹다'], ['shall']],
    ['밥을 먹는데 좋아요.', ['밥', '먹다', '좋다'], ['background', 'object']],
    ['좋은데 바빠요.', ['좋다', '바쁘다'], ['background', 'present']],
    ['집에 갈 거예요.', ['집', '가다'], ['will', 'to']],
    ['영화를 볼 거예요.', ['영화', '보다'], ['will', 'object']],
    ['이 영화는 제 거예요.', ['영화', '저', '거'], ['be', 'this']],
    ['선생님 집에 가셨어요?', ['선생님', '집', '가다'], ['past', 'honorific', 'to']],
    ['커피 드세요.', ['커피', '드시다'], ['request', 'honorific']],
    ['커피 드셨어요?', ['커피', '드시다'], ['honorific', 'past']],
    ['선생님 계세요?', ['선생님', '계시다'], ['honorific']],
    ['커피 주세요.', ['커피', '주다'], ['request']],
    ['커피 하세요.', ['커피', '하다'], ['request']],
  ];
  it.each(good)('accepts %s', (text, using, patterns) => {
    // 이 before a noun is part of 'this', so it is left out of the sentence here.
    expect(said(text.replace(/^이 /, ''), using, patterns)).toEqual([]);
  });

  it.each(good.filter(([, , p]) => p.length === 1))('rejects %s until its pattern is taught', (text, using) => {
    has(said(text, using, ['of']), 'untaught-word');
  });

  it('needs the casual pattern for casual endings', () => {
    expect(said('집에 있어.', ['집', '있다'], ['casual', 'to', 'present'], 'C')).toEqual([]);
    expect(said('밥 먹었어?', ['밥', '먹다'], ['casual', 'past'], 'C')).toEqual([]);
    has(said('집에 있어.', ['집', '있다'], ['to', 'present'], 'C'), '"있어"', 'pattern is not taught');
  });

  it('needs both patterns where an ending carries two', () => {
    has(said('선생님 가셨어요?', ['선생님', '가다'], ['past']), '"가셨어요"', 'pattern is not taught');
    has(said('선생님 가셨어요?', ['선생님', '가다'], ['honorific']), '"가셨어요"', 'pattern is not taught');
    has(said('영화를 보러 가요.', ['영화', '보다', '가다'], ['object']), '"보러"', 'pattern is not taught');
  });

  it('rejects wrong orders', () => {
    const all = ['want', 'to', 'not', 'be', 'past', 'present', 'long-not', 'will'];
    has(said('갔어요 싶어요.', ['가다'], all), '"싶어요"');
    has(said('서울에 싶어요.', ['서울'], all), '"싶어요"');
    has(said('안 학생이에요.', ['학생'], all), '"안"', 'right before a verb');
    has(said('안 공부해요.', ['공부하다'], all), '"안"', '공부 안 해요');
    has(said('안 일해요.', ['일하다'], all), '"안"', '공부 안 해요');
    has(said('집에 갈.', ['집', '가다'], all), '"갈"', 'needs 거예요');
    has(said('좋지 바빠요.', ['좋다', '바쁘다'], all), '"좋지"', 'needs 않아요');
    has(said('집에 가요 거예요.', ['집', '가다'], all), '"거예요"');
  });

  it('accepts 아니에요 and 하얘요 shapes, and keeps untaught endings out', () => {
    const forms = (korean: string, list: string[]) =>
      broken((c) => add(c, 's3-02', word('kw-3-009', korean, 'to do a thing', { forms: list })))
        .filter((e) => e.includes('form-ending'));
    expect(forms('아니다', ['아니에요', '아니었어요'])).toEqual([]);
    expect(forms('하얗다', ['하얘요'])).toEqual([]);
    expect(forms('주다', ['주세요', '줘요', '줬어요', '주셨어요'])).toEqual([]);
    expect(forms('춥다', ['추워요', '추웠어요', '추우니까', '추울'])).toEqual([]);
    expect(forms('살다', ['살아요', '사는데', '사니까', '사세요', '살러'])).toEqual([]);
    expect(forms('듣다', ['들어요', '들었어요', '들으러', '들을래요', '듣고'])).toEqual([]);
    for (const bad of ['마세요', '마시면', '마실게요', '마시겠어요']) {
      expect(forms('마시다', [bad]), bad).toHaveLength(1);
    }
  });
});

describe('forms added by a later part', () => {
  const parts = (forms: Record<string, string[]>, extra: LessonDef[] = []) => {
    const whole = base();
    const first: StagePart = { ...stubStage1(), checks: [] };
    const second: StagePart = {
      items: whole.items.slice(first.items.length), lessons: whole.lessons.slice(first.lessons.length), checks: [], forms,
    };
    second.lessons.push(...extra);
    return [first, second];
  };
  const hana = stubStage1().items.find((i) => i.korean === '하나')!.id;

  it('puts them on the word when the parts are joined, and leaves the part itself alone', () => {
    const [first, second] = parts({ [hana]: ['한'] });
    const joined = joinParts([first, second]);
    expect((joined.items.find((i) => i.id === hana) as { forms?: string[] }).forms).toEqual(['한']);
    expect((first.items.find((i) => i.id === hana) as { forms?: string[] }).forms).toBeUndefined();
  });

  it('are usable from that part on, and not before', () => {
    const c = parts({ [hana]: ['한'] });
    c[1].items.push(sentence('ks-3-002', '한 학생이에요.', 'I am one student.', 'be', [hana, 'kw-2-002']));
    c[1].lessons.find((l) => l.id === 's3-02')!.items.push('ks-3-002');
    expect(validate(c, 's3-02')).toEqual([]);
    const early: StagePart = { items: [], checks: [], lessons: [lesson('s1-17', { type: 'mixed' })] };
    const spelled = validate([c[0], early, c[1]], 's3-02');
    expect(spelled).toEqual([]);
    // The same form used by the earlier part, before the part that adds it.
    const [a, b] = parts({ [hana]: ['한'] });
    a.lessons.push(lesson('s1-17', { type: 'mixed', units: ['pat:be'], items: ['ks-1-001'] }));
    a.items.push(sentence('ks-1-001', '한.', 'One.', 'be', [hana], { politeness: 'C' }));
    b.lessons.find((l) => l.id === 's3-01')!.units = [];
    has(validate([a, b], 's3-02'), 's1-17 | ks-1-001 | untaught-word: "한"', 'a later file adds');
  });

  it('rejects forms for a missing word, or one from a later part', () => {
    has(validate(parts({ 'kw-9-999': ['한'] }), 's3-02'), 'forms | kw-9-999 | forms', 'not a word item');
    const [first, second] = parts({});
    has(validate([{ ...first, forms: { 'kw-2-001': ['제'] } }, second], 's3-02'), 'forms | kw-2-001', 'later part');
  });
});

describe('id ranges', () => {
  it('holds each file to its numbers, by the lesson the item is in', () => {
    has(broken((c) => add(c, 's2-01', word('kw-2-201', '사람', 'person'))), 'id-range: s2a numbers word items 1 to 199, not 201');
    has(broken((c) => {
      c.lessons.push(lesson('s4-201', { items: ['kw-4-001'] }));
      c.items.push(word('kw-4-001', '사람', 'person'));
    }), 's4-201 | kw-4-001 | id-range: s4-u03-04 numbers word items 201 to 399');
    expect(ID_RANGES.map((r) => r.file)).toHaveLength(10);
  });

  it('matches the numbering of the stub for s1a and s1b', () => {
    const stub = stubStage1();
    const numbers = (from: number, to: number, kind: string) => stub.lessons.slice(from, to).flatMap((l) => l.items)
      .filter((id) => id.startsWith(kind)).map((id) => Number(id.slice(-2)));
    const [s1a, s1b] = ID_RANGES;
    expect(Math.max(...numbers(0, 9, 'kl-'))).toBe(s1a.letters![1]);
    expect(Math.min(...numbers(9, 16, 'kl-'))).toBe(s1b.letters![0]);
    expect(Math.max(...numbers(0, 9, 'kw-'))).toBe(s1a.words[1]);
    expect(Math.min(...numbers(9, 16, 'kw-'))).toBe(s1b.words[0]);
  });
});

describe('other cases from review', () => {
  const stage1 = (change: (c: Curriculum) => void) => {
    const c: Curriculum = stubStage1();
    change(c);
    return validate(c, 's1-16');
  };

  it('checks Korean inside hints and titles', () => {
    const errors = stage1((c) => {
      (c.items[0] as { hint: string }).hint = 'Silent, as in 형 or 민수';
      c.lessons[0].title = 'Meet 닭 and 민수';
    });
    has(errors, 's1-01 | kl-01 | untaught-unit');
    has(errors, 's1-01 | kl-01 | name: "민수"');
    has(errors, 's1-01 | title | untaught-unit');
    has(errors, 's1-01 | title | name');
  });

  it('wants app button names quoted', () => {
    has(stage1((c) => { c.lessons[0].pages = ['Then tap Done.']; }), 's1-01 | page 1 | name: "Done"');
    expect(stage1((c) => { c.lessons[0].pages = ['Tap "Done", then "This sounds off".']; })).toEqual([]);
  });

  const at18 = (pool: Question[], mode: 'spell' | 'english' = 'spell') => {
    const c: Curriculum = stubStage1();
    c.lessons.push(lesson('s1-18', { type: 'check', checkId: 'c' }));
    c.checks.push({ id: 'c', parts: [{ id: 'p', mode, count: 2, need: 2, pool }] });
    return validate(c, 's1-18');
  };

  it('counts syllables inside taught words as practiced', () => {
    const errors = at18(['포', '커'].map((s) => q(s, undefined, { unpracticed: true })));
    has(errors, 'question q-포 | unpracticed');
    has(errors, 'question q-커 | unpracticed');
  });

  it('wants a spelling question to accept only what sounds the same', () => {
    has(at18([q('즈', undefined, { accepted: ['파'] })]), 'accepted "파" does not sound like "즈"');
  });

  it('checks total, and requires 27 for Stage 2', () => {
    const stage2 = (total?: number) => {
      const c = base();
      const pool = (n: number) => ['저', '학생', '선생님'].slice(0, n).map((k) => q(k, `cue of ${k}`));
      c.lessons.splice(17, 0, lesson('s2-28', { type: 'check', checkId: 'two' }));
      c.checks.push({ id: 'two', ...(total ? { total } : {}), parts: [
        { id: 'sound', mode: 'spell', count: 15, need: 14, pool: pool(3) },
        { id: 'typed', mode: 'english', count: 15, need: 14, pool: pool(3) },
      ] });
      return validate(c, 2).filter((e) => e.includes('total') && !e.startsWith('stage 1'));
    };
    expect(stage2(27)).toEqual([]);
    has(stage2(), 'and total: 27');
    has(stage2(28), 'and total: 27');
    has(stage2(31), 'total (31) must be 1 to the questions asked (30)');
  });

  /** base() plus a later Stage 3 check with the parts given. */
  const patternCheck = (parts: CheckDef['parts']) => {
    const c = base();
    c.lessons.push(lesson('s3-03', { type: 'check', checkId: 'p' }));
    c.checks.push({ id: 'p', parts });
    return validate(c, 3);
  };
  const tenOf = (id: string, ending: string): CheckDef['parts'][number] => ({
    id, mode: 'english', count: 10, need: 9, pool: Array.from({ length: 20 }, (_, n) => q(`저는 ${'선생님 '.repeat(n + 1)}${ending}`, `n${n}`)),
  });

  it('wants a 9 of 10 check of its own for each Stage 3 pattern', () => {
    const missing = (errors: string[]) => errors.filter((e) => e.includes('| pat:'));
    expect(missing(patternCheck([tenOf('pat:be', '학생이에요.'), tenOf('pat:object', '학생을 먹어요.')]))).toEqual([]);
    expect(missing(patternCheck([tenOf('pat:be', '학생이에요.')]))).toHaveLength(1);
    expect(missing(patternCheck([tenOf('one', '학생이에요.')]))).toHaveLength(2);
    expect(missing(patternCheck([{ ...tenOf('pat:be,object', '학생이에요.') }]))).toEqual([]);
    expect(missing(patternCheck([{ ...tenOf('pat:be', '학생이에요.'), count: 9, need: 9 }]))).toHaveLength(2);
    has(patternCheck([tenOf('pat:object', '학생이에요.')]), 'does not use object');
    has(patternCheck([tenOf('pat:nothing', '학생이에요.')]), '"nothing" is not in PATTERNS');
  });

  it('wants sentences in every Stage 4 half', () => {
    const half = (parts: CheckDef['parts'], learnedNow = 0.9) => {
      const c = base();
      c.lessons.push(lesson('s4-001', { items: ['kw-4-001'] }), lesson('s4-002', { type: 'check', checkId: 'h' }));
      c.items.push(word('kw-4-001', '나라말', 'language of a country'));
      c.checks.push({ id: 'h', parts, words: { ids: ['kw-4-001'], everPassed: 0, learnedNow } });
      return validate(c, 4).filter((e) => e.startsWith('s4-002'));
    };
    const spelling: CheckDef['parts'] = [{ id: 's', mode: 'spell', count: 1, need: 1, pool: [q('나라말', 'language of a country'), q('나무', 'tree')] }];
    has(half(spelling), 'asks at least 10 sentences');
    has(half(spelling), '0 unseen sentences');
    expect(half([tenOf('sentences', '학생이에요.')])).toEqual([]);
    has(half([{ ...tenOf('sentences', '학생이에요.'), pool: tenOf('x', '학생이에요.').pool.slice(0, 19) }]), '19 unseen');
    has(half([tenOf('sentences', '학생이에요.')], 0.5), 'learnedNow 0.9');
  });
});

describe('cases from the second review', () => {
  const forms = (korean: string, list: string[]) =>
    broken((c) => add(c, 's3-02', word('kw-3-009', korean, 'to do a thing', { forms: list })))
      .filter((e) => e.includes('form-ending'));

  it('puts 로 after a vowel or ㄹ, and 으로 after other consonants', () => {
    for (const [noun, right, wrong] of [['지하철', '지하철로', '지하철으로'], ['서울', '서울로', '서울으로'], ['길', '길로', '길으로'],
      ['학교', '학교로', '학교으로'], ['집', '집으로', '집로']]) {
      expect(said(`${right} 가요.`, [noun, '가다'], ['toward', 'present']), right).toEqual([]);
      has(said(`${wrong} 가요.`, [noun, '가다'], ['toward', 'present']), `"${wrong}"`);
    }
  });

  it('rejects question keys that saved results use', () => {
    for (const prefix of ['build:', 'silent:', 'hidden:', 'disputed:']) {
      const c: Curriculum = stubStage1();
      c.lessons.push(lesson('s1-18', { type: 'check', checkId: 'c' }));
      c.checks.push({ id: 'c', parts: [{ id: 'p', mode: 'ear', set: 'g', count: 1, need: 1,
        pool: [q('가', undefined, { key: `${prefix}x` }), q('카')] }] });
      has(validate(c, 's1-18'), `question ${prefix}x | key`);
    }
  });

  /** checks.ts in the build branch isn't in this branch, so its split is restated here. */
  const firstTry = (count: number, pool: Question[]) => {
    const fresh = pool.some((p) => p.unpracticed) ? Math.ceil(count / 2) : 0;
    return Math.min(fresh, pool.filter((p) => p.unpracticed).length)
      + Math.min(count - fresh, pool.filter((p) => !p.unpracticed).length);
  };

  it('accepts no pool with unpracticed questions that a sitting could not fill', () => {
    const syllables = ['쿠', '투', '푸', '추', '크', '트', '프', '츠', '키', '티', '피', '치'];
    for (const count of [1, 2, 3, 4, 5]) {
      for (let fresh = 1; fresh <= 10; fresh++) {
        for (let old = 0; old <= 10; old++) {
          const pool = [...syllables.slice(0, fresh).map((s) => q(s, undefined, { unpracticed: true })),
            ...['아', '이', '오', '우', '어', '으', '나', '너', '노', '누'].slice(0, old).map((s) => q(s))];
          const c: Curriculum = stubStage1();
          c.lessons.push(lesson('s1-18', { type: 'check', checkId: 'c' }));
          c.checks.push({ id: 'c', parts: [{ id: 'p', mode: 'ear', set: 'g', count, need: count, pool }] });
          if (!validate(c, 's1-18').some((e) => e.includes('pool-size'))) {
            expect(firstTry(count, pool), `count ${count}, ${fresh} unpracticed, ${old} practiced`).toBe(count);
          }
        }
      }
    }
  });

  it('wants english for a real word in a spelling question', () => {
    const run = (pool: Question[]) => {
      const c: Curriculum = stubStage1();
      c.lessons.push(lesson('s1-18', { type: 'check', checkId: 'c' }));
      c.checks.push({ id: 'c', parts: [{ id: 'p', mode: 'spell', count: 1, need: 1, pool }] });
      return validate(c, 's1-18').filter((e) => e.includes('real word'));
    };
    has(run([q('나무'), q('쿠')]), 'question q-나무 | empty: "나무" is a real word');
    expect(run([q('나무', 'tree'), q('쿠')])).toEqual([]);
  });

  it('accepts every right conjugation', () => {
    const right: Record<string, string> = {
      먹다: '먹어요 먹었어요 먹어 먹어서 먹으러 먹을 먹으세요', 받다: '받아요 받았어요 받으러', 믿다: '믿어요', 닫다: '닫아요',
      좋다: '좋아요 좋았어요 좋은 좋은데', 놓다: '놓아요 놔요', 넣다: '넣어요', 앉다: '앉아요', 괜찮다: '괜찮아요 괜찮은',
      입다: '입어요', 잡다: '잡아요', 좁다: '좁아요 좁은', 웃다: '웃어요 웃으세요', 씻다: '씻어요',
      가다: '가요 갔어요 가서 갈', 서다: '서요 섰어요', 펴다: '펴요', 지내다: '지내요 지냈어요', 세다: '세요 세어요 셌어요',
      오다: '와요 왔어요 와서', 보다: '봐요 봤어요 보아요', 주다: '줘요 줬어요 주어요', 배우다: '배워요 배웠어요', 푸다: '퍼요',
      마시다: '마셔요 마셨어요', 기다리다: '기다려요', 되다: '돼요 됐어요 되어요', 쉬다: '쉬어요', 보이다: '보여요',
      하다: '해요 했어요 하여', 좋아하다: '좋아해요',
      쓰다: '써요 썼어요', 크다: '커요 큰', 바쁘다: '바빠요', 예쁘다: '예뻐요 예쁜', 아프다: '아파요', 배고프다: '배고파요',
      모으다: '모아요', 따르다: '따라요', 들르다: '들러요', 모르다: '몰라요 몰랐어요', 부르다: '불러요', 다르다: '달라요 다른',
      춥다: '추워요 추웠어요 추우니까 추운', 덥다: '더워요', 돕다: '도와요 도왔어요', 고맙다: '고마워요', 어렵다: '어려워요',
      듣다: '들어요 들었어요 들으러 들을 듣는데', 걷다: '걸어요', 묻다: '물어요 묻어요', 낫다: '나아요', 짓다: '지어요 지으세요',
      그렇다: '그래요 그런', 어떻다: '어때요 어떠세요 어떤', 하얗다: '하얘요 하얀', 빨갛다: '빨개요 빨간',
      살다: '살아요 사는 사니까 사세요 살러 살', 멀다: '멀어요 먼', 말다: '마세요 마', 만들다: '만들어요 만드세요',
      그러다: '그래요', 아니다: '아니에요 아니야 아니어서', 읽다: '읽어요 읽으셨어요', 있다: '있어요 있는', 재미있다: '재미있어요 재미있었어요 재밌어요 재밌었어요',
    };
    for (const [korean, list] of Object.entries(right)) expect(forms(korean, list.split(' ')), korean).toEqual([]);
  });

  it('rejects wrong vowel harmony and irregulars', () => {
    const wrong: Record<string, string> = {
      먹다: '먹아요 먹았어요 먹아', 하다: '하아요 해여 하았어요', 듣다: '듣어요 듣었어요 듣으러', 춥다: '춥어요 춥으니까 춥은',
      가다: '가아요 가어요', 좋다: '좋어요 조아요', 받다: '발아요', 웃다: '우어요', 낫다: '낫아요', 모르다: '모라요 모르어요',
      쓰다: '쓰어요', 바쁘다: '바뻐요', 오다: '오아요', 살다: '살니까 살으러', 돕다: '도워요', 그렇다: '그렇어요', 재미있다: '재밌아요 재미었어요', 맛있다: '맜어요',
    };
    for (const [korean, list] of Object.entries(wrong)) {
      for (const form of list.split(' ')) expect(forms(korean, [form]), `${korean} ${form}`).toHaveLength(1);
    }
  });

  it.each([
    ['줍다', '주워요 주웠어요 주우세요 주우러 주운 줍는', '줍어요 줍으세요 줍었어요'],
    ['수줍다', '수줍어요 수줍은', '수주워요 수줍는'],
    ['살다', '사는데 사는', '살는데 살는'],
    ['만들다', '만드는데 만드는', '만들는데 만들는'],
    ['좋다', '좋은데 좋은', '좋는데 좋는'],
    ['크다', '큰데 큰', '크는데 크는'],
    ['비싸다', '비싼데 비싼', '비싸는데 비싸는'],
    ['비싸요', '비싼데', '비싸는데'],
    ['춥다', '추운데', '춥는데'],
    ['먹다', '먹는데 먹는', '먹은데요'],
    ['가다', '가는데 가는', '가으는데'],
    ['있다', '있는데 있는', '있은데요'],
    ['없다', '없는데 없는', '없은데요'],
    ['맛있다', '맛있는데 맛있는', '맛있은데요'],
    ['괜찮아요', '괜찮은데', '괜찮는데'],
  ])('%s: accepts %s, and rejects %s', (korean, right, wrong) => {
    expect(forms(korean, right.split(' '))).toEqual([]);
    for (const form of wrong.split(' ')) expect(forms(korean, [form]), form).toHaveLength(1);
  });

  it('puts a modifier before a noun, once pat:modifier is taught', () => {
    expect(said('큰 가방이 있어요.', ['크다', '가방', '있다'], ['modifier', 'have'])).toEqual([]);
    expect(said('하얀 집이 좋아요.', ['하얗다', '집', '좋다'], ['modifier', 'have'])).toEqual([]);
    has(said('큰 가방이 있어요.', ['크다', '가방', '있다'], ['have']), '"큰"', 'pattern is not taught');
    has(said('집이 큰.', ['집', '크다'], ['modifier', 'have']), '"큰"', 'needs a noun');
  });
});
