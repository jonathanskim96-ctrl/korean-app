import type { Level, Politeness } from '../content/types';
import type { TaughtUnit } from '../hangul/jamo';
import type { SoundSet } from '../hangul/sounds';

/** The shapes of the new course. */

export type { SoundSet, TaughtUnit };
export interface Meta { level: Level; politeness: Politeness; source: string; status: 'unchecked' | 'checked' }
interface Base extends Meta {
  id: string; korean: string; english: string; accepted: string[];
  notSameDayAs?: string[]; line?: boolean; recognizeOnly?: boolean;
}
export type Item =
  | (Base & { kind: 'letter'; unit: TaughtUnit; hint: string; syllables: string[] })  // id kl-01; korean = the letter; english ''
  | (Base & { kind: 'word'; forms?: string[] })                                       // id kw-<stage>-001
  | (Base & { kind: 'sentence'; pattern: string; words: string[] });                  // id ks-<stage>-001
export interface LessonDef {
  id: string /* 's1-01' */; stage: 1 | 2 | 3 | 4; title: string;
  type: 'letters' | 'ear' | 'words' | 'sentences' | 'mixed' | 'check';
  units: TaughtUnit[]; items: string[]; syllables: string[]; pages: string[];
  earSets: SoundSet[]; checkId?: string;
}
export interface Question {
  key: string; korean: string; english?: string; accepted: string[];
  unpracticed?: boolean; set?: SoundSet;
}
export interface CheckDef {
  id: string;
  parts: { id: string; mode: 'spell' | 'ear' | 'english'; count: number; need: number; pool: Question[]; set?: SoundSet }[];
  words?: { ids: string[]; everPassed: number; learnedNow: number }; // shares 0..1
  total?: number; // when set, the right answers of all parts together pass, and each part's need is ignored
}
export interface StagePart {
  items: Item[]; lessons: LessonDef[]; checks: CheckDef[];
  forms?: Record<string, string[]>; // item id -> more forms, for a word from an earlier part
}
export interface Curriculum extends StagePart {} // parts concatenated in order

/** One progress row of the new course, saved as LessonProgress.k. */
export interface KRow {
  lessonId: string; type: 'lesson' | 'practice' | 'check'; queue: string[]; done: string[];
  answers: { key: string; ok: boolean; typed: string; set?: SoundSet }[]; // first tries only
  results: Result[]; disputeUsed?: true; setAside: string[];
}
export interface Result {
  id: string; lessonId: string; day: string;
  outcome: 'passed' | 'failed' | 'sounds' | 'waiting'; right: string[]; missed: string[]; sets: SoundSet[];
}

/** The value of the settings row 'course'. */
export interface CourseSetting { started: string } // 'YYYY-MM-DD'
