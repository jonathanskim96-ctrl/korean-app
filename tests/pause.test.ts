import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { addDayKey, daysBetween } from '../src/dates';
import { openAppDb, STORES } from '../src/db';
import { parseImport } from '../src/importfile';
import { Lesson, buildQueue } from '../src/lesson';
import { planMerge, stable, type Data } from '../src/merge';
import { activePause, effectiveDue, isPausedDay, pausedRanges, type Pause } from '../src/pause';
import { createCard, isDue, type Card } from '../src/schedule';
import { createSync } from '../src/sync/engine';
import { weekView } from '../src/week';
import { fakeServer } from './fake-adapter';

const day = (key: string, hour = 12) => new Date(`${key}T${String(hour).padStart(2, '0')}:00:00`);
const oct = (d: number) => `2027-10-${String(d).padStart(2, '0')}`;
const pause = (start: string, end?: string, id = start, updatedAt = 1): Pause =>
  ({ id, start, ...(end ? { end } : {}), updatedAt });

/** In review since `reviewed`, and due on `due`. */
function card(id: string, due: string, reviewed = oct(1)): Card {
  const made = createCard(id, day(reviewed), 'understand');
  return { ...made, introducedAt: day(reviewed), fsrs: { ...made.fsrs, due: day(due), last_review: day(reviewed) } };
}
const dueDay = (c: Card, pauses: Pause[], today: string) => effectiveDue(c, pausedRanges(pauses, today));

describe('calendar days', () => {
  it('counts whole days across both clock changes', () => {
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
    expect(daysBetween('2027-11-06', '2027-11-08')).toBe(2);
    expect(daysBetween('2027-03-28', '2027-03-29')).toBe(1);
    expect(daysBetween(oct(10), oct(3))).toBe(-7);
    expect(addDayKey('2027-03-13', 2)).toBe('2027-03-15');
    expect(addDayKey('2027-12-31', 1)).toBe('2028-01-01');
  });
});

describe('the day a card is due', () => {
  const c = card('p001', oct(6));
  const rest = [pause(oct(4), oct(18))];

  it('is unchanged before a pause, held during it, and moved by its length after it', () => {
    expect(dueDay(c, [], oct(3))).toBe(oct(6));
    // Still on: it stays ahead of today, however long it runs.
    for (const today of [oct(4), oct(10), oct(30)]) {
      expect(dueDay(c, [pause(oct(4))], today) > today, today).toBe(true);
    }
    expect(dueDay(c, rest, oct(18))).toBe(oct(20));
    expect(isDue(c, day(oct(19)), rest)).toBe(false);
    expect(isDue(c, day(oct(20)), rest)).toBe(true);
  });

  it('leaves a card that was already due when the pause began', () => {
    expect(dueDay(card('p001', oct(4)), rest, oct(18))).toBe(oct(4));
    expect(isDue(card('p001', oct(4)), day(oct(4)), [pause(oct(4))])).toBe(true);
  });

  it('adds only the rest of a pause to a card reviewed during it, and none after it', () => {
    expect(dueDay(card('p001', oct(12), oct(10)), rest, oct(18))).toBe(oct(20));
    expect(dueDay(card('p001', oct(25), oct(19)), rest, oct(20))).toBe(oct(25));
  });

  it('uses the later of the review and the introduction, for a card taught again', () => {
    const again = card('p001', oct(20), oct(1));
    const taught = { ...again, introducedAt: day(oct(19)) };
    expect(dueDay(taught, rest, oct(19))).toBe(oct(20));
  });

  it('never counts a day twice when pauses overlap or touch', () => {
    const two = [pause(oct(4), oct(12), 'a'), pause(oct(8), oct(18), 'b'), pause(oct(18), oct(19), 'c')];
    expect(pausedRanges(two, oct(20))).toEqual([[oct(4), oct(19)]]);
    expect(dueDay(c, two, oct(20))).toBe(oct(21));
    expect(dueDay(c, [...two].reverse(), oct(20))).toBe(oct(21));
    expect(dueDay(c, [pause(oct(4), oct(9), 'a'), pause(oct(5), oct(8), 'b')], oct(20))).toBe(oct(11));
  });

  it('follows one pause after another', () => {
    expect(dueDay(c, [pause(oct(4), oct(9)), pause(oct(10), oct(12))], oct(20))).toBe(oct(13));
  });

  it('counts an open pause up to today, and a pause that ends before it starts as nothing', () => {
    expect(dueDay(c, [pause(oct(4))], oct(9))).toBe(oct(11));
    expect(dueDay(c, [pause(oct(9))], oct(4))).toBe(oct(6));
    expect(dueDay(c, [pause(oct(9), oct(4))], oct(20))).toBe(oct(6));
    expect(dueDay(c, [pause(oct(9), oct(9))], oct(20))).toBe(oct(6));
  });

  it('gives the same due cards after 14 days as on the day the pause began', () => {
    const cards = Array.from({ length: 30 }, (_, i) => card(`p${String(i + 1).padStart(3, '0')}`, oct(i + 1)));
    const before = structuredClone(cards);
    const at = buildQueue(cards, day(oct(10)));
    const held = [pause(oct(10))];
    expect(buildQueue(cards, day(oct(10)), new Set(), { pauses: held })).toEqual(at);
    const resumed = [pause(oct(10), oct(24))];
    expect(buildQueue(cards, day(oct(24)), new Set(), { pauses: resumed })).toEqual(at);
    expect(buildQueue(cards, day(oct(24)))).toHaveLength(24); // without the pause they would have piled up
    expect(new Lesson(cards, 'full', () => day(oct(24)), new Set(), { pauses: resumed }).dueRemaining()).toBe(at.length);
    expect(cards).toEqual(before);
  });

  it('orders the queue by the day after pauses', () => {
    // Already due at the pause, so it stays; the other moves past it.
    const stays = card('p002', oct(4));
    const moves = card('p001', oct(5));
    expect(buildQueue([moves, stays], day(oct(30)), new Set(), { pauses: rest })).toEqual(['p002', 'p001']);
    const later = card('p003', oct(8), oct(6)); // reviewed mid-pause: due the 8th, plus the 12 days left
    const sooner = card('p004', oct(19), oct(19));
    expect(buildQueue([later, sooner], day(oct(30)), new Set(), { pauses: rest })).toEqual(['p004', 'p003']);
  });
});

