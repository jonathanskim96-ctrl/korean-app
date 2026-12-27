// Builds the screens of one sitting of the new course. Pure: nothing here reads a clock, plays audio, or
// saves, and the same inputs give the same screens.
//
// A sitting is a queue of step ids (strings). Each id says by itself what its screen is, so a sitting is
// rebuilt after a reload from the saved queue and seed alone, whatever has happened to the cards since.
//
// How the driver uses it:
//   1. planSitting(input) for a lesson, or planReview(input, short) for review alone. Save plan.lessonId,
//      plan.type, and plan.queue (KRow.queue), and derive the seed from something saved, with seedOf().
//   2. screenFor({ curriculum, fixes }, seed, id) gives the screen of the first id not in KRow.done.
//   3. For an exercise: judgeExercise(exercise, value). If it is the first try of that id and
//      shouldGrade(exercise, card, ok, now), call gradeStep(card ?? newStepCard(...), {ok, step, kind}).
//      Cards of the Fix list (ids 'fix-') take the old applyAnswer instead. A word's miss from step 2 up
//      is recorded with completed(exercise, value), the whole word as typed.
//   4. A check's exercises (phase 'check'): parseStep(id).key is the question key. Keep first tries, in
//      order. When the last one is answered, set queue = afterCheck(..., missed keys), which adds practice of
//      the misses to a retake or stage check. Judge at the END of the sitting (words built and review passes
//      can come after the check) when plan.check is set, with checkFor(curriculum, lessonId), even if it had
//      no questions. plan.unplayable plus later audio failures go to judge() (re-check the pool).
//   5. A right buildLetters of a word in check.builds is a built word. After a wrong one, append retryStep(id).
//   6. Audio fails in a check: swap() or dispute() from checks.ts with usedKeys(content, seed, queue, partId)
//      plus any keys swapped out earlier, then replace the id by swapStep(id, question). No question left:
//      leave it unanswered.
//   7. Review past REVIEW_SECONDS: queue = cutReview(queue, done). When that drops the lesson's new
//      material it drops the check too, and no result is judged.
//   8. After a reload, savedCheck() works out plan.check, checkHeld, and unplayable again, and says whether
//      the sitting was cut. Save the day the sitting was planned and the review seconds so far.
//
// No answer a sitting has shown is asked later by its check. A first lesson sitting is review, new material,
// listening, then the check; the one exception is that syllables just taught may be asked, though not within
// three screens of being shown. A retake of any kind, and a stage check, ask the check first.
import {
  compose, decompose, unitsOf, FINAL_PAIRS, FINALS, INITIALS, VOWEL_PAIRS, VOWELS, type TaughtUnit,
} from '../hangul/jamo.ts';
import { SOUND_SETS, soundsSame, type SoundSet } from '../hangul/sounds.ts';
import { normalize } from '../judge.ts';
import { shuffle } from '../random.ts';
import { dayKey } from '../dates.ts';
import type { LessonProgress } from '../course.ts';
import { isDue, type Card } from '../schedule.ts';
import type { Pause } from '../pause.ts';
import { lessonCheck, pick, swap, type Check, type PickContext } from './checks.ts';
import { BUILD, canCheck, clearedLessons, isQuestionKey, position, resultsFor } from './position.ts';
import { laterDay } from './steps.ts';
import type { Exercise, Screenful } from './driver-types';
import type { Curriculum, Item, KRow, LessonDef, Question, Result } from './types';
import { blocked } from './blocked.ts';

export const MAX_NEW_LETTERS = 5;
export const MAX_NEW_WORDS = 5;
export const REVIEW_SECONDS = 420;
export const SHORT_REVIEW = 10;
export const LESSON_REVIEW = 20; // review screens on a lesson day, so review never crowds the lesson out
export const LISTEN_SYLLABLES = 6;
export const MAX_MISS_PRACTICE = 10; // screens of missed check questions in one sitting
export const BLANK = '□';

/** A Fix list card. It is only ever typed from English. */
export interface FixItem { id: string; korean: string; english: string; accepted: string[] }
export interface Content { curriculum: Curriculum; fixes?: readonly FixItem[] }

export interface SessionInput extends Content {
  results: readonly Result[]; // all of them
  cards: ReadonlyMap<string, Card>;
  now: Date;
  seed: number;
  pauses?: readonly Pause[];
  hidden?: ReadonlySet<string>; // item ids, question keys, or Korean texts
  playable?: (text: string) => boolean; // asked for check questions only
  shown?: ReadonlySet<string>; // answers missedToday(), which can't be passed again today
}

export type Phase = 'review' | 'new' | 'practice' | 'say' | 'check';
export interface SittingPlan {
  lessonId: string;
  type: KRow['type'];
  queue: string[];
  check?: Check; // set when the sitting is to be judged
  checkHeld?: true; // failed or seen today, so the check waits for a later day
  unplayable: string[]; // check question keys that couldn't play
}

export interface StepInfo {
  phase: Phase;
  kind: Exercise['kind'] | 'page' | 'listen';
  step: Exercise['step'];
  graded: Exercise['graded'];
  through: string; // the lesson whose taught letters the screen may use
  ref: string;
  attempt: number;
  partId?: string; // set on questions from a check
  key?: string;
}

// ---- ids ----

const GRADED = { p: 'practice', s: 'step', c: 'check' } as const;

function makeId(
  phase: Phase, kind: StepInfo['kind'], step: number, graded: Exercise['graded'], through: string, ref: string, attempt = 0,
): string {
  return [phase, kind, step, graded[0], through, ref, attempt].join('|');
}

export function parseStep(id: string): StepInfo {
  const [phase, kind, step, graded, through, ref, attempt] = id.split('|') as [Phase, StepInfo['kind'], string, keyof typeof GRADED, string, string, string];
  const info: StepInfo = {
    phase, kind, step: Number(step) as Exercise['step'], graded: GRADED[graded], through, ref, attempt: Number(attempt),
  };
  if ((phase === 'check' || phase === 'practice') && ref.startsWith('?')) {
    const at = ref.indexOf('~');
    info.partId = ref.slice(1, at);
    info.key = ref.slice(at + 1);
  }
  return info;
}

/** The same screen once more, under a new id. */
export function retryStep(id: string): string {
  const parts = id.split('|');
  parts[6] = String(Number(parts[6]) + 1);
  return parts.join('|');
}

/** The id of another question of the same part, for swap() and dispute(). */
export function swapStep(id: string, question: Question): string {
  const parts = id.split('|');
  parts[5] = `?${parseStep(id).partId}~${question.key}`;
  return parts.join('|');
}

const hasNew = (queue: readonly string[]) => queue.some((id) => id.startsWith('new|') && parseStep(id).kind !== 'page');

/** Review ran long: its other screens go, and so does everything still to come that needs the new material. */
export function cutReview(queue: readonly string[], done: Iterable<string>): string[] {
  const finished = new Set(done);
  const review = queue.findIndex((id) => id.startsWith('review|'));
  // Only new material that was to follow the review is lost with it. A retake or a stage check asks its
  // check and does its practice first, so only its review goes.
  const teaching = review >= 0 && hasNew(queue.slice(review));
  return queue.filter((id) => finished.has(id) || (!teaching && !id.startsWith('review|')));
}

export const holdsCheck = (queue: readonly string[]): boolean => queue.some((id) => id.startsWith('check|'));

// ---- the curriculum ----

export function seedOf(text: string): number {
  return [...text].reduce((h, ch) => Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0, 2166136261);
}

function lessonsThrough(curriculum: Curriculum, lessonId: string): LessonDef[] {
  const at = curriculum.lessons.findIndex((l) => l.id === lessonId);
  if (at < 0) throw new Error(`Unknown lesson ${lessonId}.`);
  return curriculum.lessons.slice(0, at + 1);
}

/** Every unit taught up to and including a lesson. */
export const taughtAt = (curriculum: Curriculum, lessonId: string): Set<TaughtUnit> =>
  new Set(lessonsThrough(curriculum, lessonId).flatMap((l) => l.units));

