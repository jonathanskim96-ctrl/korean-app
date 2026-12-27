/// <reference types="node" />
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { startProgress, type LessonProgress } from '../src/course';
import { gradeStep } from '../src/course2/steps';
import type { KRow, Result } from '../src/course2/types';
import { openAppDb, STORES, type AppDb, type SettingRecord, type Store } from '../src/db';
import { parseImport } from '../src/importfile';
import { planMerge, RULES, stable, uidOf, type Data, type Row } from '../src/merge';
import { createCard, markUsed, type Card } from '../src/schedule';
import { createSync } from '../src/sync/engine';
import * as oldImport from './course2-old/importfile';
import * as oldMerge from './course2-old/merge';
import { fakeServer } from './fake-adapter';

const HOST = 'https://example.invalid';
const at = (d: number, h = 12) => new Date(Date.UTC(2027, 0, d, h));
let n = 0;
const fresh = () => `course2-data-${++n}`;

const card = (id: string, extra: Partial<Card> = {}): Card => ({ ...createCard(id, at(1)), ...extra });
const reviewed = (c: Card, d: number, reps: number): Card => ({ ...c, fsrs: { ...c.fsrs, last_review: at(d), reps } });
const result = (id: string, extra: Partial<Result> = {}): Result =>
  ({ id, lessonId: 's1-01', day: '2027-01-02', outcome: 'passed', right: ['kl-01'], missed: [], sets: [], ...extra });
const krow = (results: Result[] = [], extra: Partial<KRow> = {}): KRow =>
  ({ lessonId: 's1-01', type: 'lesson', queue: ['kl-02'], done: ['kl-01'], answers: [], results, setAside: [], ...extra });
const row = (results: Result[] = [], extra: Partial<LessonProgress> = {}): LessonProgress =>
  ({ ...startProgress(3001, 1, at(2)), k: krow(results), ...extra });
const course = (started: string, updatedAt?: number): SettingRecord =>
  ({ key: 'course', value: { started }, ...(updatedAt === undefined ? {} : { updatedAt }) });
const review = (phraseId: string, d = 1, extra = {}) =>
  ({ phraseId, at: at(d), correct: true, mode: 'tiles' as const, answer: phraseId, ...extra });

const empty = () => Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Data;
const file = (stores: Partial<Record<Store, unknown[]>>) => JSON.stringify({ schemaVersion: 2, stores });

/** What two devices should agree on: local ids, lastExport, and the order of results aside. */
function content(data: Data, stores: readonly Store[] = STORES) {
  return Object.fromEntries(stores.map((s) => [s, (data[s] as any[])
    .filter((r) => r.key !== 'lastExport')
    .map((r) => {
      if (s in uidOf) return stable({ ...r, id: undefined, uid: uidOf[s as keyof typeof uidOf](r) });
      return stable((RULES[s].shape as ((x: Row) => unknown) | undefined)?.(r) ?? r);
    })
    .sort()]));
}
const all = async (db: AppDb) => (await db.exportAll()).stores;
const exported = async (db: AppDb) => JSON.stringify({ exportedAt: at(9).toISOString(), ...(await db.exportAll()) });

async function device(server: ReturnType<typeof fakeServer>, open = openAppDb, make = createSync) {
  const name = fresh();
  const db = await open(name);
  const sync = make({ db, adapter: server.adapter, host: HOST, stateName: `${name}-sync` });
  await sync.signIn('learner@example.invalid', 'right');
  return { name, db, sync };
}

/** A device running the app as released before the new course: its own merge and import checks. */
async function oldDevice(server: ReturnType<typeof fakeServer>) {
  vi.resetModules();
  vi.doMock('../src/merge', () => import('./course2-old/merge'));
  vi.doMock('../src/importfile', () => import('./course2-old/importfile'));
  try {
    const { openAppDb: open } = await import('../src/db');
    const { createSync: make } = await import('../src/sync/engine');
    // The frozen merge really is the one in use: it has no shape for progress.
    expect((await import('../src/merge')).RULES.progress.shape).toBeUndefined();
    return await device(server, open, make);
  } finally {
    vi.doUnmock('../src/merge');
    vi.doUnmock('../src/importfile');
    vi.resetModules();
  }
}

