import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { advanceStep, startProgress } from '../src/course';
import { openAppDb, STORES, type AppDb } from '../src/db';
import { downloadJson } from '../src/export';
import { parseImport } from '../src/importfile';
import { stable, uidOf, type Data } from '../src/merge';
import { createCard, markUsed } from '../src/schedule';
import { createSync } from '../src/sync/engine';
import { TABLES } from '../src/sync/tables';
import { fakeServer } from './fake-adapter';

/**
 * Catches only a severe slowdown, such as work that grows with the square of the history. The limits are
 * many times what these take, so a busy machine doesn't fail them. Made-up data only.
 */
const at = new Date(2027, 0, 1, 12);
const history = Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Data;
history.reviews = Array.from({ length: 5000 }, (_, i) => ({
  uid: `made-up-${i}`, phraseId: 'p001', at, correct: true, mode: 'tiles', answer: '가', context: 'review',
}));

async function milliseconds(work: () => Promise<unknown>): Promise<number> {
  const start = performance.now();
  await work();
  return performance.now() - start;
}

describe('speed with 5,000 answers', () => {
  it('saves a lesson answer and previews an import without a severe delay', async () => {
    const db = await openAppDb('speed');
    await db.mergeIn(history);
    const progress = await db.putProgress(startProgress(1, 1, at));

    expect(await milliseconds(() => db.recordLessonAnswer(progress, {
      review: { uid: 'new-answer', phraseId: 'p001', at, correct: true, mode: 'tiles', answer: '가' },
      card: createCard('p001', at),
    }))).toBeLessThan(3000);

    let added = -1;
    expect(await milliseconds(async () => { added = (await db.mergeSummary(history)).reviews.added; })).toBeLessThan(3000);
    expect(added).toBe(0);
    expect((await db.getReviews()).length).toBe(5001);
    db.close();
  }, 60_000);
});

type Server = ReturnType<typeof fakeServer>;
const HOST = 'https://example.invalid';
let n = 0;
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function device(server: Server, now?: () => Date) {
  const name = `speed-${++n}`;
  const db = await openAppDb(name);
  const make = (adapter = server.adapter) =>
    createSync({ db, adapter, host: HOST, stateName: `${name}-sync`, ...(now ? { now } : {}) });
  const sync = make();
  await sync.signIn('learner@example.invalid', 'right');
  return { name, db, sync, make };
}
const synced = async (...devices: { sync: { run: () => Promise<string> } }[]) => {
  for (const d of devices) expect(await d.sync.run()).toBe('synced');
};
/** What two devices should agree on. */
async function content(db: AppDb, leaveOut: string[] = []) {
  const { stores } = await db.exportAll();
  return Object.fromEntries(STORES.filter((s) => !leaveOut.includes(s)).map((s) => [s, (stores[s] as any[])
    .filter((r) => r.key !== 'lastExport')
    .map((r) => stable(s in uidOf ? { ...r, id: undefined, uid: uidOf[s as keyof typeof uidOf](r) } : r))
    .sort()]));
}
const day = (d: number) => new Date(Date.UTC(2027, 0, d, 12));
const answer = (phraseId: string, d = 1) =>
  ({ phraseId, at: day(d), correct: true, mode: 'tiles' as const, answer: phraseId });