const within = (text: string, taught: ReadonlySet<TaughtUnit>) => unitsOf(text).every((u) => taught.has(u));
const byId = (curriculum: Curriculum) => new Map(curriculum.items.map((i) => [i.id, i]));
const itemsOf = (items: ReadonlyMap<string, Item>, lessons: readonly LessonDef[]): Item[] =>
  lessons.flatMap((l) => l.items.flatMap((id) => items.get(id) ?? []));
const isHidden = (item: Item, hidden?: ReadonlySet<string>) =>
  !!hidden && (hidden.has(item.id) || hidden.has(item.korean));
const clash = (a: Item, b: Item) => !!(a.notSameDayAs?.includes(b.id) || b.notSameDayAs?.includes(a.id));

/** The syllable a letter is shown in. */
const letterSyllable = (item: Item & { kind: 'letter' }): string =>
  item.syllables.flatMap((s) => [...s]).find((ch) => unitsOf(ch).includes(item.unit)) ?? item.syllables[0]!;

const syllablesOf = (items: ReadonlyMap<string, Item>, lesson: LessonDef): string[] => [...new Set([
  ...lesson.syllables,
  ...itemsOf(items, [lesson]).flatMap((i) => (i.kind === 'letter' ? i.syllables : [])),
])];

// ---- what must never be made up ----

const courseTexts = new WeakMap<Curriculum, ReadonlySet<string>>();

/**
 * Every spelling the course itself writes: its words, their other answers and syllables, and its syllables and
 * questions. These are always allowed, even where one sounds like a barred word (돼지).
 */
export function taughtTexts(curriculum: Curriculum): ReadonlySet<string> {
  let texts = courseTexts.get(curriculum);
  if (!texts) {
    const written = [
      ...curriculum.items.flatMap((i) => (i.kind === 'letter' ? i.syllables
        : [i.korean, ...i.accepted, ...(i.kind === 'word' ? i.forms ?? [] : [])])),
      ...curriculum.lessons.flatMap((l) => l.syllables),
      ...curriculum.checks.flatMap((c) => c.parts.flatMap((p) => p.pool.flatMap((q) => [q.korean, ...q.accepted]))),
    ].map(normalize);
    texts = new Set([...written, ...written.flatMap((t) => [...t])]);
    courseTexts.set(curriculum, texts);
  }
  return texts;
}

// ---- the check of a lesson ----

const asQuestion = (key: string, item: { korean: string; english: string; accepted: string[] }): Question =>
  ({ key, korean: item.korean, english: item.english, accepted: [...item.accepted] });

/** The plain vowel a y-vowel ends in. */
const Y_BASE: Readonly<Record<string, string>> = { ㅑ: 'ㅏ', ㅕ: 'ㅓ', ㅛ: 'ㅗ', ㅠ: 'ㅜ', ㅒ: 'ㅐ', ㅖ: 'ㅔ' };
const CLOSE_VOWELS = [['ㅓ', 'ㅗ'], ['ㅡ', 'ㅜ'], ['ㅗ', 'ㅜ'], ['ㅐ', 'ㅔ']];

/**
 * Whether a phone voice could run the two syllables into one long sound: an open syllable and then a vowel
 * alone that is the same or close to it (아아, 어오, 야아), or ㅣ and then a y-vowel, which sounds like the
 * plain vowel there (이야). Once a y-vowel is taught, ㅣ and then its plain vowel blurs into it too (이옴).
 */
export function runsTogether(pair: string, taught?: ReadonlySet<TaughtUnit>): boolean {
  const [a, b] = [...pair].map((s) => decompose(s));
  if (!a || !b || a.final || b.initial !== 'ㅇ') return false;
  const first = Y_BASE[a.vowel] ?? a.vowel;
  return first === b.vowel || CLOSE_VOWELS.some((v) => v.includes(first) && v.includes(b.vowel))
    || (a.vowel === 'ㅣ' && (b.vowel in Y_BASE
      || Object.entries(Y_BASE).some(([y, plain]) => plain === b.vowel && !!taught?.has(y))));
}

/**
 * Made-up syllables and pairs for a Stage 1 lesson check, mostly from its new ones. It never holds a new word
 * of two or more syllables, so words are first spelled from sound on a later day. Pairs start with an open
 * syllable, so no sound carries or changes between the two. Lesson 1 has only four syllables, so its pool is
 * a little under twice the count, which still leaves some to swap in.
 */
function syllablePool(curriculum: Curriculum, lesson: LessonDef): Question[] {
  const items = byId(curriculum);
  const lessons = lessonsThrough(curriculum, lesson.id);
  const taught = taughtAt(curriculum, lesson.id);
  const usable = (list: string[]) => [...new Set(list)].filter((s) => [...s].length === 1 && !!decompose(s) && within(s, taught));
  const fresh = usable(syllablesOf(items, lesson));
  const older = usable(lessons.slice(0, -1).flatMap((l) => syllablesOf(items, l))).filter((s) => !fresh.includes(s));
  const all = [...fresh, ...older];
  const words = new Set(curriculum.items.flatMap((i) => (i.kind === 'letter' ? [] : [normalize(i.korean)])));
  const seed = seedOf(lesson.id);
  const open = (s: string) => !decompose(s)!.final;
  const focus = new Set(fresh.length ? fresh : all);
  const pairs = shuffle(all.filter(open).flatMap((a) => all.filter((b) => focus.has(a) || focus.has(b)).map((b) => a + b))
    , seed);
  const singles = [...shuffle(fresh, seed + 1).slice(0, 20), ...shuffle(older, seed + 2).slice(0, fresh.length ? 5 : 15)];
  const known = taughtTexts(curriculum);
  const pool = singles.filter((s) => !blocked(s, known));
  const wanted = Math.max(30, pool.length + 10);
  for (const pair of pairs) {
    if (pool.length >= wanted) break;
    if (!words.has(pair) && !runsTogether(pair, taught) && !blocked(pair, known)) pool.push(pair);
  }
  return pool.map((korean) => ({ key: `syl:${korean}`, korean, accepted: [] }));
}

/** The other accepted answers that sound like the text: all that counts when it is spelled from sound. */
const soundAlikes = (text: string, accepted: readonly string[]): string[] => accepted.filter((a) => soundsSame(a, text));

/** Words or sentences for a later lesson's check: typed answers, newest first. */
function typedPool(curriculum: Curriculum, lesson: LessonDef): Question[] {
  const items = byId(curriculum);
  const own = itemsOf(items, [lesson]);
  const earlier = itemsOf(items, lessonsThrough(curriculum, lesson.id).slice(0, -1));
  const fine = (i: Item) => i.kind !== 'letter' && !i.recognizeOnly && !own.some((o) => clash(o, i));
  const words = earlier.filter((i) => i.kind === 'word' && fine(i));
  // Stage 2 spells them from sound.
  if (lesson.stage === 2) return words.map((i) => asQuestion(i.id, { ...i, accepted: soundAlikes(i.korean, i.accepted) }));
  // This lesson's own sentences have just been shown when it is new, so only a retake asks them.
  const before = earlier.filter((i) => i.kind === 'sentence' && fine(i));
  const fill = before.length >= 10 ? [] : words.slice(-(10 - before.length));
  const sentences = [...before, ...own.filter((i) => i.kind === 'sentence' && fine(i))];
  return [...sentences, ...fill].map((i) => asQuestion(i.id, i));
}

// A made check depends only on the course, and it is asked for once a screen.
const made = new WeakMap<LessonDef, { curriculum: Curriculum; check: Check }>();

/** The check of a lesson's sitting: the curriculum's own for a check lesson, or one made here. */
export function checkFor(curriculum: Curriculum, lesson: LessonDef): Check {
  const known = made.get(lesson);
  if (known?.curriculum === curriculum) return known.check;
  const check = makeCheck(curriculum, lesson);
  made.set(lesson, { curriculum, check });
  return check;
}

