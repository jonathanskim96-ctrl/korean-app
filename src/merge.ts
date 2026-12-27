import type { AskRecord, FixRecord, FlashMarks, ItemRecord, LessonRecord, ReviewRecord, SettingRecord, Store, TalkRecord } from './db';
import type { CheckState } from './check';
import { STEP_ORDER, type LessonProgress } from './course';
import type { CourseSetting, Result } from './course2/types';
import type { RewardRecord } from './fund';
import type { Pause } from './pause';
import type { Card } from './schedule';

/** Combines two sets of app data. Pure, so both devices reach the same result. Nothing is ever removed. */

export type Row = object;
export type Data = Record<Store, Row[]>;
/** Records to write, per store. */
export type Changes = Record<Store, { row: Row; isNew: boolean }[]>;

/** The same text for the same content, whatever the key order. */
export function stable(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v) ?? '';
}

type Logged = { id?: number; uid?: string };
const bare = ({ id: _id, uid: _uid, ...rest }: Logged) => rest;

/** Records made before ids were added get one worked out from their content. They are never rewritten. */
export const uidOf = {
  reviews: (r: ReviewRecord) => r.uid ?? `v1:r:${r.at.toISOString()}:${r.phraseId}:${r.mode}`,
  fixes: (f: FixRecord) => f.uid ?? `v1:f:${f.at.toISOString()}:${f.type}`,
  asks: (a: AskRecord) => a.uid ?? `v1:a:${a.at.toISOString()}:${a.phraseId}`,
  lessons: (l: LessonRecord) => l.uid ?? `v1:l:${l.id}:${l.day}:${l.kind}`,
  talks: (t: TalkRecord) => t.uid ?? `v1:t:${t.id}:${t.day}:${t.phraseId}`,
};

/** The one with the higher rank, comparing in order; the last resort is the serialized form. */
function pick<T>(a: T, b: T, ...ranks: ((x: T) => number)[]): T {
  for (const rank of ranks) {
    const x = rank(a);
    const y = rank(b);
    if (x !== y) return x > y ? a : b;
  }
  return stable(bare(a as Logged)) >= stable(bare(b as Logged)) ? a : b;
}

const STAGE_RANK = { new: 0, understand: 1, recall: 2, used: 3 };

const lastReview = (c: Card) => c.fsrs.last_review?.getTime() ?? -Infinity;

/*
 * Two limits of the new course's merge rules, both accepted:
 * - A version from before the course doesn't know `stepAt` or `results`. Where its own rules tie (two steps
 *   on one day), it can put its older card or progress row back on the server. A newer device that has the
 *   later one keeps it and sends it again, but one that syncs in between gets the older copy until then.
 *   On the SAME device it is worse: an old tab shares the storage, so when it syncs it can write an older
 *   copy over newer work that was never sent, and that work is gone for good. The guard against this is in
 *   sw.js and tabs.ts: windows that run old code (they hold no lock and answer no ping) are reloaded once,
 *   and the app waits for them before the course starts or opens. The learner can still continue anyway,
 *   so the guard makes this unlikely, not impossible.
 * - A card with `stepAt` beats one without, even one reviewed later. Only a Fix list card reviewed the old
 *   way on another device can be in both states. Its review is kept, but not that review's scheduling.
 */

/**
 * A card with the new course's steps beats one without, and the one stepped later wins whole. The stage
 * and `everLearned` are left out until last, because merging can add them, and the order of merges must
 * not change the winner.
 */
function laterStep(a: Card, b: Card): Card {
  const core = ({ stage: _stage, everLearned: _ever, ...rest }: Card) => rest as Card;
  const x = core(a);
  const y = core(b);
  const ranks = [
    (c: Card) => c.stepAt ?? -Infinity, lastReview, (c: Card) => c.fsrs.reps, (c: Card) => (c.introducedAt ? 1 : 0),
  ];
  if (stable(x) === stable(y)) return STAGE_RANK[a.stage] >= STAGE_RANK[b.stage] ? a : b;
  return pick(x, y, ...ranks) === x ? a : b;
}

/**
 * The card reviewed last wins whole, or for the new course the card stepped last. 'used' comes from a talk,
 * not a review, so it is always kept, and so is `everLearned`.
 */
function mergeCard(a: Card, b: Card): Card {
  let winner = a.stepAt !== undefined || b.stepAt !== undefined ? laterStep(a, b) : pick(a, b,
    lastReview, (c) => c.fsrs.reps, (c) => STAGE_RANK[c.stage],
    // Introducing without a rating ("Mine may be right") changes none of the above.
    (c) => (c.introducedAt ? 1 : 0));
  if ((a.everLearned || b.everLearned) && !winner.everLearned) winner = { ...winner, everLearned: true };
  return a.stage === 'used' || b.stage === 'used' ? { ...winner, stage: 'used' } : winner;
}

