// The checks of the new course: which questions to ask, what counts as right, and what the result is.
// Everything is pure. Nothing here reads a clock, plays audio, or saves.
//
// How to use it, for one sitting of a check:
//   1. The check: lessonCheck(lesson, pool) for a lesson's own check, or the CheckDef in the curriculum.
//   2. pick(check, ctx) gives the questions for each part.
//   3. For each answer, grade(part, question, typed) says whether it is right. Keep { key, typed } of first
//      tries, in the order answered. typed is '' for "I don't know".
//   4. Audio won't play: swap(). "Mine may be right": dispute().
//   5. At the end, judge(curriculum, check, input) gives the Result to save.
//
// Question keys must be permanent, unique within a check, and not start with 'build:', 'silent:', 'hidden:',
// or 'disputed:'. A pool holds at least `count` questions (twice that, so there is something to swap in),
// and at least half of `count` unpracticed ones if it has any.
//
// Two promises, kept by judge() whatever it is handed:
//   - Only right answers pass. A pass mark is never lowered, only as many answers are counted as there
//     were places, and disputes, missing audio, and hidden items never count as right. An empty place is
//     wrong, unless a question that couldn't play, or a hidden one, is why it is empty.
//   - Similar sounds and real audio failures can't block for good. After three different days the learner
//     moves on with 'sounds', which is never 'passed'. The exception is having no audio at all.
// Hidden items can make a check wait for as long as they stay hidden. That never counts toward anything.
import type { Card } from '../schedule';
import type { CheckDef, Curriculum, Item, LessonDef, Question, Result, SoundSet } from './types';
import { decompose } from '../hangul/jamo.ts';
import { SOUND_SETS, mixupOf, pronKey, soundsSame } from '../hangul/sounds.ts';
import { shuffle } from '../random.ts';
import { BUILD, DISPUTED, HIDDEN, SILENT, SOUND_DAYS, passedSets, resultsFor, sortSets } from './position.ts';

export type CheckPart = CheckDef['parts'][number];
/** A CheckDef, plus the new words a Stage 1 lesson has to have built. */
export type Check = CheckDef & { builds?: string[] };

/** In these, mix-ups are corrected but don't fail the lesson check. */
const FORGIVING_LESSONS: ReadonlySet<string> = new Set(['s1-06', 's1-07', 's1-08', 's1-09']);

/**
 * A lesson's own check: 9 of 10 in Stage 1, with each new word built once, and 4 of 5 after that. The pool
 * should hold at least twice the count, so missing audio and disputes have something to swap in.
 *
 * Building a new word must never depend on audio: the screen always shows the word's meaning. A missing
 * build fails the check, so one that needed audio could block a lesson for good.
 */
export function lessonCheck(
  lesson: LessonDef, pool: Question[], options: { mode?: 'spell' | 'english'; newWords?: string[] } = {},
): Check {
  const first = lesson.stage === 1;
  return {
    id: `${lesson.id}:check`,
    parts: [{ id: 'check', mode: options.mode ?? 'spell', count: first ? 10 : 5, need: first ? 9 : 4, pool }],
    ...(first && options.newWords?.length ? { builds: [...options.newWords] } : {}),
  };
}

// ---- grading ----

/** Spacing and punctuation are ignored. */
const clean = (text: string): string => text.normalize('NFC').replace(/[\s\p{P}]/gu, '');

/**
 * The sound sets that explain every difference between two spellings, or null if anything else differs.
 * Unlike mixupOf, more than one set is allowed (거 typed as 코), so no one is stuck for confusing two.
 */
export function mixSets(expected: string, typed: string): SoundSet[] | null {
  const want = [...clean(expected)];
  const got = [...clean(typed)];
  if (want.length !== got.length) return null;
  const slots = (ch: string): string[] => {
    const s = decompose(ch);
    return s ? [s.initial, s.vowel, s.final ?? ''] : [ch];
  };
  const found: SoundSet[] = [];
  for (let i = 0; i < want.length; i++) {
    const a = slots(want[i]!);
    const b = slots(got[i]!);
    if (a.length !== b.length) return null;
    for (let j = 0; j < a.length; j++) {
      if (a[j] === b[j]) continue;
      const set = mixupOf(a[j]!, b[j]!);
      if (!set) return null;
      found.push(set);
    }
  }
  return found.length ? sortSets(found) : null;
}

