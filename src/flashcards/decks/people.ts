import type { Deck } from '../types';
import { ref, wordsFor } from './make';

const f = wordsFor('family');
export const family: Deck = {
  id: 'family',
  title: 'Family',
  words: [
    ref('u04-i01'), // 가족
    ref('u04-i09'), // 부모님
    f(1, '엄마', 'mom (the everyday word)'),
    f(2, '아빠', 'dad (the everyday word)'),
    f(3, '어머니', 'mother (more formal than "mom")'),
    f(4, '아버지', 'father (more formal than "dad")'),
    ref('u04-i14'), // 할머니
    f(5, '할아버지', 'grandfather'),
    f(6, '형', "a man's older brother"),
    f(7, '오빠', "a woman's older brother"),
    f(8, '누나', "a man's older sister"),
    f(9, '언니', "a woman's older sister"),
    ref('u04-i05'), // 동생
    f(10, '남동생', 'younger brother'),
    f(11, '여동생', 'younger sister'),
    f(12, '남편', 'husband'),
    f(13, '아내', 'wife', { note: "Someone else's wife is politely called 부인." }),
    f(14, '아들', 'son'),
    f(15, '딸', 'daughter'),
    f(16, '아이', 'child'),
    f(17, '삼촌', 'uncle (the everyday word)', { note: "A father's older brother is usually 큰아버지. A mother's brother is also called 외삼촌." }),
    f(18, '이모', "aunt (a mother's sister)"),
    f(19, '고모', "aunt (a father's sister)", { level: 2 }),
    f(20, '사촌', 'cousin', { level: 2 }),
    f(21, '조카', 'niece or nephew', { level: 2 }),
  ],
};

const p = wordsFor('people');
export const people: Deck = {
  id: 'people',
  title: 'People and greetings',
  words: [
    ref('u01-i01'), // 안녕하세요
    ref('u01-i05'), // 안녕
    p(1, '안녕히 가세요', 'Politely, to someone who is leaving while you stay: "Goodbye."', { politeness: 'H', note: 'Literally, "Go in peace." Say it to a guest, a coworker, or a grandparent. To a friend, say 잘 가.' }),
    p(2, '안녕히 계세요', 'Politely, to someone who is staying while you leave: "Goodbye."', { politeness: 'H', note: 'Literally, "Stay in peace." Say it to a shop clerk, a host, or a grandparent. To a friend, say 잘 있어.' }),
    p(3, '안녕히 주무세요', 'Politely, at bedtime: "Good night."', { politeness: 'H', note: 'Say it to a grandparent, a host, or another elder. To a friend, say 잘 자.' }),
    p(4, '네', 'To someone you just met, answering a question: "Yes."', { politeness: 'P' }),
    p(5, '응', 'To a friend, answering a question: "Yes."', { politeness: 'C' }),
    ref('u01-i18', { note: '아뇨 is a common short form.' }), // 아니요
    ref('u01-i09', { note: '고맙습니다 is also correct.' }), // 감사합니다
    ref('u04-i11'), // 고마워
    p(6, '죄송합니다', 'To an elder, or a stranger: "I\'m sorry."', { politeness: 'P' }),
    p(7, '미안해', 'To a friend: "I\'m sorry."', { politeness: 'C' }),
    p(8, '저', 'I, or me (polite)', { politeness: 'P', note: 'With 가, it becomes 제가.' }),
    p(9, '나', 'I, or me (casual)', { politeness: 'C', note: 'With 가, it becomes 내가.' }),
    ref('u01-i11'), // 사람
    p(10, '친구', 'friend'),
    p(11, '학생', 'student'),
    p(12, '선생님', 'teacher', { note: 'Also a polite way to address a doctor.' }),
    ref('u04-i06'), // 의사
    ref('u04-i13'), // 회사원
  ],
};
