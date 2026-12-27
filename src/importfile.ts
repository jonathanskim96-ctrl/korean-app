import { lessonUid, STEP_ORDER } from './course';
import { PHRASES } from './data/phrases';
import { FLASH_AT_MAX, SCHEMA_VERSION, STORES, type Store } from './db';
import { SOUND_SETS } from './hangul/sounds';
import { RULES, type Data, type Row } from './merge';

/** Reads an export file and checks all of it before anything is written. */

export const MAX_BYTES = 50 * 1024 * 1024;

/** The message is plain English, ready to show. */
export class ImportError extends Error {}

/** `repeated` counts old records left out because an earlier one in the file has the same derived uid. */
export interface ImportFile { exportedAt: Date | null; data: Data; repeated: number }

type Obj = Record<string, unknown>;
type Check = (value: unknown) => boolean;

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str: Check = (v) => typeof v === 'string';
const word: Check = (v) => typeof v === 'string' && v !== '';
const bool: Check = (v) => typeof v === 'boolean';
const num: Check = (v) => Number.isFinite(v);
const count: Check = (v) => Number.isSafeInteger(v) && (v as number) >= 0;
const oneOf = (...allowed: unknown[]): Check => (v) => allowed.includes(v);
const amount: Check = (v) => Number.isFinite(v) && (v as number) >= 0;
const builtIn = new Set(PHRASES.map((p) => p.id));
/** The check screen can only show built-in phrases. */
const builtInId: Check = (v) => typeof v === 'string' && builtIn.has(v);
const list = (item: Check): Check => (v) => Array.isArray(v) && v.every(item);
const dict = (item: Check): Check => (v) => isObj(v) && Object.values(v).every(item);
const optional = (check: Check): Check => (v) => v === undefined || check(v);
const orNull = (check: Check): Check => (v) => v === null || check(v);

/** A real calendar day, YYYY-MM-DD. */
const day: Check = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};
/** A moment exactly as JSON writes a Date. */
const moment: Check = (v) => {
  if (typeof v !== 'string') return false;
  const d = new Date(v);
  return !Number.isNaN(d.getTime()) && d.toISOString() === v;
};

const mode = oneOf('tiles', 'keyboard');
const style = oneOf('C', 'P', 'H');

/** Extra fields are kept as they are. */
function shape(fields: Record<string, Check>): Check {
  return (v) => isObj(v) && Object.entries(fields).every(([name, check]) => check(v[name]));
}
/** A check that also turns the field into a Date. */
function revive(row: Obj, field: string, needed: 'needed' | 'nullable' | 'optional' = 'needed'): boolean {
  const v = row[field];
  if ((needed === 'nullable' && v === null) || (needed === 'optional' && v === undefined)) return true;
  if (!moment(v)) return false;
  row[field] = new Date(v as string);
  return true;
}

const ids = { id: optional(count), uid: optional(word) };
/** Lessons and talks made before uids are recognised by their id, so they need one or the other. */
const identified = (row: Obj) => row.uid !== undefined || row.id !== undefined;

const phrase = shape({
  id: word, group: oneOf(0), pattern: str, korean: word, cue: str, style, level: oneOf(1, 2), source: str,
  status: oneOf('unchecked', 'checked'), accepted: list(str), wrongStyle: list(str),
});
const fsrs = shape({
  stability: amount, difficulty: amount, elapsed_days: optional(amount), scheduled_days: amount,
  learning_steps: optional(count), reps: count, lapses: count, state: oneOf(0, 1, 2, 3),
});
const pause = shape({ id: word, start: day, end: optional(day), updatedAt: num });
const flashMark = shape({ got: bool, at: (v) => amount(v) && (v as number) <= FLASH_AT_MAX });
// The new course's records. Its fields are optional on old records, and ids this build doesn't have are kept.
const step = oneOf(1, 2, 3, 4, 5);
const soundSet = oneOf(...Object.keys(SOUND_SETS));
const result = shape({
  id: word, lessonId: word, day, outcome: oneOf('passed', 'failed', 'sounds', 'waiting'), right: list(word),
  missed: list(word), sets: list(soundSet),
});
const courseRow = shape({
  lessonId: word, type: oneOf('lesson', 'practice', 'check'), queue: list(word), done: list(word),
  answers: list(shape({ key: word, ok: bool, typed: str, set: optional(soundSet) })), results: list(result),
  disputeUsed: optional(oneOf(true)), setAside: list(word),
});
/** Pauses with their own ids, none ending before it starts. */
const pauses: Check = (v) => Array.isArray(v)
  && v.every((p) => pause(p) && ((p as Obj).end === undefined || ((p as Obj).end as string) >= ((p as Obj).start as string)))
  && new Set(v.map((p) => (p as Obj).id)).size === v.length;
const settingValues: Record<string, Check> = {
  pauses,
  firstUse: day, lastExport: day, moment: str,
  // Flashcard marks, keyed "<wordId>:<ke|ek>". Word ids this build doesn't have are kept.
  flashcards: (v) => isObj(v) && Object.entries(v).every(([key, mark]) => /^.+:(ke|ek)$/.test(key) && flashMark(mark)),
  skipDays: (v) => count(v) && (v as number) <= 7,
  course: shape({ started: day }),
};

