/// <reference types="node" />
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { advanceStep, startProgress } from '../src/course';
import { openAppDb, SCHEMA_VERSION, STORES, type AppDb } from '../src/db';
import { parseImport } from '../src/importfile';
import { stable, uidOf } from '../src/merge';
import { createCard } from '../src/schedule';
import { readConfig } from '../src/sync/config';
import { createSync, type SyncOptions } from '../src/sync/engine';
import { isPublicKey } from '../src/sync/key';
import { TABLES } from '../src/sync/tables';
import { fakeServer } from './fake-adapter';

const fixture = () => parseImport(readFileSync(new URL('./data/v1-export.json', import.meta.url), 'utf8')).data;
const HOST = 'https://example.invalid';
let n = 0;

async function device(server: ReturnType<typeof fakeServer>, options: Partial<SyncOptions> = {}, signIn = true) {
  const name = `sync-${++n}`;
  const db = await openAppDb(name);
  const make = () => createSync({ db, adapter: server.adapter, host: HOST, stateName: `${name}-sync`, ...options });
  const sync = make();
  if (signIn) await sync.signIn('learner@example.invalid', 'right');
  return { name, db, sync, make };
}

/** What two devices should agree on. */
async function content(db: AppDb) {
  const { stores } = await db.exportAll();
  return Object.fromEntries(STORES.map((s) => [s, (stores[s] as any[])
    .filter((r) => r.key !== 'lastExport')
    .map((r) => stable(s in uidOf ? { ...r, id: undefined, uid: uidOf[s as keyof typeof uidOf](r) } : r))
    .sort()]));
}
const copies = async (name: string) => {
  // Made the same way the app makes it, so that looking doesn't leave an empty database behind.
  const db = await openDB(`${name}-backup`, 1, { upgrade(d) { d.createObjectStore('copies', { autoIncrement: true }); } });
  const count = await db.count('copies');
  db.close();
  return count;
};
const at = (d: number) => new Date(Date.UTC(2027, 0, d, 12));
const review = (phraseId: string, d = 1) => ({ phraseId, at: at(d), correct: true, mode: 'tiles' as const, answer: phraseId });

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('configuration', () => {
  const jwt = (role: string) => `a.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.c`;

  it('is off unless both values are given', () => {
    expect(readConfig('', '')).toBeNull();
    expect(readConfig(HOST, '')).toBeNull();
    expect(readConfig('', 'sb_publishable_x')).toBeNull();
    expect(readConfig(`${HOST}/`, 'sb_publishable_x')).toEqual({ url: HOST, key: 'sb_publishable_x' });
    expect(readConfig('http://example.invalid', 'sb_publishable_x')).toBeNull();
    expect(readConfig('not an address', 'sb_publishable_x')).toBeNull();
  });

  it('refuses any key that is not public', () => {
    expect(isPublicKey('sb_publishable_x')).toBe(true);
    expect(isPublicKey(jwt('anon'))).toBe(true);
    for (const key of ['sb_secret_x', jwt('service_role'), 'service_role', 'a.b.c', 'anything']) {
      expect(isPublicKey(key), key).toBe(false);
      expect(readConfig(HOST, key), key).toBeNull();
    }
  });

  it('sends nothing while unconfigured', async () => {
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    expect(readConfig('', '')).toBeNull();
    const db = await openAppDb(`sync-${++n}`);
    await db.mergeIn(fixture());
    await db.recordAnswer(review('p001'), createCard('p001', at(1)));
    await db.saveFix({ at: at(1), meant: 'm', said: '', better: '말', type: 'pronunciation', style: 'C' });
    await db.exportAll();
    expect(send).not.toHaveBeenCalled();
  });

  it('gives every store its own table', () => {
    expect(Object.keys(TABLES).sort()).toEqual([...STORES].sort());
    expect(new Set(Object.values(TABLES).map((t) => t.table)).size).toBe(STORES.length);
    expect(STORES.filter((s) => TABLES[s].addOnly)).toEqual(STORES.filter((s) => ['reviews', 'rewards'].includes(s as string)));
  });
});