/** Every order of the list, each also with its first record repeated at the end. */
function orders<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((first, i) => orders(items.filter((_, j) => j !== i)).map((rest) => [first, ...rest]));
}
function sameInAnyOrder(store: Store, rows: Row[]): any {
  const join = RULES[store].join as unknown as (a: Row, b: Row) => Row;
  const shape = (RULES[store].shape as ((x: Row) => unknown) | undefined) ?? ((x: Row) => x);
  const out = new Set<string>();
  let last!: Row;
  for (const order of orders(rows)) {
    const left = [...order, order[0]!, order.at(-1)!].reduce(join);
    const right = order.reduceRight((acc, r) => join(r, acc));
    const pairs = join(join(order[0]!, order.at(-1)!), order.reduce(join));
    for (last of [left, right, pairs]) out.add(stable(shape(last)));
  }
  expect([...out]).toHaveLength(1);
  return last;
}

/** A small repeatable random source. */
function random(seed: number) {
  return <T>(...from: T[]): T => {
    seed = (seed * 48271) % 2147483647;
    return from[seed % from.length]!;
  };
}

describe('old records', () => {
  it('merge exactly as they did before, whatever they hold', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const pick = random(seed);
      const oldCard = (): Card => {
        let c = card(pick('p001', 'p002'), {
          stage: pick('new', 'understand', 'recall', 'used'), tileStreak: pick(0, 1, 2),
          introducedAt: pick(null, at(1)), confirmed: pick(true, false),
        });
        const d = pick(0, 2, 3);
        if (d) c = reviewed(c, d, pick(1, 2));
        return c;
      };
      const oldRow = (): LessonProgress => ({
        ...startProgress(pick(1, 2), 1, at(pick(1, 2))), step: pick('review', 'new', 'take'),
        ...pick<Partial<LessonProgress>>({}, { completedDay: '2027-01-02' }, { newDone: ['a'] }),
      });
      const setting = (): SettingRecord => pick<() => SettingRecord>(
        () => ({ key: 'firstUse', value: pick('2027-01-01', '2027-01-02'), updatedAt: pick(1, 2) }),
        () => ({ key: 'skipDays', value: pick(1, 2), updatedAt: pick(1, 2) }),
        () => ({ key: 'flashcards', value: { 'w:ke': { got: pick(true, false), at: pick(1, 2) } } }),
      )();
      const data = (): Data => ({
        ...empty(), cards: [oldCard(), oldCard()], progress: [oldRow()], settings: [setting()],
        reviews: [review(pick('a', 'b'), pick(1, 2))],
      });
      const local = data();
      const incoming = data();
      expect(planMerge(local, incoming), `seed ${seed}`).toEqual(oldMerge.planMerge(local, incoming));
    }
    for (const store of STORES) {
      const shape = RULES[store].shape as ((x: Row) => unknown) | undefined;
      if (store === 'progress') expect(shape!(startProgress(1, 1, at(1)))).toEqual(startProgress(1, 1, at(1)));
    }
  });

  it('are still read from an old export file', async () => {
    const text = readFileSync(new URL('./data/v1-export.json', import.meta.url), 'utf8');
    expect(parseImport(text)).toEqual(oldImport.parseImport(text));
    const db = await openAppDb(fresh());
    await db.mergeIn(parseImport(text).data);
    expect(content(await all(db), ['cards', 'reviews'])).toEqual(content(parseImport(text).data, ['cards', 'reviews']));
  });
});

