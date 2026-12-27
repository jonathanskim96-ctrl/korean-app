import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, dayKey } from '../src/dates';
import { FLASH_AT_MAX } from '../src/db';
import type { Exercise } from '../src/course2/driver-types';
import { gradeStep, isLearned, laterDay, newStepCard } from '../src/course2/steps';
import { createFixCard, isDue, type Card } from '../src/schedule';

type Kind = Exercise['kind'];
type Step = Exercise['step'];
const KINDS: Kind[] = ['match', 'blankChoice', 'blankType', 'buildLetters', 'buildWords', 'spell', 'english', 'ear'];
const STEPS: Step[] = [1, 2, 3, 4, 5];

const t0 = new Date(2027, 0, 10, 9, 0);
const day = (n: number, hour = 9) => new Date(2027, 0, 10 + n, hour, 0);
const pass = (c: Card, step: Step, kind: Kind, now: Date) => gradeStep(c, { ok: true, step, kind }, now);
const miss = (c: Card, step: Step, kind: Kind, now: Date) => gradeStep(c, { ok: false, step, kind }, now);
/** A card put at a step, last passed the day before t0. */
const at = (step: Step, extra: Partial<Card> = {}, id = 'kw-2-001'): Card =>
  ({ ...newStepCard(id, day(-5)), step, lastPass: '2027-01-09', ...extra });
/** Steps 1 to 3 on one day. */
const toFour = (id = 'kw-2-001', now = t0): Card => {
  let c = newStepCard(id, now);
  c = pass(c, 1, 'match', now);
  c = pass(c, 2, 'blankChoice', now);
  c = pass(c, 2, 'blankType', now);
  return pass(c, 3, 'buildLetters', now);
};

const ALLOWED: Record<Step, Kind[]> = {
  1: ['match', 'ear'], 2: ['blankChoice', 'blankType'], 3: ['buildLetters', 'buildWords'], 4: ['spell'], 5: ['english'],
};