describe('sync', () => {
  it('brings two devices to the same content, and then has nothing to send', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await a.db.mergeIn(fixture());
    await a.db.putSetting('lastExport', '2027-01-01');
    await b.db.recordAnswer(review('p007', 3), createCard('p007', at(3)));
    await b.db.putItem({ id: 'p003', extraAccepted: ['하나'] });

    for (const d of [a, b, a]) expect(await d.sync.run()).toBe('synced');
    expect(await content(b.db)).toEqual(await content(a.db));
    expect(server.rows('settings').map((r) => r.key)).not.toContain('lastExport');
    expect(await b.db.getSetting('lastExport')).toBeUndefined();
    expect(server.pushed.filter((p) => p.kind === 'update').map((p) => p.table)).not.toContain('reviews');

    server.pushed.length = 0;
    for (const d of [a, b, a, b]) await d.sync.run();
    expect(server.pushed).toEqual([]);
    expect((await a.sync.status()).lastSync).toBeTruthy();
  });

  it('settles items that differ only in ways the merge ignores', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await a.db.putItem({ id: 'p003', extraAccepted: ['나', '가'] });
    await b.db.putItem({ id: 'p003', extraAccepted: ['가', '나'] });
    for (const d of [a, b, a, b]) await d.sync.run();
    server.pushed.length = 0;
    for (const d of [a, b, a, b]) await d.sync.run();
    expect(server.pushed.filter((p) => p.table === 'items')).toEqual([]);
  });

  it('sends what was done offline once the connection is back', async () => {
    quiet();
    const server = fakeServer();
    const a = await device(server);
    server.offline = true;
    await a.db.recordAnswer(review('p001'), createCard('p001', at(1)));
    expect(await a.sync.run()).toBe('failed');
    expect((await a.sync.status()).failed).toBe(true);
    server.offline = false;
    expect(await a.sync.run()).toBe('synced');
    expect(server.rows('reviews')).toHaveLength(1);
    expect(server.rows('cards')).toHaveLength(1);
    expect((await a.sync.status()).failed).toBe(false);
  });

  it('never sends a changed copy of an answer the server already has', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    await a.sync.run();
    const [row] = server.rows('reviews');
    server.put('reviews', row!.key, { ...(row!.data as object), answer: 'other' });
    server.pushed.length = 0;
    await a.sync.run();
    expect(server.pushed.filter((p) => p.table === 'reviews')).toEqual([]);
  });

  it('retries a push that stopped partway, with no duplicates', async () => {
    quiet();
    const server = fakeServer();
    const a = await device(server);
    for (let i = 0; i < 450; i++) await a.db.addReview(review(`p${i}`));
    server.pushesLeft = 2; // the settings, and one batch of answers
    expect(await a.sync.run()).toBe('failed');
    const sent = server.rows('reviews').length;
    expect(sent).toBeGreaterThan(0);
    expect(sent).toBeLessThan(450);
    server.pushesLeft = Infinity;
    server.pushed.length = 0;
    expect(await a.sync.run()).toBe('synced');
    expect(server.rows('reviews')).toHaveLength(450);
    expect(server.pushed.filter((p) => p.table === 'reviews').flatMap((p) => p.keys)).toHaveLength(450 - sent);
    expect((await a.db.getReviews())).toHaveLength(450);
  });

  it('reads every page, even from a server with small pages', async () => {
    const server = fakeServer();
    const a = await device(server);
    for (let i = 0; i < 25; i++) await a.db.addReview(review(`p${i}`));
    await a.sync.run();
    server.maxRows = 10;
    const b = await device(server);
    expect(await b.sync.run()).toBe('synced');
    expect(await b.db.getReviews()).toHaveLength(25);
  });

  it('changes nothing when a pull fails', async () => {
    quiet();
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    const before = await content(a.db);
    server.offline = true;
    expect(await a.sync.run()).toBe('failed');
    expect(await content(a.db)).toEqual(before);
    expect(server.pushed).toEqual([]);
  });

  it('skips a row it cannot read, syncs the rest, and never overwrites it', async () => {
    const server = fakeServer();
    const a = await device(server);
    const good = { uid: 'x', phraseId: 'p002', at: at(2), correct: true, mode: 'tiles', answer: '' };
    const newer = { key: 'moment', value: { from: 'a newer app' }, updatedAt: 1 };
    server.put('settings', 'moment', newer);
    server.put('reviews', 'x', { ...good, mode: 'telepathy' });
    server.put('reviews', 'z', { ...good, uid: 'not-z' }); // filed under the wrong key
    server.put('talks', 'y', { uid: 'y', day: '2027-01-01', phraseId: 'p001', used: null });
    await a.db.putSetting('moment', 'Here');
    await a.db.addReview(review('p001'));

    expect(await a.sync.run()).toBe('synced');
    expect(await a.db.getTalks()).toHaveLength(1);
    expect(await a.db.getReviews()).toHaveLength(1);
    expect(await a.db.getSetting('moment')).toBe('Here');
    expect(server.rows('reviews').map((r) => r.key)).toHaveLength(3);
    expect(server.rows('settings').find((r) => r.key === 'moment')!.data).toEqual(newer);
    expect((await a.sync.status()).updateNeeded).toBe(true);

    // Still refused after many later rows, so it is read again once it can be.
    server.skip(5000);
    await a.sync.run();
    server.put('settings', 'skipDays', { key: 'skipDays', value: 3, updatedAt: 5 });
    server.put('reviews', 'x', good);
    server.put('reviews', 'z', { ...good, uid: 'z' });
    server.put('settings', 'moment', { key: 'moment', value: 'There', updatedAt: 9e12 });
    expect(await a.sync.run()).toBe('synced');
    expect(await a.db.getReviews()).toHaveLength(3);
    expect(await a.db.getSetting('moment')).toBe('There');
    expect((await a.sync.status()).updateNeeded).toBe(false);
  });

  it('reads everything once a day, to find rows that were saved late', async () => {
    const server = fakeServer();
    let today = new Date(2027, 0, 4, 12);
    const a = await device(server, { now: () => today });
    server.skip(5000);
    await a.db.addReview(review('p001'));
    await a.sync.run();
    await a.sync.run(); // moves the cursor past the answer just sent
    server.putLate('reviews', 'late', { uid: 'late', phraseId: 'p002', at: at(2), correct: true, mode: 'tiles', answer: '' }, 3);
    await a.sync.run();
    expect(await a.db.getReviews()).toHaveLength(1);
    today = new Date(2027, 0, 5, 12);
    await a.sync.run();
    expect(await a.db.getReviews()).toHaveLength(2);
  });

  it('waits to apply while another screen is showing, keeping the cursor', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    await a.sync.run();
    let showingHome = false;
    const changed = vi.fn();
    const b = await device(server, { canApply: () => showingHome, changed });
    await b.db.putSetting('moment', 'Here');
    server.pushed.length = 0;
    expect(await b.sync.run()).toBe('deferred');
    expect(await b.db.getReviews()).toEqual([]);
    expect(await copies(b.name)).toBe(0);
    expect(server.pushed).toEqual([]);
    expect(changed).not.toHaveBeenCalled();
    showingHome = true;
    expect(await b.sync.run()).toBe('synced');
    expect(await b.db.getReviews()).toHaveLength(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('writes nothing if the screen changes while the merge is being prepared', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    await a.sync.run();
    let asked = 0;
    const b = await device(server, { canApply: () => ++asked === 1 });
    expect(await b.sync.run()).toBe('deferred');
    expect(await b.db.getReviews()).toEqual([]);
  });

  it('takes one safety copy a day, before the first merge that changes something', async () => {
    const server = fakeServer();
    const a = await device(server);
    let today = new Date(2027, 0, 4, 12);
    const b = await device(server, { now: () => today });
    await b.db.putSetting('moment', 'Here');
    const arrive = async (id: string) => {
      await a.db.addReview(review(id));
      await a.sync.run();
      await b.sync.run();
    };
    await b.sync.run();
    expect(await copies(b.name)).toBe(0); // nothing came in
    await arrive('p001');
    await arrive('p002');
    expect(await copies(b.name)).toBe(1);
    today = new Date(2027, 0, 5, 12);
    await arrive('p003');
    expect(await copies(b.name)).toBe(2);
    await b.db.mergeIn(fixture()); // Import still copies every time
    expect(await copies(b.name)).toBe(3);
  });

  it('merges nothing if the safety copy fails', async () => {
    quiet();
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    await a.sync.run();
    const b = await device(server);
    await b.db.putSetting('moment', 'Here');
    // A safety copy store from a newer version can't be opened.
    (await openDB(`${b.name}-backup`, 99)).close();
    expect(await b.sync.run()).toBe('failed');
    expect(await b.db.getReviews()).toEqual([]);
  });

  it('refreshes an expired token, both before and during a run', async () => {
    const server = fakeServer();
    server.lifetime = 1000;
    const a = await device(server);
    server.lifetime = 3_600_000;
    expect(await a.sync.run()).toBe('synced');
    expect(server.refreshes).toBe(1);
    server.expireTokens();
    expect(await a.sync.run()).toBe('synced');
    expect(server.refreshes).toBe(2);
  });

  it('asks for sign-in when a refresh is refused, and keeps the data', async () => {
    const server = fakeServer();
    const changed = vi.fn();
    const a = await device(server, { changed });
    await a.db.addReview(review('p001'));
    const before = await content(a.db);
    server.expireTokens();
    server.rejectRefresh = true;
    expect(await a.sync.run()).toBe('signedOut');
    expect(await a.sync.status()).toMatchObject({ email: null, needsSignIn: true });
    expect(changed).toHaveBeenCalled();
    expect(await content(a.db)).toEqual(before);
    server.rejectRefresh = false;
    await a.sync.signIn('learner@example.invalid', 'right');
    expect(await a.sync.run()).toBe('synced');
    expect(server.rows('reviews')).toHaveLength(1);
  });

  it('keeps everything on sign out, and remembers the sign-in across restarts', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    expect(await a.make().run()).toBe('synced');
    const before = await content(a.db);
    await a.sync.signOut();
    server.pulls = 0;
    expect(await a.sync.run()).toBe('signedOut');
    expect(server.pulls).toBe(0);
    expect(await content(a.db)).toEqual(before);
  });

  it('stays with the first account it synced with', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    await a.sync.run();
    server.put('talks', 'theirs', { uid: 'theirs', day: '2027-01-01', phraseId: 'p001', used: null }, 'second@example.invalid');
    const before = await content(a.db);
    await a.sync.signOut();
    server.pushed.length = 0;

    const refused = await a.sync.signIn('second@example.invalid', 'right').catch((e: unknown) => e);
    expect(refused).toMatchObject({ name: 'WrongAccountError', email: 'learner@example.invalid' });
    expect(await a.sync.run()).toBe('signedOut');
    expect(server.pushed).toEqual([]);
    expect(server.rows('reviews', 'second@example.invalid')).toEqual([]);
    expect(await content(a.db)).toEqual(before);
    // Still refused after a restart.
    await expect(a.make().signIn('second@example.invalid', 'right')).rejects.toThrow();

    await a.sync.signIn('learner@example.invalid', 'right');
    expect(await a.sync.run()).toBe('synced');
  });

  it('is not tied to an account that nothing was ever exchanged with', async () => {
    quiet();
    const server = fakeServer();
    const a = await device(server);
    server.offline = true;
    await a.sync.run();
    server.offline = false;
    await a.sync.signOut();
    await a.sync.signIn('second@example.invalid', 'right');
    expect(await a.sync.run()).toBe('synced');
  });

  it("does not send this device's data to another project's account", async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    await a.sync.run();
    const before = await content(a.db);
    await a.sync.signOut();

    // The build now points somewhere else. The same email there is a different account.
    const other = fakeServer('other-');
    const moved = createSync({ db: a.db, adapter: other.adapter, host: 'https://other.invalid', stateName: `${a.name}-sync` });
    await expect(moved.signIn('learner@example.invalid', 'right')).rejects.toMatchObject({ name: 'WrongAccountError' });
    expect(await moved.run()).toBe('signedOut');
    expect(other.pushed).toEqual([]);
    expect(await content(a.db)).toEqual(before);

    // The same account under a new address is still welcome.
    const renamed = createSync({ db: a.db, adapter: server.adapter, host: 'https://renamed.invalid', stateName: `${a.name}-sync` });
    await renamed.signIn('learner@example.invalid', 'right');
    expect(await renamed.run()).toBe('synced');
  });

  it('ignores a sign-in made for another address', async () => {
    const server = fakeServer();
    const a = await device(server);
    const elsewhere = createSync({ db: a.db, adapter: server.adapter, host: 'https://other.invalid', stateName: `${a.name}-sync` });
    expect(await elsewhere.run()).toBe('signedOut');
  });

  it('refuses a wrong password and stays signed out', async () => {
    const server = fakeServer();
    const a = await device(server, {}, false);
    await expect(a.sync.signIn('learner@example.invalid', 'wrong')).rejects.toThrow();
    expect(await a.sync.status()).toMatchObject({ email: null, needsSignIn: false });
  });

  it('runs one at a time', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.addReview(review('p001'));
    const first = a.sync.run();
    const second = a.sync.run();
    expect(second).toBe(first);
    await first;
    expect(server.rows('reviews')).toHaveLength(1);
    expect(server.pushed.filter((p) => p.table === 'reviews')).toHaveLength(1);
  });
});