describe('a tab closed partway through a first upload', () => {
  /** Lets `inserts` batches reach the server, then never answers again, as if the tab was closed. */
  function closingAfter(server: Server, table: string, batches: number) {
    let closed!: () => void;
    const reached = new Promise<void>((done) => { closed = done; });
    let left = batches;
    const adapter = {
      ...server.adapter,
      insert: async (...args: Parameters<typeof server.adapter.insert>) => {
        const made = await server.adapter.insert(...args);
        if (args[1] !== table || --left > 0) return made;
        closed();
        return new Promise<never>(() => {});
      },
    };
    return { adapter, reached };
  }
  const savedState = async (name: string) => {
    const d = await openDB(`${name}-sync`, 1);
    const state = await d.get('kv', 'state');
    d.close();
    return state as { seen: Record<string, Record<string, unknown>> };
  };

  it('resends nothing harmful and ends with one of each answer', async () => {
    const server = fakeServer();
    const a = await device(server);
    const made: Data = Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Data;
    made.reviews = Array.from({ length: 4500 }, (_, i) => ({ ...answer('p001'), uid: `up-${i}` }));
    await a.db.mergeIn(made);
    const { adapter, reached } = closingAfter(server, 'reviews', 22);
    void a.make(adapter).run();
    await reached;
    expect(server.rows('reviews')).toHaveLength(4400);
    // Written at the 20th batch and not since, with the tab gone before anything else could be.
    expect(Object.keys((await savedState(a.name)).seen.reviews!)).toHaveLength(4000);
    const before = new Map(server.rows('reviews').map((r) => [r.key, r.seq]));

    server.pushed.length = 0;
    await synced(a);
    expect(server.rows('reviews')).toHaveLength(4500);
    for (const row of server.rows('reviews')) if (before.has(row.key)) expect(row.seq).toBe(before.get(row.key));
    expect(server.pushed.filter((p) => p.table === 'reviews').flatMap((p) => p.keys)).toHaveLength(100);
    expect(await a.db.getReviews()).toHaveLength(4500);
    server.pushed.length = 0;
    await synced(a);
    expect(server.pushed).toEqual([]);
    const b = await device(server);
    await synced(b);
    expect(await content(b.db)).toEqual(await content(a.db));
  }, 120_000);

  it('still sends a row changed after it went up but before that was written down', async () => {
    const server = fakeServer();
    const a = await device(server);
    for (let i = 0; i < 300; i++) await a.db.addLesson({ day: '2027-01-04', kind: 'full', minutes: 1 });
    const { adapter, reached } = closingAfter(server, 'lessons', 1);
    void a.make(adapter).run();
    await reached;
    expect((await savedState(a.name)).seen.lessons ?? {}).toEqual({});
    const sent = server.rows('lessons')[0]!.key;
    const local = (await a.db.getLessons()).find((l) => l.uid === sent)!;
    await a.db.updateLesson(local.id!, 9);
    await synced(a);
    expect(server.rows('lessons')).toHaveLength(300);
    expect((server.rows('lessons').find((r) => r.key === sent)!.data as { minutes: number }).minutes).toBe(9);
    expect((await a.db.getLessons())).toHaveLength(300);
  }, 60_000);
});