function makeCheck(curriculum: Curriculum, lesson: LessonDef): Check {
  if (lesson.checkId) {
    const check = curriculum.checks.find((c) => c.id === lesson.checkId);
    if (!check) throw new Error(`Unknown check ${lesson.checkId}.`);
    return check;
  }
  if (lesson.stage === 1) {
    const newWords = itemsOf(byId(curriculum), [lesson]).filter((i) => i.kind === 'word' && !i.recognizeOnly).map((i) => i.id);
    return lessonCheck(lesson, syllablePool(curriculum, lesson), { newWords });
  }
  return lessonCheck(lesson, typedPool(curriculum, lesson), { mode: lesson.stage === 2 ? 'spell' : 'english' });
}

// ---- planning ----

/**
 * `count` of the syllables, taking turns among the groups of letters so none is left out. Kept in their own
 * order.
 */
function spread(syllables: readonly string[], groups: readonly (readonly string[])[], count: number): string[] {
  const lists = groups.map((letters) => syllables.filter((s) => unitsOf(s).some((u) => letters.includes(u))));
  lists.push(syllables.filter((s) => !lists.some((l) => l.includes(s))));
  const chosen = new Set<string>();
  let before = -1;
  while (chosen.size < count && chosen.size > before) {
    before = chosen.size;
    for (const list of lists) {
      const next = list.find((s) => !chosen.has(s));
      if (next && chosen.size < count) chosen.add(next);
    }
  }
  return syllables.filter((s) => chosen.has(s));
}

type Kind = Exercise['kind'];
const answeredToday = (card: Card | undefined, now: Date) =>
  !!card?.fsrs.last_review && dayKey(card.fsrs.last_review) >= dayKey(now);
const introducedToday = (card: Card | undefined, now: Date) =>
  !!card?.introducedAt && dayKey(card.introducedAt) === dayKey(now);

/** The kinds that are a step's own exercise, for one item. */
function kindsAt(item: Item, step: number): Kind[] {
  if (item.recognizeOnly || step === 1) return ['match'];
  if (step === 2) return ['blankChoice', 'blankType'];
  if (step === 3) return [item.kind === 'sentence' ? 'buildWords' : 'buildLetters'];
  return [step === 5 && item.kind !== 'letter' ? 'english' : 'spell'];
}

/** The exercises for a card's own step, or none when it is a step 4 or 5 card that can't be passed today. */
function ownExercises(phase: Phase, through: string, item: Item, card: Card, now: Date): string[] {
  const step = item.recognizeOnly ? 1 : card.step ?? 1;
  if (step >= 4 && !laterDay(card, now)) return [];
  const kinds = kindsAt(item, step).filter((k) => !(k === 'blankChoice' && card.half));
  const exerciseStep = step === 5 && item.kind === 'letter' ? 4 : step;
  return kinds.map((kind) => makeId(phase, kind, exerciseStep, 'step', through, item.id));
}

/** The questions missed in a sitting's check answered from sound. No answer shows while such a check is taken. */
export function missedQuestions(
  curriculum: Curriculum, sitting: Pick<KRow, 'lessonId' | 'answers'>,
): { question: Question; typed: string }[] {
  const lesson = curriculum.lessons.find((l) => l.id === sitting.lessonId);
  if (!lesson) return [];
  const pool = checkFor(curriculum, lesson).parts.filter((p) => p.mode !== 'english').flatMap((p) => p.pool);
  return sitting.answers.flatMap(({ key, ok, typed }) => {
    // A step id (practice, building) is never a check's key.
    const question = !ok && !key.includes('|') ? pool.find((q) => q.key === key) : undefined;
    return question ? [{ question, typed }] : [];
  });
}

/** Rows worked on today. One may have no completedDay: another lesson can have taken the day. */
export const rowsToday = <T extends Pick<LessonProgress, 'completedDay' | 'updatedAt'>>(
  rows: readonly T[], today: string,
): T[] => rows.filter((r) => r.completedDay === today || dayKey(r.updatedAt) === today);

/** The answers missed today. The end screen shows them, so they can't be passed again until another day. */
export const missedToday = (curriculum: Curriculum, rows: readonly LessonProgress[], today: string): Set<string> =>
  new Set(rowsToday(rows, today).flatMap((r) => (r.k ? missedQuestions(curriculum, r.k) : []))
    .map((m) => normalize(m.question.korean)));

const itemText = (item: Item): string => normalize(item.kind === 'letter' ? letterSyllable(item) : item.korean);

/** Due cards' exercises, oldest due first, up to `limit` screens. The rest stay due. */
function dueReview(
  input: SessionInput, through: string, taken: readonly Item[], limit = Infinity,
): { queue: string[]; items: Item[] } {
  const { curriculum, cards, now } = input;
  const items = byId(curriculum);
  const fixes = new Map((input.fixes ?? []).map((f) => [f.id, f]));
  const taught = taughtAt(curriculum, through);
  const today = dayKey(now);
  const shownAlready = (text: string) => !!input.shown?.has(text);
  const due = [...cards.values()]
    .filter((c) => isDue(c, now, input.pauses) && !answeredToday(c, now))
    .sort((a, b) => a.fsrs.due.getTime() - b.fsrs.due.getTime() || (a.phraseId < b.phraseId ? -1 : 1));
  // Items that can't share a day with one already answered today or about to be taught.
  const used: Item[] = [...taken, ...[...cards.values()]
    .filter((c) => c.fsrs.last_review && dayKey(c.fsrs.last_review) === today).flatMap((c) => items.get(c.phraseId) ?? [])];
  const queue: string[] = [];
  const shown: Item[] = [];
  for (const card of due) {
    const fix = fixes.get(card.phraseId);
    if (fix) {
      if (within(fix.korean, taught) && !input.hidden?.has(fix.id) && !shownAlready(normalize(fix.korean))) {
        if (queue.length >= limit) break;
        queue.push(makeId('review', 'english', 5, 'step', through, fix.id));
      }
      continue;
    }
    const item = items.get(card.phraseId);
    if (!item || isHidden(item, input.hidden) || used.some((u) => clash(u, item))) continue;
    if (shownAlready(itemText(item))) continue;
    const ids = ownExercises('review', through, item, card, now);
    if (!ids.length) continue;
    // Both halves of a step 2 card stay together.
    if (queue.length + ids.length > limit) break;
    queue.push(...ids);
    used.push(item);
    shown.push(item);
  }
  return { queue, items: shown };
}

/** The lesson whose letters the learner has met: the last one cleared or with an introduced item. */
function reached(curriculum: Curriculum, results: readonly Result[], cards: ReadonlyMap<string, Card>): LessonDef {
  const cleared = clearedLessons(results);
  const met = (l: LessonDef) => cleared.has(l.id) || l.items.some((id) => cards.get(id)?.introducedAt);
  const last = curriculum.lessons.reduce((at, l, i) => (met(l) ? i : at), 0);
  return curriculum.lessons[last]!;
}

/** Review alone. `short` asks at most SHORT_REVIEW screens. */
export function planReview(input: SessionInput, short = false): SittingPlan {
  const lesson = reached(input.curriculum, input.results, input.cards);
  let { queue } = dueReview(input, lesson.id, []);
  if (short) queue = queue.slice(0, SHORT_REVIEW);
  return { lessonId: lesson.id, type: 'practice', queue, unplayable: [] };
}

/**
 * Items to teach now: the lesson's own, then (with `catchUp`) any an earlier lesson never got to show, such
 * as one that was hidden then.
 */
function newItems(input: SessionInput, lesson: LessonDef, catchUp: boolean): Item[] {
  const { curriculum, cards, now } = input;
  const items = byId(curriculum);
  const cleared = clearedLessons(input.results);
  const unseen = (i: Item) => !cards.get(i.id)?.introducedAt && !isHidden(i, input.hidden);
  const todays = curriculum.items.filter((i) => introducedToday(cards.get(i.id), now));
  const count = { letter: 0, word: 0, sentence: 0 };
  for (const item of todays) count[item.kind]++;
  const limit = { letter: MAX_NEW_LETTERS, word: MAX_NEW_WORDS, sentence: Infinity };
  const chosen: Item[] = [];
  const missedEarlier = catchUp
    ? itemsOf(items, lessonsThrough(curriculum, lesson.id).slice(0, -1).filter((l) => cleared.has(l.id))) : [];
  for (const item of [...itemsOf(items, [lesson]), ...missedEarlier]) {
    if (!unseen(item) || count[item.kind] >= limit[item.kind] || [...todays, ...chosen].some((o) => clash(o, item))) continue;
    count[item.kind]++;
    chosen.push(item);
  }
  return chosen;
}