describe('a push that meets newer server rows', () => {
  const day = (d: number) => new Date(Date.UTC(2027, 1, d, 12));
  const card = (d: number, stage: 'recall' | 'used' = 'recall') => {
    const made = createCard('p001', day(1));
    return { ...made, stage, fsrs: { ...made.fsrs, last_review: day(d), reps: d } };
  };

  it("keeps the other device's values, even if that device never comes back", async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await a.db.putCard(card(1));
    await a.db.addTalk({ day: '2027-02-01', phraseId: 'p001', used: null });
    await a.db.addAsk({ at: day(1), phraseId: 'p001', answer: 'x', status: 'open' });
    await a.db.putItem({ id: 'p003' });
    await a.sync.run();
    await b.sync.run();

    // B changes each of them, a little.
    await b.db.putCard(card(2));
    await b.db.putTalk({ ...(await b.db.getTalks())[0]!, id: (await b.db.getTalks())[0]!.id!, used: false });
    await b.db.putAsk({ ...(await b.db.getAsks())[0]!, id: (await b.db.getAsks())[0]!.id!, status: 'no' });
    await b.db.putItem({ id: 'p003', extraAccepted: ['비'] });
    // A changes them further.
    await a.db.putCard(card(3, 'used'));
    await a.db.putTalk({ ...(await a.db.getTalks())[0]!, id: (await a.db.getTalks())[0]!.id!, used: true });
    await a.db.putAsk({ ...(await a.db.getAsks())[0]!, id: (await a.db.getAsks())[0]!.id!, status: 'ok' });
    await a.db.putItem({ id: 'p003', hidden: true, hiddenAt: 5, extraAccepted: ['에이'] });

    // B has pulled. Before it writes anything, A syncs.
    server.beforeWrite = async () => { server.beforeWrite = undefined; await a.sync.run(); };
    expect(await b.sync.run()).toBe('synced');

    const c = await device(server);
    await c.sync.run();
    const [got] = await c.db.getCards();
    expect([got!.stage, got!.fsrs.reps]).toEqual(['used', 3]);
    expect((await c.db.getTalks()).map((t) => t.used)).toEqual([true]);
    expect((await c.db.getAsks()).map((x) => x.status)).toEqual(['ok']);
    const item = (await c.db.getItems()).find((i) => i.id === 'p003')!;
    expect(item.hidden).toBe(true);
    expect(item.extraAccepted).toEqual(['비', '에이']);
    expect(await content(b.db)).toEqual(await content(c.db));
  });

  it('does not overwrite a row another device added first', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await a.db.putCard(card(3));
    await b.db.putCard(card(2));
    server.beforeWrite = async () => { server.beforeWrite = undefined; await a.sync.run(); };
    expect(await b.sync.run()).toBe('synced');
    expect((server.rows('cards')[0]!.data as { fsrs: { reps: number } }).fsrs.reps).toBe(3);
    expect((await b.db.getCards())[0]!.fsrs.reps).toBe(3);
  });

  it('gives up after a few tries and finishes on a later run', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.db.putCard(card(1));
    await a.sync.run();
    await a.db.putCard(card(2));
    let times = 0;
    const theirs = () => server.rows('cards')[0]!;
    server.beforeWrite = () => { times++; server.put('cards', 'p001', theirs().data); };
    expect(await a.sync.run()).toBe('failed');
    expect(times).toBe(3);
    expect((theirs().data as { fsrs: { reps: number } }).fsrs.reps).toBe(1);
    server.beforeWrite = undefined;
    expect(await a.sync.run()).toBe('synced');
    expect((theirs().data as { fsrs: { reps: number } }).fsrs.reps).toBe(2);
  });
});