describe('an ordinary visit', () => {
  /** High numbers, so that later runs read only the newest rows, as on a device in use. */
  async function pair() {
    const server = fakeServer();
    server.skip(1000);
    const now = () => new Date(2027, 0, 4, 12);
    return { server, a: await device(server, now), b: await device(server, now) };
  }

  it('does not merge, or read the history for one, when nothing has changed', async () => {
    const { a } = await pair();
    await a.db.addReview(answer('p001'));
    await a.db.putCard(createCard('p001', day(1)));
    await a.db.addLesson({ day: '2027-01-04', kind: 'full', minutes: 1 });
    await a.db.putSetting('moment', 'Here');
    await synced(a, a);
    const merge = vi.spyOn(a.db, 'mergeIn');
    await synced(a);
    await a.db.addReview(answer('p002'));
    await synced(a);
    expect(merge).not.toHaveBeenCalled();
  });

  it('carries a change to every table that can change, both ways', async () => {
    const { server, a, b } = await pair();
    expect(STORES.filter((s) => !TABLES[s].addOnly).sort()).toEqual(
      ['asks', 'cards', 'checkState', 'fixes', 'items', 'lessons', 'progress', 'settings', 'talks']);
    await a.db.putItem({ id: 'p003' });
    await a.db.putCard(createCard('p001', day(1)));
    await a.db.addLesson({ day: '2027-01-04', kind: 'full', minutes: 1 });
    await a.db.addTalk({ day: '2027-01-04', phraseId: 'p001', used: null });
    await a.db.addFix({ at: day(1), meant: 'm', said: '', better: '말', type: 'word', style: 'C' });
    await a.db.addAsk({ at: day(1), phraseId: 'p001', answer: 'x', status: 'open' });
    await a.db.putSetting('moment', 'Here');
    await a.db.saveCheck({ id: 'check', seed: 1, order: ['p001', 'p002'], ratings: {}, spot: null, spotResults: {}, finished: false });
    await a.db.putProgress(startProgress(1, 1, day(1)));
    await synced(a, b, a, b);

    // Fixes are never changed by the app, and a device keeps its own copy. A change still has to go up.
    const changeFix = async (name: string, said: string) => {
      const raw = await openDB(name);
      const [fix] = await raw.getAll('fixes');
      await raw.put('fixes', { ...fix, said });
      raw.close();
    };
    const turns = [
      { from: a, to: b, round: 1 },
      { from: b, to: a, round: 2 },
    ];
    for (const { from, to, round } of turns) {
      const { db } = from;
      const card = (await db.getCards())[0]!;
      await db.putCard({ ...card, fsrs: { ...card.fsrs, last_review: day(round + 1), reps: round } });
      await db.putItem({ id: 'p003', extraAccepted: ['a', 'b'].slice(0, round) });
      await db.updateLesson((await db.getLessons())[0]!.id!, round + 1);
      const talk = (await db.getTalks())[0]!;
      await db.putTalk({ ...talk, id: talk.id!, used: round === 2 });
      await changeFix(from.name, `round ${round}`);
      const ask = (await db.getAsks())[0]!;
      await db.putAsk({ ...ask, id: ask.id!, status: round === 1 ? 'no' : 'ok' });
      await new Promise((done) => setTimeout(done, 5)); // settings are compared by time
      await db.putSetting('moment', `round ${round}`);
      const state = (await db.getCheckState())!;
      await db.saveCheck({ ...state, ratings: Object.fromEntries(state.order.slice(0, round).map((id) => [id, 'say'])) } as never);
      const progress = (await db.getLessonProgress('u01-l1'))!;
      await db.putProgress(advanceStep(progress, day(round + 1)));

      server.pushed.length = 0;
      await synced(from);
      expect(new Set(server.pushed.filter((p) => p.kind === 'update').map((p) => p.table))).toEqual(
        new Set(['items', 'cards', 'lessons', 'talks', 'fixes', 'asks', 'settings', 'check_state', 'progress']));
      expect((server.rows('fixes')[0]!.data as { said: string }).said).toBe(`round ${round}`);
      await synced(to);
      expect(await content(to.db, ['fixes'])).toEqual(await content(from.db, ['fixes']));
    }
  });

  it.each(['reviews', 'rewards'])('takes a %s row that was saved late with an old number', async (table) => {
    const { server, a } = await pair();
    const row = (uid: string) => table === 'reviews'
      ? { ...answer('p001'), uid }
      : { uid: `lesson:${uid}`, at: day(1), day: '2027-01-01', kind: 'earned', cents: 300 };
    const key = (uid: string) => (table === 'reviews' ? uid : `lesson:${uid}`);
    const put = (uid: string) => server.put(table, key(uid), row(uid));
    put('first');
    const early = server.rows(table)[0]!.seq;
    for (let i = 0; i < 5; i++) put(`r${i}`);
    await synced(a, a);
    server.putLate(table, key('late'), row('late'), early - 3); // below the cursor, within what is read again
    await synced(a);
    const rows = table === 'reviews' ? await a.db.getReviews() : await a.db.getRewards();
    expect(rows.map((r) => r.uid)).toContain(key('late'));
    expect(rows).toHaveLength(7);
  });
});

