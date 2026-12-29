import type { Deck } from '../types';
import { adjectives } from './adjectives';
import { body, clothes, food, things } from './daily';
import { counters, native, sino } from './numbers';
import { family, people } from './people';
import { around, places, weather } from './places';
import { questions } from './questions';
import { days, months, time, weekdays } from './time';
import { verbs } from './verbs';

/** The flashcard decks, in the order they are listed. */
export const DECKS: Deck[] = [
  sino, native, counters, weekdays, days, months, time,
  family, food, body, places, things, around, weather, clothes,
  verbs, adjectives, questions, people,
];
