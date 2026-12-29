import { describe, expect, it } from 'vitest';
import { UNITS } from '../src/content';
import { isRight } from '../src/flashcards/check';
import { DECKS } from '../src/flashcards/decks';
import { resolveDecks, type FlashCard } from '../src/flashcards/resolve';

const decks = resolveDecks(DECKS, UNITS);
const cards = decks.flatMap((d) => d.cards);
const card = (english: string, korean = '가', polite?: string) =>
  ({ korean, english, ...(polite ? { polite } : {}) }) as FlashCard;
const english = (cue: string, typed: string) => isRight(card(cue), 'ke', typed);

describe('typing the English', () => {
  it('takes the meaning without its explanation, in any case, with or without a small word in front', () => {
    for (const typed of ['one', 'One.', ' ONE ', '1']) expect(english('one (native, for counting)', typed), typed).toBe(true);
    for (const typed of ['eat', 'to eat', 'To eat']) expect(english('to eat', typed), typed).toBe(true);
    for (const typed of ['big', 'be big', 'to be big']) expect(english('to be big', typed), typed).toBe(true);
    expect(english('the USA', 'usa')).toBe(true);
    expect(english('café', 'cafe')).toBe(true);
    expect(english("o'clock (goes after a number)", 'o’clock')).toBe(true);
  });

  it('reads numbers as words or digits', () => {
    for (const typed of ['twenty-one', 'twenty one', '21']) expect(english('twenty-one (native, as in ages)', typed), typed).toBe(true);
    for (const typed of ['20', '1', '12', 'twenty', 'twenty-two']) expect(english('twenty-one (native, as in ages)', typed), typed).toBe(false);
    for (const typed of ['ten thousand', '10,000', '10000', '10 thousand']) expect(english('ten thousand (Sino-Korean, as in prices)', typed), typed).toBe(true);
    for (const typed of ['hundred', 'a hundred', 'one hundred', '100']) expect(english('hundred (Sino-Korean, as in prices)', typed), typed).toBe(true);
    expect(english('1:10 (clock time, in Hangul)', '1:10')).toBe(true);
  });

  it('takes any one of the meanings, or several of them, but nothing else with them', () => {
    for (const typed of ['head', 'hair', 'head, hair', 'hair/head', 'head or hair']) expect(english('head, or hair', typed), typed).toBe(true);
    expect(english('head, or hair', 'head, foot')).toBe(false);
    expect(english('morning (also means breakfast)', 'breakfast')).toBe(true);
    for (const typed of ['niece', 'nephew', 'niece or nephew']) expect(english('niece or nephew', typed), typed).toBe(true);
    for (const typed of ['hi', 'bye']) expect(english('To a friend: "Hi!" (the same word also means "bye")', typed), typed).toBe(true);
    expect(english('To a friend: "Hi!" (the same word also means "bye")', 'to a friend')).toBe(false);
  });

  it('never takes an explanation, or nothing, for the meaning', () => {
    expect(english('half past, as in 2:30', 'as in 2:30')).toBe(false);
    expect(english('one, before a counter (native)', 'before a counter')).toBe(false);
    for (const typed of ['', ' ', '.', ',', 'to', 'a']) expect(english('to go', typed), typed).toBe(false);
  });
});

describe('typing the Korean', () => {
  it('needs the exact letters, and not the spacing', () => {
    expect(isRight(card('x', '한 시 십 분'), 'ek', '한시 십분.')).toBe(true);
    expect(isRight(card('x', '하나'), 'ek', '한나')).toBe(false);
    expect(isRight(card('x', '하나'), 'ek', '')).toBe(false);
  });
  it('takes the polite form of a verb too', () => {
    expect(isRight(card('to eat', '먹다', '먹어요'), 'ek', '먹어요')).toBe(true);
    expect(isRight(card('to eat', '먹다', '먹어요'), 'ek', '먹어')).toBe(false);
  });
});

describe('the real decks', () => {
  it('take each card\'s own words, whole or without the brackets', () => {
    for (const c of cards) {
      expect(isRight(c, 'ek', c.korean), c.id).toBe(true);
      const said = /: "([^"]+)"/.exec(c.english)?.[1]; // To a friend: "Hi!"
      expect(isRight(c, 'ke', said ?? c.english.replace(/\([^)]*\)/g, '')), c.id).toBe(true);
    }
  });
  it('never take one number or weekday for another', () => {
    for (const id of ['native', 'sino', 'weekdays', 'months']) {
      const deck = decks.find((d) => d.id === id)!.cards;
      for (const a of deck) {
        for (const b of deck) {
          expect(isRight(a, 'ke', b.english.split(' (')[0]!), `${a.english} / ${b.english}`).toBe(a === b);
          expect(isRight(a, 'ek', b.korean), `${a.korean} / ${b.korean}`).toBe(a === b);
        }
      }
    }
  });
});
