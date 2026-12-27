import { describe, expect, it } from 'vitest';
import { blocked } from '../src/course2/blocked';
import type { Exercise } from '../src/course2/driver-types';
import {
  completed, cutReview, holdsCheck, LESSON_REVIEW, parseStep, planSitting, savedCheck, screenFor, seedOf, taughtTexts,
  type SessionInput,
} from '../src/course2/session';
import { newStepCard } from '../src/course2/steps';
import { addDays } from '../src/dates';
import type { Card } from '../src/schedule';
import { STAGE1, study, type Learner } from './course2-session-learners';

const START = new Date(2027, 0, 4, 9);
const empty = (seed: number): SessionInput => ({ curriculum: STAGE1, results: [], cards: new Map(), now: START, seed });

describe('the real Stage 1 lessons', () => {
  it.each<Learner>(['confuser', 'idk', 'very-slow'])('are finished by the %s learner, with long reviews cut', (learner) => {
    const run = study(learner, 1);
    expect(run.finished, `reached ${run.reachedLesson}`).not.toBeNull();
  }, 60_000);

  it('offer no barred spelling as a wrong choice, for any item', () => {
    const known = taughtTexts(STAGE1);
    const intro = new Map(STAGE1.lessons.flatMap((l, i) => l.items.map((id) => [id, i] as const)));
    const last = STAGE1.lessons.length - 1;
    for (let seed = 1; seed <= 6; seed++) {
      for (const item of STAGE1.items) {
        const from = intro.get(item.id)!;
        for (const at of new Set([from, Math.min(last, from + 1 + (seed % 5)), last])) {
          for (const [kind, step] of [['match', 1], ['blankChoice', 2]] as const) {
            const id = ['review', kind, step, 's', STAGE1.lessons[at]!.id, item.id, 0].join('|');
            const ex = (screenFor({ curriculum: STAGE1 }, seed, id) as { exercise: Exercise }).exercise;
            expect(ex.choices!.length, `${kind} ${item.korean}`).toBeGreaterThanOrEqual(2);
            for (const c of ex.choices!) {
              const made = ex.masked ? completed(ex, c) : c;
              if (c !== ex.answer) expect(blocked(made, known), `${kind} ${item.korean} ${made}`).toBe(false);
            }
          }
        }
      }
    }
  }, 60_000);

  it('always allow what the course teaches, though 돼지 sounds like a barred word', () => {
    expect(blocked('돼지')).toBe(false);
    expect(blocked('뒈지')).toBe(true);
    const known = taughtTexts(STAGE1);
    const taught = [
      ...STAGE1.items.flatMap((i) => (i.kind === 'letter' ? i.syllables : [i.korean, ...i.accepted])),
      ...STAGE1.lessons.flatMap((l) => l.syllables),
      ...STAGE1.checks.flatMap((c) => c.parts.flatMap((p) => p.pool.map((q) => q.korean))),
    ];
    expect(taught).toContain('돼지');
    expect(taught.filter((t) => blocked(t, known))).toEqual([]);
    for (const text of ['존나', '졸라', '고자', '찌찌', '버지', '개새', '부랄']) expect(blocked(text, known), text).toBe(true);
    expect(blocked('아버지')).toBe(false);
  });

  it('plan at most twenty review screens on a lesson day, oldest first, with both halves of a step 2 card', () => {
    const items = STAGE1.lessons.slice(0, 6).flatMap((l) => l.items);
    const cards = new Map<string, Card>(items.map((id, i) => [id, {
      ...newStepCard(id, addDays(START, -30)), step: 2, introducedAt: addDays(START, -30),
      fsrs: { ...newStepCard(id, START).fsrs, due: addDays(START, i - items.length) },
    }]));
    const results = STAGE1.lessons.slice(0, 6).map((l, i) =>
      ({ id: `p${i}`, lessonId: l.id, day: '2026-12-01', outcome: 'passed' as const, right: [], missed: [], sets: [] }));
    const input = { ...empty(3), cards, results };
    const review = planSitting(input)!.queue.map(parseStep).filter((s) => s.phase === 'review');
    expect(review.length).toBeGreaterThan(0);
    expect(review.length).toBeLessThanOrEqual(LESSON_REVIEW);
    for (const s of review.filter((x) => x.kind === 'blankChoice')) {
      expect(review.some((x) => x.kind === 'blankType' && x.ref === s.ref), s.ref).toBe(true);
    }
    expect(review[0]!.ref).toBe(items[0]);
  });

  it('judges a lesson whose check questions can’t play, with or without a reload', () => {
    const input: SessionInput = { ...empty(seedOf('a')), playable: () => false };
    const plan = planSitting(input)!;
    expect(holdsCheck(plan.queue)).toBe(false);
    expect(plan.unplayable.length).toBeGreaterThan(0);
    const expected = { check: plan.check, unplayable: plan.unplayable };
    expect(savedCheck(input, plan)).toEqual(expected);
    // After a reload only the saved rows are left, and cards have changed since the plan.
    const saved = JSON.parse(JSON.stringify({ lessonId: plan.lessonId, type: plan.type, queue: plan.queue })) as typeof plan;
    const cards = new Map<string, Card>(STAGE1.lessons[0]!.items.map((id) => [id, { ...newStepCard(id, START), introducedAt: START }]));
    expect(savedCheck({ ...input, cards }, saved)).toEqual(expected);
  });

  it('works out a saved sitting’s check again, and tells a cut one from a retake', () => {
    const plan = planSitting(empty(seedOf('a')))!;
    const saved = savedCheck(empty(seedOf('a')), plan);
    expect(saved.check).toEqual(plan.check);
    expect(saved.unplayable).toEqual(plan.unplayable);
    // A first lesson sitting whose review was cut has no check left.
    const item = STAGE1.lessons[0]!.items[0]!;
    const due = new Map<string, Card>([['kw-1-001', {
      ...newStepCard('kw-1-001', addDays(START, -3)), step: 1, introducedAt: addDays(START, -3),
      fsrs: { ...newStepCard(item, START).fsrs, due: addDays(START, -2) },
    }]]);
    const withReview = planSitting({ ...empty(1), cards: due })!;
    const cut = cutReview(withReview.queue, []);
    expect(holdsCheck(cut)).toBe(false);
    expect(savedCheck({ ...empty(1), cards: due }, { ...withReview, queue: cut })).toEqual({ cut: true, unplayable: [] });
    // A retake with every answer already right has nothing to ask, and is still judged.
    const check = plan.check!;
    const results = [{
      id: 'r', lessonId: 's1-01', day: '2027-01-01', outcome: 'failed' as const,
      right: check.parts[0]!.pool.map((q) => q.key), missed: [], sets: [],
    }];
    const retake = planSitting({ ...empty(2), results })!;
    expect(holdsCheck(retake.queue)).toBe(false);
    expect(savedCheck({ ...empty(2), results }, retake).check).toEqual(retake.check);
    // Planned on the day of the failed try, its check waits.
    const same = { ...empty(2), results: [{ ...results[0]!, day: '2027-01-04', right: [] }] };
    expect(savedCheck(same, planSitting(same)!)).toEqual({ checkHeld: true, unplayable: [] });
  });
});
