import { describe, expect, it } from 'vitest';
import { blocked } from '../src/course2/blocked';
import { judge, type Check, type WordMiss } from '../src/course2/checks';
import type { LessonProgress } from '../src/course';
import type { Exercise } from '../src/course2/driver-types';
import { canCheck, position } from '../src/course2/position';
import {
  afterCheck, BLANK, checkFor, MAX_MISS_PRACTICE, LISTEN_SYLLABLES, completed, cutReview, holdsCheck, judgeExercise, needsAudio, parseStep, planReview, planSitting,
  missedToday, retryStep, runsTogether, screenFor, seedOf, shouldGrade, swapStep, taughtAt, usedKeys, type SessionInput, type SittingPlan,
} from '../src/course2/session';
import { gradeStep, laterDay, newStepCard } from '../src/course2/steps';
import type { Curriculum, Item, LessonDef, Question, Result, SoundSet } from '../src/course2/types';
import { addDays, dayKey } from '../src/dates';
import { compose, FINAL_PAIRS, unitsOf, VOWEL_PAIRS } from '../src/hangul/jamo';
import { erase, press } from '../src/hangul/input';
import { soundsSame } from '../src/hangul/sounds';
import { stubStage1 } from '../src/course2/validate';
import type { Card } from '../src/schedule';
import { FIXTURE_CURRICULUM } from './course2-fixture';

// ---- a small made-up course ----

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;
let letters = 0;
const letter = (unit: string, syllable: string): Item => ({
  ...meta, id: `kl-${String(++letters).padStart(2, '0')}`, kind: 'letter', unit, korean: unit.replace('-', ''), english: '',
  accepted: [], hint: 'A hint', syllables: [syllable],
});
const word = (id: string, korean: string, english: string, extra: Partial<Item> = {}): Item =>
  ({ ...meta, id, kind: 'word', korean, english, accepted: [], ...extra }) as Item;
const sentence = (id: string, korean: string, english: string): Item =>
  ({ ...meta, politeness: 'C', id, kind: 'sentence', korean, english, accepted: [], pattern: 'be', words: [] });

const L1 = [letter('ㅇ', '아'), letter('ㅏ', '아'), letter('ㅣ', '이'), letter('ㅗ', '오'), letter('ㅜ', '우')];
const W1 = [word('kw-1-001', '아이', 'child'), word('kw-1-002', '오이', 'cucumber'), word('kw-1-003', '이', 'two'), word('kw-1-004', '오', 'five')];
const L2 = [letter('ㅓ', '어'), letter('ㅡ', '으'), letter('ㄴ', '나'), letter('ㅁ', '마')];
const W2 = [
  word('kw-1-005', '나', 'I'), word('kw-1-006', '나무', 'tree'), word('kw-1-007', '어머니', 'mother'),
  word('kw-1-008', '이모', 'aunt', { notSameDayAs: ['kw-1-002'] }), word('kw-1-009', '나이', 'age'),
];
const L3 = [letter('ㄱ', '가'), letter('ㅋ', '카'), letter('ㄷ', '다'), letter('ㅌ', '타')];
const W3 = [word('kw-1-010', '고기', 'meat'), word('kw-1-011', '구두', 'shoes'), word('kw-1-012', '아기', 'baby')];
const L5 = [letter('-ㄴ', '안'), letter('-ㄱ', '악')];
const W5 = [word('kw-1-013', '눈', 'eye'), word('kw-1-014', '국', 'soup'), word('kw-1-015', '친', 'x', { korean: '언니', english: 'older sister', recognizeOnly: true })];
const W2a = [word('kw-2-001', '누나', 'sister'), word('kw-2-002', '거기', 'there'), word('kw-2-003', '어디', 'where'), word('kw-2-004', '아니', 'no'), word('kw-2-005', '그', 'that')];
const L3a = [letter('ㅑ', '야')];
const S1 = [sentence('ks-3-001', '이거 나무야.', 'This is a tree.'), sentence('ks-3-002', '이거 고기야.', 'This is meat.'), sentence('ks-3-003', '그거 아기야.', 'That is a baby.')];
const S2 = [sentence('ks-3-004', '그거 국이야.', 'That is soup.'), sentence('ks-3-005', '이거 눈이야.', 'This is an eye.')];

const lesson = (id: string, items: Item[], extra: Partial<LessonDef> = {}): LessonDef => ({
  id, stage: Number(id[1]) as 1, title: 'A lesson', type: 'letters',
  units: items.flatMap((i) => (i.kind === 'letter' ? [i.unit] : [])), items: items.map((i) => i.id),
  syllables: items.flatMap((i) => (i.kind === 'letter' ? i.syllables : [])), pages: [], earSets: [], ...extra,
});

const spell = (korean: string): Question => ({ key: `u-${korean}`, korean, accepted: [], unpracticed: true });
const made = ['아우', '누마', '거더', '모구', '니노', '무어', '기다', '도그', '크투', '머너'];
const ear = (korean: string, set: SoundSet): Question => ({ key: `e-${korean}`, korean, accepted: [], set });

