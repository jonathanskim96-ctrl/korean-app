import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { confirmedToday, newPicks, startProgress, unitPhrases } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { openAppDb, StaleLessonError, type ReviewRecord } from '../src/db';
import { dollars, parseAmount } from '../src/fund';
import { parseImport } from '../src/importfile';
import { Lesson } from '../src/lesson';
import { createCard, createConfirmCard, type Card } from '../src/schedule';
import { pickLines } from '../src/screens/line';
import { loadItems } from '../src/ui';
import { FIXTURE_UNITS } from './unit-fixture';

/** What the lesson screens rely on. The screens themselves are tested in the browser (lesson.spec.ts). */

const NOW = new Date(2027, 0, 4, 12);
const NEXT_DAY = new Date(2027, 0, 5, 12);
let n = 0;
const open = () => openAppDb(`screens-${++n}`);

describe("New after today's confirm answers", () => {
  // u01-i06 (lesson 2) and u01-i08 (lesson 3) are not to be taught on the same day.
  const picks = (now: Date, reviews: ReviewRecord[], asks: Parameters<typeof confirmedToday>[1] = [], cards: Card[] = []) =>
    newPicks({
      units: FIXTURE_UNITS, unit: 1, lesson: 3, phrases: PHRASES, reviewOver: false,
      cards: ['u01-i01', 'u01-i02', 'u01-i03', 'u01-i04', 'u01-i05', 'u01-i06', 'u01-i07', 'u01-i12', 'u01-i13']
        .map((id) => ({ ...createCard(id, NOW), introducedAt: NOW })),
      askedToday: confirmedToday(reviews, asks, cards, now),
    });
  const answer = (confirm: boolean): ReviewRecord =>
    ({ phraseId: 'u01-i06', at: NOW, correct: true, mode: 'keyboard', answer: '있다', ...(confirm ? { confirm } : {}) });

  it('holds the partner back that day only', () => {
    expect(picks(NOW, [answer(true)])).not.toContain('u01-i08');
    expect(picks(NOW, [answer(true)])).toContain('u01-i09');
    expect(picks(NEXT_DAY, [answer(true)])).toContain('u01-i08');
  });

  it('ignores ordinary answers', () => {
    expect(picks(NOW, [answer(false)])).toContain('u01-i08');
  });

  it('counts a confirm card disputed with "Mine may be right"', () => {
    const ask = { at: NOW, phraseId: 'u01-i06', answer: '없다', status: 'open' as const };
    const waiting = [createConfirmCard('u01-i06', new Date(2027, 0, 3))];
    expect(picks(NOW, [], [ask], waiting)).not.toContain('u01-i08');
    expect(picks(NEXT_DAY, [], [ask], waiting)).toContain('u01-i08');
  });
});

describe('a disputed card after a reload', () => {
  const due = ['p001', 'p002', 'p003', 'p005', 'p006'].map((id) => {
    const card = createCard(id, new Date(2027, 0, 1), 'understand');
    return { ...card, introducedAt: new Date(2027, 0, 1) };
  });
  const order = (disputed: string[]) => {
    const lesson = new Lesson(due, 'full', () => NOW, undefined, { disputed });
    const ids: string[] = [];
    for (let id = lesson.next(); id !== null; id = lesson.next()) ids.push(id);
    return ids;
  };

  it('comes back once, a little later', () => {
    expect(order(['p001'])).toEqual(['p002', 'p003', 'p005', 'p001', 'p006']);
  });

  it('stays away after a second time', () => {
    expect(order(['p001', 'p001'])).toEqual(['p002', 'p003', 'p005', 'p006']);
  });

  it('is left out if it is no longer due', () => {
    expect(order(['p010'])).toEqual(['p001', 'p002', 'p003', 'p005', 'p006']);
  });
});

describe('saving a lesson', () => {
  it('saves a dispute and a hidden item together with progress', async () => {
    const db = await open();
    const progress = startProgress(1, 2, NOW);
    const { progress: saved } = await db.recordLessonAnswer(progress, {
      ask: { at: NOW, phraseId: 'u01-i07', answer: '가', status: 'open' },
      item: { id: 'u01-i07', hidden: true, hiddenAt: 1 },
    });
    expect((await db.getAsks()).map((a) => a.phraseId)).toEqual(['u01-i07']);
    expect((await db.getItems())[0]).toMatchObject({ id: 'u01-i07', hidden: true, hiddenAt: 1 });
    expect(await db.getLessons()).toHaveLength(1);
    // A finished lesson takes nothing more.
    const last = await db.putProgress({ ...saved, step: 'take' });
    await db.completeLesson(last, NOW);
    await expect(db.recordLessonAnswer(last, { ask: { at: NOW, phraseId: 'x', answer: '', status: 'open' } }))
      .rejects.toThrow();
    expect(await db.getAsks()).toHaveLength(1);
    db.close();
  });

  it('saves the chosen line only when the lesson completes, and once', async () => {
    const db = await open();
    const progress = { ...startProgress(1, 1, NOW), step: 'take' as const };
    const saved = await db.putProgress(progress);
    const talk = { day: '2027-01-04', phraseId: 'u01-i05', used: null };
    expect(await db.completeLesson(saved, NOW, talk)).toEqual({ status: 'completed', cents: 300 });
    expect(await db.completeLesson(saved, NOW, talk)).toEqual({ status: 'already', cents: 0 });
    expect(await db.getTalks()).toHaveLength(1);
    expect(await db.getRewards()).toHaveLength(1);
    db.close();
  });
});

