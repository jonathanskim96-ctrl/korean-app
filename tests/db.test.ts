import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { startCheck } from '../src/check';
import { openAppDb, SCHEMA_VERSION } from '../src/db';
import { createCard } from '../src/schedule';
import { FAKE } from './fixtures';

const now = new Date(2027, 0, 4);
const review = { phraseId: 'p001', at: now, correct: true, mode: 'tiles' as const, answer: '가' };

describe('db', () => {
  it('keeps data after reopening, and exports every store', async () => {
    let db = await openAppDb('a');
    await db.recordAnswer(review, createCard('p001', now));
    await db.putSetting('skipDays', 2);
    db.close();
    db = await openAppDb('a');
    expect(await db.getCards()).toHaveLength(1);
    expect(await db.getSetting('skipDays')).toBe(2);
    const out = await db.exportAll();
    expect(out.schemaVersion).toBe(SCHEMA_VERSION);
    expect(Object.keys(out.stores).sort()).toEqual(
      [
      'asks', 'cards', 'checkState', 'fixes', 'items', 'lessons', 'progress', 'reviews', 'rewards', 'settings', 'talks']);
    expect(out.stores.reviews).toHaveLength(1);
  });
  it('only ever appends reviews', async () => {
    const db = await openAppDb('b');
    const id = await db.addReview(review);
    await db.addReview({ ...review, id, correct: false });
    expect((await db.getReviews()).map((r) => r.correct)).toEqual([true, false]);
    expect(Object.keys(db).filter((k) => /review/i.test(k)).sort()).toEqual(['addReview', 'getReviews']);
    expect(Object.keys(db).filter((k) => /delete|clear|remove/i.test(k))).toEqual([]);
  });
  it('saves nothing when a write throws synchronously', async () => {
    const db = await openAppDb('d');
    const card = createCard('p001', now);
    const uncloneable = { ...card, bad: () => 1 };
    const keyless = { ...card, phraseId: undefined as unknown as string };
    await expect(db.recordAnswer(review, uncloneable)).rejects.toThrow();
    await expect(db.recordAnswer(review, keyless)).rejects.toThrow();
    await expect(db.saveCheck(startCheck(FAKE, 1), [card, keyless])).rejects.toThrow();
    expect([await db.getReviews(), await db.getCards(), await db.getCheckState()]).toEqual([[], [], undefined]);
  });
  it('saves a fix, or an accepted answer, all or nothing', async () => {
    const db = await openAppDb('e');
    const fix = { at: now, meant: 'm', said: '', better: 'b', type: 'word' as const, style: 'C' as const };
    const bad = () => 1;
    await expect(db.saveFix({ ...fix, bad } as typeof fix, { id: 'fix-1' }, createCard('fix-1', now))).rejects.toThrow();
    expect([await db.getItems(), await db.getCards(), await db.getFixes()]).toEqual([[], [], []]);
    await db.saveFix(fix, { id: 'fix-1' }, createCard('fix-1', now));
    expect([(await db.getItems()).length, (await db.getCards()).length, (await db.getFixes()).length]).toEqual([1, 1, 1]);

    const id = await db.addAsk({ at: now, phraseId: 'p001', answer: 'a', status: 'open' });
    const ask = (await db.getAsks())[0]!;
    await expect(db.acceptAsk({ ...ask, id }, { id: 'p001', bad } as { id: string })).rejects.toThrow();
    expect((await db.getAsks())[0]!.status).toBe('open');
    await db.acceptAsk({ ...ask, id }, { id: 'p001', extraAccepted: ['a'] });
    expect((await db.getAsks())[0]!.status).toBe('ok');
    expect(await db.getItems()).toHaveLength(2);
  });
  it('rejects a finished check with no cards', async () => {
    const db = await openAppDb('f');
    await expect(db.saveCheck({ ...startCheck(FAKE, 1), finished: true })).rejects.toThrow(/cards/);
    expect(await db.getCheckState()).toBeUndefined();
  });
  it('updates the minutes of one lesson', async () => {
    const db = await openAppDb('g');
    const id = await db.addLesson({ day: '2027-01-04', kind: 'full', minutes: 0.1 });
    await db.updateLesson(id, 3);
    expect(await db.getLessons()).toEqual([{ id, uid: expect.any(String), day: '2027-01-04', kind: 'full', minutes: 3 }]);
  });
  it('locks a finished check', async () => {
    const db = await openAppDb('c');
    const state = startCheck(FAKE, 1);
    await db.saveCheck(state);
    await db.saveCheck({ ...state, finished: true }, [createCard('p001', now, 'recall')]);
    await expect(db.saveCheck(state, [createCard('p001', now, 'new')])).rejects.toThrow(/locked/);
    expect((await db.getCards())[0]!.stage).toBe('recall');
  });
});