const COURSE: Curriculum = {
  items: [...L1, ...W1, ...L2, ...W2, ...L3, ...W3, ...L5, ...W5, ...W2a, ...L3a, ...S1, ...S2],
  lessons: [
    lesson('s1-01', [...L1, ...W1], { syllables: ['아', '이', '오', '우'], pages: ['How lessons work.'] }),
    lesson('s1-02', [...L2, ...W2], { syllables: ['어', '으', '나', '너', '노', '누', '마', '머', '모', '무'] }),
    lesson('s1-03', [...L3, ...W3], { syllables: ['가', '거', '고', '구', '다', '더', '도', '두', '카', '타'] }),
    lesson('s1-04', [], { type: 'ear', earSets: ['g', 'd', 'eo-o', 'eu-u'] }),
    lesson('s1-05', [...L5, ...W5]),
    lesson('s1-06', [], { type: 'check', checkId: 'stage1' }),
    lesson('s2-01', W2a, { type: 'words' }),
    lesson('s3-01', [...L3a, ...S1], { type: 'sentences' }),
    lesson('s3-02', S2, { type: 'sentences' }),
  ],
  checks: [{
    id: 'stage1',
    parts: [
      { id: 'spell', mode: 'spell', count: 6, need: 5, pool: [...made.map(spell), ...made.map((m, i) => ({ key: `p-${i}`, korean: m.split('').reverse().join(''), accepted: [] }))] },
      { id: 'g', mode: 'ear', count: 4, need: 3, set: 'g', pool: ['가', '카', '고', '코', '구', '쿠', '기', '키'].map((k) => ear(k, 'g')) },
    ],
    words: { ids: [...W1, ...W2, ...W3].map((w) => w.id), everPassed: 1, learnedNow: 0 },
  }],
};

// ---- checking every screen ----

const taps = (text: string): string[] => [...text].flatMap((ch) => {
  const pairs = Object.entries({ ...VOWEL_PAIRS, ...FINAL_PAIRS });
  const out: string[] = [];
  for (let rest = ch; rest; rest = erase(rest)) {
    const before = erase(rest);
    const found = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅜㅠㅡㅣ'].find((k) => press(before, k) === rest);
    out.unshift(found ?? pairs.find(([, v]) => v === rest)![0]);
  }
  return out;
});

/** The written word an exercise is about, worked out apart from the session. */
function checkScreen(curriculum: Curriculum, ex: Exercise): void {
  const info = parseStep(ex.id);
  const taught = taughtAt(curriculum, info.through);
  const item = curriculum.items.find((i) => i.id === ex.itemId);
  const units = (text: string) => expect(unitsOf(text).filter((u) => !taught.has(u) && !taught.has(u.replace('-', ''))), `${ex.id} ${text}`).toEqual([]);
  expect(judgeExercise(ex, ex.answer), ex.id).toBe(true);
  expect(judgeExercise(ex, null)).toBe(false);
  if (ex.kind === 'match' || ex.kind === 'ear') expect(ex.audio).toBe(ex.answer);
  if (ex.choices) {
    expect(ex.choices.length, ex.id).toBeGreaterThanOrEqual(2);
    expect(ex.choices.length).toBeLessThanOrEqual(4);
    expect(ex.choices.filter((c) => c === ex.answer), ex.id).toHaveLength(1);
    ex.choices.forEach((a, i) => ex.choices!.slice(i + 1).forEach((b) => expect(soundsSame(a, b), `${ex.id} ${a} ${b}`).toBe(false)));
    // Jamo and lone letters of a blank are units of their own.
    if (!ex.masked) ex.choices.forEach(units);
    for (const c of ex.choices) if (c !== ex.answer) expect(judgeExercise(ex, c), `${ex.id} ${c}`).toBe(false);
  }
  if (ex.masked !== undefined) {
    expect(ex.masked.split(BLANK)).toHaveLength(2);
    const whole = completed(ex, ex.answer);
    const target = item!.kind === 'letter' ? ex.audio! : item!.korean;
    expect(whole, ex.id).toBe(target);
    // One right answer: no other choice completes to something that reads the same.
    for (const c of ex.choices ?? []) if (c !== ex.answer) expect(soundsSame(completed(ex, c), target), `${ex.id} ${c}`).toBe(false);
  }
  if (ex.kind === 'buildLetters') {
    const keys = taps(ex.answer.replace(/[\s\p{P}]/gu, ''));
    const left = [...ex.tiles!];
    for (const k of keys) {
      expect(left, `${ex.id} ${k}`).toContain(k);
      left.splice(left.indexOf(k), 1);
    }
    expect(judgeExercise(ex, keys.reduce(press, ''))).toBe(true);
    ex.tiles!.forEach(units);
    expect(ex.english).toBe(item!.kind === 'letter' ? undefined : item!.english);
  }
  if (ex.kind === 'buildWords') {
    for (const t of ex.answer.replace(/\p{P}/gu, '').split(' ')) expect(ex.tiles).toContain(t);
    ex.tiles!.forEach(units);
  }
  if (ex.kind === 'spell') expect(ex.audio).toBe(ex.answer);
  if (ex.kind === 'english') expect(ex.audio).toBeUndefined();
  if (item?.recognizeOnly) expect(ex.kind).toBe('match');
}

// ---- a learner ----

const START = new Date(2027, 0, 4, 9);

interface Learner { cards: Map<string, Card>; results: Result[]; misses: WordMiss[]; sittings: SittingPlan[] }
const fresh = (): Learner => ({ cards: new Map(), results: [], misses: [], sittings: [] });

const inputFor = (l: Learner, now: Date, seed: number, curriculum = COURSE): SessionInput =>
  ({ curriculum, results: l.results, cards: l.cards, now, seed });

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 48271) % 2147483647;
    return a / 2147483647;
  };
}

