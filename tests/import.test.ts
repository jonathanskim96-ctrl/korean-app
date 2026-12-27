/// <reference types="node" />
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { openDB } from 'idb';
import { describe, expect, it, vi } from 'vitest';
import { lastSafetyCopy, SAFETY_BUILD, SafetyCopyError, saveSafetyCopy } from '../src/backup';
import { startProgress } from '../src/course';
import { openAppDb, readAppData, SCHEMA_VERSION, STORES, UpgradeError, type AppDb, type Store } from '../src/db';
import { ImportError, MAX_BYTES, parseImport, readImportFile } from '../src/importfile';
import { stable, uidOf, type Data } from '../src/merge';
import { createCard, markUsed, type Card } from '../src/schedule';

const TEXT = readFileSync(new URL('./data/v1-export.json', import.meta.url), 'utf8');
const fixture = () => parseImport(TEXT).data;
/** A changed copy of the fixture file, as text. */
function edited(change: (file: any) => void): string {
  const file = JSON.parse(TEXT);
  change(file);
  return JSON.stringify(file);
}

let n = 0;
const fresh = () => `import-${++n}`;
const all = async (db: AppDb) => (await db.exportAll()).stores;
const text = async (db: AppDb) => JSON.stringify({ exportedAt: new Date().toISOString(), ...(await db.exportAll()) });
const copies = async (name: string) => {
  const db = await openDB(`${name}-backup`);
  const count = db.objectStoreNames.contains('copies') ? await db.count('copies') : 0;
  db.close();
  return count;
};
const nothing = Object.fromEntries(STORES.map((s) => [s, { added: 0, updated: 0 }]));

/** The content of an app, apart from what is allowed to differ between devices. */
function content(data: Data) {
  const rows = (store: Store) => (data[store] as any[]).filter((r) => r.key !== 'lastExport').map((r) => {
    if (store in uidOf) return { ...r, id: undefined, uid: uidOf[store as keyof typeof uidOf](r) };
    if (store === 'items') return { ...r, hidden: !!r.hidden, extraAccepted: [...(r.extraAccepted ?? [])].sort() };
    return r;
  });
  return Object.fromEntries(STORES.map((s) => [s, rows(s).map(stable).sort()]));
}

/** An app with its own progress, plus a changed copy of one fixture card. */
async function withProgress(name: string): Promise<AppDb> {
  const db = await openAppDb(name);
  const day = (d: number) => new Date(Date.UTC(2027, 1, d, 12));
  const theirs = fixture().cards as Card[];
  const p001 = theirs.find((c) => c.phraseId === 'p001')!;
  const p002 = theirs.find((c) => c.phraseId === 'p002')!;
  // p001: reviewed here after the file was made. p002: an older copy than the file's.
  await db.recordAnswer({ phraseId: 'p001', at: day(1), correct: false, mode: 'tiles', answer: '' },
    { ...p001, stage: 'understand', tileStreak: 0, fsrs: { ...p001.fsrs, last_review: day(1), reps: 9 } });
  await db.recordAnswer({ phraseId: 'p002', at: new Date(Date.UTC(2027, 0, 1)), correct: true, mode: 'tiles', answer: 'x' },
    { ...p002, tileStreak: 2, fsrs: { ...p002.fsrs, last_review: new Date(Date.UTC(2027, 0, 1)) } });
  await db.putCard(markUsed(createCard('p005', day(1)), day(1)));
  await db.addLesson({ day: '2027-02-01', kind: 'short', minutes: 1 });
  await db.addTalk({ day: '2027-02-01', phraseId: 'p002', used: null });
  await db.putItem({ id: 'p003', extraAccepted: ['여기 답'] });
  await db.putSetting('moment', 'Here');
  return db;
}