describe('whether it is paused', () => {
  it('keeps an open pause on with the clock set back, and a planned one until its return day', () => {
    expect(activePause([pause(oct(9))], oct(2))).toEqual({ since: oct(9) });
    expect(activePause([pause(oct(4), oct(8))], oct(7))).toEqual({ since: oct(4), back: oct(8) });
    expect(activePause([pause(oct(4), oct(8))], oct(2))).toEqual({ since: oct(4), back: oct(8) });
    expect(activePause([pause(oct(4), oct(8))], oct(8))).toBeUndefined();
    expect(activePause([pause(oct(9), oct(9))], oct(2))).toBeUndefined();
    expect(activePause([], oct(2))).toBeUndefined();
  });

  it('says since when the whole stretch began, and no return day while any is open', () => {
    const two = [pause(oct(4), oct(10), 'a'), pause(oct(6), undefined, 'b')];
    expect(activePause(two, oct(12))).toEqual({ since: oct(4) });
    expect(activePause(two, oct(8))).toEqual({ since: oct(4) });
    expect(activePause([pause(oct(4), oct(10), 'a'), pause(oct(6), oct(15), 'b')], oct(8)))
      .toEqual({ since: oct(4), back: oct(15) });
  });

  it('shows paused days in the week, using no skip day', () => {
    // Monday the 4th to Sunday the 10th.
    const lessons = [{ day: oct(4), kind: 'full' as const }, { day: oct(6), kind: 'short' as const }];
    const view = weekView(lessons, day(oct(9)), 2, oct(4), [pause(oct(5), oct(8))]);
    expect(view.days.map((d) => d.status))
      .toEqual(['done', 'paused', 'done', 'paused', 'skip', 'today', 'upcoming']);
    expect(view.skipsUsed).toBe(1);
    const open = weekView(lessons, day(oct(9)), 0, oct(4), [pause(oct(7))]);
    expect(open.days.map((d) => d.status))
      .toEqual(['done', 'missed', 'done', 'paused', 'paused', 'paused', 'upcoming']);
    const planned = weekView(lessons, day(oct(7)), 2, oct(4), [pause(oct(7), oct(10))]);
    expect(planned.days.slice(3).map((d) => d.status)).toEqual(['paused', 'paused', 'paused', 'upcoming']);
    expect(isPausedDay([pause(oct(5), oct(7))], oct(7), oct(7))).toBe(false); // resumed that day
  });
});

let n = 0;
const fresh = () => openAppDb(`pause-${++n}`);

describe('stored pauses', () => {
  it('adds one pause however often it is asked, ends it, and keeps the entry', async () => {
    const db = await fresh();
    const c = card('p001', oct(6));
    await db.putCard(c);
    await Promise.all([db.startPause(oct(4)), db.startPause(oct(4), oct(9))]);
    await db.startPause(oct(5));
    expect(await db.getPauses()).toHaveLength(1);
    await db.endPause(oct(18));
    expect(await db.getPauses()).toMatchObject([{ start: oct(4), end: oct(18) }]);
    await db.endPause(oct(19)); // nothing is on, so nothing changes
    expect(await db.getPauses()).toMatchObject([{ end: oct(18) }]);
    await db.startPause(oct(20), oct(25));
    expect(await db.getPauses()).toHaveLength(2);
    expect(await db.getCards()).toEqual([c]);
    await expect(db.startPause(oct(26), oct(26))).rejects.toThrow();
    db.close();
  });

  it('can be resumed with the clock set back, and the end still counts as the later change', async () => {
    const db = await fresh();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(5_000_000);
    await db.startPause(oct(9));
    clock.mockReturnValue(1000);
    await db.endPause(oct(2));
    clock.mockRestore();
    const [ended] = await db.getPauses();
    expect(ended).toMatchObject({ start: oct(9), end: oct(9), updatedAt: 5_000_001 });
    expect(activePause([ended!], oct(2))).toBeUndefined();
    db.close();
  });

  it('ends every pause that is on', async () => {
    const db = await fresh();
    await db.putSetting('pauses', [pause(oct(4), oct(30), 'a'), pause(oct(6), undefined, 'b'), pause(oct(1), oct(2), 'c')]);
    await db.endPause(oct(10));
    expect((await db.getPauses()).map((p) => p.end)).toEqual([oct(10), oct(10), oct(2)]);
    db.close();
  });
});

