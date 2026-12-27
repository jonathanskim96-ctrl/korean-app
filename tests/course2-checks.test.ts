import { describe, expect, it } from 'vitest';
import {
  dispute, grade, hiddenParts, judge, lessonCheck, mixSets, pick, silentParts, swap,
  type Attempt, type Check, type CheckPart, type PickContext, type WordState,
} from '../src/course2/checks';
import {
  allResults, canCheck, clearedLessons, isQuestionKey, passedSets, position, resultsFor,
} from '../src/course2/position';
import type { Curriculum, Item, LessonDef, Question, Result, SoundSet } from '../src/course2/types';
import { compose, decompose, INITIALS, VOWELS } from '../src/hangul/jamo';
import { SOUND_SETS, soundsSame } from '../src/hangul/sounds';
import { addDayKey } from '../src/dates';
import { shuffle } from '../src/random';
import { createCard, type Card } from '../src/schedule';

// ---- a made-up course, only for these tests ----

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;
const word = (id: string, korean: string, extra: Partial<Item> = {}): Item =>
  ({ ...meta, id, kind: 'word', korean, english: `meaning of ${korean}`, accepted: [], ...extra } as Item);
const WORDS = [
  word('kw-1', '아기'), word('kw-2', '고기'), word('kw-3', '다리'), word('kw-4', '머리'), word('kw-5', '나라'),
  word('kw-6', '바지'), word('kw-7', '모자'), word('kw-8', '가수'), word('kw-9', '하나'), word('kw-10', '나무'),
];

const syl = (korean: string, extra: Partial<Question> = {}): Question =>
  ({ key: korean, korean, accepted: [], ...extra });
const SYLLABLES = [...'가거고구그기다더도두드디바버비사서수시자저지보부소'].map((c) => syl(c));
const UNSEEN = [...'개게계과궈귀긔깨께꼬꾸끄대데돼뒤빼뻬'].map((c) => syl(c, { key: `u-${c}`, unpracticed: true }));
const real = (w: Item, prefix: string): Question =>
  ({ key: `${prefix}-${w.id}`, korean: w.korean, english: w.english, accepted: [] });
const many = (prefix: string): Question[] =>
  [...WORDS, ...WORDS.map((w, i) => ({ ...w, id: `${w.id}b`, korean: w.korean + [...'아이오우야여요유어으'][i] }))]
    .concat(WORDS.map((w, i) => ({ ...w, id: `${w.id}c`, korean: [...'아이오우야여요유어으'][i] + w.korean })))
    .map((w) => real(w as Item, prefix));

const earPool = (set: SoundSet): Question[] => {
  const sounds = SOUND_SETS[set].slice(0, 2);
  const out: Question[] = [];
  for (const v of [...'ㅏㅓㅗㅜㅡㅣㅑㅕㅛㅠㅐㅔㅒㅖㅘㅝㅟㅢㅙㅚ']) {
    for (const jamo of sounds) {
      const korean = set === 'eo-o' || set === 'eu-u' ? compose(v === 'ㅏ' ? 'ㅇ' : 'ㄴ', jamo)! + compose('ㄱ', v)! : compose(jamo, v)!;
      out.push({ key: `${set}:${korean}:${out.length}`, korean, accepted: [], set });
    }
  }
  return out;
};
const earPart = (set: SoundSet): CheckPart => ({ id: set, mode: 'ear', count: 20, need: 16, pool: earPool(set), set });

const lesson = (id: string, stage: 1 | 2, extra: Partial<LessonDef> = {}): LessonDef => ({
  id, stage, title: id, type: 'letters', units: [], items: [], syllables: [], pages: [], earSets: [], ...extra,
});
const stageCheck = (id: string, checkId: string, stage: 1 | 2 = 1) => lesson(id, stage, { type: 'check', checkId });

const CHECKS: Check[] = [
  {
    id: 'c-spell',
    parts: [{ id: 'spell', mode: 'spell', count: 20, need: 18, pool: [...SYLLABLES, ...UNSEEN] }],
    words: { ids: WORDS.map((w) => w.id), everPassed: 1, learnedNow: 0.9 },
  },
  { id: 'c-ear', parts: [earPart('g'), earPart('d'), earPart('b')] },
  {
    id: 'c-typed',
    parts: [
      { id: 'sound', mode: 'spell', count: 15, need: 15, pool: many('s') },
      { id: 'english', mode: 'english', count: 15, need: 15, pool: many('e') },
    ],
    total: 27,
  },
];

const COURSE: Curriculum = {
  items: WORDS,
  lessons: [
    lesson('s1-01', 1), lesson('s1-07', 1, { type: 'ear' }), lesson('s1-10', 1),
    stageCheck('s1-18', 'c-spell'), stageCheck('s1-19', 'c-ear'),
    lesson('s2-01', 2, { type: 'words' }), stageCheck('s2-28', 'c-typed', 2),
  ],
  checks: CHECKS,
};

const checkOf = (lessonId: string): Check => {
  const l = COURSE.lessons.find((x) => x.id === lessonId)!;
  if (l.checkId) return CHECKS.find((c) => c.id === l.checkId)!;
  return lessonCheck(l, SYLLABLES, { newWords: lessonId === 's1-01' ? ['kw-1', 'kw-2'] : [] });
};

// ---- helpers ----

const DAY1 = '2027-01-01';
const day = (n: number) => addDayKey(DAY1, n - 1);
let nextId = 0;

const card = (step: 1 | 2 | 3 | 4 | 5, everLearned = false): Card =>
  ({ ...createCard('x', new Date(2027, 0, 1)), step, ...(everLearned ? { everLearned: true as const } : {}) });
const allLearned = (): WordState =>
  ({ items: WORDS, cards: new Map(WORDS.map((w) => [w.id, card(5, true)])), misses: [] });

/** A spelling with one letter swapped within its set, keeping the sound different. */
function mixup(text: string, only?: SoundSet): string {
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const s = decompose(chars[i]!);
    if (!s) continue;
    for (const [name, letters] of Object.entries(SOUND_SETS)) {
      if (only && name !== only) continue;
      for (const slot of ['initial', 'vowel'] as const) {
        const from = s[slot];
        if (!letters.includes(from)) continue;
        for (const to of letters) {
          const t = { ...s, [slot]: to };
          const out = [...chars.slice(0, i), compose(t.initial, t.vowel, t.final)!, ...chars.slice(i + 1)].join('');
          if (!soundsSame(out, text)) return out;
        }
      }
    }
  }
  throw new Error(`No mix-up for ${text}`);
}
const canMix = (text: string, set?: SoundSet) => { try { mixup(text, set); return true; } catch { return false; } };

type Answerer = (q: Question, part: CheckPart, i: number) => string | undefined; // undefined: never answered

interface Options extends Partial<Attempt> { playable?: (q: Question) => boolean }