describe('importing a version 1 file', () => {
  it('fills an empty app, with real dates', async () => {
    const db = await openAppDb(fresh());
    const file = parseImport(TEXT);
    expect(file.exportedAt).toBeInstanceOf(Date);
    await db.mergeIn(file.data);
    const stores = await all(db);
    const raw = JSON.parse(TEXT).stores;
    for (const s of STORES) expect(stores[s].length, s).toBe((raw[s]?.length ?? 0) - (s === 'settings' ? 1 : 0));
    const cards = stores.cards as Card[];
    expect(cards.every((c) => c.fsrs.due instanceof Date)).toBe(true);
    const p001 = cards.find((c) => c.phraseId === 'p001')!;
    expect([p001.stage, p001.introducedAt, p001.fsrs.last_review].map((v) => (v instanceof Date ? 'date' : v)))
      .toEqual(['used', 'date', 'date']);
    for (const s of ['reviews', 'fixes', 'asks'] as const) {
      expect((stores[s] as any[]).every((r) => r.at instanceof Date && r.uid)).toBe(true);
    }
    expect(await db.getSetting('lastExport')).toBeUndefined();
    expect((await db.getCheckState())!.finished).toBe(true);
    expect(await db.lastSafetyCopy()).toBeUndefined(); // there was nothing to protect
  });

  it('writes nothing the second time', async () => {
    const name = fresh();
    const db = await openAppDb(name);
    await db.mergeIn(fixture());
    const before = await all(db);
    expect(await db.mergeSummary(fixture())).toEqual(nothing);
    expect(await db.mergeIn(fixture())).toEqual(nothing);
    expect(await all(db)).toEqual(before);
    expect(await db.lastSafetyCopy()).toBeUndefined();
  });

  it('adds to existing progress without losing any of it, copying it first', async () => {
    const name = fresh();
    const db = await withProgress(name);
    const before = await all(db);
    const preview = await db.mergeSummary(fixture());
    expect(await db.mergeIn(fixture())).toEqual(preview);
    const after = await all(db);
    expect(after.reviews).toHaveLength(before.reviews.length + 2);
    expect(after.reviews.slice(0, before.reviews.length)).toEqual(before.reviews);
    const card = (id: string) => (after.cards as Card[]).find((c) => c.phraseId === id)!;
    // Newer here: kept, and still Used because the file says so. Newer in the file: taken.
    expect([card('p001').fsrs.reps, card('p001').stage]).toEqual([9, 'used']);
    expect(card('p002').tileStreak).toBe(0);
    expect(card('p005').stage).toBe('used');
    expect((await db.getItems()).find((i) => i.id === 'p003')!.extraAccepted).toEqual(['다른 답', '여기 답']);
    expect((await db.getTalks()).map((t) => t.day)).toEqual(['2027-01-04', '2027-02-01']); // oldest first
    expect(content((await db.lastSafetyCopy())!.stores)).toEqual(content(before));
    expect(await copies(name)).toBe(1);
  });

  it('reaches the same result in either order', async () => {
    const a = await withProgress(fresh());
    const mine = await all(a);
    const b = await openAppDb(fresh());
    await b.mergeIn(fixture());
    await b.mergeIn(parseImport(JSON.stringify({ schemaVersion: 1, stores: mine })).data);
    await a.mergeIn(fixture());
    expect(content(await all(a))).toEqual(content(await all(b)));
  });

  it('changes nothing when an app imports its own export', async () => {
    const db = await withProgress(fresh());
    const before = await all(db);
    expect(await db.mergeIn(parseImport(await text(db)).data)).toEqual(nothing);
    expect(await all(db)).toEqual(before);
  });

  it('keeps each old record recognisable through import and another export', async () => {
    const ids = (data: Data) => Object.fromEntries((Object.keys(uidOf) as (keyof typeof uidOf)[])
      .map((s) => [s, (data[s] as any[]).map((r) => uidOf[s](r)).sort()]));
    const original = ids(fixture());
    expect(original.lessons).toEqual(['v1:l:1:2027-01-04:full']);
    const db = await openAppDb(fresh());
    await db.addLesson({ day: '2027-02-01', kind: 'short', minutes: 1 }); // takes local id 1
    await db.mergeIn(fixture());
    const again = parseImport(await text(db)).data;
    for (const s of Object.keys(original)) expect(ids(again)[s]).toEqual(expect.arrayContaining(original[s]!));
    expect(await db.mergeIn(fixture())).toEqual(nothing);
  });
});

/** The fixture with its starting check still in progress, then changed. */
function unfinished(change: (check: any) => void): string {
  return edited((f) => {
    f.stores.checkState[0].finished = false;
    change(f.stores.checkState[0]);
  });
}