/** Ear training: for each set, a few syllables that differ only in the set's letters. */
function earSyllables(set: SoundSet, taught: ReadonlySet<TaughtUnit>, seed: number, known: ReadonlySet<string>): string[] {
  const letters = SOUND_SETS[set].filter((l) => taught.has(l));
  if (letters.length < 2) return [];
  const vowelSet = VOWELS.includes(letters[0]!);
  const bases = (vowelSet ? [...'ㅇㄴㅁㄱㄷ'] : [...'ㅏㅣㅗㅜ']).filter((b) => taught.has(b));
  const all = letters.flatMap((l) => bases.map((b) => (vowelSet ? compose(b, l) : compose(l, b))!));
  return shuffle(all.filter((t) => !blocked(t, known)), seed).slice(0, 4);
}

// ---- what a sitting shows ----

/** The answer a screen puts in front of the learner, if it does. */
function shownBy(content: Content, seed: number, id: string): string[] {
  let screen: Screenful;
  try {
    screen = screenFor(content, seed, id);
  } catch {
    return []; // a saved step about something this build doesn't have, which is never shown
  }
  if (screen.type === 'exercise') return [normalize(completed(screen.exercise, screen.exercise.answer))];
  return screen.type !== 'done' && screen.audio ? [normalize(screen.audio)] : [];
}

/** Every question of a part that a swap mustn't bring in: asked already, or its answer shown before the check. */
export function usedKeys(content: Content, seed: number, queue: readonly string[], partId: string): string[] {
  const steps = queue.map(parseStep);
  const first = steps.findIndex((s) => s.phase === 'check');
  const asked = steps.filter((s) => s.phase === 'check' && s.partId === partId).map((s) => s.key!);
  if (first < 0) return asked;
  const shown = new Set(queue.flatMap((id, i) => (i < first || steps[i]!.phase === 'check' ? shownBy(content, seed, id) : [])));
  const lesson = content.curriculum.lessons.find((l) => l.id === steps[first]!.through)!;
  const part = checkFor(content.curriculum, lesson).parts.find((p) => p.id === partId);
  return [...new Set([...asked, ...(part?.pool ?? []).filter((q) => shown.has(normalize(q.korean))).map((q) => q.key)])];
}

/** The screen that practices one question of a check. */
function practiceStep(
  content: Content, cards: ReadonlyMap<string, Card>, check: Check, through: string, key: string,
): { id: string; question: Question } | null {
  const part = check.parts.find((p) => p.pool.some((q) => q.key === key));
  const question = part?.pool.find((x) => x.key === key);
  if (!part || !question) return null;
  const item = questionItem(content.curriculum, question);
  // A word with a card is graded, so a miss or a pass here is on its record.
  const graded = item && cards.get(item.id)?.introducedAt ? 'step' : 'practice';
  const kind = part.mode === 'ear' ? 'ear' : part.mode === 'english' ? 'english' : 'spell';
  const step = part.mode === 'ear' ? 1 : part.mode === 'english' ? 5 : 4;
  return { id: makeId('practice', kind, step, graded, through, `?${part.id}~${key}`), question };
}

const isMissPractice = (id: string) => {
  const step = parseStep(id);
  return step.phase === 'practice' && step.key !== undefined;
};

/**
 * The questions missed on the latest day this lesson was tried, and never yet right. Older misses aren't
 * piled on: an ear retake asks new questions, so they would only grow.
 */
function latestMisses(results: readonly Result[], lessonId: string): string[] {
  const here = resultsFor(results, lessonId);
  const tried = here.filter((r) => r.missed.some(isQuestionKey));
  const latest = tried.map((r) => r.day).sort().at(-1);
  const right = new Set(here.flatMap((r) => r.right));
  return [...new Set(tried.filter((r) => r.day === latest).flatMap((r) => r.missed))]
    .filter((key) => isQuestionKey(key) && !right.has(key)).sort();
}

/**
 * The queue with practice of the questions just missed added at its end. Only a retake or a stage check adds
 * any: a first lesson sitting ends with its check. Calling it again adds nothing.
 */
export function afterCheck(
  content: Content, cards: ReadonlyMap<string, Card>,
  sitting: { lessonId: string; type: KRow['type']; queue: readonly string[] }, missed: readonly string[],
): string[] {
  if (sitting.type === 'lesson') return [...sitting.queue];
  const lesson = content.curriculum.lessons.find((l) => l.id === sitting.lessonId)!;
  const check = checkFor(content.curriculum, lesson);
  const today = [...new Set(missed)].flatMap((key) => practiceStep(content, cards, check, lesson.id, key)?.id ?? [])
    .slice(0, MAX_MISS_PRACTICE);
  // Today's misses come first: earlier ones keep only the room that is left.
  let room = MAX_MISS_PRACTICE - today.length;
  const queue = sitting.queue.filter((id) => !isMissPractice(id) || today.includes(id) || room-- > 0);
  return [...queue, ...today.filter((id) => !queue.includes(id))];
}

function pickContext(input: SessionInput, lessonId: string): PickContext {
  const playable = input.playable;
  return {
    lessonId, results: input.results, ...(input.hidden ? { hidden: input.hidden } : {}),
    ...(playable ? { playable: (q: Question) => playable(q.korean) } : {}),
  };
}

/**
 * The questions of a check, none of whose answers has been shown. `never` are answers just taught. `rather`
 * are answers the review shows: another question is taken instead, and if the pool has none, the question
 * stays and the review leaves that item out. No answer is asked twice in one check.
 */
function checkQuestions(
  input: SessionInput, check: Check, lessonId: string, never: ReadonlySet<string>, rather: ReadonlySet<string>,
): { asked: { partId: string; question: Question }[]; unplayable: string[] } {
  const ctx = pickContext(input, lessonId);
  const paper = pick(check, ctx);
  const chosen = new Set<string>(); // answers already in this check, from any part
  const asked: { partId: string; question: Question }[] = [];
  for (const { id: partId, questions } of paper.parts) {
    const pool = check.parts.find((p) => p.id === partId)!.pool;
    const used = new Set(questions.map((q) => q.key));
    for (const q of shuffle(questions, seedOf(`${input.seed}|${partId}`))) {
      const taken = (x: Question, soft: boolean) => {
        const text = normalize(x.korean);
        return never.has(text) || chosen.has(text) || (soft && rather.has(text));
      };
      let question: Question | null = null;
      for (const soft of [true, false]) {
        question = !taken(q, soft) ? q
          : swap(check, partId, ctx, [...used, ...pool.filter((x) => taken(x, soft)).map((x) => x.key)], q);
        if (question) break;
      }
      if (!question) continue;
      used.add(question.key);
      chosen.add(normalize(question.korean));
      asked.push({ partId, question });
    }
  }
  return { asked, unplayable: paper.unplayable };
}

