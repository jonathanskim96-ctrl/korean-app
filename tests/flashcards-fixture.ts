// Made-up decks for tests, over the two made-up units in unit-fixture.ts. Not real lesson content.
import type { Deck, FlashWord } from '../src/flashcards/types';

const word = (id: string, korean: string, english: string, extra: Partial<FlashWord> = {}): FlashWord => ({
  id, korean, english, level: 1, politeness: 'N', source: 'test fixture', status: 'unchecked', ...extra,
});

export const FIXTURE_DECKS: Deck[] = [
  {
    id: 'colors', title: 'Test colors',
    words: [
      word('fc-colors-001', '빨강', 'red (test)'),
      word('fc-colors-002', '파랑', 'blue (test)', { note: 'A made-up hint.' }),
      { ref: 'u01-i02', english: 'water (test)' },
    ],
  },
  { id: 'verbs', title: 'Test verbs', words: [word('fc-verbs-001', '먹다', 'to eat (test)', { polite: '먹어요' })] },
  { id: 'course', title: 'Test course words', words: [{ ref: 'u01-i03' }, { ref: 'nowhere' }] },
];