/** One sitting: pick, answer, judge. */
function sit(lessonId: string, n: number, results: Result[], answer: Answerer, options: Options = {}): Result {
  const check = checkOf(lessonId);
  const { playable, ...rest } = options;
  const paper = pick(check, { lessonId, results, hidden: rest.hidden, playable });
  const answers = paper.parts.flatMap((p) => {
    const part = check.parts.find((x) => x.id === p.id)!;
    return p.questions.flatMap((q, i) => {
      const typed = answer(q, part, i);
      return typed === undefined ? [] : [{ key: q.key, typed }];
    });
  });
  const result = judge(COURSE, check, {
    id: `r${nextId++}`, lessonId, day: day(n), results, answers, unplayable: paper.unplayable, anyAudio: true, built: check.builds, words: allLearned(), ...rest,
  });
  results.push(result);
  return result;
}

const right: Answerer = (q) => q.korean;
const wrongAfter = (n: number, wrong: (q: Question) => string): Answerer => (q, _p, i) => (i < n ? q.korean : wrong(q));
const rightThenMixed = (keys: number): Answerer => wrongAfter(keys, (q) => mixup(q.korean));
/** An answer no sound set explains. */
const nonsense = () => '힣힣힣힣힣';

// ---- grading ----

describe('grading', () => {
  const spell = { mode: 'spell' as const };
  it('accepts any spelling that sounds the same for made-up syllables only', () => {
    expect(grade(spell, syl('개'), '게').ok).toBe(true);
    expect(grade(spell, syl('개', { english: 'dog' }), '게').ok).toBe(false);
    expect(grade({ mode: 'english' }, syl('개', { english: 'dog' }), '게').ok).toBe(false);
  });
  it('ignores spacing and punctuation, and takes listed answers', () => {
    const q = syl('잘 먹겠습니다', { english: 'thanks for the food', accepted: ['잘 먹을게요'] });
    expect(grade(spell, q, '잘먹겠습니다!').ok).toBe(true);
    expect(grade(spell, q, '잘먹을게요').ok).toBe(true);
  });
  it('finds mix-ups, also in two sets at once', () => {
    expect(grade(spell, syl('가'), '카').sets).toEqual(['g']);
    expect(grade(spell, syl('거'), '코').sets).toEqual(['g', 'eo-o']);
    expect(grade(spell, syl('고기', { english: 'meat' }), '코끼').sets).toEqual(['g']);
    expect(mixSets('가', '나')).toBeNull();
    expect(mixSets('가', '가가')).toBeNull();
  });
  it('compares made-up syllables by sound before looking for a mix-up', () => {
    expect(grade(spell, syl('개'), '케').sets).toEqual(['g']);
    expect(grade(spell, syl('개', { english: 'dog' }), '케').sets).toEqual([]);
  });
  it('counts an ear choice as a mix-up of its set, and "I don\'t know" as none', () => {
    const part = { mode: 'ear' as const, set: 'g' as const };
    expect(grade(part, syl('가'), '카')).toEqual({ ok: false, sets: ['g'] });
    expect(grade(part, syl('가'), '')).toEqual({ ok: false, sets: [] });
    expect(grade(spell, syl('가'), '')).toEqual({ ok: false, sets: [] });
  });
});

// ---- pass marks ----

describe('lesson checks', () => {
  it('needs 9 of 10 in Stage 1, and each new word built once', () => {
    expect(sit('s1-01', 1, [], wrongAfter(9, nonsense)).outcome).toBe('passed');
    expect(sit('s1-01', 1, [], wrongAfter(8, nonsense)).outcome).toBe('failed');
    const results: Result[] = [];
    expect(sit('s1-01', 1, results, right, { built: ['kw-1'] }).outcome).toBe('failed');
    // The retake only has the other word left to build.
    expect(pick(checkOf('s1-01'), { lessonId: 's1-01', results }).parts[0]!.questions).toEqual([]);
    expect(sit('s1-01', 2, results, right, { built: ['kw-2'] }).outcome).toBe('passed');
  });
  it('needs 4 of 5 from Stage 2, with nothing to build', () => {
    expect(checkOf('s2-01').parts[0]).toMatchObject({ count: 5, need: 4 });
    expect(checkOf('s2-01').builds).toBeUndefined();
    expect(sit('s2-01', 1, [], wrongAfter(4, nonsense)).outcome).toBe('passed');
    expect(sit('s2-01', 1, [], wrongAfter(3, nonsense)).outcome).toBe('failed');
  });
  it('asks the misses again, and counts what was already right', () => {
    const results: Result[] = [];
    const first = sit('s1-10', 1, results, wrongAfter(5, nonsense));
    const again = pick(checkOf('s1-10'), { lessonId: 's1-10', results }).parts[0]!.questions.map((q) => q.key);
    expect(again.sort()).toEqual(first.missed);
    expect(sit('s1-10', 2, results, wrongAfter(3, nonsense)).outcome).toBe('failed');
    expect(sit('s1-10', 3, results, wrongAfter(1, nonsense)).outcome).toBe('passed'); // 5 + 3 + 1
  });
  it('does not fail lessons 6 to 9 for mix-ups, but still records them as missed', () => {
    const r = sit('s1-07', 1, [], rightThenMixed(3));
    expect(r.outcome).toBe('passed');
    expect(r.missed).toHaveLength(7);
    expect(r.sets).toEqual([]);
    expect(sit('s1-10', 1, [], rightThenMixed(3)).outcome).toBe('failed');
    expect(sit('s1-07', 1, [], wrongAfter(3, nonsense)).outcome).toBe('failed');
  });
  it('gives "sounds" after three different days of only mix-ups', () => {
    const results: Result[] = [];
    const g: Answerer = (q) => (canMix(q.korean, 'g') ? mixup(q.korean, 'g') : q.korean);
    const kPool = lessonCheck(lesson('s1-10', 1), [...'가거고구그기개게겨교'].map((c) => syl(c)));
    const run = (n: number) => {
      const paper = pick(kPool, { lessonId: 's1-10', results });
      const r = judge(COURSE, kPool, {
        id: `k${nextId++}`, lessonId: 's1-10', day: day(n), results, anyAudio: true,
        answers: paper.parts[0]!.questions.map((q) => ({ key: q.key, typed: g(q, kPool.parts[0]!, 0)! })),
      });
      results.push(r);
      return r;
    };
    expect(run(1)).toMatchObject({ outcome: 'failed', sets: ['g'] });
    expect(run(1).outcome).toBe('failed'); // twice on one day is one day
    expect(run(2).outcome).toBe('failed');
    expect(run(2).outcome).toBe('failed');
    expect(run(3)).toMatchObject({ outcome: 'sounds', sets: ['g'] });
  });
  it('holds back when something other than sounds is also wrong', () => {
    const results: Result[] = [];
    const bad: Answerer = (q, _p, i) => (i < 2 || !canMix(q.korean) ? nonsense() : mixup(q.korean));
    for (let n = 1; n <= 4; n++) expect(sit('s1-10', n, results, bad)).toMatchObject({ outcome: 'failed', sets: [] });
  });
  it('never fails a later lesson check for a set passed over, but stage checks test it again', () => {
    const passedOver: Result = { id: 'p', lessonId: 's1-10', day: day(1), outcome: 'sounds', right: [], missed: [], sets: ['g'] };
    const k: Answerer = (q) => (canMix(q.korean, 'g') ? mixup(q.korean, 'g') : q.korean);
    expect(sit('s2-01', 2, [passedOver], k).outcome).toBe('passed');
    expect(sit('s1-01', 2, [passedOver], k).sets).toEqual(['g']); // an earlier lesson isn't forgiven
    expect(sit('s1-19', 2, [passedOver], (q, p) => (p.id === 'g' ? mixup(q.korean, 'g') : q.korean)))
      .toMatchObject({ outcome: 'failed', sets: ['g'] });
  });
  it('refuses a check with nothing to judge', () => {
    expect(() => judge(COURSE, { id: 'empty', parts: [] }, { id: 'x', lessonId: 's1-01', day: DAY1, results: [], answers: [], anyAudio: true }))
      .toThrow();
  });
});