/** The screens for one day's sitting, or null when there are no lessons left (use planReview). */
export function planSitting(input: SessionInput): SittingPlan | null {
  const { curriculum, cards, now, seed } = input;
  const pos = position(curriculum, input.results);
  const lesson = pos.lesson;
  if (!lesson) return null;
  const items = byId(curriculum);
  const type = pos.type!;
  const own = itemsOf(items, [lesson]).filter((i) => !isHidden(i, input.hidden));
  // A practice sitting teaches nothing new. Only an item of its lesson that was never shown (hidden that day)
  // is taught, or its build could never be done.
  const teach = lesson.type !== 'check' ? newItems(input, lesson, type === 'lesson') : [];
  // Review comes before the new letters are shown, so it mustn't use them.
  const started = type !== 'lesson' || own.some((i) => cards.get(i.id)?.introducedAt);
  const index = curriculum.lessons.indexOf(lesson);
  const before = started || index === 0 ? lesson.id : curriculum.lessons[index - 1]!.id;
  const taught = taughtAt(curriculum, lesson.id);
  const review = dueReview(input, before, teach, type === 'lesson' ? LESSON_REVIEW : Infinity);
  const opening: string[] = []; // a stage check's pages
  const queue: string[] = []; // new material, practice, and listening
  const at = lesson.id;
  const add = (phase: Phase, kind: StepInfo['kind'], step: number, graded: Exercise['graded'], ref: string) =>
    queue.push(makeId(phase, kind, step, graded, at, ref));

  // New material: pages, then meet each item, then the steps in order, all items at each step.
  const ears = lesson.earSets.flatMap((set) => earSyllables(set, taught, seedOf(`${seed}|${set}`), taughtTexts(curriculum)).map((s) => `${set}~${s}`));
  if (type === 'lesson' || (type === 'check' && !pos.retake)) {
    lesson.pages.forEach((_, n) => {
      if (type === 'check') opening.push(makeId('practice', 'page', 1, 'practice', at, `#${n}`));
      else add('new', 'page', 1, 'practice', `#${n}`);
    });
  }
  for (const item of teach) add('new', 'page', 1, 'practice', item.id);
  for (const item of teach) add('new', 'match', 1, 'step', item.id);
  for (const kind of ['blankChoice', 'blankType'] as const) {
    for (const item of teach.filter((i) => !i.recognizeOnly)) add('new', kind, 2, 'step', item.id);
  }
  for (const item of teach.filter((i) => !i.recognizeOnly)) add('new', kindsAt(item, 3)[0]!, 3, 'step', item.id);
  for (const ref of shuffle(ears, seed)) add(type === 'lesson' ? 'new' : 'practice', 'ear', 1, 'practice', ref);

  // Practice: this lesson's items again (those already met), and whatever its check missed.
  const reviewed = new Set(review.items.map((i) => i.id));
  const check = checkFor(curriculum, lesson);
  if (lesson.type !== 'check') {
    for (const item of own) {
      const card = cards.get(item.id);
      if (!card?.introducedAt || reviewed.has(item.id) || teach.includes(item) || input.shown?.has(itemText(item))) continue;
      const ids = ownExercises('practice', at, item, card, now);
      if (ids.length) queue.push(...ids);
      else add('practice', kindsAt(item, 3)[0]!, item.recognizeOnly ? 1 : 3, 'practice', item.id);
    }
  }
  // A word not yet built without help is built again.
  const built = new Set(resultsFor(input.results, lesson.id).flatMap((r) => r.right));
  const building = new Set(queue.map(parseStep).filter((s) => s.kind === 'buildLetters' && s.phase !== 'review').map((s) => s.ref));
  for (const id of check.builds ?? []) {
    if (!built.has(BUILD + id) && !building.has(id) && cards.get(id)?.introducedAt && !input.hidden?.has(id)) {
      add('practice', 'buildLetters', 3, 'practice', id);
    }
  }

  // Listen and say. Only items already answered or just taught, so nothing is shown ahead of a graded answer.
  if (lesson.type !== 'check') {
    const graded = new Set(queue.map(parseStep).filter((s) => s.graded === 'step' && s.kind !== 'page').map((s) => s.ref));
    // Stage 1's words have been heard several times by now, and its lessons are long enough.
    const words = lesson.stage === 1 ? [] : own.filter((i) => i.kind !== 'letter' && graded.has(i.id)).map((i) => i.id);
    const heard = [...syllablesOf(items, lesson), ...ears.map((e) => e.split('~')[1]!)];
    const newLetters = own.flatMap((i) => (i.kind === 'letter' ? [[i.unit]] : []));
    const groups = newLetters.length ? newLetters : lesson.earSets.map((set) => SOUND_SETS[set]);
    const syllables = spread([...new Set(heard)].filter((s) => within(s, taught)), groups, LISTEN_SYLLABLES)
      .map((s) => `=${s}`);
    for (const ref of [...syllables, ...words]) add('say', 'listen', 1, 'practice', ref);
  }

  // The check. It comes last in a first lesson sitting, and first in a retake or a stage check.
  const retaking = type !== 'lesson' || resultsFor(input.results, lesson.id).length > 0;
  const today = dayKey(now);
  const held = !canCheck(pos, today);
  const texts = (ids: readonly string[]) => ids.flatMap((id) => shownBy(input, seed, id));
  // Syllables just taught may be asked in a first Stage 1 sitting.
  const taughtNow = new Set(!retaking && lesson.stage === 1
    ? [...syllablesOf(items, lesson), ...ears.map((e) => e.split('~')[1]!)].filter((t) => [...t].length === 1) : []);
  const never = new Set(retaking ? texts(opening) : texts(queue).filter((t) => !taughtNow.has(t)));
  const seenToday = [...cards.values()].filter((c) => c.fsrs.last_review && dayKey(c.fsrs.last_review) === today)
    .flatMap((c) => {
      const item = items.get(c.phraseId);
      return item ? [normalize(item.kind === 'letter' ? letterSyllable(item) : item.korean)] : [];
    });
  const rather = new Set([...seenToday, ...(retaking ? [] : texts(review.queue))]);
  const paper = held ? { asked: [], unplayable: [] } : checkQuestions(input, check, lesson.id, never, rather);
  const answers = new Set(paper.asked.map((a) => normalize(a.question.korean)));
  const askedIds = paper.asked.map(({ partId, question }) => {
    const mode = check.parts.find((p) => p.id === partId)!.mode;
    return makeId('check', mode === 'ear' ? 'ear' : mode === 'english' ? 'english' : 'spell',
      mode === 'ear' ? 1 : mode === 'english' ? 5 : 4, 'check', at, `?${partId}~${question.key}`);
  });
  const isAsked = (id: string) => texts([id]).some((t) => answers.has(t));
  // Where the check comes first, a step 4 or 5 card it has just asked can't be passed again after it.
  const counts = (id: string) => (cards.get(parseStep(id).ref)?.step ?? 1) < 4 || !isAsked(id);
  // Where the review comes first, it leaves out what the check couldn't avoid asking.
  const reviewing = review.queue.filter((id) => (retaking ? counts(id) : !isAsked(id)));
  const rest = retaking ? queue.filter((id) => !id.startsWith('practice|') || counts(id)) : queue;
  // Misses from earlier days that today's check doesn't ask again.
  const earlier: string[] = [];
  for (const key of latestMisses(input.results, lesson.id)) {
    if (earlier.length >= MAX_MISS_PRACTICE) break;
    const step = practiceStep(input, cards, check, at, key);
    if (!step || input.hidden?.has(key) || input.hidden?.has(step.question.korean)) continue;
    if (!answers.has(normalize(step.question.korean))) earlier.push(step.id);
  }

  let sitting: string[];
  if (retaking) {
    // Review comes after the practice, so a long one can't crowd anything out.
    sitting = [...opening, ...askedIds, ...rest.filter((id) => !id.startsWith('say|')), ...reviewing, ...earlier,
      ...rest.filter((id) => id.startsWith('say|'))];
  } else {
    // A syllable just shown isn't asked until something else has come between.
    sitting = [...reviewing, ...rest];
    const recent = sitting.slice(-3).map((id) => texts([id])[0] ?? '');
    const waiting = [...askedIds];
    while (waiting.length) {
      const next = Math.max(0, waiting.findIndex((id) => !recent.includes(texts([id])[0]!)));
      const id = waiting.splice(next, 1)[0]!;
      sitting.push(id);
      recent.push(texts([id])[0]!);
      if (recent.length > 3) recent.shift();
    }
  }
  return {
    lessonId: lesson.id, type, queue: sitting, unplayable: paper.unplayable, ...(held ? { checkHeld: true } : { check }),
  };
}

// ---- a saved sitting ----

/**
 * Check questions a saved sitting lacks though they can be asked now, as when no voice had loaded as it was
 * planned. Only for a sitting that is to be judged: not cut, and not held. `ids` are the steps to add. Nothing
 * the sitting showed is asked, except syllables just taught, as in a first sitting. `failed` are keys whose
 * audio failed here, and `disputed` those swapped out by "Mine may be right".
 *
 * `lacking` are the unasked keys of parts that stay short even so. When `ids` is empty, give them to judge() as
 * unplayable, so that what was never asked makes the check wait and isn't counted as wrong.
 */