/** One day's sitting, answered right with probability `p`. */
function sit(l: Learner, day: number, p: number, random: () => number, curriculum = COURSE): SittingPlan {
  const now = addDays(START, day);
  const seed = seedOf(`sitting-${day}`);
  const input = inputFor(l, now, seed, curriculum);
  const plan = planSitting(input) ?? planReview(input);
  expect(planSitting(input) ?? planReview(input)).toEqual(plan);
  l.sittings.push(plan);
  expect(new Set(plan.queue).size).toBe(plan.queue.length);

  const atStart = new Map(l.cards);
  const early = plan.queue.map((id) => screenFor(input, seed, id));
  const taughtNow = plan.queue.map(parseStep).filter((s) => s.phase === 'new' && s.kind === 'match').map((s) => s.ref);
  const newLetters = taughtNow.filter((id) => id.startsWith('kl-')).length;
  expect(newLetters).toBeLessThanOrEqual(5);
  expect(taughtNow.filter((id) => id.startsWith('kw-')).length).toBeLessThanOrEqual(5);
  const clashing = curriculum.items.filter((i) => taughtNow.includes(i.id)).flatMap((i) => i.notSameDayAs ?? []);
  for (const id of clashing) expect(plan.queue.map((q) => parseStep(q).ref)).not.toContain(id);

  let queue = [...plan.queue];
  const shown: string[] = []; // every answer put on screen so far
  const lessonNow = curriculum.lessons.find((x) => x.id === plan.lessonId)!;
  const firstSitting = plan.type === 'lesson' && !l.results.some((r) => r.lessonId === plan.lessonId);
  const justTaught = new Set(firstSitting && lessonNow.stage === 1 ? [
    ...lessonNow.syllables,
    ...curriculum.items.filter((i) => lessonNow.items.includes(i.id)).flatMap((i) => (i.kind === 'letter' ? i.syllables : [])),
    ...queue.map(parseStep).filter((s) => s.kind === 'ear').map((s) => s.ref.split('~')[1]!),
  ] : []);
  const missedKeys: string[] = [];
  const answers: { key: string; typed: string }[] = [];
  const built: string[] = [];
  const answeredToday = new Set<string>();
  for (let n = 0; n < queue.length; n++) {
    const id = queue[n]!;
    const info = parseStep(id);
    const screen = screenFor(input, seed, id);
    // The same screen as at the start, though cards have changed since.
    if (n < early.length) expect(screen).toEqual(early[n]);
    if (screen.type !== 'exercise') {
      if (screen.type !== 'done' && screen.audio) shown.push(screen.audio);
      // Nothing is shown before a graded answer that could make it learned.
      const card = l.cards.get(info.ref);
      if (info.phase === 'say' && card && card.step! >= 4) expect(laterDay(card, now)).toBe(false);
      continue;
    }
    const ex = screen.exercise;
    checkScreen(curriculum, ex);
    if (info.phase === 'check') {
      if (justTaught.has(ex.answer)) expect(shown.slice(-3), `just shown: ${ex.answer}`).not.toContain(ex.answer);
      else expect(shown, `${plan.type} ${plan.lessonId} already shown: ${ex.answer}`).not.toContain(ex.answer);
    }
    shown.push(completed(ex, ex.answer));
    const ok = random() < p;
    const wrong = ex.choices?.find((c) => c !== ex.answer) ?? '';
    const value = ok ? ex.answer : wrong;
    expect(judgeExercise(ex, value)).toBe(ok);
    const card = l.cards.get(ex.itemId);
    if (shouldGrade(ex, card, ok, now)) {
      const before = card ?? newStepCard(ex.itemId, now);
      // A card that could be passed at step 4 or 5 today takes its first right answer from its own exercise.
      const start = atStart.get(ex.itemId);
      if (ok && start && start.step! >= 4 && laterDay(start, now) && !answeredToday.has(ex.itemId)) {
        const next = gradeStep(before, { ok, step: ex.step, kind: ex.kind }, now);
        expect(next.step, `${ex.id} must count`).toBe(5);
        expect(next.lastPass).toBe(dayKey(now));
      }
      answeredToday.add(ex.itemId);
      l.cards.set(ex.itemId, gradeStep(before, { ok, step: ex.step, kind: ex.kind }, now));
      if (!ok && ex.step >= 2) l.misses.push({ id: ex.itemId, typed: completed(ex, value), at: now.getTime() + n });
    }
    if (info.phase === 'check') {
      answers.push({ key: info.key!, typed: value });
      if (!ok) missedKeys.push(info.key!);
      if (!queue.slice(n + 1).some((q) => parseStep(q).phase === 'check')) {
        queue = afterCheck({ curriculum }, l.cards, { ...plan, queue }, missedKeys);
        expect(afterCheck({ curriculum }, l.cards, { ...plan, queue }, missedKeys)).toEqual(queue);
        if (plan.type !== 'lesson') {
          for (const k of missedKeys) expect(queue.map(parseStep).some((x) => x.phase === 'practice' && x.key === k)).toBe(true);
        }
      }
      // Words are never first spelled from sound on the day they are taught.
      if (!ex.itemId.startsWith('ks-')) expect(taughtNow).not.toContain(ex.itemId);
      const lessonWords = curriculum.items.filter((i) => i.kind !== 'letter' && [...i.korean].length > 1
        && curriculum.lessons.find((x) => x.id === plan.lessonId)!.items.includes(i.id));
      if (ex.kind === 'spell') expect(lessonWords.map((w) => w.korean)).not.toContain(ex.answer);
    }
    if (ex.kind === 'buildLetters' && (plan.check as Check | undefined)?.builds?.includes(ex.itemId)) {
      expect(ex.english).toBeTruthy();
      if (ok) built.push(ex.itemId);
      else if (info.attempt < 1) queue.push(retryStep(id));
    }
  }
  if (plan.check) {
    l.results.push(judge(curriculum, plan.check, {
      id: `r${day}`, lessonId: plan.lessonId, day: dayKey(now), results: l.results, answers, built, anyAudio: true,
      words: { items: curriculum.items, cards: l.cards, misses: l.misses },
    }));
  }
  return plan;
}

