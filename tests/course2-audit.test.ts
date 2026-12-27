// The Stage 1 audit, without a browser (see course2-audit.spec.ts for that). Made-up learners only.
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { startProgress } from '../src/course';
import s1a from '../src/course2/content/s1a';
import s1b from '../src/course2/content/s1b';
import { validate } from '../src/course2/validate';
import { dayKey } from '../src/dates';
import { openAppDb, STORES, type AppDb, type Store } from '../src/db';
import { MONTH_CAP_CENTS, REWARD_CENTS } from '../src/fund';
import { RULES, stable, uidOf, type Row } from '../src/merge';
import { createCard } from '../src/schedule';
import { createSync } from '../src/sync/engine';
import {
  accurate, confuser, device, guesser, morning, passedBefore, random, resultsOf, sit, STAGE1, study, verySlow,
  type Course, type Device,
} from './course2-sim';
import { fakeServer } from './fake-adapter';

// These run whole courses. The limit is far above what they need, as the publishing runner has few cores.
const SLOW = 240_000;

const finishDays: string[] = [];
const note = (learner: string, course: Course, extra = '') => finishDays.push(
  `${learner.padEnd(34)} ${course.finished === null ? `not finished, at ${course.reached}` : `${course.finished} days`}${extra}`);
const median = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

// ---- old records ----

/** Progress from the old course, one row or more in every store it uses. All made up. */
async function oldRecords(db: AppDb): Promise<void> {
  const then = new Date(2026, 11, 20, 9);
  await db.putCard({ ...createCard('p001', then), introducedAt: then });
  await db.putCard({ ...createCard('p002', then), introducedAt: then });
  await db.addReview({ phraseId: 'p001', at: then, correct: true, mode: 'tiles', answer: 'x' });
  const old = await db.putProgress({ ...startProgress(1, 1, then), step: 'take' });
  await db.completeLesson(old, then); // adds a reward and a lesson day
  await db.addSpend(100, 'coffee', then);
  await db.putItem({ id: 'p002', hidden: true, hiddenAt: 1 });
  await db.putSetting('skipDays', 2);
  await db.putSetting('moment', 'Made up');
  await db.saveCheck({ id: 'check', seed: 1, order: [], ratings: {}, spot: [], spotResults: {}, finished: true }, [createCard('p003', then)]);
}

/** A row as text, without the number a database gave it. */
const text = (store: Store, row: object) => stable(store in uidOf
  ? { ...row, id: undefined, uid: uidOf[store as keyof typeof uidOf](row as never) }
  : row);
const rowsOf = async (db: AppDb) => {
  const { stores } = await db.exportAll();
  return Object.fromEntries(STORES.map((s) => [s, (stores[s] as object[]).map((row) => text(s, row))])) as Record<Store, string[]>;
};

/** Every row there was is still there, exactly as it was. */
async function unchanged(db: AppDb, before: Record<Store, string[]>): Promise<void> {
  const after = await rowsOf(db);
  for (const store of STORES) {
    const have = new Set(after[store]);
    expect(before[store].filter((row) => !have.has(row)), `old ${store} changed or gone`).toEqual([]);
  }
}

async function paysWithinCap(db: AppDb): Promise<number> {
  const earned = (await db.getRewards()).filter((r) => r.kind === 'earned');
  const months = new Map<string, number>();
  for (const r of earned) {
    expect(r.cents).toBeGreaterThan(0);
    expect(r.cents).toBeLessThanOrEqual(REWARD_CENTS);
    months.set(r.day.slice(0, 7), (months.get(r.day.slice(0, 7)) ?? 0) + r.cents);
  }
  for (const [month, cents] of months) expect(cents, month).toBeLessThanOrEqual(MONTH_CAP_CENTS);
  expect(new Set(earned.map((r) => r.day)).size, 'one lesson paid a day').toBe(earned.length);
  return earned.reduce((sum, r) => sum + r.cents, 0);
}