describe('stage checks', () => {
  it('asks half unpracticed syllables, and needs 18 of 20', () => {
    const paper = pick(checkOf('s1-18'), { lessonId: 's1-18', results: [] });
    expect(paper.parts[0]!.questions).toHaveLength(20);
    expect(paper.parts[0]!.questions.filter((q) => q.unpracticed)).toHaveLength(10);
    expect(sit('s1-18', 1, [], wrongAfter(18, nonsense)).outcome).toBe('passed');
    expect(sit('s1-18', 1, [], wrongAfter(17, nonsense)).outcome).toBe('failed');
  });
  it('retakes a spelling check with the misses', () => {
    const results: Result[] = [];
    const first = sit('s1-18', 1, results, wrongAfter(15, nonsense));
    const again = pick(checkOf('s1-18'), { lessonId: 's1-18', results }).parts[0]!.questions.map((q) => q.key);
    expect(again.sort()).toEqual(first.missed);
  });
  it('retakes an ear test in full, with new questions, and keeps a passed set', () => {
    const results: Result[] = [];
    const first = sit('s1-19', 1, results, (q, p, i) => (p.id === 'g' || i < 15 ? q.korean : ''));
    expect(first.outcome).toBe('failed');
    const paper = pick(checkOf('s1-19'), { lessonId: 's1-19', results });
    expect(paper.parts.map((p) => p.questions.length)).toEqual([0, 20, 20]);
    const before = new Set([...first.right, ...first.missed]);
    expect(paper.parts.flatMap((p) => p.questions).some((q) => before.has(q.key))).toBe(false);
    expect(sit('s1-19', 2, results, right).outcome).toBe('passed');
  });
  it('does not add ear answers from two days together', () => {
    const results: Result[] = [];
    const half: Answerer = (q, _p, i) => (i < 10 ? q.korean : '');
    for (let n = 1; n <= 6; n++) expect(sit('s1-19', n, results, half).outcome).toBe('failed');
  });
  it('moves on after three days of wrong ear choices, without passing', () => {
    const results: Result[] = [];
    const wrong: Answerer = (q) => mixup(q.korean, q.set);
    expect(sit('s1-19', 1, results, wrong).outcome).toBe('failed');
    expect(sit('s1-19', 2, results, wrong).outcome).toBe('failed');
    expect(sit('s1-19', 3, results, wrong)).toMatchObject({ outcome: 'sounds', sets: ['g', 'd', 'b'], right: [] });
  });
});

describe('words in a stage check', () => {
  const state = (change: Record<string, Card>, extra: Partial<WordState> = {}): WordState => {
    const base = allLearned();
    return { ...base, cards: new Map([...base.cards, ...Object.entries(change)]), ...extra };
  };
  const run = (words: WordState, results: Result[] = [], n = 1, hidden?: Set<string>) =>
    sit('s1-18', n, results, right, { words, hidden });

  it('needs every word passed once, and 90% learned now', () => {
    expect(run(state({ 'kw-1': card(4, true) })).outcome).toBe('passed');
    expect(run(state({ 'kw-1': card(4, true), 'kw-2': card(3, true) })).outcome).toBe('failed');
    expect(run(state({ 'kw-1': card(4) })).outcome).toBe('failed');
    expect(run(state({}, { cards: new Map() })).outcome).toBe('failed');
  });
  it('leaves out hidden and recognize-only words', () => {
    expect(run(state({ 'kw-1': card(1) }), [], 1, new Set(['kw-1'])).outcome).toBe('passed');
    const items = WORDS.map((w) => (w.id === 'kw-1' ? { ...w, recognizeOnly: true } : w));
    expect(run(state({ 'kw-1': card(1) }, { items })).outcome).toBe('passed');
  });
  it('stops counting a word held by a set already passed over', () => {
    const passedOver: Result = { id: 'p', lessonId: 's1-10', day: day(1), outcome: 'sounds', right: [], missed: [], sets: ['g'] };
    const misses = [{ id: 'kw-2', typed: '코끼', at: 2 }];
    for (const step of [1, 3, 4] as const) {
      expect(run(state({ 'kw-2': card(step) }, { misses }), [passedOver], 2).outcome).toBe('passed');
    }
    // The last miss decides.
    const later = [...misses, { id: 'kw-2', typed: '', at: 3 }];
    expect(run(state({ 'kw-2': card(4) }, { misses: later }), [passedOver], 2).outcome).toBe('failed');
    expect(run(state({ 'kw-2': card(4) }, { misses: [...later].reverse() }), [passedOver], 2).outcome).toBe('failed');
  });
  it('gives a word held by a new mix-up three days, then moves on', () => {
    const words = state({ 'kw-2': card(4) }, { misses: [{ id: 'kw-2', typed: '코끼', at: 1 }] });
    const results: Result[] = [];
    expect(run(words, results, 1)).toMatchObject({ outcome: 'failed', sets: ['g'] });
    expect(run(words, results, 2).outcome).toBe('failed');
    expect(run(words, results, 3)).toMatchObject({ outcome: 'sounds', sets: ['g'] });
  });
  it('waits for a word with no audio, then moves on as "Not tested"', () => {
    const words = state({ 'kw-2': card(3) }, { silent: new Set(['kw-2']) });
    const results: Result[] = [];
    expect(run(words, results, 1).outcome).toBe('waiting');
    expect(run(words, results, 2).outcome).toBe('waiting');
    const third = run(words, results, 3);
    expect(third.outcome).toBe('sounds');
    expect(silentParts(third)).toEqual(['words']);
  });
});