describe('a file that must change nothing', () => {
  const card = (f: any) => f.stores.cards.find((c: any) => c.phraseId === 'p001');
  const bad: [string, string, RegExp?][] = [
    ['bad JSON', TEXT.slice(0, 500)],
    ['wrong shape', '{"hello": 1}'],
    ['a list instead of a store', edited((f) => { f.stores.cards = {}; })],
    ['future version', edited((f) => { f.schemaVersion = 3; }), /Update the app first/],
    ['version 0', edited((f) => { f.schemaVersion = 0; })],
    ['bad date', edited((f) => { card(f).fsrs.due = 'tomorrow'; })],
    ['impossible day', edited((f) => { f.stores.lessons[0].day = '2027-02-30'; })],
    ['bad type', edited((f) => { f.stores.reviews[0].correct = 'yes'; })],
    ['bad enum', edited((f) => { card(f).stage = 'expert'; })],
    ['missing field', edited((f) => { delete f.stores.talks[0].used; })],
    ['unknown setting', edited((f) => { f.stores.settings.push({ key: 'x', value: 1 }); })],
    ['unknown store', edited((f) => { f.stores.extra = []; })],
    ['duplicate key', edited((f) => { f.stores.cards.push(card(f)); })],
    ['duplicate uid', edited((f) => {
      f.stores.reviews[0].uid = 'same';
      f.stores.reviews.push({ ...f.stores.reviews[0], id: 99 });
    })],
    ['an unknown phrase in an unfinished check order', unfinished((c) => { c.order.push('p999'); })],
    ['an unknown phrase in unfinished check ratings', unfinished((c) => { c.ratings.p999 = 'new'; })],
    ['an unknown phrase in unfinished spot checks', unfinished((c) => { c.spot = ['fix-1']; })],
    ['an unknown phrase in unfinished spot results', unfinished((c) => { c.spotResults.p999 = true; })],
    ...(['stability', 'difficulty', 'elapsed_days', 'scheduled_days', 'learning_steps', 'reps', 'lapses'] as const)
      .map((name): [string, string] => [`a negative ${name}`, edited((f) => { card(f).fsrs[name] = -1; })]),
    ['a negative tile streak', edited((f) => { card(f).tileStreak = -1; })],
    ['an infinite number', TEXT.replace(/"stability": [\d.]+/, '"stability": 1e999')],
    ['a built-in phrase replaced', edited((f) => {
      const phrase = f.stores.items.find((i: any) => i.phrase).phrase;
      f.stores.items.push({ id: 'p010', phrase: { ...phrase, id: 'p010' } });
    })],
    ['a built-in phrase replaced from a fix card', edited((f) => { f.stores.items.find((i: any) => i.phrase).phrase.id = 'p010'; })],
  ];
  it.each(bad)('rejects %s', (_name, content, message) => {
    expect(() => parseImport(content)).toThrow(ImportError);
    expect(() => parseImport(content)).toThrow(message ?? /Nothing was changed/);
  });
  it('rejects a file that is too big without reading it', async () => {
    const read = () => Promise.reject(new Error('read'));
    await expect(readImportFile({ size: MAX_BYTES + 1, text: read })).rejects.toThrow(/too big/);
  });
  it('keeps the first of repeated old records, and says how many it left out', async () => {
    const repeatedFile = edited((f) => {
      f.stores.reviews.push({ ...f.stores.reviews[0], id: 98, answer: 'second' }, { ...f.stores.reviews[0], id: 99 });
    });
    const file = parseImport(repeatedFile);
    expect(file.repeated).toBe(2);
    expect(file.data.reviews).toEqual(fixture().reviews);
    expect(parseImport(TEXT).repeated).toBe(0);
    // An app that already holds both copies reports nothing new for its own export.
    const name = fresh();
    const seeded = await version1Database(name, repeatedFile);
    const db = await openAppDb(name);
    expect(await db.mergeIn(parseImport(await text(db)).data)).toEqual(nothing);
    expect((await db.getReviews())).toEqual(seeded.reviews);
  });
  it('keeps a phrase hidden when the other device only accepted an answer for it later', async () => {
    const a = await openAppDb(fresh());
    await a.putItem({ id: 'p001', hidden: true, hiddenAt: Date.now() });
    const b = await openAppDb(fresh());
    await new Promise((done) => setTimeout(done, 5));
    const id = await b.addAsk({ at: new Date(), phraseId: 'p001', answer: '다른 말', status: 'open' });
    await b.acceptAsk({ ...(await b.getAsks())[0]!, id }, { id: 'p001', extraAccepted: ['다른 말'] });
    await a.mergeIn(parseImport(await text(b)).data);
    expect(await a.getItems()).toEqual([expect.objectContaining({ id: 'p001', hidden: true, extraAccepted: ['다른 말'] })]);
  });
  it('accepts unknown phrases in a finished check, and unit ids this build does not have', async () => {
    const source = edited((f) => {
      const check = f.stores.checkState[0];
      check.order.push('u09-i01');
      check.ratings['u09-i01'] = 'new';
      check.spot = ['u09-i01'];
      check.spotResults['u09-i01'] = true;
      const card = f.stores.cards.find((c: any) => c.phraseId === 'p001');
      f.stores.cards.push({ ...card, phraseId: 'u09-i01', confirm: true });
      f.stores.asks.push({ uid: 'unknown-ask', at: '2027-01-04T00:00:00.000Z', phraseId: 'u09-i01', answer: 'a', status: 'open' });
      f.stores.talks.push({ uid: 'unknown-talk', day: '2027-01-04', phraseId: 'u09-i01', used: null });
    });
    const db = await openAppDb(fresh());
    await db.mergeIn(parseImport(source).data);
    expect((await db.getCards()).find((c) => c.phraseId === 'u09-i01')!.confirm).toBe(true);
  });
  it('accepts an unfinished check that names only known phrases', () => {
    expect(() => parseImport(unfinished(() => {}))).not.toThrow();
  });
  it('treats a missing known store as empty', () => {
    expect(parseImport('{"schemaVersion":1,"stores":{}}').data.cards).toEqual([]);
  });
  it('saves nothing when a write fails midway', async () => {
    const db = await withProgress(fresh());
    const before = await all(db);
    const data = fixture();
    data.checkState = [{ ...(data.checkState[0] as object), bad: () => 1 }]; // written last, can't be stored
    await expect(db.mergeIn(data)).rejects.toThrow();
    expect(await all(db)).toEqual(before);
  });
  it('does not merge when the safety copy fails', async () => {
    const name = fresh();
    const db = await withProgress(name);
    const before = await all(db);
    (await openDB(`${name}-backup`, 99)).close(); // the app can no longer open its copies
    await expect(db.mergeIn(fixture())).rejects.toBeInstanceOf(SafetyCopyError);
    expect(await all(db)).toEqual(before);
  });
});