/** Every store needs a check, or this fails to type check. */
const VALID: Record<Store, (row: Obj) => boolean> = {
  items: (r) => shape({
    id: word, hidden: optional(bool), hiddenAt: optional(num), extraAccepted: optional(list(str)), updatedAt: optional(num),
  })(r)
    // Only Fix list cards carry their own phrase, so a file can't replace a built-in one.
    && (r.phrase === undefined || ((r.id as string).startsWith('fix-') && phrase(r.phrase) && (r.phrase as Obj).id === r.id)),
  cards: (r) => shape({
    phraseId: word, stage: oneOf('new', 'understand', 'recall', 'used'), mode, tileStreak: count, confirmed: bool,
    confirm: optional(bool), step: optional(step), half: optional(oneOf(true)),
    stepAt: optional((v) => amount(v) && (v as number) <= FLASH_AT_MAX), lastPass: optional(day),
    everLearned: optional(oneOf(true)),
  })(r) && revive(r, 'introducedAt', 'nullable') && fsrs(r.fsrs)
    && revive(r.fsrs as Obj, 'due') && revive(r.fsrs as Obj, 'last_review', 'optional'),
  reviews: (r) => shape({
    ...ids, phraseId: word, correct: bool, mode, answer: str,
    context: optional(oneOf('review', 'new', 'quiz')), confirm: optional(bool), step: optional(step),
    source: optional(oneOf('clip', 'device')),
  })(r) && revive(r, 'at'),
  lessons: (r) => shape({ ...ids, day, kind: oneOf('full', 'short'), minutes: num })(r) && identified(r),
  talks: (r) => shape({ ...ids, day, phraseId: word, used: orNull(bool) })(r) && identified(r),
  fixes: (r) => shape({
    ...ids, meant: str, said: str, better: str, type: oneOf('word', 'grammar', 'pronunciation'), style,
    phraseId: optional(word),
  })(r) && revive(r, 'at'),
  asks: (r) => shape({ ...ids, phraseId: word, answer: str, status: oneOf('open', 'ok', 'no') })(r) && revive(r, 'at'),
  settings: (r) => shape({ key: word, updatedAt: optional(num) })(r)
    && Object.hasOwn(settingValues, r.key as string) && settingValues[r.key as string]!(r.value),
  checkState: (r) => shape({
    id: oneOf('check'), seed: num, order: list(word), ratings: dict(oneOf('new', 'understand', 'say')),
    spot: orNull(list(word)), spotResults: dict(bool), finished: bool,
  })(r)
    // A finished check is never shown phrase by phrase, so it may name phrases this build doesn't have.
    && (r.finished === true || [r.order, r.spot ?? [], Object.keys(r.ratings as Obj), Object.keys(r.spotResults as Obj)]
      .every(list(builtInId))),
  // Unit numbers and item ids this build doesn't have are kept, not rejected.
  progress: (r) => shape({
    uid: word, unit: count, lesson: oneOf(1, 2, 3, 4, 5), step: oneOf(...STEP_ORDER), startedDay: day,
    completedDay: optional(day), reviewSecondsUsed: amount, reviewOver: bool, newIds: optional(list(word)),
    newDone: list(word), quizIds: optional(list(word)), quizDone: list(word), quizSecondsUsed: amount,
    check: optional(shape({ answers: dict(bool), secondsUsed: amount })), picks: dict(count),
    pending: optional(shape({
      uid: word, id: word, answer: str, correct: optional(bool), mode, at: num, confirm: bool, introduced: bool,
    })), exampleFor: optional(word),
    disputed: optional(list(word)), quizMissed: optional(list(word)), version: optional(word), introPages: optional(count), ruleSeen: optional(bool),
    k: optional(courseRow),
  })(r) && r.uid === lessonUid(r.unit as number, r.lesson as 1) && revive(r, 'updatedAt'),
  rewards: (r) => shape({
    uid: word, day, kind: oneOf('earned', 'spent'), cents: (v) => count(v) && (v as number) > 0, note: optional(str),
  })(r) && (r.uid as string).startsWith(r.kind === 'earned' ? 'lesson:' : 'spent:') && revive(r, 'at'),
};

export function parseImport(text: string): ImportFile {
  const bad = () => new ImportError("That file isn't a Korean App export, or it's damaged. Nothing was changed.");
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw bad();
  }
  if (!isObj(file) || !Number.isInteger(file.schemaVersion) || (file.schemaVersion as number) < 1) throw bad();
  if ((file.schemaVersion as number) > SCHEMA_VERSION) {
    throw new ImportError('That file is from a newer version of the app. Update the app first. Nothing was changed.');
  }
  const stores = file.stores;
  if (!isObj(stores) || Object.keys(stores).some((name) => !(STORES as readonly string[]).includes(name))) throw bad();

  const data = {} as Data;
  let repeated = 0;
  for (const store of STORES) {
    const rows = stores[store] ?? [];
    if (!Array.isArray(rows)) throw bad();
    const keys = new Map<string, Obj>();
    const kept: Row[] = [];
    for (const row of rows as unknown[]) {
      if (!isObj(row) || !VALID[store](row)) throw bad();
      const key = (RULES[store].key as (r: Row) => string)(row);
      const first = keys.get(key);
      if (!first) {
        keys.set(key, row);
        kept.push(row);
      } else if (RULES[store].logged && first.uid === undefined && row.uid === undefined) repeated++;
      else throw bad();
    }
    data[store] = kept;
  }
  return { exportedAt: moment(file.exportedAt) ? new Date(file.exportedAt as string) : null, data, repeated };
}

export async function readImportFile(file: { size: number; text: () => Promise<string> }): Promise<ImportFile> {
  if (file.size > MAX_BYTES) throw new ImportError('That file is too big to be a Korean App export. Nothing was changed.');
  return parseImport(await file.text());
}