describe('"Mine may be right"', () => {
  const check = checkOf('s2-28');
  const ctx: PickContext = { lessonId: 's2-28', results: [] };
  const paper = pick(check, ctx);
  const [sound, english] = paper.parts;
  const used = paper.parts.flatMap((p) => p.questions.map((q) => q.key));

  it('is offered only for typing from English, once, and swaps the question', () => {
    const other = dispute(check, 'english', ctx, used, english!.questions[0]!, false)!;
    expect(used).not.toContain(other.key);
    expect(dispute(check, 'english', ctx, used, english!.questions[0]!, true)).toBeNull();
    expect(dispute(check, 'sound', ctx, used, sound!.questions[0]!, false)).toBeNull();
    expect(dispute(checkOf('s1-19'), 'g', { lessonId: 's1-19', results: [] }, [], checkOf('s1-19').parts[0]!.pool[0]!, false)).toBeNull();
    expect(dispute(check, 'english', ctx, check.parts[1]!.pool.map((q) => q.key), english!.questions[0]!, false)).toBeNull();
  });
  const judged = (answers: { key: string; typed: string }[], disputed: string[]) =>
    judge(COURSE, check, { id: 'd', lessonId: 's2-28', day: DAY1, results: [], answers, disputed, anyAudio: true });
  it('counts the first question neither way, honors one dispute, and never lowers the mark', () => {
    const ok = sound!.questions.map((q) => ({ key: q.key, typed: q.korean }));
    const two = english!.questions.map((q, i) => ({ key: q.key, typed: i < 12 ? q.korean : '' }));
    expect(judged([...ok, ...two], []).outcome).toBe('passed');
    const after = judged([...ok, ...two], [two[0]!.key]);
    expect(after.outcome).not.toBe('passed');
    expect([...after.right, ...after.missed]).not.toContain(two[0]!.key);
    const second = judged([...ok, ...two], [two[14]!.key, two[0]!.key]);
    expect(second.right).toContain(two[0]!.key);
    expect(judged([...ok], english!.questions.map((q) => q.key)).outcome).not.toBe('passed');
  });
  it('ignores disputes of questions from sound', () => {
    const answers = sound!.questions.map((q) => ({ key: q.key, typed: q.korean }));
    expect(judged(answers, [answers[0]!.key]).right).toContain(answers[0]!.key);
  });
});

describe('only as many answers count as there are places', () => {
  it('cannot be passed by answering the whole pool', () => {
    for (const lessonId of ['s1-10', 's1-19']) {
      const check = checkOf(lessonId);
      const answers = check.parts.flatMap((p) => p.pool.map((q, i) => ({ key: q.key, typed: i % 4 === 3 ? q.korean : '' })));
      expect(judge(COURSE, check, { id: 'x', lessonId, day: DAY1, results: [], answers, anyAudio: true }).outcome).toBe('failed');
    }
  });
  it('counts only the first try, and no unknown keys', () => {
    const check = checkOf('s1-10');
    const questions = pick(check, { lessonId: 's1-10', results: [] }).parts[0]!.questions;
    const answers = [...questions.map((q) => ({ key: q.key, typed: '' })), ...questions.map((q) => ({ key: q.key, typed: q.korean })),
      { key: 'nothing', typed: '가' }];
    expect(judge(COURSE, check, { id: 'x', lessonId: 's1-10', day: DAY1, results: [], answers, anyAudio: true }).right).toEqual([]);
  });
});

describe('missing audio and hidden items', () => {
  const check = checkOf('s1-10');
  const ctx = (extra: Partial<PickContext> = {}): PickContext => ({ lessonId: 's1-10', results: [], ...extra });

  it('swaps in another question', () => {
    const [q] = pick(check, ctx()).parts[0]!.questions;
    expect(pick(check, ctx({ playable: (x) => x.key !== q!.key })).parts[0]).toMatchObject({ short: 0 });
    const used = pick(check, ctx()).parts[0]!.questions.map((x) => x.key);
    const other = swap(check, 'check', ctx(), used, q!)!;
    expect(used).not.toContain(other.key);
    expect(swap(check, 'check', ctx({ playable: () => false }), used, q!)).toBeNull();
    expect(swap(check, 'none', ctx(), used, q!)).toBeNull();
  });
  it('keeps the unpracticed half when swapping', () => {
    const spelling = checkOf('s1-18');
    const c: PickContext = { lessonId: 's1-18', results: [] };
    const q = pick(spelling, c).parts[0]!.questions.find((x) => x.unpracticed)!;
    expect(swap(spelling, 'spell', c, [], q)!.unpracticed).toBe(true);
    const none = pick(spelling, { ...c, playable: (x) => !x.unpracticed }).parts[0]!;
    expect(none).toMatchObject({ short: 10 });
  });
  it('needs no audio for typing from English', () => {
    const paper = pick(checkOf('s2-28'), { lessonId: 's2-28', results: [], playable: () => false });
    expect(paper.parts.map((p) => p.questions.length)).toEqual([0, 15]);
  });
  it('waits without counting a try, and after three days is "Not tested"', () => {
    const results: Result[] = [];
    const silent = { playable: () => false };
    expect(sit('s1-19', 1, results, right, silent).outcome).toBe('waiting');
    expect(position(COURSE, results.map((r) => ({ ...r, lessonId: 's1-01' })))).toMatchObject({ retake: false, type: 'lesson' });
    expect(sit('s1-19', 1, results, right, silent).outcome).toBe('waiting');
    expect(sit('s1-19', 2, results, right, silent).outcome).toBe('waiting');
    const third = sit('s1-19', 3, results, right, silent);
    expect(third).toMatchObject({ outcome: 'sounds', sets: [], right: [] });
    expect(silentParts(third)).toEqual(['b', 'd', 'g']);
  });
  it('can never pass or move on with no audio at all', () => {
    const results: Result[] = [];
    for (let n = 1; n <= 30; n++) {
      expect(sit('s1-10', n, results, right, { playable: () => false, anyAudio: false }).outcome).toBe('waiting');
    }
  });
  it('is tested when the audio comes back', () => {
    const results: Result[] = [];
    for (let n = 1; n <= 2; n++) sit('s1-19', n, results, right, { playable: () => false });
    expect(sit('s1-19', 3, results, right).outcome).toBe('passed');
  });
  it('waits for the silent sets while keeping the one that was passed', () => {
    const results: Result[] = [];
    const onlyG = { playable: (q: Question) => q.set === 'g' };
    const first = sit('s1-19', 1, results, right, onlyG);
    expect(first.outcome).toBe('waiting');
    expect(first.right).toHaveLength(20);
    expect(pick(checkOf('s1-19'), { lessonId: 's1-19', results }).parts.map((p) => p.questions.length)).toEqual([0, 20, 20]);
  });
  it('fails, not waits, when the answers given already rule out a pass', () => {
    expect(sit('s1-10', 1, [], (_q, _p, i) => (i < 5 ? '' : undefined)).outcome).toBe('failed');
  });
  it('leaves hidden items out', () => {
    const [q] = pick(check, ctx()).parts[0]!.questions;
    for (const hidden of [new Set([q!.key]), new Set([q!.korean])]) {
      expect(pick(check, ctx({ hidden })).parts[0]!.questions.map((x) => x.key)).not.toContain(q!.key);
      const r = judge(COURSE, check, { id: 'h', lessonId: 's1-10', day: DAY1, results: [], answers: [{ key: q!.key, typed: q!.korean }], hidden, anyAudio: true });
      expect(r.right).toEqual([]);
    }
    expect(sit('s1-01', 1, [], right, { hidden: new Set(['kw-2']), built: ['kw-1'] }).outcome).toBe('passed');
  });
});

