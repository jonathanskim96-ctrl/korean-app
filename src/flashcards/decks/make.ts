import type { FlashRef, FlashWord } from '../types';

type Extra = Partial<Pick<FlashWord, 'note' | 'polite' | 'level' | 'politeness'>>;

/** New words for one deck. The number is typed by hand: never renumber or reuse one. */
export const wordsFor = (deckId: string) =>
  (number: number, korean: string, english: string, extra: Extra = {}): FlashWord => ({
    id: `fc-${deckId}-${String(number).padStart(3, '0')}`,
    korean, english, level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked', ...extra,
  });

/** A course word, by its item id. The Korean stays in the unit file. */
export const ref = (id: string, extra: Omit<FlashRef, 'ref'> = {}): FlashRef => ({ ref: id, ...extra });