describe('two devices after mixed activity', () => {
  /** A small seeded generator, so a failure repeats. */
  const seeded = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  it.each([1, 2, 3])('ends with both holding the same, seed %i', async (seed) => {
    const random = seeded(seed);
    const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
    const server = fakeServer();
    server.skip(1000);
    server.maxRows = 50;
    let today = 4;
    const now = () => new Date(2027, 0, today, 12);
    const both = [await device(server, now), await device(server, now)];
    const answers = new Set<string>();
    let clock = 0;
    const later = () => new Date(Date.UTC(2027, 0, 1) + ++clock * 60_000);
    const phrase = () => `p00${1 + Math.floor(random() * 6)}`;

    const actions: ((db: AppDb) => Promise<unknown>)[] = [
      async (db) => {
        const id = phrase();
        const at = later();
        const old = (await db.getCards()).find((c) => c.phraseId === id) ?? createCard(id, at);
        await db.recordAnswer({ ...answer(id), at, answer: `${clock}` },
          { ...old, fsrs: { ...old.fsrs, last_review: at, reps: old.fsrs.reps + 1 } });
        for (const r of await db.getReviews()) answers.add(r.uid!);
      },
      async (db) => {
        const card = pick(await db.getCards());
        if (card) await db.putCard(markUsed(card, later()));
      },
      (db) => db.addLesson({ day: `2027-01-0${1 + Math.floor(random() * 9)}`, kind: 'full', minutes: 1 }),
      async (db) => {
        const lesson = pick(await db.getLessons());
        if (lesson) await db.updateLesson(lesson.id!, lesson.minutes + 1);
      },
      (db) => db.addTalk({ day: '2027-01-04', phraseId: phrase(), used: null }),
      async (db) => {
        const talk = pick((await db.getTalks()).filter((t) => t.used === null));
        if (talk) await db.putTalk({ ...talk, id: talk.id!, used: random() < 0.5 });
      },
      (db) => db.addAsk({ at: later(), phraseId: phrase(), answer: 'x', status: 'open' }),
      async (db) => {
        const ask = pick((await db.getAsks()).filter((a) => a.status === 'open'));
        if (ask) await db.putAsk({ ...ask, id: ask.id!, status: random() < 0.5 ? 'ok' : 'no' });
      },
      (db) => db.addFix({ at: later(), meant: 'm', said: '', better: '말', type: 'word', style: 'C' }),
      (db) => db.putItem({ id: phrase(), hidden: random() < 0.5, hiddenAt: later().getTime() }),
      (db) => db.putSetting('skipDays', Math.floor(random() * 8)),
      (db) => db.addSpend(1, '', later()).catch(() => {}),
      async (db) => {
        const made = Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Data;
        made.rewards = [{ uid: `lesson:${++clock}`, at: later(), day: '2027-01-04', kind: 'earned', cents: 300 }];
        await db.mergeIn(made);
      },
    ];

    for (let step = 0; step < 250; step++) {
      const d = pick(both);
      const roll = random();
      if (roll < 0.2) await synced(d);
      else if (roll < 0.22) today++;
      else if (roll < 0.25) server.skip(300);
      else await pick(actions)(d.db);
    }
    const [a, b] = both as [Awaited<ReturnType<typeof device>>, Awaited<ReturnType<typeof device>>];
    today++;
    await synced(a, b, a, b);
    expect(await content(b.db)).toEqual(await content(a.db));
    expect(new Set((await a.db.getReviews()).map((r) => r.uid))).toEqual(answers);
    expect(server.rows('reviews')).toHaveLength(answers.size);
    server.pushed.length = 0;
    await synced(a, b);
    expect(server.pushed).toEqual([]);
    for (const d of both) expect((await d.sync.status()).updateNeeded).toBe(false); // nothing was unreadable
  }, 120_000);
});

