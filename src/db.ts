import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import { hasData, hasSafetyCopy, lastSafetyCopy, SAFETY_BUILD, saveSafetyCopy } from './backup';
import type { CheckState } from './check';
import type { LessonProgress } from './course';
import { dayKey } from './dates';
import { lessonReward, rewardUid, spendProblem, type RewardRecord } from './fund';
import type { LessonKind } from './lesson';
import { planMerge, unionResults, type Changes, type Data } from './merge';
import { isActive, type Pause } from './pause';
import { markUsed, type Card } from './schedule';
import type { Mode, Phrase, Style } from './types';

export const DB_NAME = 'korean-app';
export const SCHEMA_VERSION = 2;

/** A Fix list card (phrase set), or the user's changes to a built-in phrase. */
export interface ItemRecord { id: string; phrase?: Phrase; hidden?: boolean; extraAccepted?: string[]; updatedAt?: number; hiddenAt?: number }
// `id` is local to this device; `uid` is the same everywhere. Older records have no `uid` (see merge.ts).
export interface ReviewRecord {
  id?: number; uid?: string; phraseId: string; at: Date; correct: boolean; mode: Mode; answer: string;
  context?: 'review' | 'new' | 'quiz';
  confirm?: boolean; // the card was waiting to be confirmed when this was answered
  step?: number; // new course only
  source?: 'clip' | 'device'; // new course only: what was heard
}
export interface LessonRecord { id?: number; uid?: string; day: string; kind: LessonKind; minutes: number }
export interface TalkRecord { id?: number; uid?: string; day: string; phraseId: string; used: boolean | null }
export interface FixRecord {
  id?: number; uid?: string; at: Date; meant: string; said: string; better: string;
  type: 'word' | 'grammar' | 'pronunciation'; style: Style; phraseId?: string;
}
export interface AskRecord { id?: number; uid?: string; at: Date; phraseId: string; answer: string; status: 'open' | 'ok' | 'no' }
export interface SettingRecord { key: string; value: unknown; updatedAt?: number }
/** The last saved flashcard answer for one word in one direction. */
export interface FlashMark { got: boolean; at: number }
/** The `flashcards` setting, keyed "<wordId>:<ke|ek>". */
export type FlashMarks = Record<string, FlashMark>;
/** The latest time a Date can hold. Far past it, adding 1 changes nothing, and no newer answer could win. */
export const FLASH_AT_MAX = 8.64e15;

export const STORES = ['items', 'cards', 'reviews', 'lessons', 'talks', 'fixes', 'asks', 'settings', 'checkState', 'progress', 'rewards'] as const;
export type Store = (typeof STORES)[number];

/** How many records a merge adds and changes, per store. */
export type MergeSummary = Record<Store, { added: number; updated: number }>;
const summarize = (changes: Changes) => Object.fromEntries(STORES.map((s) => {
  const added = changes[s].filter((c) => c.isNew).length;
  return [s, { added, updated: changes[s].length - added }];
})) as MergeSummary;

/** Sync's limits on a merge: whether a safety copy is due, and whether the screen allows writing. */
export interface MergeGuard { copyDue?: boolean; copied?: () => unknown; allowed?: () => boolean }
export class MergeDeferred extends Error {}

// One step per schema version. Add new steps at the end; never edit or remove old ones.
const MIGRATIONS: ((db: IDBPDatabase) => void)[] = [
  (db) => {
    db.createObjectStore('items', { keyPath: 'id' });
    db.createObjectStore('cards', { keyPath: 'phraseId' });
    for (const name of ['reviews', 'lessons', 'talks', 'fixes', 'asks']) {
      db.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
    }
    db.createObjectStore('settings', { keyPath: 'key' });
    db.createObjectStore('checkState', { keyPath: 'id' });
  },
  (db) => {
    db.createObjectStore('progress', { keyPath: 'uid' });
    db.createObjectStore('rewards', { keyPath: 'uid' });
  },
];