describe('a combined pass mark', () => {
  const check = checkOf('s2-28');
  /** Right in the first `sound` and `english` questions asked of each part, and `wrong` in the rest. */
  const marks = (sound: number, english: number, wrong: (q: Question) => string = nonsense): Answerer =>
    (q, p, i) => (i < (p.id === 'sound' ? sound : english) ? q.korean : wrong(q));
  const asked = (results: Result[], options: Partial<PickContext> = {}) =>
    pick(check, { lessonId: 's2-28', results, ...options }).parts.map((p) => p.questions.length);
  const muddled = (q: Question) => mixup(q.korean);
  const noSound = { playable: () => false };

  it('passes on the right answers of both parts together, whatever each part needs', () => {
    expect(sit('s2-28', 1, [], marks(15, 12)).outcome).toBe('passed');
    expect(sit('s2-28', 1, [], marks(12, 15)).outcome).toBe('passed');
    expect(sit('s2-28', 1, [], marks(14, 13)).outcome).toBe('passed');
    expect(sit('s2-28', 1, [], marks(15, 11)).outcome).toBe('failed');
    expect(sit('s2-28', 1, [], marks(11, 15)).outcome).toBe('failed');
  });
  it('retakes the misses of each part on a later day, and carries over what was right', () => {
    const results: Result[] = [];
    const first = sit('s2-28', 1, results, marks(10, 13));
    expect(asked(results)).toEqual([5, 2]);
    const again = pick(check, { lessonId: 's2-28', results }).parts.flatMap((p) => p.questions.map((q) => q.key));
    expect(again.sort()).toEqual(first.missed);
    const earlier: Result[] = COURSE.lessons.slice(0, -1).map((l) => ({ ...first, id: l.id, lessonId: l.id, outcome: 'passed' }));
    expect(position(COURSE, [...earlier, first]))
      .toMatchObject({ retake: true, type: 'check', notBefore: day(2) });
    expect(sit('s2-28', 2, results, marks(3, 0)).outcome).toBe('failed'); // 23 + 3
    expect(asked(results)).toEqual([2, 2]);
    expect(sit('s2-28', 3, results, marks(0, 1)).outcome).toBe('passed'); // 26 + 1
    expect(asked(results)).toEqual([0, 0]); // the mark is reached
  });
  it('asks nothing of a part that is all right, and never counts more than its places', () => {
    const results: Result[] = [];
    sit('s2-28', 1, results, marks(0, 15));
    expect(asked(results)).toEqual([15, 0]);
    // A second device's other English questions can't stand in for sound ones.
    const extra = check.parts[1]!.pool.map((q) => q.key);
    results.push({ id: 'other', lessonId: 's2-28', day: day(1), outcome: 'failed', right: extra, missed: [], sets: [] });
    expect(asked(results)).toEqual([15, 0]);
    expect(sit('s2-28', 2, results, marks(11, 0)).outcome).toBe('failed');
  });
  it('judges "only mix-ups" on the total, and moves on after three days', () => {
    const results: Result[] = [];
    // 24 right, 3 mix-ups, and 3 misses of other kinds: with the mix-ups counted, this reaches 27.
    const count = { sound: 0, english: 0 };
    const some: Answerer = (q, p, i) => {
      if (i < 12) return q.korean;
      return canMix(q.korean) && count[p.id as 'sound' | 'english']++ < (p.id === 'sound' ? 2 : 1) ? mixup(q.korean) : nonsense();
    };
    const first = sit('s2-28', 1, results, some);
    expect(first.outcome).toBe('failed');
    expect(first.sets.length).toBeGreaterThan(0);
    // Every answer that can be mixed up is, day after day.
    const stuck: Result[] = [];
    const always: Answerer = (q) => (canMix(q.korean) ? mixup(q.korean) : q.korean);
    expect(sit('s2-28', 1, stuck, always).outcome).toBe('failed');
    expect(sit('s2-28', 2, stuck, always).outcome).toBe('failed');
    let out = sit('s2-28', 3, stuck, always);
    for (let n = 4; n <= 15 && out.outcome === 'failed'; n++) out = sit('s2-28', n, stuck, always);
    expect(out.outcome).toBe('sounds');
  });
  it('is held back by other misses when the mix-ups would not reach the total', () => {
    const results: Result[] = [];
    const answer: Answerer = (q, p, i) => (p.id === 'english' ? nonsense() : i < 10 ? q.korean : muddled(q));
    for (let n = 1; n <= 5; n++) expect(sit('s2-28', n, results, answer)).toMatchObject({ outcome: 'failed', sets: [] });
  });
  it('allows one dispute, which leaves the mark at 27', () => {
    const paper = pick(check, { lessonId: 's2-28', results: [] });
    const [sound, english] = paper.parts;
    const used = paper.parts.flatMap((p) => p.questions.map((q) => q.key));
    const replacement = dispute(check, 'english', { lessonId: 's2-28', results: [] }, used, english!.questions[0]!, false)!;
    const answers = (last: string) => [
      ...sound!.questions.map((q, i) => ({ key: q.key, typed: i < 12 ? q.korean : '' })),
      { key: english!.questions[0]!.key, typed: english!.questions[0]!.korean },
      ...english!.questions.slice(1).map((q) => ({ key: q.key, typed: q.korean })),
      { key: replacement.key, typed: last },
    ];
    const judged = (last: string) => judge(COURSE, check,
      { id: 'd', lessonId: 's2-28', day: DAY1, results: [], answers: answers(last), disputed: [english!.questions[0]!.key], anyAudio: true });
    expect(judged(replacement.korean).outcome).toBe('passed');
    expect(judged('').outcome).toBe('failed');
  });
  it('never lets English make up for silent sound questions beyond the mark', () => {
    const results: Result[] = [];
    for (let n = 1; n <= 2; n++) {
      const r = sit('s2-28', n, results, marks(0, 15), noSound);
      expect(r.outcome).toBe('waiting');
      expect(silentParts(r)).toEqual(['sound']);
    }
    expect(sit('s2-28', 3, results, right, noSound)).toMatchObject({ outcome: 'sounds', sets: [] });
    // With no audio at all it only waits.
    const never: Result[] = [];
    for (let n = 1; n <= 6; n++) {
      expect(sit('s2-28', n, never, marks(0, 15), { ...noSound, anyAudio: false }).outcome).toBe('waiting');
    }
  });
  it('fails, not waits, when English misses already rule out 27', () => {
    expect(sit('s2-28', 1, [], marks(0, 11), noSound).outcome).toBe('failed');
  });
  it('passes with a few silent sound questions only if 27 are right all the same', () => {
    const lost = (n: number): Options => {
      const gone = new Set(check.parts[0]!.pool.slice(0, check.parts[0]!.pool.length - (15 - n)).map((q) => q.korean));
      return { playable: (q) => !gone.has(q.korean) };
    };
    expect(sit('s2-28', 1, [], right, lost(3)).outcome).toBe('passed');
    expect(sit('s2-28', 1, [], right, lost(4)).outcome).toBe('waiting');
    expect(sit('s2-28', 1, [], marks(15, 14), lost(3)).outcome).toBe('waiting'); // 26, with places unasked
  });
});

