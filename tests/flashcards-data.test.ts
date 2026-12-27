/// <reference types="node" />
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lastSafetyCopy, SAFETY_BUILD, saveSafetyCopy } from '../src/backup';
import { untaught } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { FLASH_AT_MAX, openAppDb, STORES, type AppDb, type FlashMarks, type SettingRecord, type Store } from '../src/db';
import { hiddenWords, hideId, resolveDecks, visibleCards } from '../src/flashcards/resolve';
import { parseImport } from '../src/importfile';
import { buildQueue } from '../src/lesson';
import { countStages } from '../src/levels';
import { planMerge, stable, type Data, type Row } from '../src/merge';
import { createCard } from '../src/schedule';
import { pickLines } from '../src/screens/line';
import { createSync } from '../src/sync/engine';
import { loadItems } from '../src/ui';
import { fakeServer } from './fake-adapter';
import { FIXTURE_DECKS } from './flashcards-fixture';
import { FIXTURE_UNITS } from './unit-fixture';

const fixture = () => parseImport(readFileSync(new URL('./data/v1-export.json', import.meta.url), 'utf8')).data;
let n = 0;
const fresh = () => `flash-${++n}`;

const row = (value: FlashMarks, updatedAt?: number): SettingRecord =>
  ({ key: 'flashcards', value, ...(updatedAt === undefined ? {} : { updatedAt }) });
const data = (some: Partial<Record<Store, Row[]>>): Data =>
  ({ ...Object.fromEntries(STORES.map((s) => [s, []])), ...some }) as unknown as Data;
/** The local row after merging, and whether anything was written. */
function merged(local: SettingRecord, incoming: SettingRecord) {
  const changes = planMerge(data({ settings: [local] }), data({ settings: [incoming] })).settings;
  return { row: changes.length ? (changes[0]!.row as SettingRecord) : local, wrote: changes.length > 0 };
}
/** The same result whichever device is local. */
function both(a: SettingRecord, b: SettingRecord): SettingRecord {
  const one = merged(a, b).row;
  expect(stable(merged(b, a).row)).toBe(stable(one));
  // And merging again, either way, writes nothing.
  for (const other of [a, b, one]) expect(merged(one, other).wrote).toBe(false);
  return one;
}

afterEach(() => { vi.restoreAllMocks(); });

describe('merging flashcard marks', () => {
  it('keeps every mark from both devices, word ids it does not know among them', () => {
    const a = row({ 'fc-colors-001:ke': { got: true, at: 1 }, 'gone-999:ek': { got: false, at: 2 } }, 10);
    const b = row({ 'u01-i02:ke': { got: false, at: 3 }, 'fc-colors-001:ek': { got: true, at: 4 } }, 20);
    expect(both(a, b)).toEqual(row({ ...(a.value as FlashMarks), ...(b.value as FlashMarks) }, 20));
  });

  it('takes the newer answer for a word, both ways round, whichever row changed last', () => {
    for (const got of [true, false]) {
      const older = row({ 'w:ke': { got: !got, at: 5 }, 'x:ke': { got: true, at: 9 } }, 100);
      const newer = row({ 'w:ke': { got, at: 6 }, 'x:ke': { got: false, at: 8 } }, 50);
      expect(both(older, newer)).toEqual(row({ 'w:ke': { got, at: 6 }, 'x:ke': { got: true, at: 9 } }, 100));
    }
  });

  it('breaks a tie the same way on both devices', () => {
    const out = both(row({ 'w:ke': { got: true, at: 5 } }, 7), row({ 'w:ke': { got: false, at: 5 } }, 7));
    expect((out.value as FlashMarks)['w:ke']!.at).toBe(5);
  });

  it('writes nothing when the other side has nothing new, in any key order', () => {
    const local = row({ 'a:ke': { got: true, at: 1 }, 'b:ke': { got: false, at: 2 } }, 9);
    expect(merged(local, row({ 'b:ke': { got: false, at: 2 } }, 3)).wrote).toBe(false);
    expect(merged(local, row({ 'b:ke': { at: 2, got: false }, 'a:ke': { got: true, at: 1 } }, 9)).wrote).toBe(false);
  });
});

const file = (value: unknown) => JSON.stringify({
  schemaVersion: 2, stores: { settings: [{ key: 'moment', value: 'Here' }, { key: 'flashcards', value, updatedAt: 1 }] },
});

