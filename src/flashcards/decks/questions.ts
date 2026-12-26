import type { Deck } from '../types';
import { ref, wordsFor } from './make';

const q = wordsFor('questions');
export const questions: Deck = {
  id: 'questions',
  title: 'Question words',
  words: [
    ref('u02-i18'), // 뭐
    ref('u07-i19'), // 누구
    q(1, '누가', 'who (as the subject, as in "Who came?")'),
    ref('u09-i17'), // 어디
    ref('u10-i17'), // 언제
    ref('u06-i20'), // 왜
    ref('u07-i17'), // 어떻게
    ref('u09-i18', { note: '몇 시예요? means "What time is it?"' }), // 몇
    q(2, '며칠', 'what day of the month, or how many days', { note: 'Always written 며칠, never 몇 일.' }),
    q(3, '얼마', 'how much (asking a price)', { note: '얼마예요? means "How much is it?"' }),
    q(4, '무슨', 'what, or what kind of (goes before a noun)', { note: '무슨 요일이에요? means "What day of the week is it?" For "what kind of," 어떤 is also common.' }),
    q(5, '어느', 'which (goes before a noun)', { note: '어느 나라 asks which country.' }),
  ],
};
