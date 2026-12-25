import type { Level } from './content/types';

export type Style = 'C' | 'P' | 'H' | 'N';      // casual, polite, honorific, neutral (single words only)
export type Stage = 'new' | 'understand' | 'recall' | 'used';
export interface Phrase {
  id: string;            // 'p001'..'p100' for built-ins, 'fix-...' for Fix list cards
  group: number;         // 1..10; 0 for fixes
  pattern: string;       // group name
  korean: string;        // listed answer with correct spacing and punctuation
  cue: string;           // English cue
  style: Style;
  level: Level;
  source: string;        // 'AI-written' for built-ins, 'Fix list' for fixes
  status: 'unchecked' | 'checked';
  accepted: string[];    // other full-sentence answers accepted as correct
  wrongStyle: string[];  // same meaning in the wrong politeness style, used to explain why it didn't match
  kind?: 'phrase' | 'word'; // set on unit items; absent means phrase
}

export type Clock = () => Date;
export type Mode = 'tiles' | 'keyboard';