describe('flashcard marks in an export file', () => {
  it('are accepted, unknown word ids and an empty set included', () => {
    for (const value of [{}, { 'fc-colors-001:ke': { got: true, at: 0 }, 'gone-1:ek': { got: false, at: 9e12 } }]) {
      expect((parseImport(file(value)).data.settings[1] as SettingRecord).value).toEqual(value);
    }
  });

  it('are refused when damaged', () => {
    const good = { got: true, at: 1 };
    const damaged = [
      null, [], 'x', 3, [good],
      { w: good }, { ':ke': good }, { 'w:xx': good },
      { 'w:ke': null }, { 'w:ke': true }, { 'w:ke': [] }, { 'w:ke': {} },
      { 'w:ke': { got: 'yes', at: 1 } }, { 'w:ke': { got: true } }, { 'w:ke': { at: 1 } },
      { 'w:ke': { got: true, at: '1' } }, { 'w:ke': { got: true, at: -1 } }, { 'w:ke': { got: true, at: null } },
      { 'ok:ke': good, 'w:ke': { got: 1, at: 1 } },
    ];
    for (const value of damaged) {
      expect(() => parseImport(file(value)), JSON.stringify(value)).toThrow('Nothing was changed.');
    }
  });

  it('allow a time up to the latest a Date can hold, and no later', () => {
    expect(FLASH_AT_MAX).toBe(8.64e15);
    expect(() => parseImport(file({ 'w:ke': { got: true, at: FLASH_AT_MAX } }))).not.toThrow();
    for (const at of [FLASH_AT_MAX + 1, 1e308]) {
      expect(() => parseImport(file({ 'w:ke': { got: true, at } })), String(at)).toThrow('Nothing was changed.');
    }
  });

  it('round-trips through an export into an empty app, and older files still import', async () => {
    const a = await openAppDb(fresh());
    await a.markFlash('fc-colors-001:ke', true, 1000);
    const text = JSON.stringify({ exportedAt: new Date().toISOString(), ...(await a.exportAll()) });
    const b = await openAppDb(fresh());
    await b.mergeIn(parseImport(text).data);
    expect(await b.getFlash()).toEqual({ 'fc-colors-001:ke': { got: true, at: 1000 } });
    await b.mergeIn(fixture()); // made before flashcards
    expect(await b.getFlash()).toEqual({ 'fc-colors-001:ke': { got: true, at: 1000 } });
    a.close();
    b.close();
  });
});

describe('saving a mark', () => {
  it('always moves forward, even with the clock set back, and keeps the others', async () => {
    const db = await openAppDb(fresh());
    expect(await db.getFlash()).toEqual({});
    await db.markFlash('w:ke', true, 5000);
    await db.markFlash('w:ke', false, 10);
    await db.markFlash('w:ek', true, 20);
    expect(await db.getFlash()).toEqual({ 'w:ke': { got: false, at: 5001 }, 'w:ek': { got: true, at: 20 } });
    const [saved] = (await db.getRows('settings')) as SettingRecord[];
    expect(saved!.updatedAt).toBeGreaterThan(0);
    db.close();
  });

  it('never steps past the latest time, so what it saves can still be imported', async () => {
    const db = await openAppDb(fresh());
    await db.markFlash('w:ke', true, FLASH_AT_MAX - 1);
    await db.markFlash('w:ke', true, 1);
    await db.markFlash('w:ke', false, 1);
    expect(await db.getFlash()).toEqual({ 'w:ke': { got: false, at: FLASH_AT_MAX } });
    const saved = await db.exportAll();
    expect(() => parseImport(JSON.stringify(saved))).not.toThrow();
    db.close();
  });

  it('keeps both of two answers saved at the same moment from two tabs', async () => {
    const name = fresh();
    const one = await openAppDb(name);
    const two = await openAppDb(name);
    await Promise.all([one.markFlash('a:ke', true, 1), two.markFlash('b:ke', false, 2)]);
    expect(Object.keys(await one.getFlash()).sort()).toEqual(['a:ke', 'b:ke']);
    one.close();
    two.close();
  });
});

describe('the first open with flashcards', () => {
  it('copies data saved by the build before, once, and leaves it as it was', async () => {
    expect(SAFETY_BUILD).toBe(3);
    const name = fresh();
    const first = await openAppDb(name);
    await first.mergeIn(fixture());
    const before = stable((await first.exportAll()).stores);
    first.close();
    await saveSafetyCopy(`${name}-backup`, { takenAt: '2027-01-01T00:00:00.000Z', schemaVersion: 2, stores: fixture(), build: 1 });
    const count = async () => {
      const db = await openDB(`${name}-backup`, 1);
      const out = await db.count('copies');
      db.close();
      return out;
    };
    const had = await count();
    const db = await openAppDb(name);
    expect(await count()).toBe(had + 1);
    expect((await lastSafetyCopy(`${name}-backup`))!.build).toBe(3);
    expect(stable((await db.exportAll()).stores)).toBe(before);
    db.close();
    (await openAppDb(name)).close();
    expect(await count()).toBe(had + 1);
  });
});

