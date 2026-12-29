import type { Deck } from '../types';
import { ref, wordsFor } from './make';

export const weekdays: Deck = {
  id: 'weekdays',
  title: 'Days of the week',
  open: true,
  words: [
    ref('u03-i01'), // 월요일
    ref('u03-i09'), // 화요일
    ref('u05-i17'), // 수요일
    ref('u03-i05'), // 목요일
    ref('u05-i19'), // 금요일
    ref('u05-i20'), // 토요일
    ref('u03-i13'), // 일요일
  ],
};

const d = wordsFor('days');
export const days: Deck = {
  id: 'days',
  title: 'More days and dates',
  words: [
    d(1, '주말', 'weekend'),
    d(2, '평일', 'weekday', { level: 2 }),
    d(3, '휴일', 'day off, or holiday', { level: 2 }),
    d(4, '매일', 'every day'),
    d(5, '날짜', 'date (on the calendar)'),
    d(6, '생일', 'birthday'),
    d(7, '일', 'day of the month (goes after a number)', { note: 'Sino-Korean number: 오 일 is the fifth.' }),
    // Multi-word number and time cards here and below are labeled N on purpose: they have no politeness level.
    d(8, '십오 일', 'the fifteenth (day of the month)'),
    d(9, '하루', 'one day (a length of time)'),
    d(10, '이틀', 'two days (a length of time)', { level: 2 }),
    d(11, '일주일', 'one week (a length of time)'),
  ],
};

const m = wordsFor('months');
export const months: Deck = {
  id: 'months',
  title: 'Months',
  words: [
    ref('u05-i01', { english: 'January' }), // 일월
    m(1, '이월', 'February'),
    m(2, '삼월', 'March'),
    m(3, '사월', 'April'),
    m(4, '오월', 'May'),
    ref('u05-i05', { english: 'June', note: 'Not 육월. Six loses its last sound here.' }), // 유월
    m(5, '칠월', 'July'),
    m(6, '팔월', 'August'),
    m(7, '구월', 'September'),
    ref('u05-i13', { english: 'October', note: 'Not 십월. Ten loses its last sound here.' }), // 시월
    m(8, '십일월', 'November'),
    ref('u05-i09', { english: 'December' }), // 십이월
  ],
};

const t = wordsFor('time');
export const time: Deck = {
  id: 'time',
  title: 'Time',
  words: [
    ref('u09-i19'), // 지금
    ref('u06-i19'), // 오늘
    ref('u05-i03'), // 어제
    ref('u10-i18'), // 내일
    ref('u03-i18'), // 오전
    ref('u03-i14'), // 오후
    t(1, '아침', 'morning (also means breakfast)'),
    t(2, '점심', 'lunch, or lunchtime'),
    t(3, '저녁', 'evening (also means dinner)'),
    t(4, '밤', 'night'),
    t(5, '시', "o'clock (goes after a number)", { note: 'Native number: 두 시.' }),
    t(6, '분', 'minute (goes after a number)', { note: 'Sino-Korean number: 십 분.' }),
    t(7, '반', 'half past, as in 2:30', { note: 'Goes after the hour: 두 시 반.' }),
    t(8, '한 시 십 분', '1:10 (clock time, in Hangul)', { note: 'Native number for the hour, and Sino-Korean for the minutes.' }),
    t(9, '열두 시', "twelve o'clock", { note: 'Not 열둘 시.' }),
    t(10, '시간', 'time, or an hour as a length of time', { note: "한 시간 is one hour, but 한 시 is one o'clock." }),
    t(11, '지난주', 'last week'),
    t(12, '이번 주', 'this week'),
    t(13, '다음 주', 'next week'),
    ref('u05-i11'), // 작년
    t(14, '올해', 'this year'),
    t(15, '내년', 'next year'),
    t(16, '나중에', 'later (at some later time)'),
  ],
};