describe('the course on two devices', () => {
  const noon = (d: number) => new Date(2027, 2, d, 12);
  /** Lesson 2, moved to its last step. */
  async function upToTake(db: AppDb, d: number) {
    // A copy that arrived through sync is saved over as it is now.
    const version = (await db.getLessonProgress('u01-l2'))?.version;
    let progress = { ...startProgress(1, 2, noon(d)), ...(version ? { version } : {}) };
    while (progress.step !== 'take') progress = advanceStep(progress, noon(d));
    await db.putProgress(progress);
  }
  const lesson = async (db: AppDb) => (await db.getLessonProgress('u01-l2'))!;
  const settle = async (...devices: { sync: { run: () => Promise<string> } }[]) => {
    for (const d of [...devices, ...devices]) expect(await d.sync.run()).toBe('synced');
  };

  it('shares lessons and coffee fund entries', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await upToTake(a.db, 1);
    expect(await a.db.completeLesson(await lesson(a.db), noon(1))).toMatchObject({ status: 'completed' });
    await a.db.addSpend(100, 'tea', noon(1));
    await b.db.putProgress(startProgress(1, 3, noon(2)));
    await settle(a, b);
    expect(await content(b.db)).toEqual(await content(a.db));
    expect((await b.db.getRewards()).map((r) => [r.kind, r.cents])).toEqual([['earned', 300], ['spent', 100]]);
    expect((await a.db.getProgress()).map((p) => p.uid).sort()).toEqual(['u01-l2', 'u01-l3']);
    expect(server.rows('progress')).toHaveLength(2);
    expect(server.rows('rewards')).toHaveLength(2);
    expect(server.pushed.filter((p) => p.kind === 'update').map((p) => p.table)).not.toContain('rewards');
  });

  it('lets each device keep its own reward row for a lesson both finished offline', async () => {
    quiet();
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await settle(a, b);
    server.offline = true;
    await upToTake(a.db, 1);
    await a.db.completeLesson(await lesson(a.db), noon(1));
    await upToTake(b.db, 2);
    await b.db.completeLesson(await lesson(b.db), noon(2));
    server.offline = false;
    await settle(a, b);

    const days = async (db: AppDb) => (await db.getRewards()).map((r) => r.day);
    expect(await days(a.db)).toEqual(['2027-03-01']);
    expect(await days(b.db)).toEqual(['2027-03-02']);
    expect(server.rows('rewards')).toHaveLength(1);
    // The later completion is the one both keep.
    expect([(await lesson(a.db)).completedDay, (await lesson(b.db)).completedDay]).toEqual(['2027-03-02', '2027-03-02']);
    const c = await device(server);
    await c.sync.run();
    expect(await days(c.db)).toEqual(['2027-03-01']);
    // Neither keeps trying to send its own version.
    server.pushed.length = 0;
    await settle(a, b);
    expect(server.pushed).toEqual([]);
  });

  it('continues on one device a lesson half done on the other', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    const started = { ...startProgress(1, 2, noon(1)), step: 'new' as const, newIds: ['p001', 'p002'], newDone: ['p001'] };
    const { progress: saved } = await a.db.recordLessonAnswer(started, { card: createCard('p001', noon(1)), minutes: 2 });
    await settle(a, b);
    expect(await lesson(b.db)).toEqual(saved);
    const { progress: more } = await b.db.recordLessonAnswer(
      { ...(await lesson(b.db)), newDone: ['p001', 'p002'], updatedAt: noon(2) },
      { card: createCard('p002', noon(2)), minutes: 1 });
    await settle(b, a);
    expect(await lesson(a.db)).toEqual(more);
    expect(await a.db.getCards()).toHaveLength(2);
    let next = advanceStep(await lesson(a.db), noon(3));
    while (next.step !== 'take') next = advanceStep(next, noon(3));
    await a.db.putProgress(next);
    await a.db.completeLesson(await lesson(a.db), noon(3));
    await settle(a, b);
    expect((await lesson(b.db)).completedDay).toBe('2027-03-03');
  });

  it('holds back what arrives in the middle of a lesson', async () => {
    const server = fakeServer();
    const a = await device(server);
    let inLesson = false;
    const b = await device(server, { canApply: () => !inLesson });
    const started = { ...startProgress(1, 2, noon(1)), step: 'new' as const };
    const saved = await b.db.putProgress(started);
    await settle(b, a);
    await upToTake(a.db, 2);
    await a.db.completeLesson(await lesson(a.db), noon(2));
    await a.sync.run();

    inLesson = true;
    expect(await b.sync.run()).toBe('deferred');
    expect(await lesson(b.db)).toEqual(saved);
    // The lesson in front of the user carries on.
    await b.db.recordLessonAnswer({ ...saved, updatedAt: noon(2) });
    inLesson = false;
    await settle(b, a);
    expect((await lesson(b.db)).completedDay).toBe('2027-03-02');
    expect((await lesson(a.db)).completedDay).toBe('2027-03-02');
  });
});

