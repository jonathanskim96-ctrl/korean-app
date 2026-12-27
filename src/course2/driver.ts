// Runs the sittings of the new course: it plans them (session.ts), saves every answer through the existing
// database functions, judges the check at the end, and pays. The screens talk only to this.
//
//   const driver = createDriver({ db, curriculum, audio, voice: app.voice, now: app.now, name: databaseName(flags) });
//
// Screens must pass `name` (the database name), so an override never shares device storage with the real app.
//
// Home
//   home() -> { started, lessonId?, type?, doneToday, outOfLessons, open, retake }. An unfinished sitting is
//   named by its own lesson and type. `open` means there is one under way, and `retake` that the lesson's
//   check has been failed before. `doneToday` counts only this course's lessons. A lesson of the old course
//   finished today still has the day's pay, so today's sitting then completes tomorrow. Pauses, skip days, and the fund are read from the database by the screen, as now. The
//   driver never writes the 'course' setting: the start screen does.
//
// A sitting
//   begin() starts or resumes today's lesson. review(short) is review alone: it never pays, and never uses up
//   the day's lesson. Both reject with NotStartedError or PausedError; begin() also with DayDoneError or
//   OutOfLessonsError. Out of lessons, review(short) keeps working.
//
//   current()        the screen to show. It stays the same after answer(), for the feedback, until next().
//   next()           leave a page or a listen screen (its Done), or an answered exercise. It does nothing on an
//                    exercise not yet answered.
//   answer(value)    saves at once. null is "I don't know". `correct` is the whole word or sentence (a blank's
//                    answer put back). A second call for the same screen saves nothing.
//   play()           plays the screen's audio. 'stopped' means it was stopped on purpose (stop(), or the screen
//                    moved on): show nothing for it. Always play through this, not the player, so the answer
//                    records what was heard and Set aside knows about failures.
//   stop()           stops the audio. Call it when leaving the screen for elsewhere.
//   canSetAside()    true only for an unanswered exercise that needs audio which can't play now (no source, or
//                    the last play() was 'unavailable'). setAside() then moves on by itself. In a check,
//                    another question takes its place. Otherwise setAside() does nothing.
//   canDispute()     whether "Mine may be right" applies to the answer just given. mayBeRight() then takes it
//                    back and adds another question; false means nothing changed. Call next() afterward.
//   taught()         the units the keyboard and the screen may use.
//   lessonId         the sitting's lesson (for review alone, the last lesson reached).
//   result()         on the 'done' screen of a judged sitting: hiddenParts(result) says whether to ask the
//                    learner to unhide items.
//   anyAudio()       false with no clip and no Korean voice at all, to explain a 'waiting' result.
//
// "This sounds off" stays with the screen: audio.flag(text) after play() gave 'clip' or 'device', and
// db.putItem({ id: itemId, hidden: true, hiddenAt }) for an item. Screens from then on take both into account.
//
// Any call that saves can reject with StaleLessonError (db.ts): another tab, or sync, changed the sitting.
// Call begin() or review() again and show what it gives. Any other rejection saved nothing of that step, so
// the same call can be tried again.
//
// Where things are saved. A lesson sitting is a progress row (KRow) numbered from unit 3001. Review seconds,
// and the queue of a review-only sitting, are kept on this device and are never synced.
import { lessonUid, startProgress, STEP_ORDER, type LessonProgress, type Step } from '../course.ts';
import type { LessonNo } from '../content/types';
import { addDays, dayKey } from '../dates.ts';
import { DB_NAME, StaleLessonError, type AppDb, type ItemRecord, type ReviewRecord } from '../db.ts';
import { MAX_CARD_SECONDS } from '../lesson.ts';
import { activePause } from '../pause.ts';
import { applyAnswer, type Card } from '../schedule.ts';
import { normalize } from '../judge.ts';
import type { Voice } from '../voice.ts';
import type { Audio } from './audio/types';
import { dispute, judge, swap, type Check, type PickContext, type WordMiss } from './checks.ts';
import type { Driver, Exercise, HomeState, Screenful, Sitting } from './driver-types';
import { allResults, canCheck, position } from './position.ts';
import {
  missedToday,
  afterCheck, checkFor, completed, cutReview, holdsCheck, judgeExercise, needsAudio, parseStep, planReview,
  lateCheck, planSitting, retryStep, REVIEW_SECONDS, screenFor, seedOf, shouldGrade, swapStep, taughtAt, usedKeys,
  type Content, type FixItem, type SessionInput, type StepInfo,
} from './session.ts';
import { gradeStep, newStepCard } from './steps.ts';
import { canRead, taughtUnits } from './taught.ts';
import type { Curriculum, KRow, Result, TaughtUnit } from './types';