describe('the new fields in a file', () => {
  const good = {
    cards: card('kl-01', { step: 4, half: true, stepAt: 5, lastPass: '2027-01-02', everLearned: true }),
    reviews: { ...review('kl-01'), uid: 'r1', step: 2, source: 'device' },
    progress: row([result('a', { sets: ['g', 'eo-o'] })], {
      k: krow([result('a')], { answers: [{ key: 'q', ok: false, typed: '', set: 's' }], disputeUsed: true }),
    }),
    settings: course('2027-01-02', 3),
  };

  it('are accepted when whole, and old records need none of them', () => {
    for (const [store, value] of Object.entries(good)) {
      const { data } = parseImport(file({ [store]: [value] }));
      expect(JSON.stringify(data[store as Store][0]), store).toBe(JSON.stringify(value));
    }
    expect(() => parseImport(file({ cards: [createCard('p001', at(1))], progress: [startProgress(1, 1, at(1))] }))).not.toThrow();
  });

  const k = (change: object) => ({ ...good.progress, k: { ...good.progress.k!, ...change } });
  const res = (change: object) => k({ results: [{ ...result('a'), ...change }] });
  it.each<[string, Store, unknown]>([
    ...[0, 6, 1.5, '1', null].map((step) => ['card step', 'cards', { ...good.cards, step }] as [string, Store, unknown]),
    ['card half', 'cards', { ...good.cards, half: false }],
    ...[-1, '5', null, 9e15].map((stepAt) => ['card stepAt', 'cards', { ...good.cards, stepAt }] as [string, Store, unknown]),
    ['card lastPass', 'cards', { ...good.cards, lastPass: '2027-02-30' }],
    ['card everLearned', 'cards', { ...good.cards, everLearned: 1 }],
    ['review step', 'reviews', { ...good.reviews, step: 9 }],
    ['review source', 'reviews', { ...good.reviews, source: 'google' }],
    ['course without a day', 'settings', { key: 'course', value: {} }],
    ['course as text', 'settings', { key: 'course', value: '2027-01-02' }],
    ['course with a bad day', 'settings', course('soon')],
    ['course of null', 'settings', { key: 'course', value: null }],
    ['k of null', 'progress', { ...good.progress, k: null }],
    ['k type', 'progress', k({ type: 'exam' })],
    ['k queue', 'progress', k({ queue: 'kl-01' })],
    ['k done', 'progress', k({ done: [1] })],
    ['k answers', 'progress', k({ answers: [{ key: 'q', ok: 'yes', typed: '' }] })],
    ['k answer set', 'progress', k({ answers: [{ key: 'q', ok: true, typed: '', set: 'x' }] })],
    ['k results', 'progress', k({ results: undefined })],
    ['result id', 'progress', res({ id: '' })],
    ['result day', 'progress', res({ day: 'today' })],
    ['result outcome', 'progress', res({ outcome: 'won' })],
    ['result sets', 'progress', res({ sets: ['x'] })],
    ['result missed', 'progress', res({ missed: null })],
    ['k disputeUsed', 'progress', k({ disputeUsed: false })],
    ['k setAside', 'progress', k({ setAside: undefined })],
  ])('are refused when damaged: %s (%#)', (_name, store, value) => {
    expect(() => parseImport(file({ [store]: [value] }))).toThrow("isn't a Korean App export");
  });
});