/** `sets` is filled only for a wrong answer that is nothing but similar-sound mix-ups. */
export interface Grade { ok: boolean; sets: SoundSet[] }

/**
 * Made-up syllables (questions with no English) accept any spelling that sounds the same. Real words need
 * exact spelling. Ear answers are choices: a wrong one is a mix-up of the part's set.
 */
export function grade(part: Pick<CheckPart, 'mode' | 'set'>, q: Question, typed: string): Grade {
  const got = clean(typed);
  if (!got) return { ok: false, sets: [] };
  const targets = [q.korean, ...q.accepted];
  const bySound = part.mode === 'spell' && !q.english;
  if (targets.some((t) => (bySound ? soundsSame(t, got) : clean(t) === got))) return { ok: true, sets: [] };
  if (part.mode === 'ear') {
    const set = part.set ?? q.set;
    return { ok: false, sets: set ? [set] : [] };
  }
  for (const t of targets) {
    const sets = bySound ? mixSets(pronKey(t), pronKey(got)) : mixSets(t, got);
    if (sets) return { ok: false, sets };
  }
  return { ok: false, sets: [] };
}

// ---- choosing questions ----

export interface PickContext {
  lessonId: string;
  results: readonly Result[]; // all of them; only this lesson's are used
  /** Question keys, item ids, or Korean texts to leave out. */
  hidden?: ReadonlySet<string>;
  /** Whether the question's text can be heard now. Not asked for English parts, which need no audio. */
  playable?: (q: Question) => boolean;
}

export interface Paper {
  parts: { id: string; questions: Question[]; short: number }[]; // short: places nothing could fill
  /** Keys that couldn't play. Give them to judge(), with any that fail during the sitting. */
  unplayable: string[];
}

const isHidden = (q: Question, hidden?: ReadonlySet<string>): boolean =>
  !!hidden && (hidden.has(q.key) || hidden.has(q.korean));

const usable = (part: CheckPart, q: Question, ctx: PickContext): boolean =>
  !isHidden(q, ctx.hidden) && (part.mode === 'english' || !ctx.playable || ctx.playable(q));

/** How many places a part has left, how many of them are for unpracticed questions, and what is banked. */
interface Places { open: number; fresh: number; banked: Set<string>; met: boolean }

/** `need` is what this part alone must reach: its own mark, or every place when the check has a total. */
function partPlaces(part: CheckPart, here: readonly Result[], need: number): Places {
  const inPool = new Map(part.pool.map((q) => [q.key, q]));
  const quota = part.pool.some((q) => q.unpracticed) ? Math.ceil(part.count / 2) : 0;
  // Ear tests are passed in one sitting, so lucky guesses don't add up.
  if (part.mode === 'ear') {
    const met = here.some((r) => new Set(r.right.filter((k) => inPool.has(k))).size >= need);
    return { open: met ? 0 : part.count, fresh: met ? 0 : quota, banked: new Set(), met };
  }
  // Otherwise answers already right still count toward the pass mark.
  // Accepted: over many retakes a blind guesser can pass the earliest lesson checks. In the
  // test runs, guessing only taught syllables passed lesson 1 (four syllables) every time, in a median
  // of 28 tries (90th percentile 44), and lesson 2 about a quarter of the time. None passed a later check.
  const banked = new Set(here.flatMap((r) => r.right).filter((k) => inPool.has(k)));
  const met = banked.size >= need;
  const open = met ? 0 : part.count - banked.size;
  const bankedFresh = [...banked].filter((k) => inPool.get(k)!.unpracticed).length;
  return { open, fresh: Math.min(open, Math.max(0, quota - bankedFresh)), banked, met };
}

/** The places of each part. With a total, nothing is left to ask once the banked answers reach it. */
function places(check: Check, here: readonly Result[]): Places[] {
  const all = check.parts.map((part) =>
    partPlaces(part, here, check.total === undefined ? part.need : part.mode === 'ear' ? Infinity : part.count));
  if (check.total === undefined) return all;
  const banked = check.parts.reduce((sum, part, i) => sum + Math.min(part.count, all[i]!.banked.size), 0);
  return banked >= check.total ? all.map((p) => ({ ...p, open: 0, fresh: 0, met: true })) : all;
}