const finished = (l: Learner, curriculum = COURSE) => position(curriculum, l.results).outOfLessons;

describe('a sitting', () => {
  const day0 = planSitting(inputFor(fresh(), START, 7))!;

  it('teaches the first lesson in the approved order, with a check of syllables', () => {
    expect(day0).toMatchObject({ lessonId: 's1-01', type: 'lesson', unplayable: [] });
    const shape = day0.queue.map(parseStep).map((s) => `${s.phase} ${s.kind}`);
    expect([...new Set(shape)]).toEqual([
      'new page', 'new match', 'new blankChoice', 'new blankType', 'new buildLetters', 'say listen', 'check spell',
    ]);
    expect(shape.filter((s) => s === 'check spell')).toHaveLength(10);
    expect(holdsCheck(day0.queue)).toBe(true);
    const check = checkFor(COURSE, COURSE.lessons[0]!);
    const pool = check.parts[0]!.pool.map((q) => q.korean);
    expect(pool.length).toBeGreaterThanOrEqual(10);
    expect(pool).not.toContain('아이');
    expect(pool).not.toContain('오이');
    expect(new Set(pool).size).toBe(pool.length);
    expect(check.builds).toEqual(W1.map((w) => w.id));
  });

  it('gives the same screens for the same inputs, and others for another seed', () => {
    expect(planSitting(inputFor(fresh(), START, 7))).toEqual(day0);
    expect(planSitting(inputFor(fresh(), START, 8))!.queue).not.toEqual(day0.queue);
  });

  it('works on the fixture course, both lessons', () => {
    const l = fresh();
    for (let day = 0; day < 8 && !position(FIXTURE_CURRICULUM, l.results).outOfLessons; day++) sit(l, day, 1, rng(3), FIXTURE_CURRICULUM);
    expect(l.results.length).toBeGreaterThan(0);
    expect(l.sittings.map((s) => s.lessonId)).toContain('s1-02');
  });

  it('brings yesterday’s words back spelled from sound with their meaning, and makes them learned', () => {
    const l = fresh();
    sit(l, 0, 1, rng(1));
    const plan = sit(l, 1, 1, rng(1));
    const review = plan.queue.filter((id) => id.startsWith('review|'))
      .map((id) => screenFor({ curriculum: COURSE }, seedOf('sitting-1'), id)) as { exercise: Exercise }[];
    const child = review.map((s) => s.exercise).find((e) => e.itemId === 'kw-1-001')!;
    expect(child).toMatchObject({ kind: 'spell', step: 4, english: 'child', audio: '아이', graded: 'step' });
    expect(l.cards.get('kw-1-001')).toMatchObject({ step: 5, everLearned: true });
  });

  it('keeps new letters out of the review before them', () => {
    const l = fresh();
    sit(l, 0, 1, rng(1));
    const plan = planSitting(inputFor(l, addDays(START, 1), 1))!;
    const through = plan.queue.map(parseStep).filter((s) => s.phase === 'review').map((s) => s.through);
    expect(new Set(through)).toEqual(new Set(['s1-01']));
  });

  it('holds back a word that can’t share a day, and teaches it later', () => {
    const l = fresh();
    for (let day = 0; day < 40 && !finished(l); day++) sit(l, day, 1, rng(5));
    expect(finished(l)).toBe(true);
    expect(l.cards.get('kw-1-008')?.introducedAt).toBeTruthy();
    expect(dayKey(l.cards.get('kw-1-008')!.introducedAt!)).not.toBe(dayKey(l.cards.get('kw-1-002')!.introducedAt!));
  });

  it('gives a practice sitting with nothing new after a failed check, and no check the same day', () => {
    const l = fresh();
    sit(l, 0, 0, rng(2));
    expect(l.results.at(-1)!.outcome).toBe('failed');
    const sameDay = planSitting(inputFor(l, START, 9))!;
    expect(sameDay).toMatchObject({ type: 'practice', checkHeld: true });
    expect(sameDay.check).toBeUndefined();
    expect(holdsCheck(sameDay.queue)).toBe(false);
    const next = planSitting(inputFor(l, addDays(START, 1), 9))!;
    expect(next.type).toBe('practice');
    expect(next.queue.filter((id) => id.startsWith('new|'))).toEqual([]);
    const phases = next.queue.map((id) => parseStep(id).phase);
    expect(phases).toContain('practice');
    expect(phases.filter((x) => x === 'check')).toHaveLength(10);
    expect(phases.slice(0, 10)).toEqual(Array(10).fill('check'));
    expect(next.queue.map(parseStep).some((s) => s.phase === 'practice' && s.kind === 'buildLetters')).toBe(true);
    const key = parseStep(next.queue[0]!).key!;
    const after = afterCheck({ curriculum: COURSE }, l.cards, next, [key]);
    expect(after.slice(0, -1)).toEqual(next.queue);
    expect(parseStep(after.at(-1)!)).toMatchObject({ phase: 'practice', key });
    expect(afterCheck({ curriculum: COURSE }, l.cards, day0, [key])).toEqual(day0.queue);
  });

  it('runs a stage check: the check first, then review and practice of misses, with no listening', () => {
    const l = fresh();
    let day = 0;
    while (position(COURSE, l.results).lesson!.id !== 's1-06') sit(l, day++, 1, rng(4));
    const first = sit(l, day++, 0, rng(4));
    expect(first.type).toBe('check');
    const retake = planSitting(inputFor(l, addDays(START, day), 1))!;
    expect(retake.type).toBe('check');
    const phases = retake.queue.map((id) => parseStep(id).phase);
    expect(phases).not.toContain('new');
    expect(phases).not.toContain('say');
    expect(phases.indexOf('check')).toBe(0);
    if (phases.includes('review')) expect(phases.lastIndexOf('check')).toBeLessThan(phases.indexOf('review'));
    const ears = retake.queue.filter((id) => parseStep(id).partId === 'g' && parseStep(id).phase === 'check');
    expect(ears).toHaveLength(4);
  });

  it('types sentences in Stage 3 and builds them from words', () => {
    const l = fresh();
    for (let day = 0; day < 40; day++) sit(l, day, 1, rng(6)); // review goes on after the last lesson
    const kinds = l.sittings.flatMap((s) => s.queue.map(parseStep).filter((x) => x.ref.startsWith('ks-')).map((x) => x.kind));
    expect(new Set(kinds)).toEqual(new Set(['page', 'match', 'blankChoice', 'blankType', 'buildWords', 'listen', 'spell', 'english']));
    const s3 = checkFor(COURSE, COURSE.lessons.find((x) => x.id === 's3-02')!).parts[0]!;
    expect(s3).toMatchObject({ mode: 'english', count: 5, need: 4 });
    expect(s3.pool.length).toBeGreaterThanOrEqual(10);
    const s2 = checkFor(COURSE, COURSE.lessons.find((x) => x.id === 's2-01')!).parts[0]!;
    expect(s2.mode).toBe('spell');
    expect(s2.pool.map((q) => q.key).filter((k) => k.startsWith('kw-2-'))).toEqual([]);
    expect(s2.pool.map((q) => q.korean)).not.toContain('언니');
    expect(s2.pool.every((q) => q.english)).toBe(true);
  });

  it('cuts a long review: with new material everything left goes, otherwise only the review', () => {
    const l = fresh();
    sit(l, 0, 1, rng(1));
    const lessonDay = planSitting(inputFor(l, addDays(START, 1), 1))!;
    const done = lessonDay.queue.slice(0, 2);
    expect(cutReview(lessonDay.queue, done)).toEqual(done);
    const f = fresh();
    sit(f, 0, 0, rng(2));
    const practice = planSitting(inputFor(f, addDays(START, 1), 1))!;
    const cut = cutReview(practice.queue, []);
    expect(cut).toEqual(practice.queue.filter((id) => !id.startsWith('review|')));
    expect(holdsCheck(cut)).toBe(true);
  });

  it('plans review alone, short or whole, with Fix list cards typed from English', () => {
    const l = fresh();
    for (let day = 0; day < 3; day++) sit(l, day, 1, rng(1));
    const fix = { id: 'fix-1', korean: '아이 우유', english: 'child', accepted: [] };
    const unreadable = { id: 'fix-2', korean: '학교', english: 'school', accepted: [] };
    for (const f of [fix, unreadable]) l.cards.set(f.id, { ...newStepCard(f.id, START), introducedAt: START });
    const input = { ...inputFor(l, addDays(START, 40), 3), fixes: [{ ...fix, korean: '아이' }, unreadable] };
    const all = planReview(input);
    expect(all.queue.length).toBeGreaterThan(10);
    expect(planReview(input, true).queue).toEqual(all.queue.slice(0, 10));
    const id = all.queue.find((q) => parseStep(q).ref === 'fix-1')!;
    expect(screenFor(input, 3, id)).toMatchObject({ type: 'exercise', exercise: { kind: 'english', answer: '아이' } });
    expect(all.queue.map((q) => parseStep(q).ref)).not.toContain('fix-2');
  });

  it('leaves hidden items out', () => {
    const plan = planSitting({ ...inputFor(fresh(), START, 7), hidden: new Set(['kw-1-001', '오']) })!;
    const refs = plan.queue.map((id) => parseStep(id).ref);
    expect(refs).not.toContain('kw-1-001');
    expect(refs).not.toContain('kw-1-004');
  });

  it('asks only check questions that can play, and swaps and lists keys', () => {
    const silent = planSitting({ ...inputFor(fresh(), START, 7), playable: (t) => t.length === 1 })!;
    expect(silent.unplayable.length).toBeGreaterThan(0);
    const asked = silent.queue.map(parseStep).filter((s) => s.phase === 'check').map((s) => s.key!);
    expect(asked.every((k) => k.length === 'syl:'.length + 1)).toBe(true);
    const id = day0.queue.find((q) => q.startsWith('check|'))!;
    const other = checkFor(COURSE, COURSE.lessons[0]!).parts[0]!.pool.find((q) => !usedKeys({ curriculum: COURSE }, 7, day0.queue, 'check').includes(q.key))!;
    const swapped = swapStep(id, other);
    expect(parseStep(swapped)).toMatchObject({ key: other.key, partId: 'check' });
    expect(screenFor({ curriculum: COURSE }, 7, swapped)).toMatchObject({ exercise: { answer: other.korean, graded: 'check' } });
  });

  it('knows which exercises need sound', () => {
    const exercises = day0.queue.map((id) => screenFor({ curriculum: COURSE }, 7, id))
      .flatMap((s) => (s.type === 'exercise' ? [s.exercise] : []));
    const of = (kind: string, itemId: string) => exercises.find((e) => e.kind === kind && e.itemId === itemId)!;
    expect(needsAudio(of('buildLetters', 'kw-1-001'))).toBe(false);
    expect(needsAudio(of('blankType', 'kw-1-001'))).toBe(false);
    expect(needsAudio(of('match', 'kw-1-001'))).toBe(true);
    expect(needsAudio(of('blankType', 'kl-01'))).toBe(true);
    expect(needsAudio(of('spell', ''))).toBe(true);
  });

  it('grades nothing from a check for a word never met, and no easier answer before a step 4 card’s own', () => {
    const now = addDays(START, 3);
    const card: Card = { ...newStepCard('kw-1-001', START), step: 4 };
    const ex = (kind: Exercise['kind'], step: Exercise['step'], graded: Exercise['graded'] = 'step'): Exercise =>
      ({ id: 'x', itemId: 'kw-1-001', step, kind, graded, answer: '아이', accepted: [] });
    expect(shouldGrade(ex('buildLetters', 3), card, true, now)).toBe(false);
    expect(shouldGrade(ex('buildLetters', 3), card, false, now)).toBe(true);
    expect(shouldGrade(ex('spell', 4), card, true, now)).toBe(true);
    expect(shouldGrade(ex('english', 5, 'check'), card, true, now)).toBe(false);
    expect(shouldGrade(ex('spell', 4, 'check'), undefined, true, now)).toBe(false);
    expect(shouldGrade(ex('spell', 4, 'practice'), card, true, now)).toBe(false);
  });
});

