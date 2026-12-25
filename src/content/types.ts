export type Politeness = 'C' | 'P' | 'H' | 'N';   // N = neutral, single words only
export type Level = 1 | 2 | 3 | 4 | 5 | 6;
export type LessonNo = 1 | 2 | 3 | 4 | 5;
export type TeachingLesson = 1 | 2 | 3 | 4;
export type UnitNo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface Meta { level: Level; politeness: Politeness; source: string; status: 'unchecked' | 'checked' }
export interface Line extends Meta { korean: string; english: string }

interface ItemBase extends Meta {
  id: string;              // 'u01-i01'; permanent, never renumbered or reused
  lesson: TeachingLesson;
  theme: string;
  korean: string;
  cue: string;             // English cue
  accepted: string[];      // may be empty
  wrongStyle?: string[];
  notSameDayAs?: string[]; // item ids: opposites, near-twins, 있다/없다
}
export interface PhraseItem extends ItemBase { kind: 'phrase'; politeness: 'C' | 'P' | 'H' }
export interface WordItem extends ItemBase {
  kind: 'word';
  example: Line & { accepted: string[] };
  exampleForm?: string;   // the word as it appears in the example, if it changes (나 -> 내가)
}
export type UnitItem = PhraseItem | WordItem;

export interface Explanation { title: string; text: string; examples: Line[] } // short, plain English
export interface Question { prompt: string; options: string[]; answer: number } // index into options
export interface Reading {
  lesson: LessonNo;
  title: string;
  lines: (Line & { speaker?: string })[];
  questions: [Question, Question];
}
export interface SoundRule extends Meta {
  title: string;
  text: string;
  examples: { written: string; sounds: string; english: string }[]; // sounds in Hangul, never romanized
}
export interface Unit {
  id: string;                  // 'u01'
  number: UnitNo;
  theme: string;
  mainPattern: string;
  pattern: Explanation;
  basic: Explanation | null;   // null for units 5-9 (section 6 says None)
  items: UnitItem[];           // at most 5 per lesson x 4 lessons = 20; none in lesson 5
  readings: [Reading, Reading, Reading, Reading, Reading];
  soundRule: SoundRule | null; // set on units 1, 3, 5, 7, 9
}