describe('only a real audio failure excuses an empty place', () => {
  const english: Check = { id: 'pat', parts: [{ id: 'english', mode: 'english', count: 10, need: 9, pool: many('p').slice(0, 20) }] };
  const pool = english.parts[0]!.pool;
  const cur: Curriculum = { ...COURSE, lessons: [stageCheck('s3-03', 'pat'), lesson('s3-04', 2)], checks: [english] };
  const run = (results: Result[], n: number, answer: (q: Question, i: number) => string | undefined, extra: Partial<Attempt> = {}) => {
    const paper = pick(english, { lessonId: 's3-03', results, hidden: extra.hidden });
    const answers = paper.parts[0]!.questions.flatMap((q, i) => {
      const typed = answer(q, i);
      return typed === undefined ? [] : [{ key: q.key, typed }];
    });
    const result = judge(cur, english, { id: `p${nextId++}`, lessonId: 's3-03', day: day(n), results, answers, anyAudio: true, ...extra });
    results.push(result);
    return result;
  };

  it('waits for hidden items, says so, and never moves on', () => {
    const results: Result[] = [];
    const hidden = new Set(pool.map((q) => q.key));
    for (let n = 1; n <= 10; n++) {
      const r = run(results, n, () => '', { hidden });
      expect(r.outcome).toBe('waiting');
      expect(hiddenParts(r)).toEqual(['english']);
      expect(silentParts(r)).toEqual([]);
    }
    expect(position(cur, results).lesson!.id).toBe('s3-03');
    expect(run(results, 11, (q) => q.korean).outcome).toBe('passed'); // unhidden
  });
  it('fails a short check that was answered wrong, and ignores audio for English', () => {
    const hidden = new Set(pool.slice(0, 12).map((q) => q.key));
    for (let n = 1; n <= 4; n++) expect(run([], n, () => '', { hidden }).outcome).toBe('failed');
    for (let n = 1; n <= 4; n++) {
      expect(run([], n, () => undefined, { unplayable: pool.map((q) => q.key) }).outcome).toBe('failed');
    }
  });
  it('counts a disputed place with no replacement answered as not right', () => {
    const results: Result[] = [];
    const first = pick(english, { lessonId: 's3-03', results }).parts[0]!.questions[0]!.key;
    const r = run(results, 1, (q, i) => (i === 1 ? '' : q.korean), { disputed: [first] });
    expect(r.outcome).toBe('failed');
  });
  it('counts places nobody answered as not right when the audio is fine', () => {
    for (const lessonId of ['s2-01', 's1-18', 's1-19']) {
      const results: Result[] = [];
      for (let n = 1; n <= 4; n++) expect(sit(lessonId, n, results, () => undefined).outcome).toBe('failed');
    }
  });
});

describe('another go after a waiting check', () => {
  const posOf = (results: Result[]) => position({ ...COURSE, lessons: [lesson('s2-01', 2)] }, results);
  /** Leaves only five syllables playable, then answers `typed` of them. */
  const five = (answer: Answerer): [Answerer, Options] => {
    const keys = new Set(SYLLABLES.slice(0, 5).map((q) => q.key));
    return [answer, { playable: (q) => keys.has(q.key) }];
  };
  it('is a later day once a solution was shown', () => {
    const results: Result[] = [];
    const [answer, options] = five((q, _p, i) => (i < 3 ? q.korean : i === 3 ? '' : undefined));
    // The fifth goes unanswered because its audio failed during the sitting.
    const paper = pick(checkOf('s2-01'), { lessonId: 's2-01', results, playable: options.playable });
    const lost = paper.parts[0]!.questions[4]!.key;
    const r = sit('s2-01', 1, results, answer, { ...options, unplayable: [...paper.unplayable, lost] });
    expect(r.outcome).toBe('waiting');
    expect(posOf(results)).toMatchObject({ retake: false, type: 'lesson', notBefore: day(2) });
    expect(canCheck(posOf(results), day(1))).toBe(false);
    expect(canCheck(posOf(results), day(2))).toBe(true);
  });
  it('is the same day when nothing was missed', () => {
    const results: Result[] = [];
    expect(sit('s2-01', 1, results, right, { playable: () => false }).outcome).toBe('waiting');
    expect(canCheck(posOf(results), day(1))).toBe(true);
  });
  it('is a later day after a dispute', () => {
    const waiting: Result = { id: 'w', lessonId: 's2-01', day: day(1), outcome: 'waiting', right: [], missed: ['disputed:x'], sets: [] };
    expect(posOf([waiting])).toMatchObject({ missed: [], notBefore: day(2) });
  });
});

describe('days with no audio at all, and building words', () => {
  it('does not count a day with no audio toward the three', () => {
    const results: Result[] = [];
    const silent = { playable: () => false };
    for (let n = 1; n <= 4; n++) {
      expect(sit('s1-19', n, results, right, { ...silent, anyAudio: false }).outcome).toBe('waiting');
    }
    expect(sit('s1-19', 5, results, right, silent).outcome).toBe('waiting');
    expect(sit('s1-19', 6, results, right, silent).outcome).toBe('waiting');
    expect(sit('s1-19', 7, results, right, silent).outcome).toBe('sounds');
  });
  it('records a build when no audio plays, and does not ask for it again', () => {
    const results: Result[] = [];
    expect(sit('s1-01', 1, results, right, { playable: () => false }).outcome).toBe('waiting');
    expect(sit('s1-01', 2, results, right, { built: [] }).outcome).toBe('passed');
  });
});