describe('random learners over many days', () => {
  it.each([1, 2, 3, 4, 5, 6])('keeps every rule, seed %i', (seed) => {
    const l = fresh();
    const random = rng(seed * 97 + 1);
    const p = [0.55, 0.7, 0.8, 0.9, 0.97, 1][seed - 1]!;
    for (let day = 0; day < 90; day++) sit(l, day, p, random);
    if (p >= 0.9) expect(finished(l)).toBe(true);
    for (const r of l.results) expect(['passed', 'failed', 'sounds']).toContain(r.outcome);
    const pos = position(COURSE, l.results);
    if (!pos.outOfLessons) expect(canCheck(pos, dayKey(addDays(START, 91)))).toBe(true);
  });
});

describe('the real shape of Stage 1', () => {
  const stub = stubStage1(16);

  it.each([0.6, 0.85, 1])('keeps every rule, right %s of the time', (p) => {
    const l = fresh();
    const random = rng(Math.round(p * 1000));
    for (let day = 0; day < 150; day++) sit(l, day, p, random, stub);
    if (p >= 0.85) expect(finished(l, stub)).toBe(true);
  }, 60_000);

  it('listens to every new letter, in every lesson', () => {
    const l = fresh();
    for (let day = 0; day < 16; day++) {
      const plan = sit(l, day, 1, rng(1), stub);
      const heard = plan.queue.map(parseStep).filter((s) => s.kind === 'listen' && s.ref.startsWith('=')).map((s) => s.ref.slice(1));
      expect(heard.length).toBeLessThanOrEqual(LISTEN_SYLLABLES);
      const lesson = stub.lessons.find((x) => x.id === plan.lessonId)!;
      for (const item of stub.items.filter((i) => lesson.items.includes(i.id))) {
        if (item.kind === 'letter') expect(heard.some((h) => unitsOf(h).includes(item.unit)), `${lesson.id} ${item.unit}`).toBe(true);
      }
    }
  });
});