const FIRST_UNIT = 3001;
const MAX_GAP_MINUTES = 7; // as in the old lesson screen
const VOICE_WAIT = 1500;

export class NotStartedError extends Error {}
export class PausedError extends Error {}
export class DayDoneError extends Error {}
export class OutOfLessonsError extends Error {}

export type Heard = 'clip' | 'device' | 'unavailable' | 'stopped';

export interface CourseSitting extends Sitting {
  readonly lessonId: string;
  play(): Promise<Heard>;
  stop(): void;
  canSetAside(): boolean;
  canDispute(): boolean;
  result(): Result | undefined;
  anyAudio(): boolean;
}
export interface CourseDriver extends Driver {
  begin(): Promise<CourseSitting>;
  review(short: boolean): Promise<CourseSitting>;
}

export interface DriverOptions {
  db: AppDb;
  curriculum: Curriculum;
  audio: Audio;
  voice?: Pick<Voice, 'whenAvailable'>; // voices can load after the page
  now?: () => Date;
  name?: string; // the database's name, which keeps device storage apart
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

/** The progress row of sitting n, from 1. */
export const sittingSlot = (n: number): { unit: number; lesson: LessonNo } => {
  const k = Math.floor((n - 1) / 5);
  return { unit: FIRST_UNIT + 1000 * Math.floor(k / 99) + (k % 99), lesson: ((n - 1) % 5 + 1) as LessonNo };
};
const sittingNumber = (row: LessonProgress) => {
  const u = row.unit - FIRST_UNIT;
  return (Math.floor(u / 1000) * 99 + (u % 1000)) * 5 + row.lesson;
};

type CourseRow = LessonProgress & { k: KRow };
const courseRows = (rows: readonly LessonProgress[]): CourseRow[] =>
  rows.filter((r): r is CourseRow => !!r.k && r.unit >= FIRST_UNIT).sort((a, b) => sittingNumber(a) - sittingNumber(b));

// Entries of KRow.done that aren't steps. A step id has six '|', so these can't be one.
const CARD = 'card|'; // + item id: this sitting wrote that card
const BUILT = 'built|'; // + item id
const DISPUTE = 'disputed|'; // + question key
const JUDGED = 'judged|'; // + result id
const GRADED = 'graded|'; // at least one graded answer, so the sitting pays
const AFTER = 'after|'; // + how many check questions there were: afterCheck has run for them
const CUT = 'cut|'; // a long review dropped the new material and the check
const ENDED = 'ended|'; // finished with nothing graded: not paid, and planned again next time

const marked = (k: Pick<KRow, 'done'>, prefix: string) =>
  k.done.filter((d) => d.startsWith(prefix)).map((d) => d.slice(prefix.length));
/** Nothing was answered or set aside, so planning it again loses nothing. */
const untouched = (k: KRow) =>
  !k.answers.length && !k.setAside.length && ![CARD, BUILT, JUDGED, GRADED].some((p) => marked(k, p).length);

/** What a sitting keeps: a progress row for a lesson, and device storage for review alone. */
type State = Pick<KRow, 'lessonId' | 'type' | 'queue' | 'done' | 'answers' | 'setAside' | 'disputeUsed'>;
interface ReviewState extends State {
  day: string; short: boolean; seed: number;
  row?: { id: number; day: string; minutes: number };
}

/** Whether the stored card is still the one the screen showed. */
const sameCard = (a: Card | undefined, b: Card | undefined) =>
  !a || !b ? a === b
    : a.fsrs.last_review?.getTime() === b.fsrs.last_review?.getTime() && a.stepAt === b.stepAt
      && !!a.introducedAt === !!b.introducedAt && a.confirmed === b.confirmed;

const fixItems = (rows: readonly ItemRecord[]): FixItem[] => rows.flatMap((r) => (r.phrase && r.id.startsWith('fix-')
  ? [{ id: r.id, korean: r.phrase.korean, english: r.phrase.cue, accepted: [...r.phrase.accepted, ...(r.extraAccepted ?? [])] }]
  : []));
const hiddenIds = (rows: readonly ItemRecord[]) => new Set(rows.filter((r) => r.hidden).map((r) => r.id));

const STEP_FOR: Record<StepInfo['phase'], Step> = { review: 'review', new: 'new', practice: 'new', say: 'read', check: 'take' };
/** A row's step only goes forward, as merging relies on that. */
const later = (a: Step, b: Step): Step => (STEP_ORDER.indexOf(a) >= STEP_ORDER.indexOf(b) ? a : b);

const TILE_KINDS: readonly Exercise['kind'][] = ['match', 'blankChoice', 'buildLetters', 'buildWords', 'ear'];

export function createDriver(options: DriverOptions): CourseDriver {
  const { db, curriculum, audio, voice } = options;
  const now = options.now ?? (() => new Date());
  const name = options.name ?? DB_NAME;
  const lessonOf = (id: string) => curriculum.lessons.find((l) => l.id === id);
  const itemIds = new Set(curriculum.items.map((i) => i.id));
  const questionOf = (info: StepInfo) => (info.key === undefined ? undefined
    : checkFor(curriculum, lessonOf(info.through)!).parts.find((p) => p.id === info.partId)?.pool.find((q) => q.key === info.key));

  // Device storage. Without it, things are only remembered until the app closes.
  const memory = new Map<string, string>();
  const device = {
    read<T>(key: string): T | undefined {
      const full = `course2:${name}:${key}`;
      let text = memory.get(full);
      try {
        text = (options.storage ?? localStorage).getItem(full) ?? text;
        return text === undefined ? undefined : JSON.parse(text) as T;
      } catch {
        return undefined;
      }
    },
    write(key: string, value: unknown): void {
      const full = `course2:${name}:${key}`;
      const text = JSON.stringify(value);
      memory.set(full, text);
      try {
        (options.storage ?? localStorage).setItem(full, text);
      } catch { /* kept in memory */ }
    },
  };

  // ---- audio ----

  const texts = [...new Set([
    ...curriculum.items.flatMap((i) => (i.kind === 'letter' ? i.syllables : [i.korean])),
    ...curriculum.lessons.flatMap((l) => l.syllables),
  ])];
  const anyAudio = () => texts.some((t) => audio.source(t) !== null);
  let waited = false; // once is enough: a voice that loads later is found anyway
  async function voicesReady(): Promise<void> {
    if (waited || !voice || anyAudio()) return;
    waited = true;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, VOICE_WAIT);
      voice.whenAvailable(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  // ---- what is saved ----

  async function read() {
    const [progress, cards, items, pauses, setting] = await Promise.all([
      db.getProgress(), db.getCards(), db.getItems(), db.getPauses(), db.getSetting('course'),
    ]);
    const today = dayKey(now());
    const results = allResults(progress);
    const rows = courseRows(progress);
    return {
      rows, results, items, pauses, today,
      started: setting !== undefined,
      shown: missedToday(curriculum, progress, today),
      // Old ids are never loaded: only the course's own cards, and the Fix list's.
      cards: new Map(cards.filter((c) => itemIds.has(c.phraseId) || c.phraseId.startsWith('fix-')).map((c) => [c.phraseId, c])),
      // Only this course's lessons. completeLesson still pays one lesson a day, whichever course.
      doneToday: rows.some((p) => p.completedDay === today),
      pos: position(curriculum, results),
      latest: rows.at(-1),
    };
  }
  type Saved = Awaited<ReturnType<typeof read>>;

  /** The unfinished sitting to go back to. One with a lesson this build doesn't have is left alone. */
  function resumable(s: Saved): CourseRow | undefined {
    const row = s.latest;
    if (!row || row.completedDay || !lessonOf(row.k.lessonId) || marked(row.k, ENDED).length) return undefined;
    if (!untouched(row.k)) return row;
    return row.startedDay === s.today && row.k.lessonId === s.pos.lesson?.id ? row : undefined;
  }

  function sessionInput(s: Saved, seed: number): SessionInput {
    // Fix cards are asked exactly when the Fix list says they will be.
    const taught = taughtUnits(curriculum, s.results);
    const hidden = hiddenIds(s.items);
    return {
      curriculum, results: s.results, cards: s.cards, now: now(), seed, pauses: s.pauses, hidden, shown: s.shown,
      fixes: fixItems(s.items).filter((f) => !hidden.has(f.id) && canRead(f.korean, taught)),
      playable: (text) => audio.source(text) !== null,
    };
  }

  // ---- a sitting ----

  // It must not have a `then` method, or returning one from an async function would call it.
  class Running implements CourseSitting {
    private screen: Screenful = { type: 'done', cents: 0 };
    private id: string | undefined; // the screen's step
    private shown: Card | undefined; // its card, as it was when the screen appeared
    private shownAt = now().getTime();
    private heard: 'clip' | 'device' | undefined;
    private failed = false; // the last play() of this screen gave nothing
    private stops = 0;
    private feedback: { ok: boolean; correct: string } | undefined;
    private disputable: { uid: string; value: string; after: Card | undefined; before: Card | undefined } | undefined;
    private judged: Result | undefined;
    private fixes: FixItem[] = [];
    private busy: Promise<unknown> = Promise.resolve();
    private minuteMark = now().getTime();
    private state: State;
    private row: LessonProgress | undefined;

    constructor(state: State, row?: LessonProgress) {
      this.state = state;
      this.row = row;
    }

    get lessonId() { return this.state.lessonId; }
    private get alone() { return this.row ? undefined : this.state as ReviewState; }
    private get seed() { return this.alone?.seed ?? seedOf(`${this.row!.uid}|${this.row!.startedDay}`); }
    private get content(): Content { return { curriculum, fixes: this.fixes }; }

    current = () => this.screen;
    anyAudio = () => anyAudio();
    result = () => this.judged;
    taught = (): ReadonlySet<TaughtUnit> =>
      taughtAt(curriculum, this.id ? parseStep(this.id).through : this.state.lessonId);

    /** One at a time, so a second tap can't save anything twice. */
    private serial<T>(work: () => Promise<T>): Promise<T> {
      const next = this.busy.then(work);
      this.busy = next.catch(() => {});
      return next;
    }

    // ---- saving ----

    private minutes(): { spent: number; used: () => void } {
      const at = now().getTime();
      const spent = Math.round(Math.min(MAX_GAP_MINUTES, Math.max(0, (at - this.minuteMark) / 60000)) * 10) / 10;
      return { spent, used: () => { this.minuteMark = at; } };
    }

    /** Save a change that holds no answer, so it doesn't count as showing up. */
    private async keep(change: Partial<KRow>, step?: Step): Promise<void> {
      if (!this.row) {
        this.state = { ...this.state, ...change };
        device.write('review', this.state);
        return;
      }
      const k: KRow = { ...this.row.k!, ...this.state, ...change };
      this.row = await db.putProgress(
        { ...this.row, k, step: step ? later(this.row.step, step) : this.row.step, updatedAt: now() });
      this.state = this.row.k!;
    }

    /** Save an answer with its review and card, all together. */
    private async record(change: Partial<State>, step: Step, extra: {
      review?: ReviewRecord; card?: Card; shown?: Card; ask?: { uid: string; phraseId: string; answer: string };
    }): Promise<void> {
      const at = now();
      const { spent, used } = this.minutes();
      const { review, card, shown } = extra;
      const ask = extra.ask ? { ...extra.ask, at, status: 'open' as const } : undefined;
      if (this.row) {
        const k: KRow = { ...this.row.k!, ...this.state, ...change };
        const next = { ...this.row, k, step: later(this.row.step, step), updatedAt: at };
        const saved = await db.recordLessonAnswer(next, {
          ...(review ? { review } : {}), ...(card ? { card } : {}), ...(shown ? { shown } : {}),
          ...(ask ? { ask } : {}), minutes: spent,
        });
        this.row = saved.progress;
        this.state = saved.progress.k!;
      } else {
        const state = { ...this.state, ...change } as ReviewState;
        const today = dayKey(at);
        const same = state.row?.day === today ? state.row : undefined;
        const minutes = Math.round(((same?.minutes ?? 0) + spent) * 10) / 10;
        // No card change is an undefined card, which recordAnswer leaves alone.
        const saved = await db.recordAnswer(review!, () => card as Card, {
          ...(shown ? { shown } : {}),
          day: { ...(same ? { id: same.id } : {}), day: today, kind: state.short ? 'short' : 'full', minutes },
        });
        this.state = { ...state, row: { id: saved.rowId!, day: today, minutes } } as State;
        device.write('review', this.state);
      }
      used();
    }

    // ---- moving on ----

    private get sittingKey() { return `${this.row?.uid}|${this.row?.startedDay}`; }
    private seconds(): number {
      const kept = device.read<{ sitting: string; seconds: number }>('seconds');
      return kept?.sitting === this.sittingKey ? kept.seconds : 0;
    }
    private addSeconds(): void {
      if (!this.row || !this.id || parseStep(this.id).phase !== 'review') return;
      const spent = Math.min(MAX_CARD_SECONDS, Math.max(0, (now().getTime() - this.shownAt) / 1000));
      device.write('seconds', { sitting: this.sittingKey, seconds: this.seconds() + spent });
      this.shownAt = now().getTime();
    }

    /** Question keys whose audio failed in this sitting. The other entries of setAside are step ids. */
    private get failedKeys() { return this.state.setAside.filter((k) => !k.includes('|')); }

    private pickContext(s: Saved, failed: readonly string[]): PickContext {
      const unplayable = new Set(failed);
      return {
        lessonId: this.state.lessonId, results: s.results, hidden: hiddenIds(s.items),
        playable: (q) => !unplayable.has(q.key) && audio.source(q.korean) !== null,
      };
    }

    private used(partId: string): string[] {
      return [...usedKeys(this.content, this.seed, this.state.queue, partId), ...this.failedKeys];
    }

    /** The queue with a check question replaced, or the question left unanswered when there is no other. */
    private swapped(s: Saved, id: string, failed: readonly string[]): Partial<State> {
      const info = parseStep(id);
      const question = questionOf(info);
      const other = question && swap(checkFor(curriculum, lessonOf(info.through)!), info.partId!,
        this.pickContext(s, failed), [...this.used(info.partId!), ...failed], question);
      return other
        ? { queue: this.state.queue.map((x) => (x === id ? swapStep(id, other) : x)) }
        : { done: [...this.state.done, id] };
    }

    /** Find the next screen, saving what changed on the way. At the end, finish the sitting. */
    async advance(): Promise<void> {
      await voicesReady();
      const s = await read();
      this.fixes = fixItems(s.items);
      const hidden = hiddenIds(s.items);
      let dirty = false;
      const apply = (change: Partial<State>) => {
        this.state = { ...this.state, ...change };
        dirty = true;
      };
      for (;;) {
        const { queue, done } = this.state;
        const finished = new Set(done);
        const pending = queue.filter((id) => !finished.has(id));
        // Once every check question is answered, a retake or stage check adds practice of the misses.
        const checked = AFTER + queue.filter((id) => id.startsWith('check|')).length;
        if (this.row && !finished.has(checked) && holdsCheck(queue) && !holdsCheck(pending)) {
          const disputed = new Set(marked(this.state, DISPUTE));
          const missed = this.state.answers.filter((a) => !a.ok && !a.key.includes('|') && !disputed.has(a.key)).map((a) => a.key);
          const next = afterCheck(this.content, s.cards, this.state, missed);
          // Finished steps stay, so a late question knows what has been shown.
          const kept = new Set(next);
          apply({
            queue: [...queue.filter((id) => kept.has(id) || finished.has(id)), ...next.filter((id) => !queue.includes(id))],
            done: [...done, checked],
          });
          continue;
        }
        const id = pending[0];
        if (id === undefined) {
          // Before finishing: ask what the check still lacks and can be asked now.
          const late = this.toJudge(s) ? this.late(s).ids : [];
          if (!late.length) break;
          apply({ queue: [...queue, ...late] });
          continue;
        }
        const info = parseStep(id);
        if (this.row && info.phase === 'review' && this.seconds() > REVIEW_SECONDS) {
          const shorter = cutReview(queue, done);
          const lost = queue.some((x) => x.startsWith('new|') && !shorter.includes(x));
          apply({ queue: shorter, ...(lost ? { done: [...done, CUT] } : {}) });
          continue;
        }
        let screen: Screenful;
        try {
          screen = screenFor(this.content, this.seed, id);
        } catch {
          apply({ done: [...done, id] }); // an item this build doesn't have, or a Fix card since removed
          continue;
        }
        const itemId = screen.type === 'exercise' ? screen.exercise.itemId : info.ref;
        const question = questionOf(info);
        if (hidden.has(itemId) || (question && (hidden.has(question.key) || hidden.has(question.korean)))) {
          apply(info.phase === 'check' ? this.swapped(s, id, this.failedKeys) : { done: [...done, id] });
          continue;
        }
        const card = s.cards.get(itemId);
        // Answered today, but not here: in another sitting, or on another device.
        if (info.phase === 'review' && card?.fsrs.last_review && dayKey(card.fsrs.last_review) >= s.today
          && !finished.has(CARD + itemId)) {
          apply({ done: [...done, id] });
          continue;
        }
        // A review begun before a check was missed: that answer has been shown since.
        if (this.alone && screen.type === 'exercise'
          && s.shown.has(normalize(completed(screen.exercise, screen.exercise.answer)))) {
          apply({ done: [...done, id] });
          continue;
        }
        if (dirty) await this.keep({}, STEP_FOR[info.phase]);
        this.show(id, screen, card);
        return;
      }
      if (dirty) await this.keep({});
      await this.finish();
    }

    private show(id: string | undefined, screen: Screenful, card?: Card): void {
      this.stop();
      this.id = id;
      this.screen = screen;
      this.shown = card;
      this.shownAt = now().getTime();
      this.heard = undefined;
      this.failed = false;
      this.feedback = undefined;
      this.disputable = undefined;
    }

    /** Whether this sitting's check is still to be judged: not already, not cut, and not held. */
    private toJudge(s: Saved): boolean {
      // Nor if another device has finished the lesson, or failed its check today.
      return !!this.row && !marked(this.state, JUDGED).length && !this.state.done.includes(CUT)
        && s.pos.lesson?.id === this.state.lessonId
        && canCheck(s.pos, this.row.startedDay) && canCheck(s.pos, s.today);
    }

    private late(s: Saved) {
      return lateCheck({ ...sessionInput(s, this.seed), fixes: this.fixes }, this.state,
        new Set(this.failedKeys), new Set(marked(this.state, DISPUTE)));
    }

    /** Judge the check, if this sitting has one to judge, and pay. Safe to run again after a reload. */
    private async finish(): Promise<void> {
      if (!this.row) {
        this.show(undefined, { type: 'done', cents: 0 });
        return;
      }
      const s = await read();
      let resultId = marked(this.state, JUDGED)[0];
      if (this.toJudge(s)) {
        const result = await this.judge(s, checkFor(curriculum, s.pos.lesson!));
        resultId = result.id;
        // The result and its mark in one write, so it is never judged twice.
        await this.keep({ results: [...this.row.k!.results, result], done: [...this.state.done, JUDGED + result.id] }, 'take');
      }
      this.judged = allResults([this.row, ...s.rows]).find((r) => r.id === resultId);
      let cents = 0;
      if (this.state.done.includes(GRADED)) {
        if (this.row.step !== 'take') await this.keep({}, 'take');
        cents = (await db.completeLesson(this.row, now())).cents;
      } else if (!this.state.done.includes(ENDED)) {
        await this.keep({ done: [...this.state.done, ENDED] }, 'take');
      }
      this.show(undefined, { type: 'done', ...(this.judged ? { outcome: this.judged.outcome } : {}), cents });
    }

    private async judge(s: Saved, check: Check): Promise<Result> {
      // What can't play now, looked at afresh, and what failed during the sitting.
      const unplayable = [
        ...check.parts.filter((p) => p.mode !== 'english').flatMap((p) => p.pool)
          .filter((q) => audio.source(q.korean) === null).map((q) => q.key),
        ...this.failedKeys,
        ...this.late(s).lacking, // never asked, so not counted as wrong
      ];
      let words;
      if (check.words) {
        const [reviews, asks] = await Promise.all([db.getReviews(), db.getAsks()]);
        const disputed = new Set(asks.map((a) => a.uid));
        const ids = new Set(check.words.ids);
        const misses: WordMiss[] = reviews
          .filter((r) => !r.correct && (r.step ?? 0) >= 2 && ids.has(r.phraseId) && !disputed.has(r.uid))
          .map((r) => ({ id: r.phraseId, typed: r.answer, at: r.at.getTime() }));
        const silent = new Set(curriculum.items.filter((i) => ids.has(i.id) && audio.source(i.korean) === null).map((i) => i.id));
        words = { items: curriculum.items, cards: s.cards, misses, silent };
      }
      return judge(curriculum, check, {
        id: `${this.row!.uid}:${crypto.randomUUID()}`, lessonId: this.state.lessonId, day: s.today, results: s.results,
        answers: this.state.answers.filter((a) => !a.key.includes('|')),
        disputed: marked(this.state, DISPUTE), unplayable, built: marked(this.state, BUILT), hidden: hiddenIds(s.items),
        anyAudio: anyAudio(), ...(words ? { words } : {}),
      });
    }

    // ---- the screen's actions ----

    next = () => this.serial(async () => {
      const screen = this.screen;
      const id = this.id;
      if (screen.type === 'done' || !id) return;
      if (screen.type === 'exercise') {
        if (!this.state.done.includes(id)) return;
      } else if (!this.state.done.includes(id)) {
        this.addSeconds();
        await this.keep({ done: [...this.state.done, id] }, STEP_FOR[parseStep(id).phase]);
      }
      await this.advance();
    });

    answer = (value: string | null) => this.serial(async () => {
      const screen = this.screen;
      const id = this.id;
      if (screen.type !== 'exercise' || !id) throw new Error('There is nothing to answer.');
      if (this.feedback) return this.feedback;
      const { exercise } = screen;
      const info = parseStep(id);
      const at = now();
      if (this.alone && device.read<ReviewState>('review')?.done.includes(id)) {
        throw new StaleLessonError('This was answered in another tab.');
      }
      const ok = judgeExercise(exercise, value);
      const whole = completed(exercise, value);
      const first = info.attempt === 0;
      const { itemId } = exercise;

      // The card changes only if it is still the one the screen showed (another tab, or sync).
      const stored = itemId ? (await db.getCards()).find((c) => c.phraseId === itemId) : undefined;
      let card: Card | undefined;
      if (first && itemId && sameCard(stored, this.shown)) {
        if (itemId.startsWith('fix-')) card = stored && applyAnswer(stored, ok, 'keyboard', at);
        else if (shouldGrade(exercise, stored, ok, at, missedToday(curriculum, await db.getProgress(), dayKey(at)))) {
          card = gradeStep(stored ?? newStepCard(itemId, at), { ok, step: exercise.step, kind: exercise.kind }, at);
        }
      }

      const uid = crypto.randomUUID();
      const review: ReviewRecord | undefined = itemId ? {
        uid, phraseId: itemId, at, correct: ok, answer: whole,
        mode: TILE_KINDS.includes(exercise.kind) ? 'tiles' : 'keyboard',
        context: info.phase === 'check' ? 'quiz' : info.phase === 'review' ? 'review' : 'new',
        step: exercise.step, ...(this.heard ? { source: this.heard } : {}),
      } : undefined;

      const done = [...this.state.done, id];
      const mark = (entry: string) => { if (!done.includes(entry)) done.push(entry); };
      if (card) mark(CARD + itemId);
      if (exercise.graded !== 'practice') mark(GRADED);
      let queue = this.state.queue;
      if (this.row && exercise.kind === 'buildLetters'
        && checkFor(curriculum, lessonOf(this.state.lessonId)!).builds?.includes(itemId)) {
        if (ok) mark(BUILT + itemId);
        else queue = [...queue, retryStep(id)];
      }
      const answers = first
        ? [...this.state.answers, { key: info.phase === 'check' ? info.key! : id, ok, typed: value === null ? '' : whole }]
        : this.state.answers;

      this.addSeconds();
      await this.record({ done, queue, answers }, STEP_FOR[info.phase], {
        ...(review ? { review } : {}), ...(card ? { card } : {}), ...(this.shown ? { shown: this.shown } : {}),
      });
      this.disputable = !ok && info.phase === 'check' && exercise.kind === 'english'
        ? { uid, value: whole, before: stored, after: card } : undefined;
      this.feedback = { ok, correct: completed(exercise, exercise.answer) };
      return this.feedback;
    });

    canDispute = () => !!this.disputable && !this.state.disputeUsed;

    mayBeRight = () => this.serial(async () => {
      const id = this.id;
      if (!this.canDispute() || !id || this.screen.type !== 'exercise') return false;
      const { uid, value, before, after } = this.disputable!;
      const { itemId } = this.screen.exercise;
      const s = await read();
      const info = parseStep(id);
      const question = questionOf(info);
      const other = question && dispute(checkFor(curriculum, lessonOf(info.through)!), info.partId!,
        this.pickContext(s, this.failedKeys), this.used(info.partId!), question, false);
      if (!other) return false;

      const at = now();
      // Put the card back, with no rating, due tomorrow. The solution has been seen, so not again today.
      const stored = s.cards.get(itemId);
      const restored: Card | undefined = after && before && sameCard(stored, after)
        ? {
          ...before, stepAt: Math.max(at.getTime(), (after.stepAt ?? 0) + 1),
          fsrs: { ...before.fsrs, last_review: at, due: addDays(at, 1) },
        } : undefined;
      const queue = [...this.state.queue];
      queue.splice(queue.indexOf(id) + 1, 0, swapStep(id, other));
      await this.record(
        { queue, done: [...this.state.done, DISPUTE + info.key!], disputeUsed: true }, STEP_FOR[info.phase],
        {
          ...(restored ? { card: restored, shown: stored! } : {}),
          ...(itemId ? { ask: { uid, phraseId: itemId, answer: value } } : {}),
        });
      this.disputable = undefined;
      return true;
    });

    stop = (): void => {
      this.stops += 1;
      audio.stop();
    };

    play = async (): Promise<Heard> => {
      const screen = this.screen;
      const text = screen.type === 'exercise' ? screen.exercise.audio : screen.type === 'done' ? undefined : screen.audio;
      if (text === undefined) return 'unavailable';
      const { stops, id } = this;
      const played = await audio.play(text);
      if (this.stops !== stops || this.id !== id) return 'stopped';
      this.failed = played === 'unavailable';
      if (played !== 'unavailable') this.heard = played;
      return played;
    };

    canSetAside = () => {
      if (this.screen.type !== 'exercise' || this.feedback) return false;
      const { exercise } = this.screen;
      return needsAudio(exercise) && (this.failed || audio.source(exercise.audio!) === null);
    };

    setAside = () => this.serial(async () => {
      if (!this.canSetAside()) return;
      const id = this.id!;
      const info = parseStep(id);
      this.addSeconds();
      if (info.phase === 'check') {
        const failed = [...new Set([...this.failedKeys, info.key!])];
        const change = this.swapped(await read(), id, failed);
        const steps = this.state.setAside.filter((k) => k.includes('|'));
        await this.keep({ ...change, setAside: [...steps, ...failed] }, STEP_FOR[info.phase]);
      } else {
        await this.keep({ done: [...this.state.done, id], setAside: [...this.state.setAside, id] }, STEP_FOR[info.phase]);
      }
      await this.advance();
    });
  }

  // ---- the driver ----

  async function ready(): Promise<Saved> {
    const s = await read();
    if (!s.started) throw new NotStartedError('The course has not been started.');
    if (activePause(s.pauses, s.today)) throw new PausedError('Lessons are paused.');
    return s;
  }

  async function begin(again = false): Promise<CourseSitting> {
    await voicesReady();
    const s = await ready();
    if (s.doneToday) throw new DayDoneError("Today's lesson is done.");
    try {
      let row: LessonProgress | undefined = resumable(s);
      if (!row) {
        const last = s.latest;
        // A sitting that was never answered, or ended with nothing graded, is planned again in its own row.
        const reuse = last && !last.completedDay && lessonOf(last.k.lessonId)
          && (untouched(last.k) || marked(last.k, ENDED).length) ? last : undefined;
        const slot = sittingSlot(last ? sittingNumber(last) + (reuse ? 0 : 1) : 1);
        const at = now();
        const base: LessonProgress = reuse
          ?? { ...startProgress(slot.unit, slot.lesson, at), uid: lessonUid(slot.unit, slot.lesson), step: 'review' };
        const plan = planSitting(sessionInput(s, seedOf(`${base.uid}|${s.today}`)));
        if (!plan) throw new OutOfLessonsError('There are no more lessons yet.');
        const k: KRow = {
          lessonId: plan.lessonId, type: plan.type, queue: plan.queue, done: [], answers: [], setAside: [],
          results: reuse?.k.results ?? [],
        };
        row = await db.putProgress({ ...base, startedDay: s.today, updatedAt: at, k });
      }
      const sitting = new Running(row.k!, row);
      await sitting.advance();
      return sitting;
    } catch (error) {
      // Another tab got there first: take what it saved.
      if (error instanceof StaleLessonError && !again) return begin(true);
      throw error;
    }
  }

  async function review(short: boolean): Promise<CourseSitting> {
    await voicesReady();
    const s = await ready();
    const kept = device.read<ReviewState>('review');
    let state = kept?.day === s.today && kept.short === short && kept.queue.some((id) => !kept.done.includes(id))
      ? kept : undefined;
    if (!state) {
      const seed = seedOf(crypto.randomUUID());
      const plan = planReview(sessionInput(s, seed), short);
      state = {
        day: s.today, short, seed, lessonId: plan.lessonId, type: plan.type, queue: plan.queue, done: [], answers: [],
        setAside: [], ...(kept?.row ? { row: kept.row } : {}),
      };
      device.write('review', state);
    }
    const sitting = new Running(state);
    await sitting.advance();
    return sitting;
  }

  async function home(): Promise<HomeState> {
    const s = await read();
    const open = resumable(s);
    const lessonId = open?.k.lessonId ?? s.pos.lesson?.id;
    const type = open?.k.type ?? s.pos.type;
    return {
      started: s.started, doneToday: s.doneToday, outOfLessons: !open && s.pos.outOfLessons,
      // Planned but not yet looked at isn't under way.
      open: !!open && (!untouched(open.k) || open.k.done.length > 0),
      retake: s.pos.retake && lessonId === s.pos.lesson?.id,
      ...(lessonId ? { lessonId } : {}), ...(type ? { type } : {}),
    };
  }

  return { home, begin: () => begin(), review };
}