describe('answers remembered between reads', () => {
  const uids = async (db: AppDb) => (await db.getReviews()).map((r) => r.uid);

  it('include those added here, by an import, by another tab, and after a save that failed', async () => {
    const name = `speed-${++n}`;
    const db = await openAppDb(name);
    const other = await openAppDb(name);
    await db.addReview(answer('p001'));
    expect(await uids(db)).toHaveLength(1);
    const made = Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Data;
    made.reviews = [{ ...answer('p002'), uid: 'imported' }];
    await db.mergeIn(made);
    expect(await uids(db)).toContain('imported');
    await other.addReview({ ...answer('p003'), uid: undefined });
    expect(await uids(db)).toHaveLength(3);
    await expect(db.recordAnswer(answer('p004'), { bad: () => {} } as never)).rejects.toThrow();
    expect(await uids(db)).toHaveLength(3);
    const got = await db.getReviews();
    got.length = 0; // the list handed out is the caller's own
    expect(await uids(db)).toHaveLength(3);
    expect(await db.getReviews()).toEqual((await db.exportAll()).stores.reviews);
    db.close();
    other.close();
  });

  it('are known to a lesson save, whoever added them', async () => {
    const name = `speed-${++n}`;
    const db = await openAppDb(name);
    const other = await openAppDb(name);
    let progress = await db.putProgress(startProgress(1, 1, at));
    const save = async (uid: string) => {
      progress = (await db.recordLessonAnswer(progress, { review: { ...answer('p001'), uid } })).progress;
    };
    await save('one');
    await save('one');
    expect(await uids(db)).toEqual(['one']);
    await other.addReview(answer('p002'));
    const [, theirs] = await other.getReviews();
    await save(theirs!.uid!);
    await save('two');
    await save('two');
    expect(await uids(db)).toEqual(['one', theirs!.uid, 'two']);
    db.close();
    other.close();
  });
});

describe('opening and exporting', () => {
  it('does not read the data again when a safety copy is already there', async () => {
    const kept = new Map<string, string>(); // a browser has localStorage, and Node doesn't
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => { kept.set(key, value); },
    });
    const name = `speed-${++n}`;
    const first = await openAppDb(name);
    await first.addReview(answer('p001'));
    first.close();
    (await openAppDb(name)).close(); // makes the copy
    const read = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    const again = await openAppDb(name);
    expect(read).not.toHaveBeenCalled();
    expect(await again.hasSafetyCopy()).toBe(true);
    again.close();
  });

  it('writes a file without indentation, and still reads an indented one', async () => {
    const blobs: Blob[] = [];
    vi.stubGlobal('document', { createElement: () => ({ click() {}, remove() {} }), body: { append() {} } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => { blobs.push(blob as Blob); return 'blob:x'; });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const db = await openAppDb(`speed-${++n}`);
    await db.addReview(answer('p001'));
    const data = await db.exportAll();
    db.close();
    downloadJson('x.json', data);
    const text = await blobs[0]!.text();
    expect(text).not.toContain('\n');
    const indented = JSON.stringify(data, null, 2);
    expect(parseImport(indented).data).toEqual(parseImport(text).data);
  });
});

describe('what may be left out of a merge', () => {
  let today = 4;
  async function one() {
    today = 4;
    const server = fakeServer();
    server.skip(1000);
    return device(server, () => new Date(2027, 0, today, 12));
  }

  it('still merges an unchanged server row into a copy that has changed here', async () => {
    const a = await one();
    await a.db.putItem({ id: 'p003', extraAccepted: ['a'] });
    await synced(a, a);
    await a.db.putItem({ id: 'p003', extraAccepted: ['b'] });
    await synced(a);
    expect((await a.db.getItems())[0]!.extraAccepted).toEqual(['a', 'b']);
  });

  it('brings back an answer missing here when the table is read from the start', async () => {
    const a = await one();
    await a.db.addReview(answer('p001'));
    await synced(a, a);
    const raw = await openDB(a.name);
    await raw.clear('reviews');
    raw.close();
    today = 5;
    await synced(a);
    expect((await a.db.exportAll()).stores.reviews).toHaveLength(1);
  });
});