/** Step 4 and 5 passes came on a later day than the first time the item was answered. */
async function noSameDayPass(db: AppDb): Promise<void> {
  const reviews = await db.getReviews();
  const first = new Map<string, string>();
  const passes: string[] = [];
  for (const r of reviews) {
    if (!first.has(r.phraseId)) first.set(r.phraseId, dayKey(r.at));
    if (r.correct && r.step! >= 4) passes.push(`${r.phraseId}|${dayKey(r.at)}`);
  }
  expect(passes.length).toBeGreaterThan(0);
  expect(passes.filter((p) => p.split('|')[1]! <= first.get(p.split('|')[0]!)!)).toEqual([]);
}

/** Cards reach step 4 or 5 only on a later day than they were introduced. */
async function noSameDayLearning(db: AppDb): Promise<void> {
  const learned = (await db.getCards()).filter((c) => c.everLearned);
  expect(learned.length).toBeGreaterThan(0);
  expect(learned.filter((c) => c.lastPass && c.introducedAt && c.lastPass <= dayKey(c.introducedAt))).toEqual([]);
}

describe('Stage 1 content', () => {
  it('passes every content rule', () => {
    expect(validate([s1a, s1b], 1)).toEqual([]);
    expect(STAGE1.lessons.map((l) => l.id)).toEqual(Array.from({ length: 21 }, (_, i) => `s1-${String(i + 1).padStart(2, '0')}`));
  });
});

describe('an accurate learner', () => {
  it('finishes, with no same-day step 4 or 5 pass, pay within the cap, and old records as they were', async () => {
    const d = await device();
    await oldRecords(d.db);
    const before = await rowsOf(d.db);
    const course = await study(d, accurate, 1, 40);
    note('accurate', course);
    expect(course.finished).toBe(STAGE1.lessons.length);
    expect(course.days.map((x) => x.lessonId)).toEqual(STAGE1.lessons.map((l) => l.id));
    expect(course.days.map((x) => x.outcome)).toEqual(STAGE1.lessons.map(() => 'passed'));
    expect(course.days.every((x) => x.cents === REWARD_CENTS)).toBe(true);
    await noSameDayPass(d.db);
    await noSameDayLearning(d.db);
    await paysWithinCap(d.db);
    await unchanged(d.db, before);

    console.log([
      'Screens per lesson, accurate learner (minutes assume a fixed time per kind of screen; the target is 20)',
      'lesson   screens  answers  minutes',
      ...course.days.map((x) => `${x.lessonId}${String(x.screens).padStart(10)}${String(x.answers).padStart(9)}${x.minutes.toFixed(1).padStart(9)}`),
    ].join('\n'));
  }, SLOW);
});

describe('a learner who hears similar sounds as each other', () => {
  for (const [label, known, seed] of [['weak at sounds, meaning half known', 0.5, 2], ['weak at sounds, meaning unknown', 0, 3]] as const) {
    it(`is never blocked for good (${label})`, async () => {
      const d = await device();
      const course = await study(d, confuser(known), seed, 120);
      const results = await resultsOf(d.db);
      const sounds = results.filter((r) => r.outcome === 'sounds').length;
      note(label, course, `, ${sounds} lessons passed over as similar sounds`);
      expect(course.finished, `stuck at ${course.reached}`).not.toBeNull();
      const cleared = new Set(results.filter((r) => r.outcome === 'passed' || r.outcome === 'sounds').map((r) => r.lessonId));
      expect(cleared.size).toBe(STAGE1.lessons.length);
      await paysWithinCap(d.db);
    }, SLOW);
  }
});

describe('a very slow learner', () => {
  it('finishes, though long reviews push lessons to later days', async () => {
    const d = await device();
    const course = await study(d, verySlow, 4, 120);
    note('very slow, 85% right', course,
      `, median ${median(course.days.map((x) => x.minutes)).toFixed(0)} minutes a day, longest ${Math.max(...course.days.map((x) => x.minutes)).toFixed(0)}`);
    expect(course.finished, `stuck at ${course.reached}`).not.toBeNull();
    await noSameDayPass(d.db);
    await paysWithinCap(d.db);
  }, SLOW);
});