const hash = (text: string): number =>
  [...text].reduce((h, ch) => Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0, 2166136261);

/** The last day each key was asked. */
function askedOn(here: readonly Result[]): Map<string, string> {
  const days = new Map<string, string>();
  for (const r of here) {
    for (const key of [...r.right, ...r.missed]) if ((days.get(key) ?? '') < r.day) days.set(key, r.day);
  }
  return days;
}

/** A part's pool, best first. The same results give the same order on any device. */
function ranked(checkId: string, part: CheckPart, here: readonly Result[]): Question[] {
  const sorted = [...part.pool].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const mixed = shuffle(sorted, hash(`${checkId}|${part.id}`));
  const days = askedOn(here);
  const right = new Set(here.flatMap((r) => r.right));
  const rank = (q: Question): [number, string] => {
    const day = days.get(q.key) ?? '';
    // Ear: new questions, then the ones asked longest ago.
    if (part.mode === 'ear') return [day ? 1 : 0, day];
    // Otherwise: misses, then new ones, then anything already answered.
    return [right.has(q.key) ? 2 : day ? 0 : 1, day];
  };
  return mixed.sort((a, b) => {
    const [x, i] = rank(a);
    const [y, j] = rank(b);
    return x - y || (i < j ? -1 : i > j ? 1 : 0);
  });
}

/**
 * The questions to ask now. A first try asks `count` of each part, a retake mainly the misses, and an ear
 * retake `count` new ones. A part already passed asks nothing. Half a part with unpracticed questions comes
 * from those. Show them in any order.
 */
export function pick(check: Check, ctx: PickContext): Paper {
  const here = resultsFor(ctx.results, ctx.lessonId);
  const left = places(check, here);
  const unplayable: string[] = [];
  const parts = check.parts.map((part, i) => {
      const { open, fresh, banked } = left[i]!;
      const hasFresh = part.pool.some((q) => q.unpracticed);
      const wanted = ranked(check.id, part, here).filter((q) => !banked.has(q.key) && !isHidden(q, ctx.hidden));
      const can = wanted.filter((q) => usable(part, q, ctx));
      unplayable.push(...wanted.filter((q) => !usable(part, q, ctx)).map((q) => q.key));
      const questions = hasFresh
        ? [...can.filter((q) => q.unpracticed).slice(0, fresh), ...can.filter((q) => !q.unpracticed).slice(0, open - fresh)]
        : can.slice(0, open);
      return { id: part.id, questions, short: open - questions.length };
  });
  return { parts, unplayable };
}

/** Another question in place of one, or null. `used` is every key asked in this sitting, `replacing` too. */
export function swap(
  check: Check, partId: string, ctx: PickContext, used: Iterable<string>, replacing: Question,
): Question | null {
  const part = check.parts.find((p) => p.id === partId);
  if (!part) return null;
  const here = resultsFor(ctx.results, ctx.lessonId);
  const { banked } = places(check, here)[check.parts.indexOf(part)]!;
  const taken = new Set(used).add(replacing.key);
  return ranked(check.id, part, here).find((q) =>
    !taken.has(q.key) && !banked.has(q.key) && !!q.unpracticed === !!replacing.unpracticed && usable(part, q, ctx)) ?? null;
}

/**
 * "Mine may be right": only when typing from English, and once per sitting of a check. The first question
 * then counts neither way. Null means it isn't offered, also when there is nothing to swap in.
 */
export function dispute(
  check: Check, partId: string, ctx: PickContext, used: Iterable<string>, replacing: Question, alreadyUsed: boolean,
): Question | null {
  if (alreadyUsed || check.parts.find((p) => p.id === partId)?.mode !== 'english') return null;
  return swap(check, partId, ctx, used, replacing);
}

// ---- judging ----

/** A wrong answer about a word, from the review records. */
export interface WordMiss {
  id: string; // the word's item id
  typed: string; // the whole word as typed, built, or filled in
  at: number;
}