describe('lesson progress through sync', () => {
  const noon = (d: number) => new Date(2027, 2, d, 12);
  const pending = {
    uid: 'held-1', id: 'p001', answer: '가', correct: false, mode: 'tiles' as const, at: noon(1).getTime(),
    confirm: true, introduced: true,
  };
  const row = (more: object = {}) => ({ ...startProgress(1, 2, noon(1)), ...more });
  const lesson = async (db: AppDb) => (await db.getLessonProgress('u01-l2'))!;

  it('keeps every field, and lets the next save follow a pull that changed the row', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    const first = await a.db.putProgress(row({ step: 'new' as const }));
    await a.sync.run();
    await b.sync.run();
    const full = await a.db.putProgress({
      ...first, updatedAt: noon(2), check: { answers: { 'u01-i01': true }, secondsUsed: 9 }, newIds: ['p001'],
      pending, introPages: 2, ruleSeen: true, exampleFor: 'p001', quizMissed: ['p002'], disputed: ['p003'],
    });
    await a.sync.run();
    await b.sync.run();
    expect(await lesson(b.db)).toEqual(full);
    // A screen still holding the copy from before the pull is refused once, and a fresh read saves.
    await expect(b.db.putProgress({ ...first, updatedAt: noon(3) })).rejects.toMatchObject({ name: 'StaleLessonError' });
    const next = await b.db.putProgress({ ...(await lesson(b.db)), pending: undefined, updatedAt: noon(3) });
    await b.db.putProgress({ ...next, updatedAt: noon(4) });
    await b.sync.run();
    await a.sync.run();
    expect((await lesson(a.db)).updatedAt).toEqual(noon(4));
    expect((await lesson(a.db)).pending).toBeUndefined();
  });

  it.each(['the waiting answer', 'the further lesson'])(
    'saves a waiting answer that is replaced, when %s reaches the server first', async (first) => {
      const server = fakeServer();
      const a = await device(server);
      const b = await device(server);
      const made = createCard('p001', noon(1));
      await a.db.putCard(made);
      await a.db.putProgress(row({ step: 'review' as const, pending }));
      await b.db.putProgress(row({ step: 'read' as const, updatedAt: noon(2) }));
      for (const d of first === 'the waiting answer' ? [a, b, a, b] : [b, a, b, a]) expect(await d.sync.run()).toBe('synced');
      for (const d of [a, b]) {
        expect((await lesson(d.db)).step).toBe('read');
        expect(await d.db.getReviews()).toMatchObject([
          { uid: 'held-1', phraseId: 'p001', correct: false, answer: '가', context: 'review', confirm: true },
        ]);
        expect(await d.db.getCards()).toEqual([made]);
      }
      expect(server.rows('reviews')).toHaveLength(1);
    });
});