describe('a blind guesser', () => {
  // The lessons whose check is spelled from sound: their own, and the stage's spelling check.
  const spelled = STAGE1.lessons.filter((l) => !l.checkId || l.checkId === 's1-spelling').map((l) => l.id);

  it('passes no spelling check at one go, in any lesson, across many seeds', async () => {
    expect(spelled).toHaveLength(18);
    const passed: string[] = [];
    for (const lessonId of spelled) {
      for (let seed = 1; seed <= 6; seed++) {
        const d = await device();
        await passedBefore(d.db, lessonId);
        d.clock.at = morning(seed);
        const sat = await sit(d, await d.driver().begin(), guesser, random(seed * 7919));
        if (sat.outcome !== 'failed') passed.push(`${lessonId} seed ${seed}: ${sat.outcome}`);
      }
    }
    expect(passed).toEqual([]);
  }, SLOW);

  // Retakes keep the answers already right. checks.ts records it as accepted that over many retakes a guesser
  // can pass the earliest lesson checks, so lesson 1 and lesson 2 aren't asserted here.
  it('does not pass a later lesson or the stage check by retaking it for ten days', async () => {
    const passed: string[] = [];
    for (const lessonId of ['s1-03', 's1-07', 's1-13', 's1-18']) {
      const d = await device();
      await passedBefore(d.db, lessonId);
      const r = random(11);
      for (let day = 0; day < 10; day++) {
        d.clock.at = morning(day);
        const sat = await sit(d, await d.driver().begin(), guesser, r);
        if (sat.outcome !== 'failed') passed.push(`${lessonId} day ${day}: ${sat.outcome}`);
      }
      expect((await d.driver().home()).lessonId).toBe(lessonId);
    }
    expect(passed).toEqual([]);
  }, SLOW);

  it('from the start, for the table', async () => {
    const d = await device();
    const course = await study(d, guesser, 5, 40);
    const first = course.days.findIndex((x) => x.lessonId !== 's1-01');
    note('blind guesser (40 days)', course, `, lesson 1 passed by guessing after ${first} tries`);
    expect(course.finished).toBeNull();
    // Only the two earliest, by banked answers (see above).
    const passed = (await resultsOf(d.db)).filter((x) => x.outcome === 'passed').map((x) => x.lessonId);
    expect(passed.filter((id) => id !== 's1-01' && id !== 's1-02')).toEqual([]);
  }, SLOW);
});

describe('with no Korean voice', () => {
  it('waits, never passes, and never counts it as a fail', async () => {
    const d = await device();
    d.voice.korean = false;
    const course = await study(d, accurate, 6, 8);
    note('no voice (8 days)', course);
    expect(course.finished).toBeNull();
    expect(course.reached).toBe('s1-01');
    expect([...new Set((await resultsOf(d.db)).map((r) => r.outcome))]).toEqual(['waiting']);
    await paysWithinCap(d.db);
    // The voice arrives, and the lesson can be passed.
    d.voice.korean = true;
    d.clock.at = morning(8);
    expect((await sit(d, await d.driver().begin(), accurate, random(1))).outcome).toBe('passed');
  }, SLOW);
});

// ---- two devices ----

const HOST = 'https://example.invalid';

async function synced(server: ReturnType<typeof fakeServer>, open = openAppDb, make = createSync, name = '') {
  const db = await open(name);
  const sync = make({ db, adapter: server.adapter, host: HOST, stateName: `${name}-sync` });
  await sync.signIn('learner@example.invalid', 'right');
  return { name, db, sync };
}