describe('made-up spellings', () => {
  const stub = stubStage1(16);

  it('knows which pairs a voice would run together', () => {
    for (const pair of ['아아', '이이', '어오', '으우', '오우', '야아', '이야', '나아']) expect(runsTogether(pair), pair).toBe(true);
    for (const pair of ['아이', '아오', '우아', '이아', '나오', '아나', '안아']) expect(runsTogether(pair), pair).toBe(false);
  });

  it('fills the first lesson’s check, first try and retakes, with syllables and distinct pairs', () => {
    const pool = checkFor(stub, stub.lessons[0]!).parts[0]!.pool.map((q) => q.korean);
    expect(pool.length).toBeGreaterThanOrEqual(12);
    expect(pool.filter((p) => runsTogether(p))).toEqual([]);
    const l = fresh();
    for (let day = 0; day < 8; day++) {
      const plan = planSitting(inputFor(l, addDays(START, day), seedOf(`sitting-${day}`), stub))!;
      if (plan.lessonId !== 's1-01') break;
      const banked = new Set(l.results.flatMap((r) => r.right).filter((k) => k.startsWith('syl:'))).size;
      expect(plan.queue.filter((id) => id.startsWith('check|'))).toHaveLength(Math.max(0, 10 - banked));
      sit(l, day, 0.6, rng(day + 5), stub);
    }
  });

  // Ingredients of many listed words, all taught at once.
  const ingredients = ('씨 시 바 발 팔 파 자 지 보 새 끼 랄 조 까 또 미 친 빠 가 쪼 다 호 로 니 거 느 금 애 비 꺼 져 뒤 '
    + '튀 기 되 놈 왜 코 쟁 야 동 화 냥 걸 레 창 녀 병 신').split(' ');
  const units = [...new Set(ingredients.flatMap((t) => unitsOf(t)))];

  it('knows a listed word in either order, and by sound', () => {
    const bad = ['씨발', '발씨', '자지', '지자', '보지', '시바', '씨바', '시파', '씨파', '니미', '조또', '새끼', '끼새', '쌔끼', '병신', '지랄'];
    for (const text of bad) expect(blocked(text), text).toBe(true);
    for (const text of ['아이', '나무', '바지', '모자', '아버지', '고기', '시계']) expect(blocked(text), text).toBe(false);
  });

  it('never makes a listed word into a check question, whatever the lesson’s seed', () => {
    for (let n = 1; n <= 99; n++) {
      const id = `s1-${String(n).padStart(2, '0')}`;
      const all: Curriculum = { items: [], checks: [], lessons: [lesson(id, [], { syllables: ingredients, units })] };
      expect(checkFor(all, all.lessons[0]!).parts[0]!.pool.map((q) => q.korean).filter((t) => blocked(t)), id).toEqual([]);
    }
  });

  it('shows no listed word among made-up choices', () => {
    const words = [word('kw-1-001', '바지', 'trousers'), word('kw-1-002', '모자', 'hat')];
    const course: Curriculum = { items: words, checks: [], lessons: [lesson('s1-01', words, { units })] };
    for (let seed = 1; seed <= 200; seed++) {
      const input = inputFor(fresh(), START, seed, course);
      for (const id of planSitting(input)!.queue.filter((q) => ['match', 'blankChoice'].includes(parseStep(q).kind))) {
        const ex = (screenFor(input, seed, id) as { exercise: Exercise }).exercise;
        for (const c of ex.choices!) expect(blocked(ex.masked ? completed(ex, c) : c), c).toBe(false);
      }
    }
  });
});