export interface WordState {
  items: readonly Item[];
  cards: ReadonlyMap<string, Card>;
  /** Wrong answers from step 2 up. The latest of each word says whether similar sounds are holding it. */
  misses: readonly WordMiss[];
  /** Words whose audio can't be heard now. */
  silent?: ReadonlySet<string>;
}

export interface Attempt {
  id: string; // unique to this sitting, on every device
  lessonId: string;
  day: string; // 'YYYY-MM-DD'
  results: readonly Result[]; // the earlier ones, from all devices
  answers: readonly { key: string; typed: string }[]; // first tries, in the order answered
  disputed?: readonly string[];
  /** Keys whose audio really couldn't play: Paper.unplayable, and any that failed during the sitting. */
  unplayable?: readonly string[];
  built?: readonly string[]; // ids of new words built without help
  hidden?: ReadonlySet<string>;
  anyAudio: boolean; // false only with no clip and no Korean voice at all
  words?: WordState; // needed when the check has a words requirement
}

/** met: passed. sound: only mix-ups stand in the way. silent: only missing audio does. hidden: hidden items do. */
interface Verdict { state: 'met' | 'sound' | 'silent' | 'hidden' | 'failed'; sets: SoundSet[]; silent?: string[]; hidden?: string[] }

/** What one part, or all of them together, has to show for a sitting. */
interface Count {
  have: number; // right, banked, or forgiven
  mixed: SoundSet[][]; // the other answers that are only mix-ups
  silent: number; // empty places that only a question that couldn't play could have filled
  hidden: number; // empty places that only a hidden question could have filled
}
interface Tally extends Count { right: string[]; missed: string[] }

function verdictFor({ have, mixed, silent, hidden }: Count, need: number, parts: { silent: string[]; hidden: string[] }): Verdict {
  if (have >= need) return { state: 'met', sets: [] };
  if (have + mixed.length >= need) return { state: 'sound', sets: sortSets(mixed.flat()) };
  // Other empty places count as not right, and one part can never give more than its own places.
  const reach = have + mixed.length + silent;
  if (silent > 0 && reach >= need) return { state: 'silent', sets: [], silent: parts.silent };
  if (hidden > 0 && reach + hidden >= need) return { state: 'hidden', sets: [], hidden: parts.hidden };
  return { state: 'failed', sets: [] };
}

function judgePart(
  part: CheckPart, { open, fresh, banked }: Places, attempt: Attempt, forgiven: ReadonlySet<SoundSet>, disputed?: string,
): Tally {
  const inPool = new Map(part.pool.map((q) => [q.key, q]));
  const hasFresh = part.pool.some((q) => q.unpracticed);
  // Only as many answers are counted as there are places.
  const room = { fresh: hasFresh ? fresh : 0, other: hasFresh ? open - fresh : open };
  const seen = new Set<string>();
  const right: string[] = [];
  const missed: string[] = [];
  const mixed: SoundSet[][] = [];
  let forgivenCount = 0;
  for (const { key, typed } of attempt.answers) {
    const q = inPool.get(key);
    if (!q || seen.has(key) || banked.has(key) || key === disputed || isHidden(q, attempt.hidden)) continue;
    seen.add(key);
    const kind = hasFresh && q.unpracticed ? 'fresh' : 'other';
    if (!room[kind]) continue;
    room[kind]--;
    const { ok, sets } = grade(part, q, typed);
    if (ok) right.push(key);
    else {
      missed.push(key);
      if (sets.length && sets.every((s) => forgiven.has(s))) forgivenCount++;
      else if (sets.length) mixed.push(sets);
    }
  }
  const have = Math.min(part.count, (part.mode === 'ear' ? 0 : banked.size) + right.length + forgivenCount);

  // Why places are empty. A question that could have been asked and wasn't answered is no excuse.
  const unplayable = new Set(part.mode === 'english' ? [] : attempt.unplayable);
  let silent = 0;
  let hidden = 0;
  for (const kind of ['fresh', 'other'] as const) {
    const rest = part.pool.filter((q) =>
      !seen.has(q.key) && !banked.has(q.key) && q.key !== disputed && (hasFresh && q.unpracticed ? 'fresh' : 'other') === kind);
    const shown = rest.filter((q) => !isHidden(q, attempt.hidden));
    const lost = shown.filter((q) => unplayable.has(q.key)).length;
    const empty = Math.max(0, room[kind] - (shown.length - lost)); // no playable question left for these
    silent += Math.min(empty, lost);
    hidden += Math.min(empty - Math.min(empty, lost), rest.length - shown.length);
  }
  return { have, mixed, silent, hidden, right, missed };
}