const V1_STORES = STORES.filter((s) => s !== 'progress' && s !== 'rewards');
const version = async (name: string) => {
  const db = await openDB(name);
  const found = db.version;
  db.close();
  return found;
};

/** The database exactly as the first version of the app created it, without using openAppDb. */
async function version1Database(name: string, source = TEXT, extraStore?: string): Promise<Record<string, unknown[]>> {
  const file = JSON.parse(source).stores;
  const date = (v: string | null | undefined) => (v ? new Date(v) : v);
  for (const s of ['reviews', 'fixes', 'asks']) for (const r of file[s]) r.at = date(r.at);
  for (const c of file.cards) {
    c.introducedAt = date(c.introducedAt);
    c.fsrs.due = date(c.fsrs.due);
    if (c.fsrs.last_review) c.fsrs.last_review = date(c.fsrs.last_review);
  }
  const db = await openDB(name, 1, {
    upgrade(d) {
      d.createObjectStore('items', { keyPath: 'id' });
      d.createObjectStore('cards', { keyPath: 'phraseId' });
      for (const s of ['reviews', 'lessons', 'talks', 'fixes', 'asks']) d.createObjectStore(s, { keyPath: 'id', autoIncrement: true });
      d.createObjectStore('settings', { keyPath: 'key' });
      d.createObjectStore('checkState', { keyPath: 'id' });
      if (extraStore) d.createObjectStore(extraStore, { keyPath: 'uid' });
    },
  });
  for (const s of V1_STORES) for (const row of file[s]) await db.add(s, row);
  const seeded = Object.fromEntries(await Promise.all(V1_STORES.map(async (s) => [s, await db.getAll(s)] as const)));
  db.close();
  return seeded;
}