describe('missed questions between tries', () => {
  const syllables = [...'ㄱㅋㄲ'].flatMap((c) => [...'ㅏㅓㅗㅜㅡㅣㅑㅕㅛㅠㅐㅔ'].map((v) => compose(c, v)!));
  const units = [...new Set(syllables.flatMap((t) => unitsOf(t)))];
  const course: Curriculum = {
    items: [],
    lessons: [lesson('s1-19', [], { type: 'check', checkId: 'sets', units })],
    checks: [{ id: 'sets', parts: [{ id: 'g', mode: 'ear', set: 'g', count: 20, need: 16, pool: syllables.map((k) => ear(k, 'g')) }] }],
  };
  const tried = (day: number, keys: string[]): Result =>
    ({ id: `r${day}`, lessonId: 's1-19', day: dayKey(addDays(START, day)), outcome: 'failed', right: [], missed: keys, sets: ['g'] });
  const all = syllables.map((k) => `e-${k}`);
  const results = [tried(0, all.slice(0, 12)), tried(1, all.slice(12, 24))];
  const input: SessionInput = { curriculum: course, results, cards: new Map(), now: addDays(START, 2), seed: 1 };
  const practised = (queue: string[]) => queue.map(parseStep).filter((s) => s.phase === 'practice' && s.key).map((s) => s.key!);

  it('practices only the latest try’s misses, and at most ten', () => {
    const plan = planSitting(input)!;
    const earlier = practised(plan.queue);
    expect(earlier.length).toBeGreaterThan(0);
    expect(earlier.length).toBeLessThanOrEqual(MAX_MISS_PRACTICE);
    expect(earlier.filter((k) => !all.slice(12, 24).includes(k))).toEqual([]);
    expect(plan.queue.length).toBeLessThanOrEqual(20 + MAX_MISS_PRACTICE);
  });

  it('keeps to ten after the check, with today’s misses first', () => {
    const plan = planSitting(input)!;
    const asked = plan.queue.map(parseStep).filter((s) => s.phase === 'check').map((s) => s.key!);
    for (const missed of [asked, asked.slice(0, 3)]) {
      const queue = afterCheck({ curriculum: course }, new Map(), { ...plan, queue: plan.queue }, missed);
      const keys = practised(queue);
      expect(keys.length).toBeLessThanOrEqual(MAX_MISS_PRACTICE);
      for (const k of missed.slice(0, MAX_MISS_PRACTICE)) expect(keys).toContain(k);
      expect(afterCheck({ curriculum: course }, new Map(), { ...plan, queue }, missed)).toEqual(queue);
    }
  });
});