// ---- position ----

describe('position', () => {
  const r = (id: string, lessonId: string, n: number, outcome: Result['outcome'], extra: Partial<Result> = {}): Result =>
    ({ id, lessonId, day: day(n), outcome, right: [], missed: [], sets: [], ...extra });

  it('starts at the first lesson', () => {
    expect(position(COURSE, [])).toMatchObject({ outOfLessons: false, type: 'lesson', retake: false, lesson: { id: 's1-01' } });
  });
  it('gives practice after a failed lesson, with a retake on a later day', () => {
    const pos = position(COURSE, [r('a', 's1-01', 3, 'failed', { missed: ['가', '나', 'silent:x'], right: ['다'] }),
      r('b', 's1-01', 2, 'failed', { missed: ['다'], right: ['나', 'build:kw-1'] })]);
    expect(pos).toMatchObject({ type: 'practice', retake: true, notBefore: day(4), missed: ['가'] });
    expect(canCheck(pos, day(3))).toBe(false);
    expect(canCheck(pos, day(1))).toBe(false);
    expect(canCheck(pos, day(4))).toBe(true);
  });
  it('keeps a failed check as a check', () => {
    const done = ['s1-01', 's1-07', 's1-10'].map((id, i) => r(id, id, i, 'passed'));
    expect(position(COURSE, done)).toMatchObject({ type: 'check', retake: false });
    expect(position(COURSE, [...done, r('f', 's1-18', 5, 'failed')])).toMatchObject({ type: 'check', retake: true });
  });
  it('moves on for "passed" and "sounds", not for "waiting", and runs out', () => {
    expect(position(COURSE, [r('a', 's1-01', 1, 'sounds')]).lesson!.id).toBe('s1-07');
    expect(position(COURSE, [r('a', 's1-01', 1, 'waiting')])).toMatchObject({ retake: false, lesson: { id: 's1-01' } });
    expect(position(COURSE, COURSE.lessons.map((l, i) => r(l.id, l.id, i, 'passed'))))
      .toMatchObject({ outOfLessons: true });
  });
  it('is the same for two results of one lesson on one day, in either order', () => {
    const a = r('a', 's1-01', 1, 'failed', { missed: ['가'] });
    const b = r('b', 's1-01', 1, 'passed', { right: ['가'] });
    expect(position(COURSE, [a, b])).toEqual(position(COURSE, [b, a]));
    expect(position(COURSE, [a, b]).lesson!.id).toBe('s1-07');
    const c = r('c', 's1-01', 1, 'failed', { missed: ['나'] });
    expect(position(COURSE, [a, c])).toEqual(position(COURSE, [c, a]));
    expect(position(COURSE, [a, c, a])).toEqual(position(COURSE, [a, c]));
  });
  it('gathers results from progress rows', () => {
    const k = { lessonId: 's1-01', type: 'lesson' as const, queue: [], done: [], answers: [], setAside: [], results: [r('a', 's1-01', 1, 'passed')] };
    expect(allResults([{}, { k }])).toHaveLength(1);
    expect([...clearedLessons(k.results)]).toEqual(['s1-01']);
    expect(resultsFor(k.results, 's1-07')).toEqual([]);
    expect(isQuestionKey('build:kw-1')).toBe(false);
    expect(passedSets([r('a', 's1-01', 1, 'failed', { sets: ['g'] }), r('b', 's1-07', 1, 'sounds', { sets: ['s', 'd'] })])).toEqual(['d', 's']);
  });
});

// ---- long random runs ----

function random(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, chance: (p: number) => next() < p, of: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]! };
}
type Rand = ReturnType<typeof random>;

const anySyllable = (r: Rand) => compose(r.of(INITIALS), r.of(VOWELS))! + compose(r.of(INITIALS), r.of(VOWELS), 'ㄴ')!;
/** A confusion in as many places and sets as happen to apply. */
function muddle(text: string, r: Rand): string {
  const sets = shuffle(Object.keys(SOUND_SETS) as SoundSet[], Math.floor(r.next() * 1e9)).filter((s) => canMix(text, s));
  if (!sets.length) return text;
  const once = mixup(text, sets[0]);
  return sets[1] && r.chance(0.4) && canMix(once, sets[1]) ? mixup(once, sets[1]) : once;
}

/** Every outcome and position must agree whatever order the results are in. */
function sameEverywhere(results: Result[], seed: number) {
  const other = shuffle(results, seed);
  expect(position(COURSE, other)).toEqual(position(COURSE, results));
  expect(position(COURSE, [...other, ...results.slice(0, 3)])).toEqual(position(COURSE, results));
  expect(passedSets(other)).toEqual(passedSets(results));
  const next = position(COURSE, results).lesson;
  if (next) {
    const ctx = { lessonId: next.id, results };
    expect(pick(checkOf(next.id), { ...ctx, results: other })).toEqual(pick(checkOf(next.id), ctx));
  }
}