describe('the safety copy for a new release', () => {
  it('is made once when the last copy has no build mark, and not again', async () => {
    const name = fresh();
    const first = await openAppDb(name);
    await first.mergeIn(fixture());
    first.close();
    await saveSafetyCopy(`${name}-backup`, { takenAt: '2027-01-01T00:00:00.000Z', schemaVersion: 2, stores: fixture() });
    expect(await copies(name)).toBe(1);
    const db = await openAppDb(name);
    expect(await copies(name)).toBe(2);
    expect((await lastSafetyCopy(`${name}-backup`))!.build).toBe(SAFETY_BUILD);
    db.close();
    (await openAppDb(name)).close();
    expect(await copies(name)).toBe(2);
  });
});

describe('the safety copy before the new course', () => {
  /** An app with data, whose last safety copy is from the build before the switch. */
  async function fromBuild2() {
    const name = fresh();
    const first = await openAppDb(name);
    await first.mergeIn(fixture());
    const before = stable((await first.exportAll()).stores);
    first.close();
    await saveSafetyCopy(`${name}-backup`,
      { takenAt: '2027-01-01T00:00:00.000Z', schemaVersion: 2, stores: fixture(), build: 2 });
    expect(await copies(name)).toBe(1);
    return { name, before };
  }

  it('is one new copy of the data as it was, and reopening adds none', async () => {
    const { name, before } = await fromBuild2();
    (await openAppDb(name)).close();
    expect(await copies(name)).toBe(2);
    const last = (await lastSafetyCopy(`${name}-backup`))!;
    expect([SAFETY_BUILD, last.build]).toEqual([3, 3]);
    expect(stable(last.stores)).toBe(before);
    (await openAppDb(name)).close();
    expect(await copies(name)).toBe(2);
  });

  it('stops the app, with nothing written, if it cannot be saved', async () => {
    const { name, before } = await fromBuild2();
    const { add } = IDBObjectStore.prototype;
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === 'copies') throw new DOMException('forced', 'QuotaExceededError');
      return add.apply(this, args);
    });
    try {
      await expect(openAppDb(name)).rejects.toBeInstanceOf(SafetyCopyError);
      expect(stable((await readAppData(name)).stores)).toBe(before);
      expect(await copies(name)).toBe(1);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe('a last safety copy that cannot be read', () => {
  /** Data, one old copy, and reads of the last copy that fail until a newer one is added. */
  async function unreadable(refuseNew = false) {
    const name = fresh();
    const first = await openAppDb(name);
    await first.mergeIn(fixture());
    first.close();
    await saveSafetyCopy(`${name}-backup`, { takenAt: '2027-01-01T00:00:00.000Z', schemaVersion: 2, stores: fixture() });
    let bad = true;
    const { openCursor, add } = IDBObjectStore.prototype;
    vi.spyOn(IDBObjectStore.prototype, 'openCursor').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (bad && this.name === 'copies') throw new DOMException('forced', 'DataError');
      return openCursor.apply(this, args);
    });
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === 'copies') {
        if (refuseNew) throw new DOMException('forced', 'QuotaExceededError');
        bad = false;
      }
      return add.apply(this, args);
    });
    return name;
  }
  const takenAt = async (name: string) => {
    const db = await openDB(`${name}-backup`);
    const rows = await db.getAll('copies');
    db.close();
    return rows.map((c) => c.takenAt as string);
  };

  it('is followed by one new copy, and the app opens', async () => {
    try {
      const name = await unreadable();
      (await openAppDb(name)).close();
      expect(await copies(name)).toBe(2);
      expect((await takenAt(name))[0]).toBe('2027-01-01T00:00:00.000Z'); // the old one stays
      (await openAppDb(name)).close();
      expect(await copies(name)).toBe(2); // the new one is the last now
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('still stops the app if the new copy cannot be saved', async () => {
    try {
      const name = await unreadable(true);
      await expect(openAppDb(name)).rejects.toBeInstanceOf(SafetyCopyError);
      expect(await takenAt(name)).toEqual(['2027-01-01T00:00:00.000Z']);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe('a version 1 database', () => {
  it('is copied, then upgraded with every old row unchanged', async () => {
    const name = fresh();
    const seeded = await version1Database(name);
    const db = await openAppDb(name);
    expect(await all(db)).toEqual({ ...seeded, progress: [], rewards: [] });
    const copy = (await lastSafetyCopy(`${name}-backup`))!;
    expect([copy.schemaVersion, copy.stores]).toEqual([1, seeded]);
    db.close();
    expect(await version(name)).toBe(2);
    (await openAppDb(name)).close();
    expect(await copies(name)).toBe(1); // nothing left to upgrade
  });
  it('is copied again before the upgrade, even if an earlier copy exists', async () => {
    const name = fresh();
    const seeded = await version1Database(name);
    await saveSafetyCopy(`${name}-backup`, { takenAt: '2027-01-01T00:00:00.000Z', schemaVersion: 1, stores: fixture() });
    (await openAppDb(name)).close();
    expect(await copies(name)).toBe(2);
    expect((await lastSafetyCopy(`${name}-backup`))!.stores).toEqual(seeded);
  });
  it('says the upgrade failed, stays at version 1, and can still be exported', async () => {
    const name = fresh();
    // A store already in the way makes the real upgrade step fail.
    const seeded = await version1Database(name, TEXT, 'progress');
    await expect(openAppDb(name)).rejects.toBeInstanceOf(UpgradeError);
    expect(await version(name)).toBe(1);
    const out = await readAppData(name);
    expect(out.stores).toMatchObject(seeded);
    expect(parseImport(JSON.stringify(out)).data.cards).toHaveLength(101);
  });
  it('reads for export without creating a missing database', async () => {
    const name = fresh();
    await expect(readAppData(name)).rejects.toThrow(/no data/);
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(name);
  });
  const damaged: [string, (name: string) => Promise<void>][] = [
    ['cannot be opened', async (name) => { (await openDB(name, 99)).close(); }],
    ['has lost its store', async (name) => { (await openDB(name, 1)).close(); }],
    ['can be read but not written', async (name) => {
      // A store that refuses every copy: it needs a key the copies don't have.
      (await openDB(name, 1, { upgrade(d) { d.createObjectStore('copies', { keyPath: 'missing' }); } })).close();
    }],
  ];
  it.each(damaged)('is not written if the safety copy %s, but can still be exported', async (_what, damage) => {
    const name = fresh();
    const seeded = await version1Database(name);
    await damage(`${name}-backup`);
    await expect(openAppDb(name)).rejects.toBeInstanceOf(SafetyCopyError);
    expect(await version(name)).toBe(1); // not upgraded without a copy
    const out = await readAppData(name);
    expect(out).toEqual({ schemaVersion: 1, stores: seeded });
    expect(parseImport(JSON.stringify(out)).data.cards).toHaveLength(101);
  });
});

describe('a hidden reading or explanation', () => {
  it('survives export and import', async () => {
    const a = await openAppDb(fresh());
    await a.putItem({ id: 'text:u03-read-2', hidden: true, hiddenAt: 5 });
    const b = await openAppDb(fresh());
    await b.mergeIn(parseImport(await text(a)).data);
    expect(await b.getItems()).toEqual(await a.getItems());
    expect(await b.getItems()).toMatchObject([{ id: 'text:u03-read-2', hidden: true, hiddenAt: 5 }]);
  });
});

describe('a file that replaces a lesson with an answer waiting', () => {
  it('saves the answer with the merge, once, and leaves the card alone', async () => {
    const db = await openAppDb(fresh());
    const when = new Date(2027, 0, 4, 9);
    const card = createCard('p001', when);
    await db.putCard(card);
    const pending = {
      uid: 'held-import', id: 'p001', answer: '가', correct: false, mode: 'tiles' as const, at: when.getTime(),
      confirm: false, introduced: false,
    };
    const started = { ...startProgress(1, 2, when), step: 'review' as const, pending };
    const saved = await db.putProgress(started);
    const file = parseImport(JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      stores: { progress: [{ ...saved, step: 'read', pending: undefined, version: 'other' }] },
    }));
    expect((await db.mergeSummary(file.data)).reviews).toEqual({ added: 1, updated: 0 });
    await db.mergeIn(file.data);
    await db.mergeIn(file.data);
    expect((await db.getLessonProgress('u01-l2'))!.step).toBe('read');
    expect(await db.getReviews()).toMatchObject([{ uid: 'held-import', phraseId: 'p001', correct: false, answer: '가' }]);
    expect(await db.getCards()).toEqual([card]);
  });
});