/**
 * The words requirement: enough of the words passed step 4 once, and enough are learned now (step 5).
 * A word whose last miss was a mix-up of a set already passed over stops counting. One held by a set not
 * passed over yet, or by missing audio, goes through the three days instead.
 */
function judgeWords(need: NonNullable<CheckDef['words']>, attempt: Attempt): Verdict {
  const state = attempt.words;
  if (!state) throw new Error('This check has a words requirement, so it needs the word state.');
  const passed = new Set(passedSets(attempt.results));
  const byId = new Map(state.items.map((item) => [item.id, item]));
  const last = new Map<string, WordMiss>();
  for (const miss of state.misses) {
    const old = last.get(miss.id);
    if (!old || miss.at > old.at || (miss.at === old.at && miss.typed > old.typed)) last.set(miss.id, miss);
  }

  const words = need.ids.flatMap((id) => {
    const item = byId.get(id);
    if (item?.recognizeOnly || attempt.hidden?.has(id) || (item && attempt.hidden?.has(item.korean))) return [];
    const card = state.cards.get(id);
    const miss = last.get(id);
    // Whatever step the card is on now: a miss at step 2 has already moved it down to 1.
    const sets = item && card && miss ? mixSets(item.korean, miss.typed) : null;
    const ever = !!card?.everLearned;
    const now = card?.step === 5;
    if (!now && sets?.every((s) => passed.has(s))) return [];
    return [{ ever, now, sets, silent: !!state.silent?.has(id) }];
  });

  const enough = (also: (w: (typeof words)[number]) => boolean) =>
    words.filter((w) => w.ever || also(w)).length >= need.everPassed * words.length - 1e-9 &&
    words.filter((w) => w.now || also(w)).length >= need.learnedNow * words.length - 1e-9;

  if (enough(() => false)) return { state: 'met', sets: [] };
  if (enough((w) => !!w.sets)) {
    return { state: 'sound', sets: sortSets(words.flatMap((w) => (!(w.ever && w.now) && w.sets ? w.sets : []))) };
  }
  if (enough((w) => !!w.sets || w.silent)) return { state: 'silent', sets: [], silent: ['words'] };
  return { state: 'failed', sets: [] };
}

/** Different days, counting today, on which earlier results of this lesson say `held`. */
const days = (here: readonly Result[], today: string, held: (r: Result) => boolean): number =>
  new Set([...here.filter(held).map((r) => r.day), today]).size;

/**
 * The result of one sitting of a check. In it:
 *   - right: questions right, and 'build:<id>' for words built.
 *   - missed: questions missed, 'silent:<part>' or 'silent:words' for what audio alone held back,
 *     'hidden:<part>' for too few questions because of hidden items, and 'disputed:<key>'.
 *   - sets: the sound sets that alone held something back today. With 'sounds', the ones passed over.
 *   - outcome: 'passed'; 'failed' (a try); 'waiting' (audio or hidden items, not a try; with hidden
 *     parts, the screen says to unhide some items); or 'sounds' (move on, not passed:
 *     three days of only mix-ups, or three days without audio, which is "Not tested").
 */