describe('new course steps', () => {
  it('never stamps a card later than an imported file may hold', () => {
    for (const stepAt of [FLASH_AT_MAX - 1, FLASH_AT_MAX]) {
      expect(pass(at(1, { stepAt }), 1, 'match', t0).stepAt).toBe(FLASH_AT_MAX);
    }
  });

  it('starts at step 1, not yet introduced', () => {
    const c = newStepCard('kw-2-001', t0);
    expect(c).toMatchObject({ phraseId: 'kw-2-001', step: 1, stage: 'new', mode: 'tiles', introducedAt: null, stepAt: t0.getTime() });
    expect(isLearned(c)).toBe(false);
  });

  it('every step, exercise step, and kind: only the matching pass moves up', () => {
    for (const step of STEPS) for (const exercise of STEPS) for (const kind of KINDS) {
      const next = pass(at(step, { half: true }), exercise, kind, t0);
      const counts = step === exercise && ALLOWED[step].includes(kind);
      const up = counts && step < 5 && kind !== 'blankChoice';
      expect([step, exercise, kind, next.step]).toEqual([step, exercise, kind, up ? step + 1 : step]);
    }
  });

  it('every miss moves down one, never below 1, and clears the half', () => {
    for (const step of STEPS) for (const exercise of STEPS) for (const kind of KINDS) {
      const next = miss(at(step, { half: true }), exercise, kind, t0);
      expect(next.step).toBe(Math.max(1, step - 1));
      expect(next.half).toBeUndefined();
    }
  });

  it('step 2 needs the choice half and then the typed half', () => {
    const c = at(2);
    const typedFirst = pass(c, 2, 'blankType', t0);
    expect(typedFirst).toMatchObject({ step: 2, lastPass: '2027-01-09' });
    expect(typedFirst.half).toBeUndefined();
    // It was a correct answer, so the schedule is rated as one.
    expect(typedFirst.fsrs.lapses).toBe(0);
    expect(typedFirst.fsrs.stability).toBe(pass(c, 2, 'blankChoice', t0).fsrs.stability);
    const choice = pass(typedFirst, 2, 'blankChoice', t0);
    expect(choice).toMatchObject({ step: 2, half: true });
    expect(pass(choice, 2, 'blankChoice', t0)).toMatchObject({ step: 2, half: true });
    const typed = pass(choice, 2, 'blankType', day(3));
    expect(typed.step).toBe(3);
    expect('half' in typed).toBe(false);
  });

  it('steps 1 to 3 can happen on one day, but step 4 waits for a later one', () => {
    const four = toFour();
    expect(four).toMatchObject({ step: 4, lastPass: '2027-01-10', stage: 'understand', mode: 'keyboard' });
    expect(four.introducedAt).toEqual(t0);
    const same = pass(four, 4, 'spell', day(0, 23));
    expect(same.step).toBe(4);
    expect(same.everLearned).toBeUndefined();
    const five = pass(same, 4, 'spell', day(1, 0));
    expect(five).toMatchObject({ step: 5, stage: 'recall', mode: 'keyboard', everLearned: true, lastPass: '2027-01-11' });
    expect(isLearned(five)).toBe(true);
    // Step 5 is also not passed again that day.
    expect(pass(five, 5, 'english', day(1, 20)).lastPass).toBe('2027-01-11');
    expect(pass(five, 5, 'english', day(2)).lastPass).toBe('2027-01-12');
  });

  it('a miss at step 5 returns to 4, no longer learned, and it stays everLearned', () => {
    const five = pass(at(4), 4, 'spell', t0);
    const missed = miss(five, 5, 'english', day(20));
    expect(missed).toMatchObject({ step: 4, stage: 'understand', everLearned: true, mode: 'keyboard' });
    expect(isLearned(missed)).toBe(false);
    expect(dayKey(missed.fsrs.due)).toBe(dayKey(day(21)));
    // Not regained the same day, though the last pass was weeks ago: the answer has been seen.
    expect(missed.lastPass).toBe('2027-01-10');
    expect(laterDay(missed, day(20, 23))).toBe(false);
    expect(pass(missed, 4, 'spell', day(20, 23)).step).toBe(4);
    expect(pass(missed, 4, 'spell', day(21)).step).toBe(5);
  });

  it('a match or other answer earlier in the day also stops a step 4 pass that day', () => {
    const seen = pass(at(4), 1, 'match', t0);
    expect(seen.step).toBe(4);
    expect(pass(seen, 4, 'spell', t0).step).toBe(4);
  });

  it('choice and tile answers never make anything learned, however many days pass', () => {
    for (const id of ['kw-2-001', 'ks-3-001', 'kl-01']) {
      let c = newStepCard(id, t0);
      for (let n = 0; n < 40; n++) {
        for (const kind of ['match', 'ear', 'blankChoice', 'buildLetters', 'buildWords'] as const) {
          for (const step of STEPS) c = pass(c, step, kind, day(n));
        }
        expect(c.step).toBeLessThan(5);
        expect(c.everLearned).toBeUndefined();
      }
    }
  });

  it('a clock set back counts nothing for steps 4 and 5, does not throw, and takes one miss only', () => {
    const four = toFour('kw-2-001', day(10));
    const back = pass(four, 4, 'spell', day(2));
    expect(back).toMatchObject({ step: 4, lastPass: '2027-01-20' });
    expect(back.fsrs.reps).toBe(four.fsrs.reps);
    expect(dayKey(back.fsrs.due)).toBe(dayKey(day(11)));
    const missed = miss(four, 4, 'spell', day(2));
    expect(missed.step).toBe(3);
    expect(missed.fsrs.last_review).toEqual(day(10));
    expect(miss(missed, 3, 'buildLetters', day(3)).fsrs.reps).toBe(missed.fsrs.reps);
    // A counting step 1 to 3 pass does not pull lastPass back.
    expect(pass(missed, 3, 'buildLetters', day(2)).lastPass).toBe('2027-01-20');
    expect(pass(back, 4, 'spell', day(11)).step).toBe(5);
  });

  /** A step 5 card after several spaced passes, and the moment of its next one. */
  const mature = (): { card: Card; now: Date } => {
    let card = pass(toFour(), 4, 'spell', day(1));
    for (let i = 0; i < 5; i++) card = pass(card, 5, 'english', card.fsrs.due);
    return { card, now: card.fsrs.due };
  };
  const days = (from: Date, to: Date) => Math.round((addDays(to, 0).getTime() - addDays(from, 0).getTime()) / 86_400_000);

  it('a miss after the day\'s good rating is a real lapse, and the card comes back far sooner', () => {
    const { card, now } = mature();
    const passed = pass(card, 5, 'english', now);
    const missed = miss(passed, 5, 'english', now);
    expect(missed).toMatchObject({ step: 4 });
    expect(missed.fsrs.lapses).toBe(passed.fsrs.lapses + 1);
    expect(days(now, missed.fsrs.due)).toBe(1);
    const tomorrow = addDays(now, 1);
    const back = pass(missed, 4, 'spell', tomorrow);
    expect(back.step).toBe(5);
    const without = pass(passed, 5, 'english', passed.fsrs.due);
    expect(days(tomorrow, back.fsrs.due)).toBeLessThan(days(passed.fsrs.due, without.fsrs.due) / 20);
    expect(days(tomorrow, back.fsrs.due)).toBeLessThan(days(now, passed.fsrs.due) / 20);
  });

  it('repeated misses in one day add one lapse, however they are mixed with passes', () => {
    const { card, now } = mature();
    for (const firstAnswer of [pass, miss]) {
      let c = firstAnswer(card, 5, 'english', now);
      c = miss(c, 4, 'spell', now);
      const { reps, lapses, stability } = c.fsrs;
      expect(lapses).toBe(card.fsrs.lapses + 1);
      c = pass(c, 3, 'buildLetters', now);
      c = miss(miss(miss(c, 4, 'spell', now), 3, 'buildLetters', now), 2, 'blankType', now);
      expect(c.fsrs).toMatchObject({ reps, lapses, stability });
      expect(days(now, c.fsrs.due)).toBe(1);
      // The next day it can be missed again.
      expect(miss(c, 1, 'match', addDays(now, 1)).fsrs.lapses).toBe(lapses + 1);
    }
  });

  it('an easier or wrong-kind correct answer does not rate a step 5 card', () => {
    const { card, now } = mature();
    for (const [step, kind] of [[1, 'match'], [4, 'spell'], [5, 'spell'], [3, 'english']] as const) {
      const seen = pass(card, step, kind, now);
      expect(seen.fsrs).toEqual(card.fsrs);
      expect(seen.step).toBe(5);
    }
    // The real exercise still counts afterwards.
    expect(pass(pass(card, 1, 'match', now), 5, 'english', now).fsrs.reps).toBe(card.fsrs.reps + 1);
  });

  it('rates one good a day at most, by the first answer, and one later miss', () => {
    const first = pass(newStepCard('kw-2-001', t0), 1, 'match', t0);
    expect(first.fsrs.reps).toBe(1);
    const more = pass(pass(first, 2, 'blankChoice', day(0, 12)), 2, 'blankType', day(0, 13));
    expect(more.fsrs.reps).toBe(1);
    expect(more.fsrs.last_review).toEqual(t0);
    const missed = miss(more, 3, 'buildLetters', day(0, 14));
    expect(missed.fsrs).toMatchObject({ reps: 2, lapses: 1 });
    expect(pass(missed, 2, 'blankChoice', day(0, 15)).fsrs.reps).toBe(2);
    expect(pass(more, 3, 'buildLetters', day(1)).fsrs.reps).toBe(2);
  });

  it('below step 5 is due the next day, and step 5 uses normal spacing', () => {
    let c = toFour();
    expect(dayKey(c.fsrs.due)).toBe(dayKey(day(1)));
    expect(isDue(c, day(0, 23))).toBe(false);
    expect(isDue(c, day(1, 0))).toBe(true);
    let now = day(1);
    c = pass(c, 4, 'spell', now);
    for (let i = 0; i < 3; i++) {
      now = c.fsrs.due;
      c = pass(c, 5, 'english', now);
    }
    expect(c.fsrs.due.getTime()).toBeGreaterThan(addDays(now, 3).getTime());
  });

  it('letters go to step 4, then are reviewed by spelling', () => {
    const five = pass(toFour('kl-01'), 4, 'spell', day(1));
    expect(five).toMatchObject({ step: 5, everLearned: true });
    for (const step of [4, 5] as const) {
      expect(pass(five, step, 'spell', day(9))).toMatchObject({ step: 5, lastPass: '2027-01-19' });
    }
    expect(pass(five, 5, 'english', day(9)).lastPass).toBe('2027-01-11');
    expect(miss(five, 4, 'spell', day(9)).step).toBe(4);
    // A word is not.
    expect(pass(pass(toFour(), 4, 'spell', day(1)), 4, 'spell', day(9)).lastPass).toBe('2027-01-11');
  });

  it('stepAt always goes up, even with a clock set back', () => {
    const c = newStepCard('kw-2-001', t0);
    const a = pass(c, 1, 'match', t0);
    expect(a.stepAt).toBe(t0.getTime() + 1);
    expect(miss(a, 2, 'blankType', day(-3)).stepAt).toBe(t0.getTime() + 2);
    expect(pass(a, 2, 'blankChoice', day(3)).stepAt).toBe(day(3).getTime());
  });

  it('never changes the card passed in', () => {
    for (const step of STEPS) for (const kind of KINDS) for (const ok of [true, false]) {
      const c = at(step, { half: true, introducedAt: t0 });
      const before = structuredClone(c);
      gradeStep(c, { ok, step, kind }, day(4));
      expect(c).toEqual(before);
    }
  });

  it('copes with a card that has none of the new fields, and keeps "used"', () => {
    const fix = createFixCard('fix-1', day(-3));
    const next = pass(fix, 1, 'match', t0);
    expect(next).toMatchObject({ step: 2, stage: 'understand', lastPass: '2027-01-10', stepAt: t0.getTime() });
    expect(next.introducedAt).toEqual(day(-3));
    expect(miss(fix, 1, 'match', t0).step).toBe(1);
    expect(isLearned(fix)).toBe(false);
    // No lastPass at step 4: the pass counts.
    expect(pass({ ...fix, step: 4 }, 4, 'spell', t0).step).toBe(5);
    const used: Card = { ...at(4), stage: 'used' };
    expect(pass(used, 4, 'spell', t0).stage).toBe('used');
    expect(miss(used, 4, 'spell', t0).stage).toBe('used');
  });
});