export function lateCheck(
  input: SessionInput, sitting: { lessonId: string; type: KRow['type']; queue: readonly string[] },
  failed: ReadonlySet<string> = new Set(), disputed: ReadonlySet<string> = new Set(),
): { ids: string[]; lacking: string[] } {
  const { curriculum, results, seed } = input;
  const lesson = curriculum.lessons.find((l) => l.id === sitting.lessonId)!;
  const check = checkFor(curriculum, lesson);
  const full = pick(check, { lessonId: lesson.id, results, ...(input.hidden ? { hidden: input.hidden } : {}) });
  const steps = sitting.queue.map(parseStep);
  const retaking = sitting.type !== 'lesson' || resultsFor(results, lesson.id).length > 0;

  const shown = sitting.queue.map((id) => shownBy(input, seed, id));
  const never = new Set(shown.flat());
  if (!retaking && lesson.stage === 1) {
    const recent = new Set(shown.slice(-3).flat());
    const ears = steps.filter((s) => s.phase === 'new' && s.kind === 'ear').map((s) => s.ref.split('~')[1]!);
    for (const t of [...syllablesOf(byId(curriculum), lesson), ...ears]) {
      if ([...t].length === 1 && !recent.has(normalize(t))) never.delete(normalize(t));
    }
  }
  const pools = new Map(check.parts.map((p) => [p.id, new Map(p.pool.map((q) => [q.key, q]))]));
  const asked = steps.flatMap((s) => {
    const question = s.phase === 'check' ? pools.get(s.partId!)?.get(s.key!) : undefined;
    return question ? [{ partId: s.partId!, question }] : [];
  });
  for (const a of asked) never.add(normalize(a.question.korean));

  const candidates = checkQuestions(input, check, lesson.id, never, new Set()).asked
    .filter((c) => !failed.has(c.question.key) && !asked.some((a) => a.partId === c.partId && a.question.key === c.question.key));
  const ids: string[] = [];
  const lacking: string[] = [];
  for (const part of check.parts) {
    const wanted = full.parts.find((p) => p.id === part.id)!;
    // A question set aside with nothing to swap in stays in the queue, but was never answered.
    const mine = asked.filter((a) => a.partId === part.id && !disputed.has(a.question.key) && !failed.has(a.question.key))
      .map((a) => a.question);
    let lack = wanted.questions.length + wanted.short - mine.length;
    let fresh = wanted.questions.filter((q) => q.unpracticed).length - mine.filter((q) => q.unpracticed).length;
    let other = lack - Math.max(0, fresh);
    const added = new Set<string>();
    for (const { partId, question } of candidates) {
      if (partId !== part.id || lack <= 0 || (question.unpracticed ? fresh : other) <= 0) continue;
      if (question.unpracticed) fresh--;
      else other--;
      lack--;
      added.add(question.key);
      ids.push(makeId('check', part.mode === 'ear' ? 'ear' : part.mode === 'english' ? 'english' : 'spell',
        part.mode === 'ear' ? 1 : part.mode === 'english' ? 5 : 4, 'check', lesson.id, `?${part.id}~${question.key}`));
    }
    if (lack > 0) {
      lacking.push(...part.pool.filter((q) => !added.has(q.key) && !mine.includes(q)).map((q) => q.key));
    }
  }
  return { ids, lacking };
}

export interface SavedCheck {
  check?: Check; // set when the sitting is to be judged, even with no questions left to ask
  checkHeld?: true; // the sitting was planned on a day its check couldn't be taken
  cut?: true; // a long review dropped the new material and the check, so nothing is judged
  unplayable: string[];
}

/**
 * What planSitting said about the check, worked out again from a saved sitting. `input.now` is when the
 * sitting was planned, and `input.results` are the earlier ones, without this sitting's own.
 */
export function savedCheck(
  input: SessionInput, sitting: { lessonId: string; type: KRow['type']; queue: readonly string[] },
): SavedCheck {
  const { curriculum, results } = input;
  const lesson = curriculum.lessons.find((l) => l.id === sitting.lessonId);
  const pos = position(curriculum, results);
  // Another device may have finished the lesson since.
  if (!lesson || pos.lesson?.id !== lesson.id) return { unplayable: [] };
  if (!canCheck(pos, dayKey(input.now))) return { checkHeld: true, unplayable: [] };
  // Only a first lesson sitting has its check after the review, where a cut can take it, along with all the new
  // material. A sitting that kept new material wasn't cut: none of its check questions could play.
  if (!holdsCheck(sitting.queue) && sitting.type === 'lesson' && !resultsFor(results, lesson.id).length
    && !sitting.queue.some((id) => id.startsWith('new|'))) {
    return { cut: true, unplayable: [] };
  }
  const check = checkFor(curriculum, lesson);
  return { check, unplayable: pick(check, pickContext(input, lesson.id)).unplayable };
}

// ---- screens ----

/** The word or sentence a check question asks, if it is one. A made-up syllable has no English. */
function questionItem(curriculum: Curriculum, q: Question): Item | undefined {
  if (!q.english) return undefined;
  return curriculum.items.find((i) => i.id === q.key)
    ?? curriculum.items.find((i) => i.kind !== 'letter' && normalize(i.korean) === normalize(q.korean));
}

/** Letters that can stand in a syllable's place: similar sounds first. */
function swaps(letter: string, pool: readonly string[], seed: number): string[] {
  const similar = Object.values(SOUND_SETS).filter((set) => set.includes(letter)).flat();
  const others = pool.filter((l) => l !== letter);
  return [...shuffle(others.filter((l) => similar.includes(l)), seed), ...shuffle(others.filter((l) => !similar.includes(l)), seed + 1)];
}

type Slot = 'initial' | 'vowel' | 'final';
const slotLetters = (slot: Slot) => (slot === 'initial' ? INITIALS : slot === 'vowel' ? VOWELS : FINALS);

/** Other syllables one letter away that use only taught units, with that letter and its place. */
function neighbours(syllable: string, slot: Slot, taught: ReadonlySet<TaughtUnit>, seed: number): { letter: string; syllable: string }[] {
  const s = decompose(syllable)!;
  const current = s[slot];
  if (!current) return [];
  return swaps(current, slotLetters(slot), seed).flatMap((letter) => {
    const next = { ...s, [slot]: letter };
    const made = compose(next.initial, next.vowel, next.final);
    return made && within(made, taught) ? [{ letter, syllable: made }] : [];
  });
}

/** Syllables like this one, changing its vowel, then its consonants. */
const alike = (syllable: string, taught: ReadonlySet<TaughtUnit>, seed: number): string[] =>
  (['initial', 'vowel', 'final'] as const).flatMap((slot) => neighbours(syllable, slot, taught, seed).slice(0, 3))
    .map((n) => n.syllable);

/** Up to `count` of the candidates that sound like neither the answer nor each other. */
function distinct(answer: string, candidates: readonly string[], count: number, sound = (t: string) => t): string[] {
  const chosen: string[] = [];
  for (const c of candidates) {
    if (chosen.length >= count) break;
    if ([answer, ...chosen].every((o) => !soundsSame(sound(o), sound(c)))) chosen.push(c);
  }
  return chosen;
}

const options = (answer: string, wrong: string[], seed: number) => shuffle([answer, ...wrong], seed);

/** One key per tap of the keyboard: what erase() takes back, one at a time. */
function keysOf(text: string): string[] {
  return [...text].flatMap((ch) => {
    const s = decompose(ch);
    const pair = (letter: string) => {
      const keys = Object.entries({ ...VOWEL_PAIRS, ...FINAL_PAIRS }).find(([, made]) => made === letter)?.[0];
      return keys ? [...keys] : [letter];
    };
    return s ? [s.initial, ...pair(s.vowel), ...(s.final ? pair(s.final) : [])] : pair(ch);
  });
}

