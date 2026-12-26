import type { Deck } from '../types';
import { ref, wordsFor } from './make';

const a = wordsFor('adjectives');
export const adjectives: Deck = {
  id: 'adjectives',
  title: 'Adjectives',
  words: [
    a(1, '좋다', 'to be good', { polite: '좋아요' }),
    a(2, '나쁘다', 'to be bad', { polite: '나빠요' }),
    a(3, '괜찮다', 'to be okay', { polite: '괜찮아요' }),
    a(4, '크다', 'to be big', { polite: '커요' }),
    a(5, '작다', 'to be small', { polite: '작아요' }),
    a(6, '많다', 'to be many, or to be a lot', { polite: '많아요' }),
    a(7, '적다', 'to be few, or to be a small amount', { polite: '적어요' }),
    a(8, '길다', 'to be long', { polite: '길어요' }),
    a(9, '짧다', 'to be short, as in length', { polite: '짧아요', note: 'For a short person, say 키가 작아요.' }),
    a(10, '예쁘다', 'to be pretty', { polite: '예뻐요' }),
    ref('u02-i09', { english: 'to be tasty', polite: '맛있어요' }), // 맛있다
    ref('u02-i13', { english: 'to taste bad', polite: '맛없어요' }), // 맛없다
    a(11, '맵다', 'to be spicy', { polite: '매워요' }),
    a(12, '재미있다', 'to be fun, or to be interesting', { polite: '재미있어요' }),
    a(13, '재미없다', 'to be boring, or to be no fun', { polite: '재미없어요' }),
    a(14, '쉽다', 'to be easy', { polite: '쉬워요' }),
    a(15, '어렵다', 'to be difficult', { polite: '어려워요' }),
    a(16, '바쁘다', 'to be busy', { polite: '바빠요' }),
    a(17, '피곤하다', 'to be tired', { polite: '피곤해요' }),
    a(18, '아프다', 'to hurt, or to be sick', { polite: '아파요' }),
    a(19, '배고프다', 'to be hungry', { polite: '배고파요' }),
    ref('u08-i03', { english: 'to be glad', polite: '기뻐요' }), // 기쁘다
    ref('u08-i07', { english: 'to be sad', polite: '슬퍼요' }), // 슬프다
    ref('u08-i02', { english: 'to be hot, as in weather', polite: '더워요' }), // 덥다
    ref('u08-i10', { english: 'to be cold, as in weather', polite: '추워요' }), // 춥다
    a(20, '뜨겁다', 'to be hot to the touch', { polite: '뜨거워요' }),
    a(21, '차갑다', 'to be cold to the touch', { polite: '차가워요' }),
    a(22, '가깝다', 'to be near', { polite: '가까워요' }),
    a(23, '멀다', 'to be far', { polite: '멀어요' }),
    a(24, '빠르다', 'to be fast', { polite: '빨라요' }),
    ref('u09-i10', { english: 'to be expensive', polite: '비싸요' }), // 비싸다
    ref('u09-i13', { english: 'to be cheap', polite: '싸요' }), // 싸다
  ],
};