describe('a damaged storage version on the server', () => {
  it.each([
    ['text', { key: 'dataVersion', value: 'three' }], ['no value', { key: 'dataVersion' }], ['nothing', null],
  ])('is repaired: %s', async (_what, damaged) => {
    const server = fakeServer();
    server.put('settings', 'dataVersion', damaged);
    const a = await device(server);
    expect(await a.sync.run()).toBe('synced');
    expect((await a.sync.status()).updateNeeded).toBe(false);
    expect(server.rows('settings').find((r) => r.key === 'dataVersion')!.data).toEqual({ key: 'dataVersion', value: SCHEMA_VERSION });
    server.pushed.length = 0;
    await a.sync.run();
    expect(server.pushed).toEqual([]);
  });
});

describe('devices on different versions', () => {
  it('writes its storage version where an older build will see it', async () => {
    const server = fakeServer();
    const a = await device(server);
    await a.sync.run();
    expect(server.rows('settings').find((r) => r.key === 'dataVersion')!.data).toEqual({ key: 'dataVersion', value: SCHEMA_VERSION });
    // It is only for the server: it is not one of this device's settings.
    expect((await a.db.exportAll()).stores.settings.map((s: any) => s.key)).not.toContain('dataVersion');
    server.pushed.length = 0;
    await a.sync.run();
    expect(server.pushed).toEqual([]);
  });

  it('says to update when a newer version has been writing, and syncs the rest', async () => {
    const server = fakeServer();
    const newer = { key: 'dataVersion', value: SCHEMA_VERSION + 1 };
    server.put('settings', 'dataVersion', newer);
    const a = await device(server);
    await a.db.addReview(review('p001'));
    expect(await a.sync.run()).toBe('synced');
    expect((await a.sync.status()).updateNeeded).toBe(true);
    expect(server.rows('reviews')).toHaveLength(1);
    expect(server.rows('settings').find((r) => r.key === 'dataVersion')!.data).toEqual(newer);
  });

  it('raises the version an older build left', async () => {
    const server = fakeServer();
    server.put('settings', 'dataVersion', { key: 'dataVersion', value: 1 });
    const a = await device(server);
    await a.sync.run();
    expect((await a.sync.status()).updateNeeded).toBe(false);
    expect(server.rows('settings').find((r) => r.key === 'dataVersion')!.data).toEqual({ key: 'dataVersion', value: SCHEMA_VERSION });
  });
});