describe('flashcards stay apart from the course', () => {
  const at = new Date(2027, 0, 4, 12);

  it('changes only its own setting and items, and nothing else sees those items', async () => {
    const db = await openAppDb(fresh());
    await db.mergeIn(fixture());
    const phrase = PHRASES.find((p) => p.style === 'C')!;
    await db.putCard({ ...createCard(phrase.id, at, 'understand'), introducedAt: at });
    await db.putCard({ ...createCard('u01-i02', at, 'understand'), introducedAt: at });
    const app = { db, units: FIXTURE_UNITS };
    const state = async () => {
      const items = await loadItems(app);
      const cards = await db.getCards();
      return stable({
        all: items.all, counts: countStages(items.byId.values(), cards, items.hidden),
        queue: buildQueue(cards, at, items.hidden), waiting: untaught(FIXTURE_UNITS, cards, items.hidden),
        lines: pickLines(cards, [], items.hidden, phrase.group, 1),
      });
    };
    const stores = async () => (await db.exportAll()).stores;
    const before = await state();
    const saved = await stores();

    await db.markFlash('u01-i02:ke', false, at.getTime());
    await db.markFlash(`${phrase.id}:ek`, true, at.getTime());
    // The worst case: ids that share their tail with a course word, a phrase, and a Fix list card.
    for (const id of ['u01-i02', phrase.id, 'fc-colors-001']) {
      await db.putItem({ id: hideId(id), hidden: true, hiddenAt: 1 });
    }

    expect(await state()).toBe(before);
    const after = await stores();
    for (const store of STORES) {
      const own = (r: any) => !(store === 'items' && r.id.startsWith('fc:')) && !(store === 'settings' && r.key === 'flashcards');
      expect(stable(after[store].filter(own)), store).toBe(stable(saved[store]));
    }
    db.close();
  });

  it('leaves out an expression hidden elsewhere under the same Korean, but never a single word by its text', () => {
    const card = (id: string, korean: string) =>
      ({ id, korean, english: id, level: 1, politeness: 'N', source: 'test fixture', status: 'unchecked' }) as const;
    const cards = [card('same', '저는 회사원이에요'), card('homonym', '물'), card('built-in', PHRASES[0]!.korean),
      card('fix', '제 말 맞아요?'), card('fix-word', '배')];
    const fix = (id: string, korean: string) => ({ id, hidden: true, phrase: { ...PHRASES[0]!, id, group: 0, korean } });
    const left = (items: Parameters<typeof hiddenWords>[0]) =>
      visibleCards(cards, hiddenWords(items, FIXTURE_UNITS)).map((c) => c.id);
    expect(left([])).toHaveLength(cards.length);
    // u01-i04 is that sentence with a period, and u01-i02 is the word 물.
    expect(left([
      { id: 'u01-i04', hidden: true }, { id: 'u01-i02', hidden: true }, { id: PHRASES[0]!.id, hidden: true },
      fix('fix-1', '제 말  맞아요'), fix('fix-2', '배'),
    ])).toEqual(['homonym', 'fix-word']);
    // Shown again, it comes back.
    expect(left([{ id: 'u01-i04', hidden: false }])).toHaveLength(cards.length);
  });

  it('leaves out words hidden in flashcards or in the course, and refs it does not know', () => {
    const [colors, , course] = resolveDecks(FIXTURE_DECKS, FIXTURE_UNITS);
    expect(course!.cards.map((c) => c.id)).toEqual(['u01-i03']); // the unknown ref is left out
    expect(course!.cards[0]).toMatchObject({ korean: '학생', english: 'cue for u01-i03', politeness: 'N', level: 1 });
    expect(colors!.cards[2]).toMatchObject({ id: 'u01-i02', korean: '물', english: 'water (test)' });
    const hidden = hiddenWords(
      [{ id: hideId('fc-colors-001'), hidden: true }, { id: 'u01-i02', hidden: true }], FIXTURE_UNITS);
    expect(visibleCards(colors!.cards, hidden).map((c) => c.id)).toEqual(['fc-colors-002']);
    expect(resolveDecks(FIXTURE_DECKS, [])[0]!.cards).toHaveLength(2);
  });
});