describe('later day across clock changes and time zones', () => {
  // Named, because deleting TZ afterwards would not bring the old zone back.
  const zone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  beforeAll(() => { process.env.TZ = 'America/New_York'; });
  afterAll(() => { process.env.TZ = zone; });

  it('goes by the local calendar day, not by 24 hours, around daylight saving', () => {
    for (const [y, m, d] of [[2027, 2, 13], [2027, 2, 14], [2027, 10, 6], [2027, 10, 7]] as const) {
      const late = new Date(y, m, d, 23, 30);
      const four = toFour('kw-2-001', late);
      expect(pass(four, 4, 'spell', new Date(y, m, d, 23, 59)).step).toBe(4);
      expect(pass(four, 4, 'spell', new Date(y, m, d + 1, 0, 5)).step).toBe(5);
      expect(dayKey(four.fsrs.due)).toBe(dayKey(new Date(y, m, d + 1, 12)));
    }
  });

  it('flying west, back to the same date, does not count as later', () => {
    const four = toFour('kw-2-001', new Date(2027, 4, 2, 1, 0)); // May 2 in New York
    process.env.TZ = 'America/Los_Angeles';
    const west = new Date(four.fsrs.last_review!.getTime() + 3600_000); // May 1 there
    expect(pass(four, 4, 'spell', west).step).toBe(4);
    process.env.TZ = 'America/New_York';
  });
});