describe('merging cards with steps', () => {
  const stepped = (stepAt: number, extra: Partial<Card> = {}) => card('kl-01', { step: 2, stepAt, ...extra });

  it('beats a card without them, whichever was reviewed later', () => {
    const plain = reviewed(card('kl-01'), 20, 9);
    expect(sameInAnyOrder('cards', [plain, stepped(5)])).toEqual(stepped(5));
  });

  it('takes the later step whole, even going down, and keeps Used and everLearned', () => {
    const high = reviewed(stepped(10, { step: 5, everLearned: true, stage: 'recall', half: true }), 9, 4);
    const low = reviewed(stepped(11, { step: 4, stage: 'understand' }), 2, 1);
    const used = markUsed(stepped(3), at(3));
    const out = sameInAnyOrder('cards', [high, low, used, card('kl-01')]);
    expect(out).toEqual({ ...low, everLearned: true, stage: 'used' });
    expect(out.half).toBeUndefined();
  });

  it('follows stepAt, not the clock that reviewed it', () => {
    // A clock set far ahead reviewed first. The next step on a right clock is one more than the step before.
    const ahead = reviewed(stepped(at(300).getTime()), 300, 1);
    const after = reviewed(stepped(at(300).getTime() + 1, { step: 3 }), 2, 2);
    expect(sameInAnyOrder('cards', [ahead, after])).toEqual(after);
  });

  it('settles equal times the same way in any order', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const pick = random(seed);
      const some = () => {
        let c = card('kl-01', {
          stage: pick('understand', 'recall', 'used'), introducedAt: pick(null, at(1)),
          ...pick<Partial<Card>>({}, { stepAt: 7, step: 1 }, { stepAt: 7, step: 3 }, { stepAt: 7, step: 3, half: true }),
          ...pick<Partial<Card>>({}, { everLearned: true }),
        });
        const d = pick(0, 2);
        if (d) c = reviewed(c, d, pick(1, 2));
        return c;
      };
      const rows = [some(), some(), some()];
      // Among old cards alone the rule is today's, which this doesn't change.
      if (rows.every((c) => c.stepAt === undefined)) continue;
      sameInAnyOrder('cards', rows);
    }
  });
});

