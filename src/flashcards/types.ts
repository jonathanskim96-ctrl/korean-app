import type { Level, Politeness } from '../content/types';

export interface FlashWord {
  id: string;          // 'fc-<deckId>-001'; permanent, never renumbered or reused
  korean: string;
  english: string;     // unambiguous on its own
  note?: string;       // short English hint, shown with the answer
  polite?: string;     // present-tense 해요체; required for every verb and adjective
  level: Level;
  politeness: Politeness;
  source: string;      // 'AI-written'
  status: 'unchecked' | 'checked';
}
/** A course word. Korean, level, politeness, source, and status come from the unit item. */
export interface FlashRef { ref: string; english?: string; note?: string; polite?: string } // english defaults to the cue
export interface Deck {
  id: string;
  title: string;
  open?: true;         // offered whole from the start, without waiting for the lessons to teach its letters
  words: (FlashWord | FlashRef)[];
}