/** The keys of the target, plus a few similar ones. */
function letterTiles(target: string, taught: ReadonlySet<TaughtUnit>, seed: number): string[] {
  const keys = keysOf(normalize(target));
  const known = taughtLetters(taught);
  const wrong: string[] = [];
  for (const key of shuffle([...new Set(keys)], seed)) {
    const kind = VOWELS.includes(key) ? VOWELS : INITIALS;
    const next = swaps(key, known.filter((k) => kind.includes(k)), seed + 2).find((k) => !keys.includes(k) && !wrong.includes(k));
    if (next) wrong.push(next);
    if (wrong.length === 3) break;
  }
  return shuffle([...keys, ...wrong], seed + 3);
}

interface Blank { masked: string; answer: string; accepted: string[]; wrong: string[] }

/** The keyboard letters the taught units use. */
const taughtLetters = (taught: ReadonlySet<TaughtUnit>): string[] =>
  [...new Set([...taught].filter((u) => !u.includes(':')).flatMap((u) => keysOf(u.replace(/^-/, ''))))];

/** Blank one letter of a lone syllable. Every letter that would sound the same is accepted. */
function letterBlank(
  syllable: string, slot: Slot, taught: ReadonlySet<TaughtUnit>, seed: number, known: ReadonlySet<string>,
): Blank {
  const s = decompose(syllable)!;
  const answer = s[slot]!;
  const jamo = { initial: s.initial, vowel: s.vowel, final: s.final ?? '' };
  const masked = slot === 'final' ? compose(s.initial, s.vowel)! + BLANK
    : Object.entries(jamo).map(([name, letter]) => (name === slot ? BLANK : letter)).join('');
  const near = neighbours(syllable, slot, taught, seed);
  const fine = (letter: string) => !blocked(compose(
    slot === 'initial' ? letter : s.initial, slot === 'vowel' ? letter : s.vowel, slot === 'final' ? letter : s.final) ?? '', known);
  const same = near.filter((n) => soundsSame(n.syllable, syllable)).map((n) => n.letter);
  const different = near.filter((n) => !soundsSame(n.syllable, syllable) && !blocked(n.syllable, known));
  const wrong = distinct(syllable, different.map((n) => n.syllable), 3).map((x) => different.find((n) => n.syllable === x)!.letter);
  // Very early there may be no other letter for this place. Any taught one still gives a choice.
  if (!wrong.length) wrong.push(...shuffle(taughtLetters(taught).filter((l) => l !== answer && !same.includes(l) && fine(l)), seed).slice(0, 3));
  return { masked, answer, accepted: [answer, ...same], wrong };
}

function wordBlank(korean: string, taught: ReadonlySet<TaughtUnit>, seed: number, known: ReadonlySet<string>): Blank {
  const chars = [...korean.normalize('NFC')];
  const places = chars.flatMap((ch, i) => (decompose(ch) ? [i] : []));
  if (places.length === 1) {
    const i = places[0]!;
    const s = decompose(chars[i]!)!;
    // The silent ㅇ is too easy a blank.
    const slots: Slot[] = [...(s.initial === 'ㅇ' ? [] : ['initial' as const]), 'vowel', ...(s.final ? ['final' as const] : [])];
    const choose = shuffle(slots.map((slot) => letterBlank(chars[i]!, slot, taught, seed, known)), seed);
    const blank = choose.find((b) => b.wrong.length) ?? choose[0]!;
    const masked = [...chars.slice(0, i), blank.masked, ...chars.slice(i + 1)].join('');
    // The meaning is shown and a real word has one spelling.
    return { ...blank, masked, accepted: [blank.answer] };
  }
  const i = shuffle(places, seed)[0]!;
  const answer = chars[i]!;
  const masked = chars.map((ch, n) => (n === i ? BLANK : ch)).join('');
  const wrong = alike(answer, taught, seed).filter((x) => !blocked(masked.replace(BLANK, x), known));
  return { masked, answer, accepted: [answer], wrong: distinct(answer, wrong, 3) };
}

/** Blank one whole word of a sentence. */
function sentenceBlank(item: Item, others: readonly Item[], taught: ReadonlySet<TaughtUnit>, seed: number): Blank {
  const tokens = item.korean.split(/\s+/);
  const i = shuffle(tokens.map((_, n) => n), seed)[0]!;
  const bare = (t: string) => t.replace(/[\p{P}]+$/u, '');
  const answer = bare(tokens[i]!);
  const tail = tokens[i]!.slice(answer.length);
  const masked = tokens.map((t, n) => (n === i ? BLANK + tail : t)).join(' ');
  const known = new Set([item.korean, ...item.accepted].flatMap((s) => s.split(/\s+/).map(bare)));
  const pool = shuffle([...new Set(others.filter((o) => o.kind !== 'letter').flatMap((o) => o.korean.split(/\s+/).map(bare)))]
    .filter((t) => !known.has(t) && within(t, taught)), seed);
  // Another word is right too when it completes an accepted sentence: 전 for 저는, or 빵 for 빵을.
  const also = item.kind === 'letter' ? [] : item.accepted.map((s) => s.split(/\s+/).map(bare))
    .filter((words) => words.length === tokens.length && words.every((w, n) => n === i || w === bare(tokens[n]!)))
    .map((words) => words[i]!);
  return { masked, answer, accepted: [...new Set([answer, ...also])], wrong: distinct(answer, pool, 3) };
}

/** The four (or, very early, fewer) texts to choose from when matching by ear. */
function matchChoices(
  item: Item, others: readonly Item[], taught: ReadonlySet<TaughtUnit>, seed: number, known: ReadonlySet<string>,
): { answer: string; choices: string[] } {
  let answer: string;
  let pool: string[];
  if (item.kind === 'letter') {
    answer = letterSyllable(item);
    const s = decompose(answer)!;
    const slot: Slot = item.unit.startsWith('-') ? 'final' : s.initial === item.unit ? 'initial' : 'vowel';
    pool = [
      ...neighbours(answer, slot, taught, seed).map((n) => n.syllable),
      ...shuffle(others.flatMap((o) => (o.kind === 'letter' ? o.syllables : [])).filter((t) => within(t, taught)), seed),
      ...alike(answer, taught, seed),
    ];
  } else {
    answer = item.korean;
    const size = (t: string) => Math.abs([...t].length - [...answer].length);
    const real = shuffle(others.filter((o) => o.kind === item.kind).map((o) => o.korean).filter((t) => within(t, taught)), seed)
      .sort((a, b) => size(a) - size(b));
    // Too few real ones: change a letter.
    const chars = [...answer];
    const made = chars.flatMap((ch, i) => (decompose(ch)
      ? alike(ch, taught, seed).map((x) => chars.map((c, n) => (n === i ? x : c)).join('')) : []));
    pool = [...real, ...shuffle(made, seed)];
  }
  const fine = pool.filter((t) => !blocked(t, known));
  return { answer, choices: options(answer, distinct(answer, fine, 3), seed + 1) };
}

/** A syllable of an ear set among its sound-alikes, as the content rules check them. */
function earChoices(
  korean: string, set: SoundSet, taught: ReadonlySet<TaughtUnit>, seed: number, known: ReadonlySet<string>,
): string[] {
  const letters: readonly string[] = SOUND_SETS[set];
  const chars = [...korean.normalize('NFC')];
  const i = chars.findIndex((ch) => {
    const s = decompose(ch);
    return !!s && (letters.includes(s.initial) || letters.includes(s.vowel));
  });
  const s = decompose(chars[i] ?? '');
  if (!s) throw new Error(`"${korean}" has nothing from set ${set}.`);
  const initial = letters.includes(s.initial);
  const all = letters.filter((l) => taught.has(l)).map((l) => chars.map((ch, n) =>
    (n === i ? compose(initial ? l : s.initial, initial ? s.vowel : l, s.final)! : ch)).join(''));
  return options(korean, distinct(korean, all.filter((t) => !blocked(t, known)), 3), seed);
}

