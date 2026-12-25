import { describe, expect, it } from 'vitest';
import type { ItemRecord, SettingRecord, Store } from '../src/db';
import { STORES } from '../src/db';
import { planMerge, stable, uidOf, type Data, type Row } from '../src/merge';
import { createCard, type Card } from '../src/schedule';

const at = (day: number) => new Date(Date.UTC(2027, 0, day, 12));
const data = (some: Partial<Record<Store, Row[]>>): Data =>
  ({ ...Object.fromEntries(STORES.map((s) => [s, []])), ...some }) as unknown as Data;
/** What one store's local record becomes; the local one if nothing is written. */
function merged<T extends object>(store: Store, local: T, incoming: T): T {
  const changes = planMerge(data({ [store]: [local] }), data({ [store]: [incoming] }))[store];
  return changes.length ? (changes[0]!.row as T) : local;
}
/** The same answer whichever device is local. */
function both<T extends object>(store: Store, a: T, b: T): T {
  const one = merged(store, a, b);
  expect(stable(merged(store, b, a))).toBe(stable(one));
  return one;
}

function card(extra: Partial<Card>, reviewed?: number, reps = 0): Card {
  const base = createCard('p001', at(1));
  return { ...base, fsrs: { ...base.fsrs, reps, ...(reviewed ? { last_review: at(reviewed) } : {}) }, ...extra };
}

describe('merging cards', () => {
  it('takes the card reviewed last, whole, even if it went backwards', () => {
    const old = card({ stage: 'recall', mode: 'keyboard', confirmed: true, introducedAt: at(2) }, 3, 5);
    const reset = card({ stage: 'new', introducedAt: at(4) }, 6, 1);
    expect(both('cards', old, reset)).toEqual(reset);
  });
  it('treats no review as oldest, then prefers more reps, then a higher stage', () => {
    expect(both('cards', card({ stage: 'recall' }), card({ stage: 'new' }, 2)).stage).toBe('new');
    expect(both('cards', card({ stage: 'recall' }, 2, 1), card({ stage: 'new' }, 2, 2)).stage).toBe('new');
    expect(both('cards', card({ stage: 'new' }, 2, 2), card({ stage: 'recall' }, 2, 2)).stage).toBe('recall');
  });
  it('prefers an introduced card when the review, reps, and stage tie', () => {
    const reset = card({ stage: 'new', introducedAt: null }, 4, 2);
    for (const day of [1, 4, 9]) {
      const introduced = card({ stage: 'new', introducedAt: at(day) }, 4, 2);
      expect(both('cards', reset, introduced)).toEqual(introduced);
    }
  });
  it('breaks a full tie the same way on both devices', () => {
    both('cards', card({ mode: 'tiles' }), card({ mode: 'keyboard' }));
  });
  it('keeps Used from either copy, on top of the newer card', () => {
    const used = card({ stage: 'used', introducedAt: at(2) }, 2, 1);
    const newer = card({ stage: 'understand', introducedAt: at(2), tileStreak: 2 }, 8, 4);
    expect(both('cards', used, newer)).toEqual({ ...newer, stage: 'used' });
  });
  it('keeps fields it does not know about with the winning card', () => {
    const later = { ...card({}, 9), known: true } as Card;
    expect(both('cards', card({}, 2), later)).toHaveProperty('known', true);
  });
});

