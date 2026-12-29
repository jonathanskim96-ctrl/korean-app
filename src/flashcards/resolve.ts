import type { Unit, UnitItem } from '../content/types';
import { PHRASES } from '../data/phrases';
import type { FlashMarks, ItemRecord } from '../db';
import type { Deck, FlashWord } from './types';

/** A word ready to show: a new word as it is, or a course word with its Korean and labels from the unit. */
export type FlashCard = FlashWord;
export interface ResolvedDeck { id: string; title: string; open?: true; cards: FlashCard[] }

/** A reference to a course word this build (or test) doesn't have is left out. */
export function resolveDecks(decks: readonly Deck[], units: readonly Unit[]): ResolvedDeck[] {
  const items = new Map<string, UnitItem>(units.flatMap((u) => u.items.map((i) => [i.id, i] as const)));
  return decks.map(({ id, title, open, words }) => ({
    id,
    title,
    ...(open ? { open } : {}),
    cards: words.flatMap((word): FlashCard[] => {
      if (!('ref' in word)) return [word];
      const item = items.get(word.ref);
      if (!item) return [];
      const { korean, cue, level, politeness, source, status } = item;
      return [{
        id: word.ref, korean, english: word.english ?? cue, level, politeness, source, status,
        ...(word.note === undefined ? {} : { note: word.note }),
        ...(word.polite === undefined ? {} : { polite: word.polite }),
      }];
    }),
  }));
}

/** The items id that hides a word from flashcards only. It is never a course id. */
export const hideId = (wordId: string) => `fc:${wordId}`;

/** Korean without punctuation or extra spaces, so "안녕히 가세요." and "안녕히 가세요" are the same. */
const plain = (korean: string) => korean.replace(/[\p{P}\p{S}]/gu, '').trim().replace(/\s+/g, ' ');

export interface Hidden { ids: ReadonlySet<string>; expressions: ReadonlySet<string> }

/**
 * What "This sounds off" has hidden. A hidden course item, phrase, or Fix list card of two or more words
 * also hides a flashcard with the same Korean. One word alone is never matched by its text, as it can mean
 * something else (배 is a stomach and a pear). Course words are matched by their ids.
 */
export function hiddenWords(
  items: readonly ItemRecord[], units: readonly Unit[], more: readonly { id: string; korean: string }[] = [],
): Hidden {
  const ids = new Set(items.filter((i) => i.hidden).map((i) => i.id));
  const known = [...PHRASES, ...units.flatMap((u) => u.items), ...items.flatMap((i) => (i.phrase ? [i.phrase] : [])),
    ...more];
  return {
    ids,
    expressions: new Set(known.filter((k) => ids.has(k.id)).map((k) => plain(k.korean)).filter((k) => k.includes(' '))),
  };
}

/** Leaves out words hidden in flashcards, and those hidden elsewhere in the app. */
export const visibleCards = (cards: readonly FlashCard[], { ids, expressions }: Hidden): FlashCard[] =>
  cards.filter((c) => !ids.has(hideId(c.id)) && !ids.has(c.id) && !expressions.has(plain(c.korean)));

/**
 * The new course keeps its flashcard marks under keys of their own, "new:<wordId>:<ke|ek>", so the marks made
 * before it are neither used nor written over.
 */
export const COURSE_MARK = 'new:';

/** The new course's marks, keyed as a round reads them. */
export const courseMarks = (marks: FlashMarks): FlashMarks => Object.fromEntries(Object.entries(marks)
  .filter(([key]) => key.startsWith(COURSE_MARK)).map(([key, mark]) => [key.slice(COURSE_MARK.length), mark]));
