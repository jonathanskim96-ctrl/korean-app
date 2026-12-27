// Simulated learners on the real Stage 1 lessons, with the long-review cut applied as the driver applies it.
// The seconds per screen are assumptions, not measurements.
import { judge, type WordMiss } from '../src/course2/checks';
import { CURRICULUM } from '../src/course2/content';
import type { Exercise, Screenful } from '../src/course2/driver-types';
import {
  afterCheck, completed, cutReview, judgeExercise, parseStep, planSitting, retryStep, REVIEW_SECONDS, savedCheck,
  screenFor, seedOf, shouldGrade, taughtAt, type SessionInput, type StepInfo,
} from '../src/course2/session';
import { gradeStep, newStepCard } from '../src/course2/steps';
import type { Curriculum, Result } from '../src/course2/types';
import { addDays, dayKey } from '../src/dates';
import { compose, decompose } from '../src/hangul/jamo';
import { SOUND_SETS } from '../src/hangul/sounds';
import type { Card } from '../src/schedule';

const stage1Lessons = CURRICULUM.lessons.filter((l) => l.stage === 1);
const stage1Items = new Set(stage1Lessons.flatMap((l) => l.items));
export const STAGE1: Curriculum = {
  ...CURRICULUM, lessons: stage1Lessons, items: CURRICULUM.items.filter((i) => stage1Items.has(i.id)),
};

export type Learner = 'confuser' | 'idk' | 'very-slow';

const SLOW = { page: 30, letter: 25, word: 12, choice: 10, blankType: 12, build1: 10, build: 16, listen: 12, spell1: 10, spell: 16, ear: 8, wrong: 5 };
const VERY_SLOW = { page: 45, letter: 35, word: 15, choice: 14, blankType: 16, build1: 14, build: 22, listen: 15, spell1: 15, spell: 24, ear: 11, wrong: 8 };

function seconds(screen: Screenful, info: StepInfo, t: typeof SLOW): number {
  if (screen.type === 'page') return info.ref.startsWith('#') ? t.page : info.ref.startsWith('kl-') ? t.letter : t.word;
  if (screen.type !== 'exercise') return t.listen;
  const e = screen.exercise;
  const one = [...e.answer].length === 1;
  if (e.kind === 'buildLetters') return one ? t.build1 : t.build;
  if (e.kind === 'spell') return one ? t.spell1 : t.spell;
  if (e.kind === 'ear') return t.ear;
  return e.kind === 'blankType' ? t.blankType : t.choice;
}

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function answer(ex: Exercise, learner: Learner, taught: ReadonlySet<string>, r: () => number): string | null {
  if (learner === 'idk') return r() < 0.3 ? null : ex.answer;
  if (learner === 'very-slow') return r() < 0.85 ? ex.answer : ex.choices?.find((c) => c !== ex.answer) ?? '';
  // Hears similar sounds as each other: always by sound alone, and half the time with the meaning shown.
  if (ex.english && r() >= 0.5) return ex.answer;
  const swap = (letter: string) => {
    const similar = Object.values(SOUND_SETS).find((s) => s.includes(letter))?.filter((l) => taught.has(l)) ?? [];
    return similar.length ? similar[Math.floor(r() * similar.length)]! : letter;
  };
  const heard = [...ex.answer].map((ch) => {
    const s = decompose(ch);
    return s ? compose(swap(s.initial), swap(s.vowel), s.final) ?? ch : swap(ch);
  }).join('');
  return ex.choices && !ex.choices.includes(heard) ? ex.answer : heard;
}

export interface Run { finished: number | null; minutes: number[]; cut: number; longestCut: number; reachedLesson: string; lessonCut: number; lessonDays: number; lesson: number[]; check: number[] }

/** One sitting a day until Stage 1 is finished. `finished` is the number of sittings it took. */
export function study(learner: Learner, seed: number, days = 200): Run {
  const cards = new Map<string, Card>();
  const results: Result[] = [];
  const misses: WordMiss[] = [];
  const r = random(seed);
  const t = learner === 'very-slow' ? VERY_SLOW : SLOW;
  const run: Run = { finished: null, minutes: [], cut: 0, longestCut: 0, reachedLesson: '', lessonCut: 0, lessonDays: 0, lesson: [], check: [] };
  let cutInARow = 0;
  for (let day = 0; day < days; day++) {
    const now = addDays(new Date(2027, 0, 4, 9), day);
    const sitting = seedOf(`${seed}-${day}`);
    const input: SessionInput = { curriculum: STAGE1, results, cards, now, seed: sitting };
    const plan = planSitting(input);
    if (!plan) {
      run.finished = day;
      return run;
    }
    run.reachedLesson = plan.lessonId;
    const before = [...results];
    let queue = [...plan.queue];
    const done: string[] = [];
    const answers: { key: string; typed: string; ok: boolean }[] = [];
    const built: string[] = [];
    let total = 0;
    let review = 0;
    let cut = false;
    for (let i = 0; i < queue.length; i++) {
      let id = queue[i]!;
      if (!cut && id.startsWith('review|') && review > REVIEW_SECONDS) {
        cut = true;
        queue = cutReview(queue, done);
        if (i >= queue.length) break;
        id = queue[i]!;
      }
      const info = parseStep(id);
      const screen = screenFor(input, sitting, id);
      let time = seconds(screen, info, t);
      if (screen.type === 'exercise') {
        const ex = screen.exercise;
        const value = answer(ex, learner, taughtAt(STAGE1, info.through), r);
        const ok = judgeExercise(ex, value);
        if (!ok) time += t.wrong;
        const card = cards.get(ex.itemId);
        if (info.attempt === 0 && shouldGrade(ex, card, ok, now)) {
          cards.set(ex.itemId, gradeStep(card ?? newStepCard(ex.itemId, now), { ok, step: ex.step, kind: ex.kind }, now));
          if (!ok && ex.step >= 2) misses.push({ id: ex.itemId, typed: completed(ex, value), at: now.getTime() + i });
        }
        if (info.phase === 'check') {
          answers.push({ key: info.key!, typed: value ?? '', ok });
          if (!queue.slice(i + 1).some((q) => q.startsWith('check|'))) {
            const missed = answers.filter((a) => !a.ok).map((a) => a.key);
            queue = afterCheck(input, cards, { ...plan, queue }, missed);
          }
        }
        if (ex.kind === 'buildLetters' && plan.check?.builds?.includes(ex.itemId)) {
          if (ok) built.push(ex.itemId);
          else if (info.attempt < 4) queue.push(retryStep(id));
        }
      }
      total += time;
      if (info.phase === 'review') review += time;
      done.push(id);
    }
    run.minutes.push(total / 60);
    if (plan.type === 'lesson') {
      run.lessonDays += 1;
      run.lesson.push(total / 60);
      if (cut && !queue.some((q) => q.startsWith('check|'))) run.lessonCut += 1;
    } else run.check.push(total / 60);
    cutInARow = cut ? cutInARow + 1 : 0;
    run.cut += cut ? 1 : 0;
    run.longestCut = Math.max(run.longestCut, cutInARow);
    const saved = savedCheck({ ...input, results: before }, { lessonId: plan.lessonId, type: plan.type, queue });
    if (saved.check) {
      results.push(judge(STAGE1, saved.check, {
        id: `r${day}`, lessonId: plan.lessonId, day: dayKey(now), results, answers, built, unplayable: saved.unplayable,
        anyAudio: true, words: { items: STAGE1.items, cards, misses },
      }));
    }
  }
  return run;
}