/** Ask the browser not to evict the data. False if unsupported or refused. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await globalThis.navigator?.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** Everything, read in one transaction. An older database has only some of the stores. */
async function readStores(db: IDBPDatabase): Promise<Data> {
  const names = STORES.filter((s) => db.objectStoreNames.contains(s));
  const tx = db.transaction(names, 'readonly');
  const rows = await Promise.all(names.map((s) => tx.objectStore(s).getAll()));
  await tx.done;
  return Object.fromEntries(names.map((s, i) => [s, rows[i]!])) as Data;
}

/** Open at whatever version it is. undefined if there is no database, and none is created. */
async function openExisting(name: string): Promise<IDBPDatabase | undefined> {
  let missing = false;
  try {
    return await openDB(name, undefined, {
      upgrade(_db, _old, _new, tx) {
        missing = true;
        tx.done.catch(() => {});
        tx.abort();
      },
    });
  } catch (error) {
    if (missing) return undefined;
    throw error;
  }
}

/** An older database could not be changed to this version. It is left as it was. */
export class UpgradeError extends Error {
  constructor(cause: unknown) {
    super("Couldn't update the storage.", { cause });
    this.name = 'UpgradeError';
  }
}

/**
 * Before an older database is changed, copy it, even if copies already exist. Throws if that fails.
 * True if there is an older database to upgrade.
 */
async function copyBeforeUpgrade(name: string): Promise<boolean> {
  const old = await openExisting(name);
  if (!old) return false;
  try {
    if (old.version >= SCHEMA_VERSION) return false;
    const stores = await readStores(old);
    if (!hasData(stores)) return true;
    await saveSafetyCopy(`${name}-backup`, { takenAt: new Date().toISOString(), schemaVersion: old.version, stores, build: SAFETY_BUILD });
    return true;
  } finally {
    old.close();
  }
}