describe('spelled from sound, or built', () => {
  const talk = word('kw-2-001', '얘기', 'talk', { accepted: ['이야기', '예기'] });
  const course: Curriculum = {
    items: [talk], checks: [],
    lessons: [lesson('s1-01', [talk], { units: ['ㅇ', 'ㅒ', 'ㅖ', 'ㅑ', 'ㅏ', 'ㅣ', 'ㄱ'] }), lesson('s2-01', [], { type: 'words' })],
  };
  const exercise = (step: 3 | 4 | 5, kind: string): Exercise => {
    const card: Card = { ...newStepCard(talk.id, START), step, introducedAt: START };
    const input: SessionInput = { curriculum: course, results: [], cards: new Map([[talk.id, card]]), now: addDays(START, 2), seed: 1 };
    const id = planReview(input).queue.find((q) => parseStep(q).kind === kind)!;
    return (screenFor(input, 1, id) as { exercise: Exercise }).exercise;
  };

  it('takes only a spelling that sounds like the word, and every accepted one from English', () => {
    for (const ex of [exercise(3, 'buildLetters'), exercise(4, 'spell')]) {
      expect(judgeExercise(ex, '얘기'), ex.kind).toBe(true);
      expect(judgeExercise(ex, '이야기'), ex.kind).toBe(false);
      expect(ex.accepted).not.toContain('이야기');
    }
    expect(judgeExercise(exercise(5, 'english'), '이야기')).toBe(true);
    const pool = checkFor(course, course.lessons[1]!).parts[0]!;
    expect(pool.mode).toBe('spell');
    expect(pool.pool[0]!.accepted).not.toContain('이야기');
  });
});

describe('a blanked letter', () => {
  const blank = (masked: string, answer: string, accepted = [answer]): Exercise =>
    ({ id: 'x', itemId: 'x', step: 2, kind: 'blankType', graded: 'step', masked, answer, accepted });

  it('also accepts the whole block typed', () => {
    for (const [ex, block] of [
      [blank('ㅇ□', 'ㅏ'), '아'], [blank('□ㅏ', 'ㅇ'), '아'], [blank('아□', 'ㄴ'), '안'],
      [blank('ㄱ□', 'ㅔ', ['ㅔ', 'ㅐ']), '개'], // a letter that sounds the same, in its block
    ] as const) {
      expect(judgeExercise(ex, block), `${ex.masked} ${block}`).toBe(true);
      expect(completed(ex, block)).toBe(block);
      expect(judgeExercise(ex, ex.answer), 'the letter alone still counts').toBe(true);
    }
  });

  it('takes no block whose other letters differ', () => {
    for (const [ex, block] of [
      [blank('ㅇ□', 'ㅏ'), '나'], [blank('ㅇ□', 'ㅏ'), '안'], [blank('□ㅏ', 'ㅇ'), '어'], [blank('아□', 'ㄴ'), '언'],
      [blank('아□', 'ㄴ'), '아'], [blank('ㅇ□', 'ㅏ'), '아아'],
    ] as const) expect(judgeExercise(ex, block), `${ex.masked} ${block}`).toBe(false);
    // A wrong block is kept as it was typed.
    expect(completed(blank('ㅇ□', 'ㅏ'), '나')).toBe('나');
  });
});

describe('an answer missed in a check and shown the same day', () => {
  const now = addDays(START, 3);
  const results: Result[] = [{ id: 'r', lessonId: 's1-01', day: '2027-01-04', outcome: 'passed', right: [], missed: [], sets: [] }];
  const due = (id: string): Card => ({ ...newStepCard(id, START), introducedAt: START, step: 4 });
  const cards = new Map(['kl-02', 'kw-1-003', 'kw-1-002'].map((id) => [id, due(id)]));
  const input: SessionInput = { curriculum: COURSE, results, cards, now, seed: 5 };
  const key = (korean: string) => checkFor(COURSE, COURSE.lessons[0]!).parts.filter((p) => p.mode !== 'english')
    .flatMap((p) => p.pool).find((q) => q.korean === korean)!.key;
  // A letter is asked by its syllable, so the text is what matches.
  const row = {
    updatedAt: now,
    k: { lessonId: 's1-01', answers: ['아', '이'].map((k) => ({ key: key(k), ok: false, typed: '' })) },
  } as unknown as LessonProgress;
  const shown = missedToday(COURSE, [row], dayKey(now));
  const refs = (plan: SittingPlan) => new Set(plan.queue.map((id) => parseStep(id).ref));

  it('is left out of review that day, and is back the next', () => {
    expect([...shown].sort()).toEqual(['아', '이']);
    expect(refs(planReview(input))).toEqual(new Set(['kl-02', 'kw-1-003', 'kw-1-002']));
    expect(refs(planReview({ ...input, shown }))).toEqual(new Set(['kw-1-002']));
    expect(missedToday(COURSE, [row], dayKey(addDays(now, 1))).size).toBe(0);
  });

  it('is left out of a later sitting too', () => {
    const later = planSitting({ ...input, shown })!;
    for (const ref of ['kl-02', 'kw-1-003']) {
      expect(later.queue.filter((id) => /^(review|practice)\|/.test(id)).map((id) => parseStep(id).ref)).not.toContain(ref);
    }
  });

  it("can't take a card to step 5 when asked some other way", () => {
    const ex: Exercise = {
      id: 'x', itemId: 'kw-1-003', step: 4, kind: 'spell', graded: 'step', answer: '이', audio: '이', accepted: [],
    };
    expect(shouldGrade(ex, due('kw-1-003'), true, now)).toBe(true);
    expect(shouldGrade(ex, due('kw-1-003'), true, now, shown)).toBe(false);
    expect(shouldGrade(ex, due('kw-1-003'), false, now, shown)).toBe(true);
  });
});
