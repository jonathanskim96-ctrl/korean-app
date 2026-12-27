// Made-up learners on the real Stage 1 lessons, through the real Driver and database. For course2-audit.test.ts.
// The importer loads 'fake-indexeddb/auto' first. The seconds per screen are assumptions, not measurements.
import { CURRICULUM } from '../src/course2/content';
import { createDriver, type CourseSitting } from '../src/course2/driver';
import type { Exercise, Screenful } from '../src/course2/driver-types';
import { allResults } from '../src/course2/position';
import { parseStep } from '../src/course2/session';
import type { Curriculum, KRow, Result, TaughtUnit } from '../src/course2/types';
import { startProgress } from '../src/course';
import { addDays, dayKey } from '../src/dates';
import { openAppDb, type AppDb } from '../src/db';
import { compose, decompose, unitsOf } from '../src/hangul/jamo';
import { SOUND_SETS } from '../src/hangul/sounds';

export const STAGE1: Curriculum = { ...CURRICULUM, lessons: CURRICULUM.lessons.filter((l) => l.stage === 1) };
export const START = new Date(2027, 0, 4, 9);

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- learners ----

export interface Learner {
  answer(exercise: Exercise, taught: ReadonlySet<TaughtUnit>, r: () => number): string | null;
  pace: number; // multiplies the seconds per screen
}

const wrongChoice = (ex: Exercise) => ex.choices?.find((c) => c !== ex.answer) ?? null;

export const accurate: Learner = { answer: (ex) => ex.answer, pace: 1 };

/** Right 85% of the time, and twice as slow, so long reviews get cut. */
export const verySlow: Learner = { answer: (ex, _taught, r) => (r() < 0.85 ? ex.answer : wrongChoice(ex)), pace: 2.5 };

/**
 * Hears similar sounds as each other: whenever there is only the sound to go on, another letter of the same set
 * is taken, never the right one. With the meaning shown, the right spelling is remembered `known` of the time.
 */
export const confuser = (known: number): Learner => ({
  pace: 1.2,
  answer: (ex, taught, r) => {
    // A second try of a build comes after the right spelling was shown, and it is copied.
    if (parseStep(ex.id).attempt > 0) return ex.answer;
    if (ex.english && r() < known) return ex.answer;
    const swap = (letter: string): string => {
      const others = Object.values(SOUND_SETS).find((set) => set.includes(letter))
        ?.filter((l) => l !== letter && taught.has(l as TaughtUnit)) ?? [];
      return others.length ? others[Math.floor(r() * others.length)]! : letter;
    };
    const heard = [...ex.answer].map((ch) => {
      const s = decompose(ch);
      return s ? compose(swap(s.initial), swap(s.vowel), s.final) ?? ch : swap(ch);
    }).join('');
    return ex.choices && !ex.choices.includes(heard) ? wrongChoice(ex) ?? ex.answer : heard;
  },
});

const syllables = [...new Set([
  ...STAGE1.lessons.flatMap((l) => l.syllables),
  ...STAGE1.items.flatMap((i) => [...(i.kind === 'letter' ? i.syllables.join('') : i.korean)]),
])].filter((s) => decompose(s));

/**
 * Picks and types at random, knowing only how long the answer is and which letters have been taught. It is
 * given every word to build, which is generous, so a check can't be held back by the building alone.
 */
export const guesser: Learner = {
  pace: 1,
  answer: (ex, taught, r) => {
    const pick = <T>(from: readonly T[]) => from[Math.floor(r() * from.length)]!;
    if (ex.choices) return pick(ex.choices);
    if (ex.kind === 'buildLetters' || ex.kind === 'buildWords') return ex.answer;
    const known = syllables.filter((s) => unitsOf(s).every((u) => taught.has(u)));
    return [...ex.answer].map((ch) => (decompose(ch) ? pick(known) : pick([...taught].filter((u) => u.length === 1)))).join('');
  },
};

// ---- a device ----

let n = 0;

export interface Device {
  db: AppDb;
  name: string;
  clock: { at: Date };
  voice: { korean: boolean };
  driver(curriculum?: Curriculum): ReturnType<typeof createDriver>;
}