export function judge(curriculum: Curriculum, check: Check, attempt: Attempt): Result {
  const lesson = curriculum.lessons.find((l) => l.id === attempt.lessonId);
  if (!lesson) throw new Error(`Unknown lesson ${attempt.lessonId}.`);
  const builds = (check.builds ?? []).filter((id) => !attempt.hidden?.has(id));
  if (!check.parts.length && !check.words && !check.builds?.length) throw new Error(`Check ${check.id} has nothing to judge.`);
  const here = resultsFor(attempt.results, attempt.lessonId);

  // Lesson checks only. Stage checks test every set again.
  const forgiven = new Set<SoundSet>();
  if (lesson.type !== 'check') {
    if (FORGIVING_LESSONS.has(lesson.id)) for (const set of Object.keys(SOUND_SETS) as SoundSet[]) forgiven.add(set);
    for (const set of passedSets(attempt.results, { curriculum, lessonId: lesson.id })) forgiven.add(set);
  }

  // Only the first dispute counts, and only of a question typed from English.
  const disputed = attempt.disputed?.find((key) =>
    check.parts.some((p) => p.mode === 'english' && p.pool.some((q) => q.key === key)));

  const left = places(check, here);
  const tallies = check.parts.map((part, i) => judgePart(part, left[i]!, attempt, forgiven, disputed));
  let verdicts: Verdict[];
  if (check.total === undefined) {
    verdicts = check.parts.map((part, i) =>
      (left[i]!.met ? { state: 'met', sets: [] } : verdictFor(tallies[i]!, part.need, { silent: [part.id], hidden: [part.id] })));
  } else {
    const all: Count = {
      have: tallies.reduce((sum, t) => sum + t.have, 0),
      mixed: tallies.flatMap((t) => t.mixed),
      silent: tallies.reduce((sum, t) => sum + t.silent, 0),
      hidden: tallies.reduce((sum, t) => sum + t.hidden, 0),
    };
    const lacking = (why: 'silent' | 'hidden') => check.parts.filter((_, i) => tallies[i]![why] > 0).map((p) => p.id);
    verdicts = [left.every((p) => p.met) && check.parts.length ? { state: 'met', sets: [] } : verdictFor(all, check.total, { silent: lacking('silent'), hidden: lacking('hidden') })];
  }
  if (check.words) verdicts.push(judgeWords(check.words, attempt));
  const built = new Set([...here.flatMap((r) => r.right), ...(attempt.built ?? []).map((id) => BUILD + id)]);
  if (builds.some((id) => !built.has(BUILD + id))) verdicts.push({ state: 'failed', sets: [] });

  const waitingOn = (v: Verdict) =>
    v.state === 'silent' &&
    !(attempt.anyAudio && days(here, attempt.day, (r) => v.silent!.some((p) => r.missed.includes(SILENT + p))) >= SOUND_DAYS);
  const stillTrying = (v: Verdict) =>
    v.state === 'sound' && v.sets.some((set) => days(here, attempt.day, (r) => r.sets.includes(set)) < SOUND_DAYS);

  const outcome: Result['outcome'] =
    verdicts.some((v) => v.state === 'failed' || stillTrying(v)) ? 'failed'
    : verdicts.some((v) => v.state === 'hidden' || waitingOn(v)) ? 'waiting'
    : verdicts.every((v) => v.state === 'met') ? 'passed'
    : 'sounds';

  return {
    id: attempt.id,
    lessonId: attempt.lessonId,
    day: attempt.day,
    outcome,
    right: [...tallies.flatMap((t) => t.right), ...(attempt.built ?? []).map((id) => BUILD + id)].sort(),
    missed: [
      ...tallies.flatMap((t) => t.missed),
      // A day with no audio at all isn't one of the three.
      ...verdicts.flatMap((v) => (attempt.anyAudio ? v.silent ?? [] : []).map((p) => SILENT + p)),
      ...verdicts.flatMap((v) => (v.hidden ?? []).map((p) => HIDDEN + p)),
      ...(disputed === undefined ? [] : [DISPUTED + disputed]),
    ].sort(),
    sets: sortSets(verdicts.flatMap((v) => v.sets)),
  };
}

/** The parts of a result that audio held back. With 'sounds', these were "Not tested". */
export const silentParts = (result: Result): string[] =>
  result.missed.filter((k) => k.startsWith(SILENT)).map((k) => k.slice(SILENT.length));

/** The parts of a 'waiting' result that need items unhidden. */
export const hiddenParts = (result: Result): string[] =>
  result.missed.filter((k) => k.startsWith(HIDDEN)).map((k) => k.slice(HIDDEN.length));