export function screenFor(content: Content, seed: number, id: string): Screenful {
  const { curriculum } = content;
  const info = parseStep(id);
  const items = byId(curriculum);
  const taught = taughtAt(curriculum, info.through);
  const mix = seedOf(`${seed}|${id}`);
  const item = items.get(info.ref);

  if (info.kind === 'page' || info.kind === 'listen') {
    let text: string;
    let audio: string | undefined;
    if (info.ref.startsWith('#')) {
      text = curriculum.lessons.find((l) => l.id === info.through)!.pages[Number(info.ref.slice(1))]!;
    } else if (info.ref.startsWith('=')) text = audio = info.ref.slice(1);
    else if (!item) throw new Error(`Unknown item ${info.ref}.`);
    else if (item.kind === 'letter') {
      audio = letterSyllable(item);
      text = `${item.korean} as in ${audio}\n${item.hint}`;
    } else {
      audio = item.korean;
      text = `${item.korean}\n${item.english}`;
    }
    return info.kind === 'listen' ? { type: 'listen', text, audio: audio! } : { type: 'page', text, ...(audio ? { audio } : {}) };
  }

  const base = { id, step: info.step, kind: info.kind, graded: info.graded };
  const show = (exercise: Omit<Exercise, 'id' | 'step' | 'kind' | 'graded'>): Screenful =>
    ({ type: 'exercise', exercise: { ...base, ...exercise } });

  // A question of a check.
  if (info.partId !== undefined) {
    const lesson = curriculum.lessons.find((l) => l.id === info.through)!;
    const part = checkFor(curriculum, lesson).parts.find((p) => p.id === info.partId);
    const q = part?.pool.find((x) => x.key === info.key);
    if (!part || !q) throw new Error(`Unknown question ${info.key}.`);
    const found = questionItem(curriculum, q);
    const set = part.set ?? q.set;
    return show({
      itemId: found?.id ?? '', answer: q.korean,
      accepted: part.mode === 'spell' ? soundAlikes(q.korean, q.accepted) : [...q.accepted],
      ...(part.mode === 'english' ? {} : { audio: q.korean }),
      ...(part.mode !== 'ear' && q.english ? { english: q.english } : {}),
      ...(part.mode === 'ear' && set ? { choices: earChoices(q.korean, set, taught, mix, taughtTexts(curriculum)) } : {}),
    });
  }

  // Ear training in a lesson.
  if (info.kind === 'ear') {
    const [set, syllable] = info.ref.split('~') as [SoundSet, string];
    return show({ itemId: '', audio: syllable, answer: syllable, accepted: [], choices: earChoices(syllable, set, taught, mix, taughtTexts(curriculum)) });
  }

  const fix = content.fixes?.find((f) => f.id === info.ref);
  if (fix) return show({ itemId: fix.id, english: fix.english, answer: fix.korean, accepted: [...fix.accepted] });
  if (!item) throw new Error(`Unknown item ${info.ref}.`);

  const word = item.kind === 'letter' ? letterSyllable(item) : item.korean;
  // Wrong answers come from what has been taught, never from an item that can't share the day.
  const others = itemsOf(items, lessonsThrough(curriculum, info.through)).filter((o) => o.id !== item.id && !clash(o, item));
  const meaning = item.kind === 'letter' ? {} : { english: item.english };
  const shared = { itemId: item.id, ...meaning };
  const accepted = item.kind === 'letter' ? [] : [...item.accepted];

  switch (info.kind) {
    case 'match': {
      const { answer, choices } = matchChoices(item, others, taught, mix, taughtTexts(curriculum));
      return show({ ...shared, audio: answer, answer, accepted: [], choices });
    }
    case 'blankChoice':
    case 'blankType': {
      let blank: Blank;
      if (item.kind === 'sentence') blank = sentenceBlank(item, others, taught, mix);
      else if (item.kind === 'word') blank = wordBlank(word, taught, mix, taughtTexts(curriculum));
      else {
        const s = decompose(word)!;
        const slot: Slot = item.unit.startsWith('-') ? 'final' : s.initial === item.unit ? 'initial' : 'vowel';
        blank = letterBlank(word, slot, taught, mix, taughtTexts(curriculum));
      }
      return show({
        ...shared, audio: word, masked: blank.masked, answer: blank.answer, accepted: blank.accepted,
        ...(info.kind === 'blankChoice' ? { choices: options(blank.answer, blank.wrong, mix + 1) } : {}),
      });
    }
    case 'buildLetters':
      return show({ ...shared, audio: word, answer: word, accepted: soundAlikes(word, accepted), tiles: letterTiles(word, taught, mix) });
    case 'buildWords': {
      const tokens = item.korean.replace(/\p{P}/gu, '').split(/\s+/);
      const spare = shuffle([...new Set(others.filter((o) => o.kind !== 'letter')
        .flatMap((o) => o.korean.replace(/\p{P}/gu, '').split(/\s+/)))]
        .filter((t) => !tokens.includes(t) && within(t, taught)), mix).slice(0, 2);
      return show({ ...shared, audio: word, answer: word, accepted, tiles: shuffle([...tokens, ...spare], mix + 1) });
    }
    case 'spell':
      return show({ ...shared, audio: word, answer: word, accepted: soundAlikes(word, accepted) });
    case 'english':
      return show({ ...shared, answer: word, accepted });
    default:
      throw new Error(`Unknown screen ${id}.`);
  }
}

// ---- answers ----

/** Spacing and punctuation are ignored. With no meaning shown, a spelling from sound may sound the same. */
export function judgeExercise(exercise: Exercise, value: string | null): boolean {
  const got = normalize(value ?? '');
  if (!got) return false;
  const answers = [exercise.answer, ...exercise.accepted];
  // A blanked letter may also be answered with its whole block.
  const blocks = exercise.masked === undefined ? [] : answers.filter(isLetter).map((a) => completed(exercise, a));
  const targets = [...answers, ...blocks].map(normalize);
  const bySound = !exercise.english && (exercise.kind === 'spell' || exercise.kind === 'buildLetters');
  return targets.some((t) => (bySound ? soundsSame(t, got) : t === got));
}

const isLetter = (text: string): boolean => INITIALS.includes(text) || VOWELS.includes(text) || FINALS.includes(text);

/** The whole word as completed: a blank's answer put back into it. */
export function completed(exercise: Exercise, value: string | null): string {
  if (!value || exercise.masked === undefined) return value ?? '';
  if (!isLetter(value)) {
    // A whole block typed for one blanked letter stands for itself, right or wrong.
    const block = isLetter(exercise.answer) && !!decompose(value);
    return block ? value : exercise.masked.replace(BLANK, value);
  }
  // A blanked letter: the letters around the blank make one syllable again.
  return exercise.masked.replace(/[ㄱ-ㅣ가-힣]?□[ㄱ-ㅣ]*/, (part) => {
    const [head, tail] = part.split(BLANK) as [string, string];
    const s = decompose(head);
    if (s) return compose(s.initial, s.vowel, value) ?? head + value;
    const [a, b, c] = [...head, value, ...tail];
    return compose(a!, b!, c) ?? part.replace(BLANK, value);
  });
}

/** Whether the exercise can't be done without hearing it. Otherwise the meaning is enough. */
export const needsAudio = (exercise: Exercise): boolean =>
  exercise.audio !== undefined && (!exercise.english || ['match', 'ear', 'spell'].includes(exercise.kind));

/**
 * Whether the first try of this exercise goes to gradeStep. A step 4 or 5 card that can still be passed today
 * takes a right answer only from its own step's exercise, so an easier one can't use up the day's first.
 */
export function shouldGrade(
  exercise: Exercise, card: Card | undefined, ok: boolean, now: Date, shown?: ReadonlySet<string>,
): boolean {
  if (exercise.graded === 'practice' || !exercise.itemId) return false;
  // A check teaches nothing: a word without a card gets none.
  if (!card) return exercise.graded === 'step';
  const step = card.step ?? 1;
  // Missed and then shown today: a right answer can't take it to step 5, however it is asked.
  if (ok && step >= 4 && shown?.has(normalize(completed(exercise, exercise.answer)))) return false;
  if (!ok || step < 4 || !laterDay(card, now)) return true;
  if (exercise.itemId.startsWith('kl-')) return exercise.kind === 'spell';
  return exercise.step === step && exercise.kind === (step === 4 ? 'spell' : 'english');
}
