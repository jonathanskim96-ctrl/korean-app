import type { Deck } from '../types';
import { ref, wordsFor } from './make';

const s = wordsFor('sino');
export const sino: Deck = {
  id: 'sino',
  title: 'Sino-Korean numbers',
  words: [
    ref('u08-i20', { note: '공 also means zero, and is usual in phone numbers.' }), // 영
    ref('u01-i04'), // 일
    ref('u01-i20'), // 이
    ref('u01-i08'), // 삼
    ref('u03-i20'), // 사
    ref('u01-i17'), // 오
    ref('u01-i12'), // 육
    ref('u05-i18'), // 칠
    ref('u04-i17'), // 팔
    ref('u01-i19'), // 구
    ref('u01-i16'), // 십
    s(1, '십일', 'eleven (Sino-Korean, as in dates)', { note: 'Ten, then one.' }),
    s(2, '십오', 'fifteen (Sino-Korean, as in dates)'),
    s(3, '이십', 'twenty (Sino-Korean, as in dates)', { note: 'Two, then ten.' }),
    s(4, '이십오', 'twenty-five (Sino-Korean, as in dates)'),
    s(5, '삼십', 'thirty (Sino-Korean, as in dates)'),
    s(6, '오십', 'fifty (Sino-Korean, as in minutes)'),
    ref('u09-i09', { english: 'hundred (Sino-Korean, as in prices)', note: 'Usually just 백, without 일.' }), // 백
    ref('u09-i01', { english: 'thousand (Sino-Korean, as in prices)', note: 'Usually just 천, without 일.' }), // 천
    ref('u09-i05', { english: 'ten thousand (Sino-Korean, as in prices)', note: 'Usually just 만, without 일.' }), // 만
    s(7, '십만', 'one hundred thousand (Sino-Korean, as in prices)', { note: 'Ten 만.' }),
    s(8, '백만', 'one million (Sino-Korean, as in prices)', { note: 'A hundred 만.' }),
  ],
};

const n = wordsFor('native');
export const native: Deck = {
  id: 'native',
  title: 'Native Korean numbers, 1 to 49 and more',
  open: true,
  words: [
    ref('u02-i04', { note: 'Becomes 한 before a counter: 한 개.' }), // 하나
    ref('u02-i08', { note: 'Becomes 두 before a counter: 두 개.' }), // 둘
    ref('u02-i12', { note: 'Becomes 세 before a counter: 세 개.' }), // 셋
    ref('u02-i17', { note: 'Becomes 네 before a counter: 네 개.' }), // 넷
    ref('u02-i20'), // 다섯
    ref('u03-i19'), // 여섯
    ref('u04-i19'), // 일곱
    ref('u02-i19'), // 여덟
    ref('u06-i18'), // 아홉
    ref('u02-i16'), // 열
    n(1, '열하나', 'eleven (native, for counting)', { note: 'Becomes 열한 before a counter: 열한 시.' }),
    n(2, '열둘', 'twelve (native, for counting)', { note: 'Becomes 열두 before a counter: 열두 시.' }),
    n(9, '열셋', 'thirteen (native, for counting)', { note: 'Becomes 열세 before a counter: 열세 개.' }),
    n(10, '열넷', 'fourteen (native, for counting)', { note: 'Becomes 열네 before a counter: 열네 개.' }),
    n(3, '열다섯', 'fifteen (native, for counting)'),
    n(11, '열여섯', 'sixteen (native, for counting)'),
    n(12, '열일곱', 'seventeen (native, for counting)'),
    n(13, '열여덟', 'eighteen (native, for counting)'),
    n(14, '열아홉', 'nineteen (native, for counting)'),
    ref('u04-i02', { note: 'Becomes 스무 before a counter: 스무 살.' }), // 스물
    n(4, '스물하나', 'twenty-one (native, as in ages)', { note: 'Becomes 스물한 before a counter: 스물한 살.' }),
    n(15, '스물둘', 'twenty-two (native, as in ages)', { note: 'Becomes 스물두 before a counter: 스물두 살.' }),
    n(16, '스물셋', 'twenty-three (native, as in ages)', { note: 'Becomes 스물세 before a counter: 스물세 살.' }),
    n(17, '스물넷', 'twenty-four (native, as in ages)', { note: 'Becomes 스물네 before a counter: 스물네 살.' }),
    n(5, '스물다섯', 'twenty-five (native, as in ages)', { note: 'Stays the same before a counter: 스물다섯 살.' }),
    n(18, '스물여섯', 'twenty-six (native, as in ages)'),
    n(19, '스물일곱', 'twenty-seven (native, as in ages)'),
    n(20, '스물여덟', 'twenty-eight (native, as in ages)'),
    n(21, '스물아홉', 'twenty-nine (native, as in ages)'),
    ref('u04-i10'), // 서른
    n(22, '서른하나', 'thirty-one (native, as in ages)', { note: 'Becomes 서른한 before a counter: 서른한 살.' }),
    n(23, '서른둘', 'thirty-two (native, as in ages)', { note: 'Becomes 서른두 before a counter: 서른두 살.' }),
    n(24, '서른셋', 'thirty-three (native, as in ages)', { note: 'Becomes 서른세 before a counter: 서른세 살.' }),
    n(25, '서른넷', 'thirty-four (native, as in ages)', { note: 'Becomes 서른네 before a counter: 서른네 살.' }),
    n(26, '서른다섯', 'thirty-five (native, as in ages)'),
    n(27, '서른여섯', 'thirty-six (native, as in ages)'),
    n(28, '서른일곱', 'thirty-seven (native, as in ages)'),
    n(29, '서른여덟', 'thirty-eight (native, as in ages)'),
    n(30, '서른아홉', 'thirty-nine (native, as in ages)'),
    n(6, '마흔', 'forty (native, as in ages)', { level: 2 }),
    n(31, '마흔하나', 'forty-one (native, as in ages)', { level: 2, note: 'Becomes 마흔한 before a counter: 마흔한 살.' }),
    n(32, '마흔둘', 'forty-two (native, as in ages)', { level: 2, note: 'Becomes 마흔두 before a counter: 마흔두 살.' }),
    n(33, '마흔셋', 'forty-three (native, as in ages)', { level: 2, note: 'Becomes 마흔세 before a counter: 마흔세 살.' }),
    n(34, '마흔넷', 'forty-four (native, as in ages)', { level: 2, note: 'Becomes 마흔네 before a counter: 마흔네 살.' }),
    n(35, '마흔다섯', 'forty-five (native, as in ages)', { level: 2 }),
    n(36, '마흔여섯', 'forty-six (native, as in ages)', { level: 2 }),
    n(37, '마흔일곱', 'forty-seven (native, as in ages)', { level: 2 }),
    n(38, '마흔여덟', 'forty-eight (native, as in ages)', { level: 2 }),
    n(39, '마흔아홉', 'forty-nine (native, as in ages)', { level: 2 }),
    n(7, '쉰', 'fifty (native, as in ages)', { level: 2 }),
    n(8, '예순', 'sixty (native, as in ages)', { level: 2 }),
  ],
};