describe('merging other records', () => {
  it('only ever adds answers and Fix list entries', () => {
    const review = { id: 1, phraseId: 'p001', at: at(1), correct: true, mode: 'tiles', answer: 'a' } as const;
    expect(merged('reviews', review, { ...review, id: 9, correct: false })).toBe(review);
    const plan = planMerge(data({ reviews: [review] }), data({ reviews: [{ ...review, id: 1, at: at(2) }] }));
    expect(plan.reviews).toEqual([{ isNew: true, row: {
      phraseId: 'p001', at: at(2), correct: true, mode: 'tiles', answer: 'a', uid: 'v1:r:2027-01-02T12:00:00.000Z:p001:tiles',
    } }]);
  });
  it('derives the same uid for a version 1 record every time', () => {
    expect(uidOf.lessons({ id: 3, day: '2027-01-04', kind: 'full', minutes: 1 })).toBe('v1:l:3:2027-01-04:full');
    expect(uidOf.talks({ id: 2, day: '2027-01-04', phraseId: 'p001', used: null })).toBe('v1:t:2:2027-01-04:p001');
    expect(uidOf.asks({ at: at(1), phraseId: 'p001', answer: '', status: 'open' })).toBe('v1:a:2027-01-01T12:00:00.000Z:p001');
    expect(uidOf.fixes({ at: at(1), meant: '', said: '', better: '', type: 'word', style: 'C' })).toBe('v1:f:2027-01-01T12:00:00.000Z:word');
  });
  it('moves lessons, talks, and questions forward, keeping the local id', () => {
    const lesson = { uid: 'l', day: '2027-01-04', kind: 'full', minutes: 1 };
    expect(merged('lessons', { ...lesson, id: 1 }, { ...lesson, id: 7, minutes: 3 })).toEqual({ ...lesson, id: 1, minutes: 3 });
    expect(both('lessons', lesson, { ...lesson, minutes: 3 }).minutes).toBe(3);
    const talk = (used: boolean | null) => ({ uid: 't', day: '2027-01-04', phraseId: 'p001', used });
    expect(both('talks', talk(null), talk(false)).used).toBe(false);
    expect(both('talks', talk(true), talk(false)).used).toBe(true);
    const ask = (status: string) => ({ uid: 'a', at: at(1), phraseId: 'p001', answer: 'a', status });
    expect(both('asks', ask('open'), ask('no')).status).toBe('no');
    expect(both('asks', ask('ok'), ask('no')).status).toBe('ok');
  });
  it('combines the changes to a phrase', () => {
    const item = (extra: Partial<ItemRecord>): ItemRecord => ({ id: 'p001', ...extra });
    expect(both('items', item({ extraAccepted: ['b'] }), item({ extraAccepted: ['a'] })).extraAccepted).toEqual(['a', 'b']);
    expect(both('items', item({ hidden: true }), item({ hidden: false })).hidden).toBe(true);
    expect(both('items', item({ hidden: true, hiddenAt: 1 }), item({ hidden: false, hiddenAt: 2 })).hidden).toBe(false);
    expect(both('items', item({ hidden: true, hiddenAt: 3 }), item({ hidden: false, hiddenAt: 2 })).hidden).toBe(true);
    // Only one side has ever chosen: that choice wins.
    expect(both('items', item({ hidden: true }), item({ hidden: false, hiddenAt: 1 })).hidden).toBe(false);
    // Another change to the item, however new, says nothing about hiding.
    expect(both('items', item({ hidden: true, hiddenAt: 1, updatedAt: 1 }), item({ updatedAt: 9 })).hidden).toBe(true);
    expect(both('items', item({ hidden: true, updatedAt: 1 }), item({ hidden: false, updatedAt: 9 })).hidden).toBe(true);
    const phrase = { id: 'fix-1' } as NonNullable<ItemRecord['phrase']>;
    expect(both('items', { id: 'fix-1', phrase }, { id: 'fix-1', hidden: true, updatedAt: 5 } as ItemRecord).phrase).toEqual(phrase);
  });
  it('keeps the later choice for a hidden text', () => {
    const hide = { id: 'text:u03-rule', hidden: true, hiddenAt: 1 };
    const show = { id: 'text:u03-rule', hidden: false, hiddenAt: 2 };
    expect(both('items', hide, show).hidden).toBe(false);
    expect(both('items', { ...hide, hiddenAt: 3 }, show).hidden).toBe(true);
  });
  it('ignores repeated accepted answers, so nothing looks new', () => {
    const item = { id: 'p001', extraAccepted: ['b', 'a', 'a'] };
    expect(planMerge(data({ items: [item] }), data({ items: [item] })).items).toEqual([]);
    expect(planMerge(data({ items: [item] }), data({ items: [{ id: 'p001', extraAccepted: ['a', 'b'] }] })).items).toEqual([]);
  });
  it('follows the settings rules', () => {
    const s = (key: string, value: unknown, updatedAt?: number): SettingRecord =>
      ({ key, value, ...(updatedAt ? { updatedAt } : {}) });
    expect(both('settings', s('firstUse', '2027-02-01', 9), s('firstUse', '2027-01-01', 1)).value).toBe('2027-01-01');
    expect(both('settings', s('moment', '', 9), s('moment', 'Lunch', 1)).value).toBe('Lunch');
    expect(both('settings', s('moment', 'Dinner', 9), s('moment', 'Lunch', 1)).value).toBe('Dinner');
    expect(both('settings', s('skipDays', 1, 9), s('skipDays', 3, 1)).value).toBe(1);
    expect(both('settings', s('skipDays', 1, 9), s('skipDays', 3)).value).toBe(1);
    expect(merged('settings', s('skipDays', 1), s('skipDays', 3)).value).toBe(1);
    expect(merged('settings', s('skipDays', 3), s('skipDays', 1)).value).toBe(3);
    expect(planMerge(data({}), data({ settings: [s('lastExport', '2027-01-01')] })).settings).toEqual([]);
  });
  it('prefers a finished check, then the one with more answers', () => {
    const check = (finished: boolean, rated: string[]) =>
      ({ id: 'check', finished, ratings: Object.fromEntries(rated.map((r) => [r, 'new'])), spotResults: {} });
    expect(both('checkState', check(true, []), check(false, ['a', 'b'])).finished).toBe(true);
    expect(Object.keys(both('checkState', check(false, ['a']), check(false, ['a', 'b'])).ratings)).toHaveLength(2);
  });
});