const data = (value: Pause[] | undefined, updatedAt?: number) => ({
  ...Object.fromEntries(STORES.map((s) => [s, []])),
  settings: value ? [{ key: 'pauses', value, ...(updatedAt ? { updatedAt } : {}) }] : [],
}) as unknown as Data;
const merged = (mine: Data, theirs: Data) => (planMerge(mine, theirs).settings[0]?.row ?? mine.settings[0]) as object;

describe('merging pauses', () => {
  it.each([
    ['separate pauses', [pause(oct(9), undefined, 'b')], [pause(oct(4), oct(6), 'a')]],
    ['one ended on one device', [pause(oct(4), undefined, 'a', 1)], [pause(oct(4), oct(8), 'a', 2)]],
    ['ended on both, on different days', [pause(oct(4), oct(9), 'a', 3)], [pause(oct(4), oct(8), 'a', 2)]],
    ['a tie', [pause(oct(4), oct(9), 'a', 2)], [pause(oct(4), oct(8), 'a', 2)]],
  ])('gives the same result in either direction: %s', (_name, a, b) => {
    const one = merged(data(a, 10), data(b, 20));
    const two = merged(data(b, 20), data(a, 10));
    expect(stable(one)).toBe(stable(two));
    expect(planMerge(data((one as { value: Pause[] }).value, 20), data(b, 20)).settings).toEqual([]);
  });

  it('keeps every pause, sorted, and the later change to one', () => {
    const row = merged(data([pause(oct(9), undefined, 'b')], 1), data([pause(oct(4), oct(6), 'a')], 2));
    expect((row as { value: Pause[] }).value.map((p) => p.id)).toEqual(['a', 'b']);
    const ended = merged(data([pause(oct(4), undefined, 'a', 5)], 1), data([pause(oct(4), oct(8), 'a', 9)], 2));
    expect((ended as { value: Pause[] }).value).toEqual([pause(oct(4), oct(8), 'a', 9)]);
    expect(planMerge(data(undefined), data([pause(oct(4))], 2)).settings[0]!.isNew).toBe(true);
  });

  it('brings two devices to the same pauses through a server', async () => {
    const server = fakeServer();
    const device = async () => {
      const name = `pause-sync-${++n}`;
      const db = await openAppDb(name);
      const sync = createSync({ db, adapter: server.adapter, host: 'https://example.invalid', stateName: `${name}-sync` });
      await sync.signIn('learner@example.invalid', 'right');
      return { db, sync };
    };
    const a = await device();
    const b = await device();
    await a.db.startPause(oct(4));
    await b.db.startPause(oct(6));
    await a.sync.run();
    await b.sync.run();
    await a.sync.run();
    expect(await a.db.getPauses()).toEqual(await b.db.getPauses());
    expect(await a.db.getPauses()).toHaveLength(2);
    await a.db.endPause(oct(10));
    await a.sync.run();
    await b.sync.run();
    expect((await b.db.getPauses()).map((p) => p.end)).toEqual([oct(10), oct(10)]);
  });
});

describe('pauses in an export file', () => {
  const file = (value: unknown) => JSON.stringify({
    schemaVersion: 2, stores: { settings: [{ key: 'pauses', value, updatedAt: 1 }] },
  });

  it('come back from an export into an empty app', async () => {
    const a = await fresh();
    await a.startPause(oct(4), oct(9));
    const out = parseImport(JSON.stringify(await a.exportAll()));
    const b = await fresh();
    await b.mergeIn(out.data);
    expect(await b.getPauses()).toEqual(await a.getPauses());
  });

  it.each([
    ['not a list', 'x'],
    ['no id', [{ start: oct(4), updatedAt: 1 }]],
    ['a bad day', [pause('2027-02-30')]],
    ['a bad end', [{ ...pause(oct(4)), end: 'soon' }]],
    ['ending before it starts', [pause(oct(4), oct(3))]],
    ['no time of change', [{ id: 'a', start: oct(4) }]],
    ['the same id twice', [pause(oct(4)), pause(oct(4))]],
  ])('are refused when bad: %s', (_name, value) => {
    expect(() => parseImport(file(value))).toThrow();
  });

  it('are accepted when a pause was ended on the day it began', () => {
    expect(parseImport(file([pause(oct(4), oct(4))])).data.settings).toHaveLength(1);
  });
});