/** A device still on the released app, with its own merge and import checks. */
async function oldVersion(server: ReturnType<typeof fakeServer>) {
  vi.resetModules();
  vi.doMock('../src/merge', () => import('./course2-old/merge'));
  vi.doMock('../src/importfile', () => import('./course2-old/importfile'));
  try {
    const { openAppDb: open } = await import('../src/db');
    const { createSync: make } = await import('../src/sync/engine');
    expect((await import('../src/merge')).RULES.progress.shape).toBeUndefined();
    return await synced(server, open, make, 'audit-old');
  } finally {
    vi.doUnmock('../src/merge');
    vi.doUnmock('../src/importfile');
    vi.resetModules();
  }
}

const ok = async (s: { sync: ReturnType<typeof createSync> }) => {
  await s.sync.run();
  expect(await s.sync.status()).not.toMatchObject({ failed: true });
};

/** What two devices should agree on. Each keeps its own note of the last export. */
const shared = async (db: AppDb) => {
  const { stores } = await db.exportAll();
  return Object.fromEntries(STORES.map((s) => [s, (stores[s] as any[]).filter((r) => r.key !== 'lastExport')
    .map((r) => text(s, ((RULES[s].shape as ((x: Row) => unknown) | undefined)?.(r) ?? r) as object)).sort()]));
};

describe('two devices and one still on the old version', () => {
  it('converge, lose nothing, pay once a lesson, and keep old records as they were', async () => {
    const server = fakeServer();
    const old = await oldVersion(server);
    await oldRecords(old.db);
    const before = await rowsOf(old.db);
    await ok(old);

    const phoneData = await synced(server, openAppDb, createSync, 'audit-phone');
    const laptopData = await synced(server, openAppDb, createSync, 'audit-laptop');
    await ok(phoneData);
    await ok(laptopData);
    const phone = await device(phoneData);
    await ok(phoneData);
    await ok(laptopData);
    const laptop = await device(laptopData, false);
    const r = random(8);
    const lesson = async (d: Device) => sit(d, await d.driver().begin(), accurate, r);
    const answered = new Set<string>();
    const remember = async (d: Device) => { for (const x of await d.db.getReviews()) answered.add(x.uid!); };

    let day = 0;
    for (; day < 6; day++) {
      const [d, data] = day % 2 ? [laptop, laptopData] : [phone, phoneData];
      d.clock.at = morning(day);
      await ok(data);
      await lesson(d);
      await ok(data);
      if (day === 2) {
        // The old app is used meanwhile, and syncs.
        await old.db.addReview({ phraseId: 'p002', at: morning(day), correct: true, mode: 'tiles', answer: 'old-app' });
        await ok(old);
        await ok(old);
      }
    }

    // Both study the same lesson before either has synced.
    await ok(phoneData);
    await ok(laptopData);
    for (const d of [phone, laptop]) {
      d.clock.at = morning(day);
      expect((await lesson(d)).outcome).toBe('passed');
      await remember(d);
    }
    for (let i = 0; i < 2; i++) for (const data of [phoneData, laptopData, old]) await ok(data);
    for (const data of [phoneData, laptopData]) await ok(data);

    expect(await shared(laptop.db)).toEqual(await shared(phone.db));
    for (const d of [phone, laptop]) {
      const uids = new Set((await d.db.getReviews()).map((x) => x.uid));
      expect([...answered].filter((uid) => !uids.has(uid))).toEqual([]);
      await unchanged(d.db, before);
      expect((await d.db.getReviews()).filter((x) => x.answer === 'old-app')).toHaveLength(1);
      expect((await d.driver().home()).lessonId).toBe(STAGE1.lessons[7]!.id);
    }
    await unchanged(old.db, before);
    const paid = (await phone.db.getRewards()).filter((x) => x.kind === 'earned' && x.day >= dayKey(morning(0)));
    expect(paid.map((x) => x.cents)).toEqual(Array(7).fill(REWARD_CENTS));
    await paysWithinCap(phone.db);
  }, SLOW);
});

describe('the table', () => {
  it('of days to finish', () => {
    console.log(['Days to finish Stage 1 (21 lessons, one sitting a day)', ...finishDays].join('\n'));
  });
});