describe('a waiting answer in a replaced lesson', () => {
  const pending = {
    uid: 'h1', id: 'p001', answer: '가', correct: true, mode: 'tiles', at: at(2).getTime(), confirm: false, introduced: true,
  };
  const row = (step: string, more: object = {}) => ({ uid: 'u01-l2', step, updatedAt: at(2), ...more });
  const plan = (mine: object, theirs: object, extra: Partial<Record<Store, Row[]>> = {}) =>
    planMerge(data({ progress: [mine], ...extra }), data({ progress: [theirs] }));

  it.each(['review', 'new', 'quiz'])('is saved as its review, whichever side it is on: %s', (step) => {
    const waiting = row(step, { pending });
    const ahead = row('take');
    const review = {
      uid: 'h1', phraseId: 'p001', at: at(2), correct: true, mode: 'tiles', answer: '가', context: step,
    };
    for (const [mine, theirs] of [[waiting, ahead], [ahead, waiting]]) {
      const changes = plan(mine!, theirs!);
      expect(changes.reviews).toEqual([{ isNew: true, row: review }]);
      expect(changes.cards).toEqual([]);
    }
  });

  it('keeps the confirm mark, and saves two different waiting answers', () => {
    const other = { ...pending, uid: 'h2', id: 'p002', confirm: true };
    const changes = plan(row('review', { pending }), row('review', { pending: other, updatedAt: at(3) }));
    expect(changes.reviews.map((c) => c.row)).toEqual([expect.objectContaining({ uid: 'h1' })]);
    const reversed = plan(row('review', { pending: other }), row('review', { pending, updatedAt: at(3) }));
    expect(reversed.reviews.map((c) => c.row)).toEqual([expect.objectContaining({ uid: 'h2', confirm: true })]);
  });

  it('adds nothing when it is still waiting, already settled, or only an example', () => {
    const waiting = row('new', { pending });
    const ahead = row('take');
    expect(plan(waiting, row('new', { pending, updatedAt: at(3) })).reviews).toEqual([]);
    expect(plan(row('new', { pending, exampleFor: 'p001' }), ahead).reviews).toEqual([]);
    const saved = { id: 1, uid: 'h1', phraseId: 'p001', at: at(2), correct: true, mode: 'tiles', answer: '가' };
    expect(plan(waiting, ahead, { reviews: [saved] }).reviews).toEqual([]);
    const asked = { id: 1, uid: 'h1', at: at(2), phraseId: 'p001', answer: '가', status: 'open' };
    expect(plan(waiting, ahead, { asks: [asked] }).reviews).toEqual([]);
  });
});