/** One device: its database, clock, device storage, and whether it has a Korean voice. */
export async function device(opened?: { db: AppDb; name: string }, started = true): Promise<Device> {
  const name = opened?.name ?? `course2-audit-${++n}`;
  const db = opened?.db ?? await openAppDb(name);
  if (started) await db.putSetting('course', { started: dayKey(START) });
  const clock = { at: START };
  const voice = { korean: true };
  const kept = new Map<string, string>();
  const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
  const source = () => (voice.korean ? 'device' as const : null);
  const audio = {
    source, play: async () => (voice.korean ? 'device' as const : 'unavailable' as const),
    flag: async () => {}, stop: () => {},
  };
  return {
    db, name, clock, voice,
    driver: (curriculum = STAGE1) => createDriver({ db, curriculum, audio, now: () => clock.at, storage, name }),
  };
}

/** Nine in the morning, `day` days after the start. */
export const morning = (day: number): Date => addDays(START, day);

// ---- sittings ----

const SECONDS = { page: 30, letter: 25, word: 12, listen: 12, choice: 10, type: 12, build: 16, spell: 16, ear: 8, wrong: 5 };

function seconds(screen: Exclude<Screenful, { type: 'done' }>): number {
  if (screen.type === 'listen') return SECONDS.listen;
  if (screen.type === 'page') return screen.audio === undefined ? SECONDS.page : SECONDS.letter;
  const kind = screen.exercise.kind;
  if (kind === 'ear' || kind === 'spell') return SECONDS[kind];
  if (kind === 'buildLetters' || kind === 'buildWords') return SECONDS.build;
  return screen.exercise.choices ? SECONDS.choice : SECONDS.type;
}

export interface Sat { screens: number; answers: number; minutes: number; cents: number; outcome?: Result['outcome']; ids: string[] }

/** Go through a sitting to its end. The clock moves on by each screen's seconds. */
export async function sit(d: Device, sitting: CourseSitting, learner: Learner, r: () => number): Promise<Sat> {
  const sat: Sat = { screens: 0, answers: 0, minutes: 0, cents: 0, ids: [] };
  for (let i = 0; i < 900; i++) {
    const screen = sitting.current();
    if (screen.type === 'done') {
      sat.cents = screen.cents;
      if (screen.outcome) sat.outcome = screen.outcome;
      return sat;
    }
    sat.screens++;
    if (screen.type === 'exercise' && sitting.canSetAside()) {
      await sitting.setAside();
      continue;
    }
    let spent = seconds(screen) * learner.pace;
    if (screen.type === 'exercise') {
      sat.answers++;
      sat.ids.push(screen.exercise.id);
      if (!(await sitting.answer(learner.answer(screen.exercise, sitting.taught(), r))).ok) spent += SECONDS.wrong * learner.pace;
    }
    d.clock.at = new Date(d.clock.at.getTime() + spent * 1000);
    sat.minutes += spent / 60;
    await sitting.next();
  }
  throw new Error('The sitting never ended.');
}

export const resultsOf = async (db: AppDb): Promise<Result[]> => allResults(await db.getProgress());

export interface Day extends Sat { day: number; lessonId: string; type: KRow['type']; newMaterial: boolean }
export interface Course { finished: number | null; days: Day[]; reached: string }

/** A lesson a day until Stage 1 is done, or `limit` days have passed. */
export async function study(d: Device, learner: Learner, seed: number, limit: number): Promise<Course> {
  const r = random(seed);
  const days: Day[] = [];
  let reached = '';
  for (let day = 0; day < limit; day++) {
    d.clock.at = morning(day);
    const home = await d.driver().home();
    if (home.outOfLessons) return { finished: day, days, reached };
    reached = home.lessonId!;
    const sitting = await d.driver().begin();
    const sat = await sit(d, sitting, learner, r);
    days.push({
      ...sat, day, lessonId: sitting.lessonId, type: home.type!,
      newMaterial: sat.ids.some((id) => parseStep(id).phase === 'new'),
    });
  }
  return { finished: null, days, reached };
}

/** Every lesson before `lessonId`, passed on an earlier day. */
export async function passedBefore(db: AppDb, lessonId: string): Promise<void> {
  const at = STAGE1.lessons.findIndex((l) => l.id === lessonId);
  const results: Result[] = STAGE1.lessons.slice(0, at).map((l) => ({
    id: `seed:${l.id}`, lessonId: l.id, day: '2027-01-01', outcome: 'passed', right: [], missed: [], sets: [],
  }));
  const k: KRow = { lessonId: 's1-01', type: 'lesson', queue: [], done: ['ended|'], answers: [], setAside: [], results };
  await db.putProgress({ ...startProgress(3001, 1, START), uid: 'u3001-l1', step: 'take', k });
}