/** Every result once, by id, in id order. Two different ones under one id are settled the same way anywhere. */
export function unionResults(...lists: Result[][]): Result[] {
  const byId = new Map<string, Result>();
  for (const r of lists.flat()) {
    const old = byId.get(r.id);
    if (!old || stable(r) > stable(old)) byId.set(r.id, r);
  }
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

const progressRanks: ((p: LessonProgress) => number)[] = [
  (p) => (p.completedDay ? 1 : 0), (p) => STEP_ORDER.indexOf(p.step), (p) => p.updatedAt.getTime(),
];

/** New-course rows (with `k`) keep every result from both, whichever row wins. */
function mergeProgress(a: LessonProgress, b: LessonProgress): LessonProgress {
  if (!a.k && !b.k) return pick(a, b, ...progressRanks);
  // The results are left out of the comparison, as merging adds to them.
  const bareResults = (p: LessonProgress) => (p.k ? { ...p, k: { ...p.k, results: [] } } : p);
  const x = bareResults(a);
  const winner = pick(x, bareResults(b), (p) => (p.k ? 1 : 0), ...progressRanks) === x ? a : b;
  return { ...winner, k: { ...winner.k!, results: unionResults(a.k?.results ?? [], b.k?.results ?? []) } };
}

/** The order of results doesn't count as a difference. */
const progressShape = (p: LessonProgress) => (p.k ? { ...p, k: { ...p.k, results: unionResults(p.k.results) } } : p);

const stamp = (r: { updatedAt?: number }) => r.updatedAt ?? -Infinity;

function mergeItem(a: ItemRecord, b: ItemRecord): ItemRecord {
  const newer = pick(a, b, stamp);
  const older = newer === a ? b : a;
  const out: ItemRecord = { ...older, ...newer };
  if (a.extraAccepted || b.extraAccepted) {
    out.extraAccepted = [...new Set([...(a.extraAccepted ?? []), ...(b.extraAccepted ?? [])])].sort();
  }
  // Hidden follows only the time it was last hidden or shown again, not other changes to the item.
  const at = (i: ItemRecord) => i.hiddenAt ?? -Infinity;
  if (a.hidden !== undefined || b.hidden !== undefined) {
    out.hidden = at(a) === at(b) ? !!(a.hidden || b.hidden) : !!(at(a) > at(b) ? a : b).hidden;
  }
  const hiddenAt = Math.max(at(a), at(b));
  if (Number.isFinite(hiddenAt)) out.hiddenAt = hiddenAt;
  return out;
}

/** How an item compares: the order or repeats of accepted answers, and a missing `hidden`, don't matter. */
const itemShape = (i: ItemRecord) =>
  ({ ...i, hidden: !!i.hidden, extraAccepted: [...new Set(i.extraAccepted ?? [])].sort() });

/** `local` is the record on this device, which matters only where a tie says to keep it. */
function mergeSetting(local: SettingRecord, other: SettingRecord): SettingRecord {
  switch (local.key) {
    case 'firstUse': {
      const value = [local.value as string, other.value as string].sort()[0]!;
      const updatedAt = Math.max(stamp(local), stamp(other));
      return { ...local, value, ...(Number.isFinite(updatedAt) ? { updatedAt } : {}) };
    }
    case 'moment':
      return pick(local, other, (s) => (s.value ? 1 : 0), stamp);
    case 'pauses': {
      // Every pause from both. For one that both have, the later change wins.
      const byId = new Map<string, Pause>();
      for (const p of [...(local.value as Pause[]), ...(other.value as Pause[])]) {
        const old = byId.get(p.id);
        byId.set(p.id, old ? pick(old, p, (x) => x.updatedAt) : p);
      }
      const value = [...byId.values()].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
      const updatedAt = Math.max(stamp(local), stamp(other));
      return { key: 'pauses', value, ...(Number.isFinite(updatedAt) ? { updatedAt } : {}) };
    }
    case 'flashcards': {
      // Every mark from both. For one that both have, the later answer wins.
      const marks = new Map(Object.entries(local.value as FlashMarks));
      for (const [key, theirs] of Object.entries(other.value as FlashMarks)) {
        const old = marks.get(key);
        marks.set(key, old ? pick(old, theirs, (m) => m.at) : theirs);
      }
      const updatedAt = Math.max(stamp(local), stamp(other));
      return { key: 'flashcards', value: Object.fromEntries(marks), ...(Number.isFinite(updatedAt) ? { updatedAt } : {}) };
    }
    case 'course': {
      // The earliest start.
      const started = (s: SettingRecord) => (s.value as CourseSetting).started;
      const value = [local, other]
        .sort((a, b) => started(a).localeCompare(started(b)) || stable(a.value).localeCompare(stable(b.value)))[0]!.value;
      const updatedAt = Math.max(stamp(local), stamp(other));
      return { key: 'course', value, ...(Number.isFinite(updatedAt) ? { updatedAt } : {}) };
    }
    case 'skipDays':
      return local.updatedAt === undefined && other.updatedAt === undefined ? local : pick(local, other, stamp);
    default: // lastExport belongs to this device.
      return local;
  }
}

interface Rule<T = never> {
  key: (row: T) => string;
  join: (local: T, incoming: T) => T;
  /** What counts as a difference worth writing. */
  shape?: (row: T) => unknown;
  /** Settings that stay on their own device are not even added. */
  skip?: (row: T) => boolean;
  /** Stores with a local autoincrement id. */
  logged?: true;
}

const keepLocal = <T>(local: T) => local;
const answered = { open: 0, no: 1, ok: 2 };

/** Lets each rule be typed by its own record. */
const rule = <T>(r: Rule<T>) => r as unknown as Rule;

/** Every store needs a rule, or this fails to type check. */
export const RULES: Record<Store, Rule> = {
  reviews: rule<ReviewRecord>({ key: uidOf.reviews, join: keepLocal, logged: true }),
  fixes: rule<FixRecord>({ key: uidOf.fixes, join: keepLocal, logged: true }),
  lessons: rule<LessonRecord>({
    key: uidOf.lessons, logged: true,
    join: (a, b) => pick(a, b, (l) => l.minutes),
  }),
  talks: rule<TalkRecord>({
    key: uidOf.talks, logged: true,
    join: (a, b) => pick(a, b, (t) => (t.used === null ? 0 : t.used ? 2 : 1)),
  }),
  asks: rule<AskRecord>({
    key: uidOf.asks, logged: true,
    join: (a, b) => pick(a, b, (x) => answered[x.status]),
  }),
  cards: rule<Card>({ key: (c) => c.phraseId, join: mergeCard }),
  progress: rule<LessonProgress>({ key: (p) => p.uid, join: mergeProgress, shape: progressShape }),
  // Money rows are only ever added. The one already here is never changed, so two offline devices that
  // paid the same lesson each keep their own row.
  rewards: rule<RewardRecord>({ key: (r) => r.uid, join: keepLocal }),
  items: rule<ItemRecord>({ key: (i) => i.id, join: mergeItem, shape: itemShape }),
  settings: rule<SettingRecord>({
    key: (s) => s.key, join: mergeSetting, skip: (s) => s.key === 'lastExport',
  }),
  checkState: rule<CheckState>({
    key: (c) => c.id,
    join: (a, b) => pick(a, b,
      (c) => (c.finished ? 1 : 0), (c) => Object.keys(c.ratings).length + Object.keys(c.spotResults).length),
  }),
};

/**
 * An answer still waiting on screen is part of its progress row. If the merged row no longer holds it, it
 * is saved as its review, under the same uid. The card is left as it is.
 */
function keepPending(local: Data, incoming: Data, changes: Changes): void {
  const mine = new Map((local.progress as LessonProgress[]).map((p) => [p.uid, p]));
  const merged = new Map((changes.progress.map((c) => c.row) as LessonProgress[]).map((p) => [p.uid, p]));
  // Already answered, or set aside with "Mine may be right".
  const settled = new Set([
    ...([...local.reviews, ...incoming.reviews] as ReviewRecord[]).map(uidOf.reviews),
    ...([...local.asks, ...incoming.asks] as AskRecord[]).map(uidOf.asks),
  ]);
  for (const theirs of incoming.progress as LessonProgress[]) {
    const old = mine.get(theirs.uid);
    if (!old) continue;
    const kept = merged.get(theirs.uid) ?? old;
    for (const row of [old, theirs]) {
      const p = row.pending;
      // A new word's example is practice, and never has a review.
      if (!p || p.uid === kept.pending?.uid || settled.has(p.uid) || (row.step === 'new' && row.exampleFor === p.id)) continue;
      settled.add(p.uid);
      const review: ReviewRecord = {
        uid: p.uid, phraseId: p.id, at: new Date(p.at), correct: !!p.correct, mode: p.mode, answer: p.answer,
        context: row.step === 'new' || row.step === 'quiz' ? row.step : 'review',
        ...(p.confirm ? { confirm: true } : {}),
      };
      changes.reviews.push({ row: review, isNew: true });
    }
  }
}

/** What has to be written so that `local` also holds everything in `incoming`. */
export function planMerge(local: Data, incoming: Data): Changes {
  const changes = {} as Changes;
  for (const store of Object.keys(RULES) as Store[]) {
    const { key: keyOf, join, skip, logged, shape: compare } = RULES[store] as unknown as Rule<Row>;
    const shape = compare ?? ((row: Row) => (logged ? bare(row as Logged) : row));
    // Old records can share a derived uid. The first one stands for them, as when a file is read.
    const mine = new Map(local[store].map((row) => [keyOf(row), row] as const).reverse());
    changes[store] = [];
    for (const theirs of incoming[store]) {
      if (skip?.(theirs)) continue;
      const key = keyOf(theirs);
      const old = mine.get(key);
      if (!old) {
        // A new local id is given on writing, and the uid is stored so the record stays recognisable.
        changes[store].push({ row: logged ? { ...bare(theirs as Logged), uid: key } : theirs, isNew: true });
        continue;
      }
      let row = join(old, theirs);
      if (stable(shape(row)) === stable(shape(old))) continue;
      if (logged) {
        const { id, uid } = old as Logged;
        row = { ...bare(row as Logged), id, ...(uid === undefined ? {} : { uid }) };
      }
      changes[store].push({ row, isNew: false });
    }
  }
  keepPending(local, incoming, changes);
  return changes;
}
