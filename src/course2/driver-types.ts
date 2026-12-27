import type { KRow, Result, TaughtUnit } from './types';

/** What the new course's screens and its driver say to each other. */

export interface Exercise {
  id: string; itemId: string; step: 1 | 2 | 3 | 4 | 5;
  kind: 'match' | 'blankChoice' | 'blankType' | 'buildLetters' | 'buildWords' | 'spell' | 'english' | 'ear';
  audio?: string; english?: string; masked?: string; answer: string; accepted: string[];
  choices?: string[]; tiles?: string[]; graded: 'practice' | 'step' | 'check';
}
export type Screenful =
  | { type: 'page'; text: string; audio?: string }
  | { type: 'exercise'; exercise: Exercise }
  | { type: 'listen'; text: string; audio: string } // listen, say it, listen again, then Done. No score
  | { type: 'done'; outcome?: Result['outcome']; cents: number };
export interface Sitting {
  current(): Screenful; next(): Promise<void>;
  answer(value: string | null): Promise<{ ok: boolean; correct: string }>; // null = I don't know
  setAside(): Promise<void>; mayBeRight(): Promise<boolean>; taught(): ReadonlySet<TaughtUnit>;
}
export interface Driver { home(): Promise<HomeState>; begin(): Promise<Sitting>; review(short: boolean): Promise<Sitting> }
export interface HomeState {
  started: boolean; lessonId?: string; type?: KRow['type'];
  doneToday: boolean; // a lesson of this course was finished today
  outOfLessons: boolean;
  open: boolean; // there is a sitting under way to go back to
  retake: boolean; // this lesson's check has been failed before
}