/** Whether a safety copy is there, without reading the app's data. False if that can't be told. */
async function alreadyCopied(backupName: string): Promise<boolean> {
  try {
    // Never creates the database.
    const db = await openExisting(backupName);
    if (!db) return false;
    try {
      // Copies kept by a newer version can't be opened, and are left for the check below to report.
      return db.version === 1 && (await db.count('copies')) > 0;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

/**
 * Which SAFETY_BUILD has had its copy, so the last copy isn't read at every open. Without localStorage
 * the answer is no, which only means checking the copy again.
 */
const marker = (backupName: string) => `safety-build:${backupName}`;
function marked(backupName: string): boolean {
  try {
    return localStorage.getItem(marker(backupName)) === String(SAFETY_BUILD);
  } catch {
    return false;
  }
}
function mark(backupName: string): void {
  try {
    localStorage.setItem(marker(backupName), String(SAFETY_BUILD));
  } catch { /* checked again next time */ }
}

/** For exporting when the app won't open. It only reads, and never touches the safety copies. */
export async function readAppData(name = DB_NAME) {
  const db = await openExisting(name);
  if (!db) throw new Error('There is no data to read.');
  try {
    return { schemaVersion: db.version, stores: await readStores(db) };
  } finally {
    db.close();
  }
}

export interface TabEvents {
  /** An older version of the app is open elsewhere. Opening continues once it is closed. */
  onBlocked?: () => void;
  /** A newer version wants the database. This one has already been closed. */
  onBlocking?: () => void;
}

export type CompleteResult =
  | { status: 'completed'; cents: number }
  | { status: 'already' | 'day-taken'; cents: 0 };

/** The lesson was saved by another tab, or changed by an import, since this copy of it was read. */
export class StaleLessonError extends Error {
  constructor(message = 'This lesson changed since it was read.') {
    super(message);
    this.name = 'StaleLessonError';
  }
}

/** An answer that waited on screen. It may be saved long after it was given. */
export interface HeldAnswer {
  at: number; // when it was given
  /** The change to its card, made only if the card hasn't moved on since. */
  card?: {
    id: string; confirm: boolean; introduced: boolean; apply: (stored: Card | undefined) => Card;
    /** Saved with the progress only if the card change is made. */
    applied?: Partial<LessonProgress>;
  };
}

function movedOn(stored: Card | undefined, at: number, held: NonNullable<HeldAnswer['card']>): boolean {
  if (!stored) return false;
  return (stored.stepAt ?? -Infinity) > at // new course: stepped since
    || (stored.fsrs.last_review?.getTime() ?? 0) > at // answered since
    || (held.confirm && !stored.confirm) // confirmed since
    || held.introduced !== !!stored.introducedAt; // introduced, or reset, since
}

/** New course: the stored card was stepped later than the one about to be written, so it has moved on. */
const steppedLater = (stored: Card | undefined, next: Card) =>
  stored?.stepAt !== undefined && stored.stepAt > (next.stepAt ?? -Infinity);

/** New course: what a merge never takes off a card, a save doesn't either, even from an out-of-date screen. */
function keepLearned(stored: Card | undefined, next: Card): Card {
  if (stored?.stepAt === undefined) return next;
  return {
    ...next,
    ...(stored.everLearned ? { everLearned: true } : {}),
    ...(stored.stage === 'used' ? { stage: 'used' } : {}),
  };
}

/** The raw database is not returned, so nothing outside can delete or edit reviews or rewards. */
export async function openAppDb(name = DB_NAME, events: TabEvents = {}) {
  const older = await copyBeforeUpgrade(name);
  let failed: unknown;
  const db = await openDB(name, SCHEMA_VERSION, {
    upgrade(d, oldVersion, _newVersion, tx) {
      try {
        for (const step of MIGRATIONS.slice(oldVersion)) step(d);
      } catch (error) {
        // Thrown out of this handler it would be reported as uncaught, so undo the upgrade here.
        failed = error;
        tx.done.catch(() => {});
        tx.abort();
      }
    },
    blocked: () => events.onBlocked?.(),
    blocking(_current, _blocked, event) {
      (event.target as IDBDatabase).close();
      events.onBlocking?.();
    },
  }).catch((error: unknown) => {
    throw older ? new UpgradeError(failed ?? error) : (failed ?? error);
  });
  const all = <T>(store: Store) => db.getAll(store) as Promise<T[]>;
  const put = async (store: Store, value: object) => { await db.put(store, value); };
  // Added records always get a fresh id and uid. This is what keeps reviews append-only.
  const fresh = <T extends { id?: number }>({ id: _ignored, ...r }: T) => ({ ...r, uid: crypto.randomUUID() });
  const add = async (store: Store, value: { id?: number }) => (await db.add(store, fresh(value))) as number;
  /** For items and settings, so a merge can tell which change is newer. */
  const stamped = <T extends object>(value: T) => ({ ...value, updatedAt: Date.now() });

  /** One transaction. Any failure, thrown or async, aborts it so nothing is saved. */
  async function atomic(
    stores: Store[],
    work: (tx: IDBPTransaction<unknown, Store[], 'readwrite'>, queue: (p: Promise<unknown>) => void) => unknown,
  ): Promise<void> {
    const tx = db.transaction(stores, 'readwrite');
    const pending: Promise<unknown>[] = [tx.done];
    try {
      await work(tx, (p) => { pending.push(p); });
      await Promise.all(pending);
    } catch (error) {
      try { tx.abort(); } catch { /* already finished or aborted */ }
      await Promise.allSettled(pending);
      throw error;
    }
  }

  type Tx = IDBPTransaction<unknown, Store[], 'readwrite'>;

  /** Whether the stored card is no longer the one the question showed (another tab, or sync). */
  const changedSince = (stored: Card, shown: Card) =>
    stored.fsrs.last_review?.getTime() !== shown.fsrs.last_review?.getTime()
    || stored.confirmed !== shown.confirmed || !!stored.confirm !== !!shown.confirm
    || !!stored.introducedAt !== !!shown.introducedAt
    || stored.stepAt !== shown.stepAt; // new course: a step that FSRS didn't rate

  /** Add a day's row, or update the one with this id. Returns its id. */
  async function writeRow(tx: Tx, row: LessonRecord): Promise<number> {
    const store = tx.objectStore('lessons');
    const old = row.id === undefined ? undefined : (await store.get(row.id)) as LessonRecord | undefined;
    if (old) return (await store.put({ ...old, minutes: row.minutes })) as number;
    return (await store.add(fresh(row))) as number;
  }

  /** The day counts as showing up. Minutes are added to that day's full lesson row. */
  async function markDay(tx: Tx, queue: (p: Promise<unknown>) => void, day: string, minutes: number) {
    const rows = (await tx.objectStore('lessons').getAll()) as LessonRecord[];
    const row = rows.find((l) => l.day === day && l.kind === 'full');
    queue(row
      ? tx.objectStore('lessons').put({ ...row, minutes: Math.round((row.minutes + minutes) * 10) / 10 })
      : tx.objectStore('lessons').add(fresh<LessonRecord>({ day, kind: 'full', minutes })));
  }

  /** A completed lesson is never changed again, and only completeLesson may complete one. */
  async function writeProgress(tx: Tx, queue: (p: Promise<unknown>) => void, progress: LessonProgress) {
    if (progress.completedDay || progress.step === 'done') throw new Error('Use completeLesson to finish a lesson.');
    const old = (await tx.objectStore('progress').get(progress.uid)) as LessonProgress | undefined;
    if (old?.completedDay) throw new StaleLessonError('This lesson is already done.');
    // The copy being saved must have been read from what is stored now.
    if (old?.version !== progress.version) throw new StaleLessonError();
    // New course: a merge can add results to the stored row without changing its version.
    const k = progress.k && old?.k
      ? { k: { ...progress.k, results: unionResults(old.k.results, progress.k.results) } } : {};
    const saved: LessonProgress = { ...progress, ...k, version: crypto.randomUUID() };
    queue(tx.objectStore('progress').put(saved));
    return saved;
  }

  // Answers are only ever added, under ids that only go up, and are never changed. So the ones read before
  // are remembered, and only newer ones are read, whoever added them (an import, sync, or another tab).
  const answers = { rows: [] as ReviewRecord[], uids: new Set<string | undefined>(), last: 0 };
  const newer = () => (answers.last ? IDBKeyRange.lowerBound(answers.last, true) : undefined);
  /** `rows` must be saved already, never ones added by a transaction that could still fail. */
  function remember(rows: ReviewRecord[]): void {
    for (const row of rows) {
      if (row.id! <= answers.last) continue; // another read got here first
      answers.rows.push(row);
      answers.uids.add(row.uid);
      answers.last = row.id!;
    }
  }

  /** Whether an answer with this uid is stored already. Call it before the transaction adds any. */
  async function has(tx: Tx, store: 'reviews' | 'asks', uid: string | undefined): Promise<boolean> {
    if (uid === undefined) return false;
    if (store === 'reviews') {
      remember((await tx.objectStore(store).getAll(newer())) as ReviewRecord[]);
      return answers.uids.has(uid);
    }
    return ((await tx.objectStore(store).getAll()) as { uid?: string }[]).some((r) => r.uid === uid);
  }

  async function readAll(tx: IDBPTransaction<unknown, Store[], 'readwrite'>): Promise<Data> {
    const rows = await Promise.all(STORES.map((s) => tx.objectStore(s).getAll()));
    return Object.fromEntries(STORES.map((s, i) => [s, rows[i]!])) as Data;
  }
  const snapshot = () => readStores(db as unknown as IDBPDatabase);
  const backupName = `${name}-backup`;
  const copy = (stores: Data) =>
    saveSafetyCopy(backupName,
      { takenAt: new Date().toISOString(), schemaVersion: SCHEMA_VERSION, stores, build: SAFETY_BUILD });

  /** Read and change the pauses in one transaction, so two tabs can't both add one. */
  const changePauses = (change: (pauses: Pause[]) => Pause[] | undefined) =>
    atomic(['settings'], async (tx, queue) => {
      const row = (await tx.objectStore('settings').get('pauses')) as { value: Pause[] } | undefined;
      const value = change(row?.value ?? []);
      if (value) queue(tx.objectStore('settings').put(stamped({ key: 'pauses', value })));
    });

  // The first time this build finds data, copy it before anything is written.
  try {
    // Everything is read only when a copy may still be needed.
    if (!(marked(backupName) && await alreadyCopied(backupName))) {
      const stores = await snapshot();
      if (hasData(stores)) {
        // A last copy that can't be read counts as none. Saving the new one still has to work.
        const last = await lastSafetyCopy(backupName).catch(() => undefined);
        if (last?.build !== SAFETY_BUILD) await copy(stores);
        mark(backupName);
      }
    }
  } catch (error) {
    db.close();
    throw error;
  }

  return {
    getItems: () => all<ItemRecord>('items'),
    putItem: (item: ItemRecord) => put('items', stamped(item)),
    getCards: () => all<Card>('cards'),
    putCard: (card: Card) => put('cards', card),
    getReviews: async () => {
      remember((await db.getAll('reviews', newer())) as ReviewRecord[]);
      return answers.rows.slice();
    },
    /** One store as it is, for sync. */
    getRows: (store: Store) => all<object>(store),
    addReview: (r: ReviewRecord) => add('reviews', r),
    /**
     * Save an answer: the review, its card, the day's row, and any "This sounds off" item, all together or not at all.
     * With `shown`, a card that has changed since it was shown is left as it is, and only the review is kept.
     */
    async recordAnswer(
      review: ReviewRecord, card: Card | ((stored: Card | undefined) => Card),
      { item, day, shown }: { item?: ItemRecord; day?: LessonRecord; shown?: Card } = {},
    ): Promise<{ card?: Card; rowId?: number }> {
      const result: { card?: Card; rowId?: number } = {};
      await atomic(['reviews', 'cards', 'lessons', 'items'], async (tx, queue) => {
        const id = typeof card === 'function' ? review.phraseId : card.phraseId;
        const old = (await tx.objectStore('cards').get(id)) as Card | undefined;
        const confirm = old?.confirm || shown?.confirm;
        queue(tx.objectStore('reviews').add(fresh(confirm ? { ...review, confirm: true } : review)));
        const next = old && shown && changedSince(old, shown) ? undefined : typeof card === 'function' ? card(old) : card;
        if (!next || steppedLater(old, next)) result.card = old;
        else {
          result.card = keepLearned(old, next);
          queue(tx.objectStore('cards').put(result.card));
        }
        if (item) queue(tx.objectStore('items').put(stamped(item)));
        if (day) result.rowId = await writeRow(tx, day);
      });
      return result;
    },
    /** A "Mine may be right" and the day's row, together. Returns the row's id. */
    async recordAsk(ask: AskRecord, day: LessonRecord): Promise<number> {
      let rowId!: number;
      await atomic(['asks', 'lessons'], async (tx, queue) => {
        queue(tx.objectStore('asks').add(fresh(ask)));
        rowId = await writeRow(tx, day);
      });
      return rowId;
    },
    getProgress: () => all<LessonProgress>('progress'),
    getLessonProgress: async (uid: string) => (await db.get('progress', uid)) as LessonProgress | undefined,
    /** Returns the saved copy, which the next save must be made from. */
    async putProgress(progress: LessonProgress): Promise<LessonProgress> {
      let saved = progress;
      await atomic(['progress'], async (tx, queue) => { saved = await writeProgress(tx, queue, progress); });
      return saved;
    },
    /**
     * One step of a lesson: progress, and any review and card, together. The day of progress.updatedAt
     * counts as showing up. `minutes` is the time since the last save. `ask` is a "Mine may be right",
     * and `item` a "This sounds off". `held` is an answer that waited on screen: a review or question with a
     * uid already stored is not added again, and one given on an earlier day doesn't count today.
     * Refused with StaleLessonError if progress was saved by someone else since it was read.
     * A card of the new course that was stepped later than `card`, or changed since `shown`, is left as it is
     * and returned. The review and progress are still saved.
     */
    async recordLessonAnswer(
      progress: LessonProgress,
      { review, card, shown, ask, item, held, minutes = 0 }: {
        review?: ReviewRecord; card?: Card; shown?: Card; ask?: AskRecord; item?: ItemRecord; held?: HeldAnswer;
        minutes?: number;
      } = {},
    ): Promise<{ progress: LessonProgress; card?: Card }> {
      let saved = progress;
      let stored: Card | undefined;
      await atomic(['progress', 'reviews', 'cards', 'lessons', 'asks', 'items'], async (tx, queue) => {
        const repeated = await has(tx, 'reviews', review?.uid) || await has(tx, 'asks', ask?.uid);
        const cardId = held?.card?.id ?? card?.phraseId;
        const old = cardId === undefined ? undefined : (await tx.objectStore('cards').get(cardId)) as Card | undefined;
        const change = held?.card && !repeated && !movedOn(old, held.at, held.card) ? held.card : undefined;
        const next = change ? change.apply(old) : card;
        const changed = old?.stepAt !== undefined && !!shown && changedSince(old, shown);
        const written = next && !changed && !steppedLater(old, next) ? next : undefined;
        // What goes with the card change is saved only if the card is.
        saved = await writeProgress(tx, queue,
          written && change?.applied ? { ...progress, ...change.applied } : progress);
        stored = old;
        if (review && !repeated) {
          const confirm = old?.confirm || held?.card?.confirm;
          queue(tx.objectStore('reviews').add(
            { ...fresh(confirm ? { ...review, confirm: true } : review), ...(review.uid ? { uid: review.uid } : {}) }));
        }
        if (written) {
          stored = keepLearned(old, written);
          queue(tx.objectStore('cards').put(stored));
        }
        if (ask && !repeated) {
          queue(tx.objectStore('asks').add({ ...fresh(ask), ...(ask.uid ? { uid: ask.uid } : {}) }));
        }
        if (item) queue(tx.objectStore('items').put(stamped(item)));
        const today = dayKey(progress.updatedAt);
        if (!held || dayKey(new Date(held.at)) === today) await markDay(tx, queue, today, minutes);
      });
      return { progress: saved, ...(stored ? { card: stored } : {}) };
    },
    /**
     * Finish a lesson that is at its last step, and pay for it, in one transaction. A lesson is paid once,
     * and only one is completed per day. `loaded` is the copy the screen is showing. `talk` is the line
     * chosen to say, saved only with the completion.
     */
    async completeLesson(
      loaded: Pick<LessonProgress, 'uid' | 'version'>, now: Date, talk?: TalkRecord,
    ): Promise<CompleteResult> {
      const { uid } = loaded;
      let result: CompleteResult = { status: 'already', cents: 0 };
      await atomic(['progress', 'rewards', 'lessons', 'talks'], async (tx, queue) => {
        const rows = (await tx.objectStore('progress').getAll()) as LessonProgress[];
        const progress = rows.find((p) => p.uid === uid);
        if (!progress) throw new Error('That lesson has not been started.');
        if (progress.completedDay) return;
        if (progress.version !== loaded.version) throw new StaleLessonError();
        const day = dayKey(now);
        if (rows.some((p) => p.completedDay === day)) {
          result = { status: 'day-taken', cents: 0 };
          return;
        }
        if (progress.step !== 'take') throw new Error('The lesson is not at its last step.');
        const rewards = (await tx.objectStore('rewards').getAll()) as RewardRecord[];
        const cents = rewards.some((r) => r.uid === rewardUid(uid)) ? 0 : lessonReward(rewards, day);
        queue(tx.objectStore('progress').put(
          { ...progress, step: 'done', completedDay: day, updatedAt: now, version: crypto.randomUUID() }));
        if (cents > 0) {
          queue(tx.objectStore('rewards').add({ uid: rewardUid(uid), at: now, day, kind: 'earned', cents }));
        }
        if (talk) queue(tx.objectStore('talks').add(fresh(talk)));
        await markDay(tx, queue, day, 0);
        result = { status: 'completed', cents };
      });
      return result;
    },
    getRewards: async () => (await all<RewardRecord>('rewards')).sort((a, b) => a.at.getTime() - b.at.getTime()),
    /** Record money spent. Refused unless it is a whole number of cents, above zero, and within the balance. */
    addSpend: (cents: number, note: string, now: Date) =>
      atomic(['rewards'], async (tx, queue) => {
        const problem = spendProblem((await tx.objectStore('rewards').getAll()) as RewardRecord[], cents);
        if (problem) throw new Error(problem);
        queue(tx.objectStore('rewards').add({
          uid: `spent:${crypto.randomUUID()}`, at: now, day: dayKey(now), kind: 'spent', cents,
          ...(note.trim() ? { note: note.trim() } : {}),
        }));
      }),
    /** A Fix list entry, with its item and card if it makes one. */
    saveFix: (fix: FixRecord, item?: ItemRecord, card?: Card) =>
      atomic(['items', 'cards', 'fixes'], (tx, queue) => {
        if (item) queue(tx.objectStore('items').put(stamped(item)));
        if (card) queue(tx.objectStore('cards').put(card));
        queue(tx.objectStore('fixes').add(fresh(fix)));
      }),
    /** "She says OK": close the question and accept the answer. */
    acceptAsk: (ask: AskRecord & { id: number }, item: ItemRecord) =>
      atomic(['asks', 'items'], (tx, queue) => {
        queue(tx.objectStore('asks').put({ ...ask, status: 'ok' }));
        queue(tx.objectStore('items').put(stamped(item)));
      }),
    getLessons: () => all<LessonRecord>('lessons'),
    addLesson: (l: LessonRecord) => add('lessons', l),
    updateLesson: (id: number, minutes: number) =>
      atomic(['lessons'], async (tx, queue) => {
        const lesson = (await tx.objectStore('lessons').get(id)) as LessonRecord;
        queue(tx.objectStore('lessons').put({ ...lesson, minutes }));
      }),
    /** Oldest day first: merged talks can be older than the ones already here. */
    getTalks: async () => (await all<TalkRecord>('talks')).sort((a, b) => a.day.localeCompare(b.day) || a.id! - b.id!),
    addTalk: (t: TalkRecord) => add('talks', t),
    putTalk: (t: TalkRecord & { id: number }) => put('talks', t),
    getFixes: () => all<FixRecord>('fixes'),
    addFix: (f: FixRecord) => add('fixes', f),
    getAsks: () => all<AskRecord>('asks'),
    addAsk: (a: AskRecord) => add('asks', a),
    putAsk: (a: AskRecord & { id: number }) => put('asks', a),
    /**
     * "Did you use it?": the answer and, after a yes, the card, together. A phrase with no card gets none,
     * as a card would stop its lesson from ever teaching it. True if a card was marked as Used.
     */
    async closeTalk(talk: TalkRecord & { id: number }, used: boolean, now: Date): Promise<boolean> {
      let marked = false;
      await atomic(['talks', 'cards'], async (tx, queue) => {
        const card = used ? (await tx.objectStore('cards').get(talk.phraseId)) as Card | undefined : undefined;
        if (card) queue(tx.objectStore('cards').put(markUsed(card, now)));
        marked = !!card;
        queue(tx.objectStore('talks').put({ ...talk, used }));
      });
      return marked;
    },
    getSetting: async <T>(key: string): Promise<T | undefined> =>
      ((await db.get('settings', key)) as { key: string; value: T } | undefined)?.value,
    putSetting: (key: string, value: unknown) => put('settings', stamped({ key, value })),
    /** Several settings at once, all or nothing. */
    putSettings: (values: Record<string, unknown>) =>
      atomic(['settings'], (tx, queue) => {
        for (const [key, value] of Object.entries(values)) queue(tx.objectStore('settings').put(stamped({ key, value })));
      }),
    getFlash: async () => ((await db.get('settings', 'flashcards')) as { value: FlashMarks } | undefined)?.value ?? {},
    /** Read and change the marks in one transaction, so two tabs keep each other's answers. */
    markFlash: (key: string, got: boolean, nowMs: number) =>
      atomic(['settings'], async (tx, queue) => {
        const row = (await tx.objectStore('settings').get('flashcards')) as { value: FlashMarks } | undefined;
        const value = row?.value ?? {};
        // Always later than the mark it replaces, even with the clock set back.
        const at = Math.min(Math.max(nowMs, (value[key]?.at ?? -1) + 1), FLASH_AT_MAX);
        queue(tx.objectStore('settings').put(stamped({ key: 'flashcards', value: { ...value, [key]: { got, at } } })));
      }),
    getPauses: async () => ((await db.get('settings', 'pauses')) as { value: Pause[] } | undefined)?.value ?? [],
    /** Pause from `start`, until resumed or until `end`, the first day back. Nothing happens if already paused. */
    startPause: (start: string, end?: string) =>
      changePauses((pauses) => {
        if (end !== undefined && end <= start) throw new Error('The return day must be after the start.');
        if (pauses.some((p) => isActive(p, start))) return undefined;
        return [...pauses, { id: crypto.randomUUID(), start, ...(end === undefined ? {} : { end }), updatedAt: Date.now() }];
      }),
    /** End every pause that is on. Entries are never removed. */
    endPause: (today: string) =>
      changePauses((pauses) => (pauses.some((p) => isActive(p, today))
        ? pauses.map((p) => (isActive(p, today)
          // Always later than the copy it was made from, even with the clock set back.
          ? { ...p, end: p.start > today ? p.start : today, updatedAt: Math.max(Date.now(), p.updatedAt + 1) }
          : p))
        : undefined)),
    getCheckState: async () => (await db.get('checkState', 'check')) as CheckState | undefined,
    /**
     * Save check progress. When finishing, pass the cards so both are saved together.
     * A finished check is locked: later saves are rejected and no card is touched.
     */
    async saveCheck(state: CheckState, cards: Card[] = []): Promise<void> {
      if (state.finished && !cards.length) throw new Error('A finished check needs its cards.');
      await atomic(['checkState', 'cards'], async (tx, queue) => {
        const old = (await tx.objectStore('checkState').get('check')) as CheckState | undefined;
        if (old?.finished) throw new Error('The starting check is finished and locked.');
        for (const c of cards) {
          const stored = (await tx.objectStore('cards').get(c.phraseId)) as Card | undefined;
          if (!steppedLater(stored, c)) queue(tx.objectStore('cards').put(keepLearned(stored, c)));
        }
        queue(tx.objectStore('checkState').put(state));
      });
    },
    exportAll: async () => ({ schemaVersion: SCHEMA_VERSION, stores: await snapshot() }),
    /** What mergeIn would do now, without writing anything. `incoming` must already be validated. */
    mergeSummary: async (incoming: Data) => summarize(planMerge(await snapshot(), incoming)),
    /**
     * Add other data to this app (see merge.ts). A non-empty app is copied first, and if that fails
     * nothing is merged. All stores are written in one transaction, so any error saves nothing.
     */
    async mergeIn(incoming: Data, { copyDue = true, copied, allowed }: MergeGuard = {}): Promise<MergeSummary> {
      const check = () => { if (allowed && !allowed()) throw new MergeDeferred(); };
      const before = await snapshot();
      const planned = planMerge(before, incoming);
      if (STORES.every((s) => !planned[s].length)) return summarize(planned);
      check();
      if (copyDue && hasData(before)) {
        await copy(before);
        await copied?.();
      }
      let done = planned;
      await atomic([...STORES], async (tx, queue) => {
        done = planMerge(await readAll(tx), incoming);
        check();
        for (const s of STORES) {
          for (const { row, isNew } of done[s]) {
            const store = tx.objectStore(s);
            queue(isNew || s === 'rewards' ? store.add(row) : store.put(row));
          }
        }
      });
      return summarize(done);
    },
    hasSafetyCopy: () => hasSafetyCopy(backupName),
    lastSafetyCopy: () => lastSafetyCopy(backupName),
    close: () => db.close(),
  };
}
export type AppDb = Awaited<ReturnType<typeof openAppDb>>;