describe('a lesson saved by someone else', () => {
  const answer = (uid: string): ReviewRecord =>
    ({ uid, phraseId: 'u01-i02', at: NOW, correct: false, mode: 'tiles', answer: '' });

  it('refuses every write from an older copy, even in the same millisecond, and saves nothing', async () => {
    const db = await open();
    const loaded = await db.putProgress(startProgress(1, 1, NOW));
    await db.putProgress({ ...loaded, step: 'take' }); // the same updatedAt
    await expect(db.putProgress({ ...loaded, step: 'review' })).rejects.toThrow(StaleLessonError);
    await expect(db.recordLessonAnswer(loaded, { review: answer('a') })).rejects.toThrow(StaleLessonError);
    await expect(db.completeLesson(loaded, NOW)).rejects.toThrow(StaleLessonError);
    // A second tab starting the same lesson.
    await expect(db.putProgress(startProgress(1, 1, NOW))).rejects.toThrow(StaleLessonError);
    expect(await db.getReviews()).toEqual([]);
    expect(await db.getRewards()).toEqual([]);
    expect(await db.getLessons()).toEqual([]);
    db.close();
  });

  it('never adds a review with the same uid twice, or moves its card again', async () => {
    const db = await open();
    const card = { id: 'u01-i02', confirm: false, introduced: false, apply: () => createCard('u01-i02', NOW) };
    const held = { at: NOW.getTime(), card };
    const first = await db.recordLessonAnswer(startProgress(1, 1, NOW), { review: answer('same'), held });
    await db.recordLessonAnswer(first.progress, {
      review: answer('same'), held: { ...held, card: { ...card, introduced: false, apply: () => { throw new Error('moved'); } } },
    });
    expect((await db.getReviews()).map((r) => r.uid)).toEqual(['same']);
    db.close();
  });

  it('keeps a card that moved on after the answer was held, and still records the answer', async () => {
    const db = await open();
    const newer = { ...createConfirmCard('u01-i02', NOW), confirm: false };
    await db.putCard(newer);
    await db.recordLessonAnswer(startProgress(1, 1, NOW), {
      review: answer('a'),
      held: { at: NOW.getTime(), card: { id: 'u01-i02', confirm: true, introduced: true, apply: () => createCard('u01-i02', NOW) } },
    });
    expect(await db.getCards()).toEqual([newer]);
    expect(await db.getReviews()).toMatchObject([{ uid: 'a', confirm: true }]);
    db.close();
  });
});

describe('unit items wherever phrases are shown', () => {
  it('are loaded with their accepted answers and hidden mark', async () => {
    const db = await open();
    await db.putItem({ id: 'u01-i02', hidden: true, extraAccepted: ['물이요'] });
    const items = await loadItems({ db, units: FIXTURE_UNITS });
    expect(items.byId.get('u01-i02')).toMatchObject({ korean: '물', kind: 'word' });
    expect(items.hidden.has('u01-i02')).toBe(true);
    expect(items.extra('u01-i02')).toEqual(['물이요']);
    expect((await loadItems({ db, units: [] })).byId.has('u01-i02')).toBe(false);
    db.close();
  });

  it("can be Today's line, but never a single word", () => {
    const pool = [...PHRASES, ...unitPhrases(FIXTURE_UNITS)];
    const cards = ['u01-i05', 'u01-i06'].map((id) => ({ ...createCard(id, NOW, 'understand'), introducedAt: NOW }));
    const word = { ...pool.find((p) => p.id === 'u01-i06')!, style: 'C' as const };
    const lines = pickLines(cards, [], new Set(), 1, 1, [...pool.filter((p) => p.id !== word.id), word]);
    expect(lines.map((p) => p.id)).toEqual(['u01-i05']);
  });

  it('pass the import checks, with a lesson half done', () => {
    const at = NOW.toISOString();
    const progress = {
      uid: 'u01-l1', unit: 1, lesson: 1, step: 'new', startedDay: '2027-01-04', updatedAt: at, reviewSecondsUsed: 3,
      reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {},
      pending: {
        uid: 'x', id: 'u01-i02', answer: '물', mode: 'tiles', at: NOW.getTime(), confirm: false, introduced: false,
      },
      exampleFor: 'u01-i02', version: 'v1', quizMissed: ['u01-i02'],
      disputed: ['p001'],
    };
    const file = (row: object) => JSON.stringify({
      schemaVersion: 2,
      stores: {
        progress: [row], items: [{ id: 'u01-i02', extraAccepted: ['물이요'] }],
        talks: [{ uid: 't', day: '2027-01-04', phraseId: 'u01-i05', used: null }],
      },
    });
    expect(parseImport(file(progress)).data.progress[0]).toMatchObject({ exampleFor: 'u01-i02' });
    expect(() => parseImport(file({ ...progress, pending: { id: 'u01-i02' } }))).toThrow();
    expect(() => parseImport(file({ ...progress, disputed: [1] }))).toThrow();
    expect(() => parseImport(file({ ...progress, exampleFor: '' }))).toThrow();
  });
});

it('shows money in dollars', () => {
  expect([300, 250, 0, 6500, -300, -5].map(dollars)).toEqual(['$3', '$2.50', '$0', '$65', '-$3', '-$0.05']);
});

it('reads a typed amount, and refuses anything else', () => {
  expect(['4', '$4.5', ' 4.05 ', '.75', '0'].map(parseAmount)).toEqual([400, 450, 405, 75, 0]);
  for (const text of ['', '.', '-4', 'four', '1.234', '1,50', '4 dollars']) expect(typeof parseAmount(text), text).toBe('string');
});