describe('flashcards between two devices', () => {
  async function device(server: ReturnType<typeof fakeServer>, canApply = () => true) {
    const name = fresh();
    const db = await openAppDb(name);
    const sync = createSync({ db, adapter: server.adapter, host: 'https://example.invalid', stateName: `${name}-sync`, canApply });
    await sync.signIn('learner@example.invalid', 'right');
    return { db, sync };
  }
  const marks = async (db: AppDb) => stable(await db.getFlash());
  /** Both devices run twice more, and neither sends or changes anything. */
  async function settled(server: ReturnType<typeof fakeServer>, ...devices: Awaited<ReturnType<typeof device>>[]) {
    const state = async () => stable(await Promise.all(devices.map((d) => d.db.getRows('settings'))));
    const before = await state();
    server.pushed.length = 0;
    for (const d of [...devices, ...devices]) expect(await d.sync.run()).toBe('synced');
    expect(server.pushed).toEqual([]);
    expect(await state()).toBe(before);
  }
  const serverMarks = (server: ReturnType<typeof fakeServer>) =>
    (server.rows('settings').find((r) => r.key === 'flashcards')!.data as SettingRecord).value;

  it('ends with every mark, the newer one winning, and then sends nothing', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await a.db.markFlash('only-a:ke', true, 1);
    await a.db.markFlash('shared:ke', true, 100); // older
    await a.db.markFlash('other:ke', false, 300); // newer
    await b.db.markFlash('only-b:ek', false, 2);
    await b.db.markFlash('shared:ke', false, 200);
    await b.db.markFlash('other:ke', true, 250);
    for (const d of [a, b, a, b]) expect(await d.sync.run()).toBe('synced');
    const want = {
      'only-a:ke': { got: true, at: 1 }, 'only-b:ek': { got: false, at: 2 },
      'shared:ke': { got: false, at: 200 }, 'other:ke': { got: false, at: 300 },
    };
    expect(await a.db.getFlash()).toEqual(want);
    expect(await b.db.getFlash()).toEqual(want);
    expect(serverMarks(server)).toEqual(want);
    await settled(server, a, b);
  });

  it('merges again when the other device saves between the pull and the push', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await a.db.markFlash('start:ke', true, 1);
    await a.sync.run();
    await b.sync.run();
    await a.db.markFlash('a:ke', true, 2);
    await b.db.markFlash('b:ke', true, 3);
    server.beforeWrite = async () => {
      server.beforeWrite = undefined;
      await b.sync.run();
    };
    expect(await a.sync.run()).toBe('synced');
    await b.sync.run();
    expect(Object.keys(await a.db.getFlash()).sort()).toEqual(['a:ke', 'b:ke', 'start:ke']);
    expect(await marks(a.db)).toBe(await marks(b.db));
    await settled(server, a, b);
  });

  it('waits while a round is on screen, without sending over the other device', async () => {
    const server = fakeServer();
    let home = true;
    const a = await device(server, () => home);
    const b = await device(server);
    await a.db.markFlash('a:ke', true, 1);
    await a.sync.run();
    await b.db.markFlash('b:ke', true, 2);
    await b.sync.run();
    home = false;
    await a.db.markFlash('c:ke', true, 3);
    server.pushed.length = 0;
    expect(await a.sync.run()).toBe('deferred');
    expect(server.pushed).toEqual([]);
    home = true;
    expect(await a.sync.run()).toBe('synced');
    expect(Object.keys(await a.db.getFlash()).sort()).toEqual(['a:ke', 'b:ke', 'c:ke']);
  });

  it('never writes over a damaged row, and keeps what this device has', async () => {
    const server = fakeServer();
    const bad = { key: 'flashcards', value: { 'w:ke': { got: 'yes', at: 1 } }, updatedAt: 1 };
    server.put('settings', 'flashcards', bad);
    const a = await device(server);
    await a.db.markFlash('mine:ke', true, 5);
    expect(await a.sync.run()).toBe('synced');
    expect(await a.db.getFlash()).toEqual({ 'mine:ke': { got: true, at: 5 } });
    expect(server.rows('settings').find((r) => r.key === 'flashcards')!.data).toEqual(bad);
    expect((await a.sync.status()).updateNeeded).toBe(true);
  });

  it('carries a word hidden on one device to the other', async () => {
    const server = fakeServer();
    const a = await device(server);
    const b = await device(server);
    await a.db.putItem({ id: hideId('fc-colors-001'), hidden: true, hiddenAt: 10 });
    for (const d of [a, b]) await d.sync.run();
    expect(await b.db.getItems()).toMatchObject([{ id: 'fc:fc-colors-001', hidden: true }]);
    await b.db.putItem({ id: hideId('fc-colors-001'), hidden: false, hiddenAt: 20 });
    for (const d of [b, a]) await d.sync.run();
    expect(await a.db.getItems()).toMatchObject([{ hidden: false }]);
    await settled(server, a, b);
  });
});