describe('merging course progress and the start day', () => {
  it('keeps every result, under the row that would have won before', () => {
    const behind = row([result('b'), result('a')], { updatedAt: at(30) });
    const done = row([result('c')], { step: 'done', completedDay: '2027-01-03', updatedAt: at(3) });
    const out = sameInAnyOrder('progress', [behind, done, row([result('a')])]);
    expect({ ...out, k: { ...out.k, results: [] } }).toEqual({ ...done, k: krow() });
    expect(out.k.results.map((r: Result) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('is the same in any order with equal times and a result recorded two ways', () => {
    const out = sameInAnyOrder('progress', [
      row([result('a'), result('b')]), row([result('a', { outcome: 'failed' })]), row([result('c')], { k: krow([result('c')], { done: [] }) }),
    ]);
    expect(out.k.results.map((r: Result) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('never drops the course part of a row', () => {
    const { k: _k, ...bare } = row([], { step: 'take', updatedAt: at(9) });
    expect(sameInAnyOrder('progress', [bare, row([result('a')])]).k.results).toHaveLength(1);
  });

  it('writes nothing when only the order of results differs', () => {
    const local = { ...empty(), progress: [row([result('b'), result('a')])] };
    const incoming = { ...empty(), progress: [row([result('a'), result('b')])] };
    expect(planMerge(local, incoming).progress).toEqual([]);
    expect(planMerge(local, local).progress).toEqual([]);
  });

  it('keeps the earliest start day, in any order', () => {
    const out = sameInAnyOrder('settings', [course('2027-01-05', 9), course('2027-01-02', 1), course('2027-01-03')]);
    expect(out).toEqual(course('2027-01-02', 9));
  });
});

describe('saving over a card that changed', () => {
  it('keeps a card that was stepped without a rating since it was shown', async () => {
    const db = await openAppDb(fresh());
    const shown = card('kl-01', { step: 2, stepAt: 1 });
    const synced: Card = { ...shown, half: true, stepAt: 2 };
    await db.putCard(synced);
    const saved = await db.recordAnswer(review('kl-01'), { ...shown, step: 3, stepAt: 3 }, { shown });
    expect(saved.card).toEqual(synced);
    expect(await db.getCards()).toEqual([synced]);
    expect(await db.getReviews()).toHaveLength(1);
  });
});

/** Something of every new kind, as one device might leave it. */
async function study(db: AppDb, tag: string, d: number, stepAt: number, step: 1 | 2 | 3 | 4 | 5, started: string) {
  await db.recordAnswer(review('kl-01', d, { answer: tag, step, source: 'clip' }),
    reviewed(card('kl-01', { step, stepAt }), d, 1));
  await db.putCard(card(`kw-${tag}`, { step: 1, stepAt }));
  await db.putSetting('course', { started });
  await db.mergeIn({ ...empty(), progress: [row([result(tag)], { updatedAt: at(d) })], rewards: [
    { uid: `lesson:u3001-l1-${tag}`, at: at(d), day: '2027-01-02', kind: 'earned', cents: 50 },
  ] });
}

describe('sync with three devices', () => {
  it('converges, loses nothing, and only adds answers and money', async () => {
    const server = fakeServer();
    const [a, b, c] = [await device(server), await device(server), await device(server)];
    await study(a.db, 'a', 3, 100, 4, '2027-01-03');
    await study(b.db, 'b', 20, 100, 2, '2027-01-20'); // clock ahead, and the same stepAt as a
    await study(c.db, 'c', 1, 101, 3, '2027-01-02'); // clock behind, but stepped later
    const answers: string[] = [];
    for (const d of [a, b, c]) answers.push(...(await d.db.getReviews()).map((r) => r.uid!));

    for (const d of [c, a, b, c, a, b]) expect(await d.sync.run()).toBe('synced');
    const want = content(await all(a.db));
    expect(content(await all(b.db))).toEqual(want);
    expect(content(await all(c.db))).toEqual(want);
    for (const d of [a, b, c]) {
      expect((await d.db.getCards()).map((x) => x.phraseId).sort()).toEqual(['kl-01', 'kw-a', 'kw-b', 'kw-c']);
      expect((await d.db.getCards()).find((x) => x.phraseId === 'kl-01')!.step).toBe(3);
      expect(await d.db.getSetting('course')).toEqual({ started: '2027-01-02' });
      expect((await d.db.getProgress())[0]!.k!.results.map((r) => r.id)).toEqual(['a', 'b', 'c']);
      expect((await d.db.getReviews()).map((r) => r.uid).sort()).toEqual([...answers].sort());
      expect(await d.db.getRewards()).toHaveLength(3);
      expect((await d.sync.status()).updateNeeded).toBe(false);
    }
    expect(server.pushed.filter((p) => p.kind === 'update').map((p) => p.table)).not.toContain('reviews');
    expect(server.pushed.filter((p) => p.kind === 'update').map((p) => p.table)).not.toContain('rewards');
    server.pushed.length = 0;
    for (const d of [a, b, c, a]) await d.sync.run();
    expect(server.pushed).toEqual([]);
  });
});

describe('export and import', () => {
  it('takes everything to an empty app and back, and then changes nothing', async () => {
    const a = await openAppDb(fresh());
    await study(a, 'b', 3, 100, 4, '2027-01-03');
    await study(a, 'a', 4, 101, 5, '2027-01-03');
    const b = await openAppDb(fresh());
    await b.mergeIn(parseImport(await exported(a)).data);
    expect(content(await all(b))).toEqual(content(await all(a)));
    for (const db of [a, b]) {
      const summary = await db.mergeIn(parseImport(await exported(b)).data);
      expect(Object.values(summary).every((s) => !s.added && !s.updated)).toBe(true);
    }
  });
});

describe('the version released before the new course', () => {
  it('refuses the start day, and reads new cards, answers, and progress whole', () => {
    expect(() => oldImport.parseImport(file({ settings: [course('2027-01-02')] }))).toThrow("isn't a Korean App export");
    const rows = {
      cards: [card('kl-01', { step: 4, stepAt: 5, everLearned: true })],
      reviews: [{ ...review('kl-01'), uid: 'r', step: 4, source: 'clip' }],
      progress: [row([result('a')])],
    };
    const { data } = oldImport.parseImport(file(rows));
    for (const [store, value] of Object.entries(rows)) {
      expect(JSON.stringify(data[store as Store])).toBe(JSON.stringify(value));
    }
  });

  it('says to update, never writes over the start day, and nothing is lost after it syncs', async () => {
    const server = fakeServer();
    const a = await device(server);
    const old = await oldDevice(server);
    const startRow = () => stable(server.rows('settings').find((r) => r.key === 'course'));

    await study(a.db, 'a', 3, 100, 2, '2027-01-03');
    await a.sync.run();
    expect(await old.sync.run()).toBe('synced');
    expect((await old.sync.status()).updateNeeded).toBe(true);
    expect(await old.db.getSetting('course')).toBeUndefined();
    expect((await old.db.getCards()).find((x) => x.phraseId === 'kl-01')!.step).toBe(2);
    expect(await old.db.getReviews()).toHaveLength(1);
    expect((await old.db.getProgress())[0]!.k!.results).toHaveLength(1);

    // Stepped again the same day, so FSRS doesn't change, and only the old rules' last resort tells the two
    // apart. A second new device adds a result to the same progress row.
    await a.db.putCard({ ...(await a.db.getCards()).find((x) => x.phraseId === 'kl-01')!, step: 1, stepAt: 101 });
    const b = await device(server);
    await study(b.db, 'b', 3, 99, 5, '2027-01-03');
    await old.db.addReview(review('p001', 5));
    for (const d of [a, b, old, a, old, b, a]) {
      const before = startRow();
      await d.sync.run();
      if (d === old) expect(startRow()).toBe(before);
    }
    for (const d of [a, b]) {
      expect((await d.db.getCards()).find((x) => x.phraseId === 'kl-01')!.step).toBe(1);
      expect((await d.db.getProgress())[0]!.k!.results.map((r) => r.id)).toEqual(['a', 'b']);
      expect(await d.db.getReviews()).toHaveLength(3);
      expect(await d.db.getRewards()).toHaveLength(2);
      expect((await d.sync.status()).updateNeeded).toBe(false);
    }
    expect(await old.db.getReviews()).toHaveLength(3);
    // A device that arrives now gets it all.
    const late = await device(server);
    await late.sync.run();
    expect(content(await all(late.db), ['cards', 'reviews', 'rewards'])).toEqual(content(await all(a.db), ['cards', 'reviews', 'rewards']));
  });
});

describe('two tabs, with a sync landing in between', () => {
  /** Two tabs on one device, and another device that syncs with it. */
  async function setup() {
    const server = fakeServer();
    const phone = await device(server);
    const tab = await openAppDb(phone.name);
    const laptop = await device(server);
    /** The other device syncs, then this one does, in its other tab. */
    const land = async () => { await laptop.sync.run(); await phone.sync.run(); };
    return { phone, tab, laptop, land };
  }
  const stepped = (stepAt: number, extra: Partial<Card> = {}) => card('kl-01', { step: 2, stepAt, ...extra });
  const answer = (uid: string) => ({ ...review('kl-01', 3), uid, step: 2 });
  const lesson = (extra: Partial<LessonProgress> = {}) => ({ ...row([result('mine')], extra), updatedAt: at(5) });

  it('keeps results a merge added to the row a tab is holding, and pays once', async () => {
    const { phone, tab, laptop, land } = await setup();
    const shown = await tab.putProgress(lesson({ step: 'take' }));
    await laptop.db.putProgress({ ...row([result('theirs')]), updatedAt: at(2) });
    await land();
    const merged = (await phone.db.getProgress())[0]!;
    expect(merged.version).toBe(shown.version); // the tab's copy still looks current
    expect(merged.k!.results.map((r) => r.id)).toEqual(['mine', 'theirs']);

    const { progress } = await tab.recordLessonAnswer(
      { ...shown, k: { ...shown.k!, done: ['kl-01', 'kl-02'] } }, { review: answer('a'), card: stepped(5) });
    for (const saved of [progress, (await phone.db.getProgress())[0]!]) {
      expect(saved.k!.results.map((r) => r.id)).toEqual(['mine', 'theirs']);
      expect(saved.k!.done).toEqual(['kl-01', 'kl-02']);
    }
    expect((await tab.completeLesson(progress, at(5))).status).toBe('completed');
    expect((await phone.db.completeLesson(progress, at(5))).status).toBe('already');
    expect(await tab.getRewards()).toHaveLength(1);
    expect((await tab.getProgress())[0]!.k!.results).toHaveLength(2);
    await land();
    expect((await laptop.db.getProgress())[0]!.k!.results.map((r) => r.id)).toEqual(['mine', 'theirs']);
  });

  it('adds results with a plain save too', async () => {
    const { tab, laptop, land } = await setup();
    const shown = await tab.putProgress(lesson());
    await laptop.db.putProgress({ ...row([result('theirs')]), updatedAt: at(2) });
    await land();
    const saved = await tab.putProgress({ ...shown, k: { ...shown.k!, results: [result('later'), result('mine')] } });
    expect(saved.k!.results.map((r) => r.id)).toEqual(['later', 'mine', 'theirs']);
  });

  it.each(['review', 'lesson', 'review with the card shown', 'lesson with the card shown'])(
    'leaves a card stepped later than the one being written: %s', async (path) => {
      const { phone, tab, laptop, land } = await setup();
      const shown = stepped(10);
      await tab.putCard(shown);
      const progress = await tab.putProgress(lesson());
      await phone.sync.run();
      // The other device's clock is ahead.
      const theirs = stepped(at(300).getTime(), { step: 4 });
      await laptop.sync.run();
      await laptop.db.putCard(theirs);
      await land();

      const written = stepped(at(3).getTime(), { step: 3 });
      const given = path.endsWith('shown') ? shown : undefined;
      const save = async () => (path.startsWith('review')
        ? (await tab.recordAnswer(answer('a'), written, { shown: given })).card
        : (await tab.recordLessonAnswer((await tab.getProgress())[0]!, { review: answer('a'), card: written, shown: given })).card);
      expect(progress.uid).toBe('u3001-l1');
      expect(await save()).toEqual(theirs);
      expect(await phone.db.getCards()).toEqual([theirs]);
      expect(await phone.db.getReviews()).toHaveLength(1);
      // A lesson answer is saved once however often it is sent.
      if (path.startsWith('lesson')) {
        await save();
        expect(await phone.db.getReviews()).toHaveLength(1);
      }
      await land();
      await laptop.sync.run();
      expect(await laptop.db.getCards()).toEqual([theirs]);
      expect(await laptop.db.getReviews()).toHaveLength(1);
      expect(await laptop.db.getRewards()).toEqual([]);
    });

  it.each(['review', 'lesson'])('with the card shown, leaves one stepped since, even before this answer: %s', async (path) => {
    const { phone, tab, laptop, land } = await setup();
    const shown = stepped(10);
    await tab.putCard(shown);
    const progress = await tab.putProgress(lesson());
    await phone.sync.run();
    await laptop.sync.run();
    await laptop.db.putCard(stepped(20, { step: 1 }));
    await land();
    const written = stepped(30, { step: 3 });
    if (path === 'review') await tab.recordAnswer(answer('a'), written, { shown });
    else await tab.recordLessonAnswer(progress, { review: answer('a'), card: written, shown });
    expect(await phone.db.getCards()).toEqual([stepped(20, { step: 1 })]);
    expect(await phone.db.getReviews()).toHaveLength(1);
  });

  it('writes a later step, without taking off what was learned or used', async () => {
    const db = await openAppDb(fresh());
    await db.putCard(stepped(20, { step: 5, everLearned: true, stage: 'used' }));
    const saved = await db.recordLessonAnswer(await db.putProgress(lesson()), { card: stepped(30, { step: 4 }) });
    expect(saved.card).toEqual(stepped(30, { step: 4, everLearned: true, stage: 'used' }));
    expect((await db.recordAnswer(answer('a'), stepped(40))).card).toEqual(stepped(40, { everLearned: true, stage: 'used' }));
    expect(await db.getCards()).toEqual([stepped(40, { everLearned: true, stage: 'used' })]);
  });

  it('does not put a waiting answer on a card stepped since it was given', async () => {
    const db = await openAppDb(fresh());
    const theirs = stepped(at(4).getTime());
    await db.putCard(theirs);
    const apply = vi.fn(() => stepped(at(5).getTime(), { step: 3 }));
    await db.recordLessonAnswer(await db.putProgress(lesson()), {
      review: answer('a'),
      held: { at: at(3).getTime(), card: { id: 'kl-01', confirm: false, introduced: false, apply } },
    });
    expect(apply).not.toHaveBeenCalled();
    expect(await db.getCards()).toEqual([theirs]);
    expect(await db.getReviews()).toHaveLength(1);
  });

  it('saves what goes with a waiting answer only if its card is written', async () => {
    const db = await openAppDb(fresh());
    const stored = stepped(at(2).getTime());
    await db.putCard(stored);
    const save = async (stepAt: number, uid: string) => db.recordLessonAnswer((await db.getProgress())[0]!, {
      review: answer(uid),
      held: {
        at: at(3).getTime(), // after the card was stepped, so the answer still applies to it
        card: {
          id: 'kl-01', confirm: false, introduced: false,
          apply: () => stepped(stepAt, { step: 3 }), applied: { quizSecondsUsed: 7 },
        },
      },
    });
    await db.putProgress(lesson());
    // A change stepped earlier than the stored card is not written, so neither is what goes with it.
    const left = await save(at(1).getTime(), 'a');
    expect(left.card).toEqual(stored);
    expect(left.progress.quizSecondsUsed).toBe(0);
    expect((await db.getProgress())[0]!.quizSecondsUsed).toBe(0);
    expect(await db.getCards()).toEqual([stored]);
    expect(await db.getReviews()).toHaveLength(1);

    const written = await save(at(4).getTime(), 'b');
    expect(written.card).toEqual(stepped(at(4).getTime(), { step: 3 }));
    expect((await db.getProgress())[0]!.quizSecondsUsed).toBe(7);
  });

  it('an old tab on this device writes an older card over a newer one, which is why sw.js reloads it', () => {
    const older = gradeStep({ ...stepped(1), step: 4 }, { ok: false, step: 4, kind: 'spell' }, at(1));
    const newer = gradeStep(older, { ok: true, step: 3, kind: 'buildWords' }, new Date(at(1).getTime() + 1000));
    const empty = () => Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Data;
    const local: Data = { ...empty(), cards: [newer] };
    const server: Data = { ...empty(), cards: [older] };
    expect(planMerge(local, server).cards).toEqual([]);
    expect(oldMerge.planMerge(local, server).cards).toEqual([{ row: older, isNew: false }]);
  });

  it('keeps the later step when the starting check is finished', async () => {
    const db = await openAppDb(fresh());
    await db.putCard(stepped(20));
    await db.saveCheck(
      { id: 'check', seed: 1, order: [], ratings: {}, spot: null, spotResults: {}, finished: true },
      [card('kl-01'), card('p001')]);
    expect((await db.getCards()).sort((a, b) => a.phraseId.localeCompare(b.phraseId))).toEqual([stepped(20), card('p001')]);
  });

  it('saves records from before the course as it always did', async () => {
    const db = await openAppDb(fresh());
    await db.putCard(reviewed(card('p001', { stage: 'used' }), 20, 3));
    // Without the card shown, an old record is written over, whatever is stored.
    const plain = card('p001');
    await db.recordAnswer(review('p001'), plain);
    expect(await db.getCards()).toEqual([plain]);
    const old = await db.putProgress(startProgress(1, 1, at(1)));
    await db.recordLessonAnswer(old, { card: plain, shown: reviewed(plain, 2, 1) });
    expect(await db.getCards()).toEqual([plain]);
    expect(Object.hasOwn((await db.getProgress())[0]!, 'k')).toBe(false);
  });
});