const c = wordsFor('counters');
export const counters: Deck = {
  id: 'counters',
  title: 'Counters and short forms',
  words: [
    c(1, '한', 'one, before a counter (native)', { note: 'The short form of 하나.' }),
    c(2, '두', 'two, before a counter (native)', { note: 'The short form of 둘.' }),
    c(3, '세', 'three, before a counter (native)', { note: 'The short form of 셋.' }),
    c(4, '네', 'four, before a counter (native)', { note: 'The short form of 넷.' }),
    c(5, '스무', 'twenty, before a counter (native)', { note: 'The short form of 스물. But 21 before a counter is 스물한.' }),
    c(6, '개', 'counter for things in general', { note: 'Native number: 세 개.' }),
    c(7, '명', 'counter for people', { note: 'Native number: 세 명.' }),
    c(8, '분', 'counter for people (honorific)', { note: 'Native number: 세 분.' }),
    c(9, '마리', 'counter for animals', { note: 'Native number: 두 마리.' }),
    c(10, '살', 'counter for years of age', { note: 'Native number: 서른 살.' }),
    c(11, '번', 'counter for how many times', { note: 'Native number: 한 번 is once. After a Sino-Korean number it means "number": 일 번 is number one.' }),
    c(12, '잔', 'counter for cups or glasses of a drink', { note: 'Native number: 한 잔.' }),
    c(13, '병', 'counter for bottles', { note: 'Native number: 두 병.' }),
    c(14, '그릇', 'counter for bowls of food', { note: 'Native number: 한 그릇.' }),
    c(15, '인분', 'counter for servings of food', { level: 2, note: 'Sino-Korean number: 이 인분.' }),
    c(16, '권', 'counter for books', { note: 'Native number: 두 권.' }),
    c(17, '장', 'counter for flat things, such as tickets and paper', { note: 'Native number: 두 장.' }),
    c(18, '대', 'counter for cars and machines', { level: 2, note: 'Native number: 한 대.' }),
    c(19, '층', 'floor of a building (goes after a number)', { note: 'Sino-Korean number: 삼 층.' }),
    c(20, '원', 'won (Korean money)', { note: 'Sino-Korean number: 천 원.' }),
    // Whole phrases, not single words. Labeling them N is a deliberate exception: they have no politeness level.
    // The same goes for the multi-word cards in time.ts.
    c(21, '한 개', 'one thing (number and counter)'),
    c(22, '두 명', 'two people (number and counter)'),
    c(23, '세 잔', 'three cups or glasses of a drink (number and counter)'),
    c(24, '스무 살', 'twenty years old (number and counter)'),
  ],
};