describe('long random runs', () => {
  it('never pass for someone who guesses from every letter, disputes, and loses audio', () => {
    // Guessing only the taught syllables can pass the earliest lessons in time (see checks.ts).
    // Ear tests are choices between two sounds, which can be guessed, and that is accepted (below).
    const typed = ['s1-01', 's1-07', 's1-10', 's1-18', 's2-01', 's2-28'];
    for (let seed = 1; seed <= 25; seed++) {
      const r = random(seed);
      for (const lessonId of typed) {
        const results: Result[] = [];
        for (let n = 1; n <= 20; n++) {
          const check = checkOf(lessonId);
          const flaky = r.of([0, 0.1, 0.5, 1]);
          const cards = new Map(WORDS.map((w) => [w.id, card(r.of([1, 2, 3, 4]))]));
          const result = sit(lessonId, n, results, () => r.of([anySyllable(r), '', undefined, nonsense()]), {
            playable: () => !r.chance(flaky),
            disputed: check.parts.flatMap((p) => p.pool.map((q) => q.key)).filter(() => r.chance(0.3)),
            anyAudio: r.chance(0.9),
            words: { items: WORDS, cards, misses: [], silent: new Set(WORDS.filter(() => r.chance(flaky)).map((w) => w.id)) },
          });
          expect(result.outcome, `${lessonId} seed ${seed} day ${n}`).not.toBe('passed');
          expect(result.right.filter(isQuestionKey)).toEqual([]);
        }
        sameEverywhere(results, seed);
      }
    }
  });

  it('lets a blind guesser through an ear set rarely, in at most three tries', () => {
    let passedSetsCount = 0;
    const runs = 600;
    for (let seed = 1; seed <= runs; seed++) {
      const r = random(seed);
      const results: Result[] = [];
      let n = 1;
      for (; n <= 10; n++) {
        const out = sit('s1-19', n, results, (q) => (r.chance(0.5) ? q.korean : mixup(q.korean, q.set)));
        if (out.outcome !== 'failed') break;
      }
      expect(n).toBeLessThanOrEqual(3);
      for (const set of ['g', 'd', 'b']) {
        if (results.some((x) => x.right.filter((k) => k.startsWith(`${set}:`)).length >= 16)) passedSetsCount++;
      }
    }
    expect(passedSetsCount / (runs * 3)).toBeLessThan(0.04); // about 0.6% a try
  });

  /** Takes the whole course, a day at a time, and returns how long the slowest lesson took. */
  function wholeCourse(seed: number, make: (r: Rand) => { answer: Answerer; options: () => Options }) {
    const r = random(seed);
    const { answer, options } = make(r);
    const results: Result[] = [];
    const tries = new Map<string, number>();
    for (let n = 1; n <= 2000; n++) {
      const pos = position(COURSE, results);
      if (pos.outOfLessons) {
        sameEverywhere(results, seed);
        return { results, slowest: Math.max(...tries.values()) };
      }
      const id = pos.lesson!.id;
      expect(canCheck(pos, day(n))).toBe(true);
      tries.set(id, (tries.get(id) ?? 0) + 1);
      sit(id, n, results, answer, options());
      // Now and then a second device takes the same check the same day, without having synced.
      if (r.chance(0.2)) sit(id, n, results.slice(0, -1), answer, options());
      if (n % 7 === 0) sameEverywhere(results, seed + n);
    }
    throw new Error(`Stuck at ${position(COURSE, results).lesson!.id}, seed ${seed}`);
  }


  it('never leaves anyone stuck over similar sounds', () => {
    let movedOn = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { slowest, results } = wholeCourse(seed, (r) => {
        const rate = r.of([0.3, 0.7, 1]);
        const muddled = WORDS.filter(() => r.chance(0.5)).map((w) => ({ w, typed: muddle(w.korean, r) })).filter((m) => m.typed !== m.w.korean);
        const cards = new Map(WORDS.map((w) => [w.id, card(5, true)]));
        for (const m of muddled) cards.set(m.w.id, card(r.of([1, 2, 3, 4])));
        return {
          answer: (q) => (r.chance(rate) ? muddle(q.korean, r) : q.korean),
          options: () => ({ words: { items: WORDS, cards, misses: muddled.map((m) => ({ id: m.w.id, typed: m.typed, at: 1 })) } }),
        };
      });
      // Two more days for each of the seven sets, at the very worst.
      expect(slowest, `seed ${seed}`).toBeLessThanOrEqual(15);
      movedOn += results.filter((x) => x.outcome === 'sounds').length;
    }
    expect(movedOn).toBeGreaterThan(0);
  }, 60_000); // many whole courses: slow on a busy computer

  it('never leaves anyone stuck over similar sounds and patchy audio together', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { slowest } = wholeCourse(seed, (r) => {
        const lost = r.of([0.1, 0.5]);
        // A few items hidden as well, too few to leave any check short.
        const hidden = new Set(CHECKS.flatMap((c) => c.parts.flatMap((p) => p.pool)).filter(() => r.chance(0.03)).map((q) => q.key));
        return {
          answer: (q) => muddle(q.korean, r),
          options: () => ({ playable: () => !r.chance(lost), hidden }),
        };
      });
      expect(slowest, `seed ${seed}`).toBeLessThanOrEqual(30);
    }
  }, 60_000); // many whole courses: slow on a busy computer

  it('never leaves anyone stuck over missing audio, as long as there is some', () => {
    let movedOn = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { slowest, results } = wholeCourse(seed, (r) => {
        const lost = r.of([0.05, 0.4, 0.8, 1]);
        const gone = new Set<string>();
        for (const c of CHECKS) for (const p of c.parts) for (const q of p.pool) if (r.chance(lost)) gone.add(q.korean);
        for (const q of SYLLABLES) if (r.chance(lost)) gone.add(q.korean);
        const cards = new Map(WORDS.map((w) => [w.id, card(5, true)]));
        const silent = new Set(WORDS.filter(() => r.chance(lost)).map((w) => w.id));
        for (const id of silent) cards.set(id, card(3));
        return {
          answer: right,
          options: () => ({ playable: (q: Question) => !gone.has(q.korean) && !r.chance(0.05), words: { items: WORDS, cards, misses: [], silent } }),
        };
      });
      expect(slowest, `seed ${seed}`).toBeLessThanOrEqual(8);
      movedOn += results.filter((x) => x.outcome === 'sounds' && silentParts(x).length).length;
    }
    expect(movedOn).toBeGreaterThan(0);
  });

  const EVERY_KEY = new Set([...SYLLABLES, ...CHECKS.flatMap((c) => c.parts.flatMap((p) => p.pool))].map((q) => q.key));
  const none = (): WordState => ({ items: WORDS, cards: new Map(WORDS.map((w) => [w.id, card(1)])), misses: [] });

  it('never moves on someone who hides things and knows nothing', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = random(seed);
      const share = r.of([0.3, 0.7, 1]);
      for (const l of COURSE.lessons) {
        const results: Result[] = [];
        for (let n = 1; n <= 10; n++) {
          const hidden = new Set([...EVERY_KEY].filter(() => r.chance(share)));
          const out = sit(l.id, n, results, () => r.of(['', undefined, nonsense()]), {
            hidden, words: none(), unplayable: r.chance(0.5) ? [...EVERY_KEY].filter((k) => hidden.has(k)) : [],
            disputed: [...EVERY_KEY].filter(() => r.chance(0.3)),
          });
          expect(['failed', 'waiting'], `${l.id} seed ${seed} day ${n}`).toContain(out.outcome);
          expect(silentParts(out)).toEqual([]);
        }
        expect([...clearedLessons(results)]).toEqual([]);
      }
    }
  });

  it('moves someone who flags every sound past audio alone, never as passed, and stops at English', () => {
    const results: Result[] = [];
    for (let n = 1; n <= 60; n++) {
      const pos = position(COURSE, results);
      if (canCheck(pos, day(n))) sit(pos.lesson!.id, n, results, () => '', { playable: () => false, words: allLearned() });
    }
    expect(results.filter((x) => x.outcome === 'passed')).toEqual([]);
    expect(results.filter((x) => x.outcome === 'sounds').every((x) => silentParts(x).length > 0)).toBe(true);
    expect(position(COURSE, results).lesson!.id).toBe('s2-28');
  });

  it('lets an ordinary learner through everything, with both troubles at once', () => {
    for (let seed = 1; seed <= 60; seed++) {
      wholeCourse(seed, (r) => ({
        answer: (q) => (r.chance(0.8) ? q.korean : r.of([muddle(q.korean, r), '', nonsense()])),
        options: () => ({ playable: () => r.chance(0.9) }),
      }));
    }
  });
});
