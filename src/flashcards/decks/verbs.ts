import type { Deck } from '../types';
import { ref, wordsFor } from './make';

const v = wordsFor('verbs');
export const verbs: Deck = {
  id: 'verbs',
  title: 'Verbs',
  words: [
    ref('u04-i18', { english: 'to do', polite: '해요' }), // 하다
    ref('u03-i02', { english: 'to exist, or to have', polite: '있어요' }), // 있다
    ref('u03-i10', { english: 'to not exist, or to not have', polite: '없어요' }), // 없다
    ref('u03-i17', { english: 'to go', polite: '가요' }), // 가다
    ref('u07-i18', { english: 'to come', polite: '와요' }), // 오다
    ref('u02-i02', { english: 'to eat', polite: '먹어요' }), // 먹다
    ref('u02-i06', { english: 'to drink', polite: '마셔요' }), // 마시다
    ref('u06-i17', { english: 'to sleep', polite: '자요' }), // 자다
    ref('u05-i02', { english: 'to get up', polite: '일어나요' }), // 일어나다
    ref('u08-i17', { english: 'to see, or to watch', polite: '봐요' }), // 보다
    v(1, '듣다', 'to listen, or to hear', { polite: '들어요', note: 'ㄷ changes to ㄹ before a vowel.' }),
    v(2, '말하다', 'to speak, or to say', { polite: '말해요' }),
    v(3, '읽다', 'to read', { polite: '읽어요' }),
    v(4, '쓰다', 'to write', { polite: '써요', note: 'The same word also means to use.' }),
    v(5, '알다', 'to know', { polite: '알아요' }),
    v(6, '모르다', 'to not know', { polite: '몰라요' }),
    v(7, '배우다', 'to learn', { polite: '배워요' }),
    v(8, '공부하다', 'to study', { polite: '공부해요' }),
    v(9, '가르치다', 'to teach', { polite: '가르쳐요' }),
    v(10, '일하다', 'to work', { polite: '일해요' }),
    ref('u05-i06', { english: 'to go to work, to start the workday', polite: '출근해요' }), // 출근하다
    ref('u05-i10', { english: 'to leave work, to finish the workday', polite: '퇴근해요' }), // 퇴근하다
    v(11, '쉬다', 'to rest', { polite: '쉬어요' }),
    v(12, '놀다', 'to hang out, or to play', { polite: '놀아요' }),
    v(13, '살다', 'to live', { polite: '살아요' }),
    ref('u10-i19', { english: 'to meet', polite: '만나요' }), // 만나다
    v(14, '기다리다', 'to wait', { polite: '기다려요' }),
    v(15, '전화하다', 'to call on the phone', { polite: '전화해요' }),
    v(16, '걷다', 'to walk', { polite: '걸어요', note: 'ㄷ changes to ㄹ before a vowel.' }),
    v(17, '앉다', 'to sit', { polite: '앉아요' }),
    ref('u07-i10', { english: 'to ride, or to get on', polite: '타요' }), // 타다
    ref('u07-i13', { english: 'to get off, as from a bus or train', polite: '내려요' }), // 내리다
    ref('u07-i20', { english: 'to buy', polite: '사요' }), // 사다
    v(18, '주다', 'to give', { polite: '줘요' }),
    v(19, '받다', 'to receive', { polite: '받아요' }),
    v(20, '찾다', 'to look for, or to find', { polite: '찾아요' }),
    v(21, '열다', 'to open, as in a door', { polite: '열어요' }),
    v(22, '닫다', 'to close, as in a door', { polite: '닫아요' }),
    v(23, '만들다', 'to make', { polite: '만들어요' }),
    v(24, '입다', 'to wear, or to put on (clothes)', { polite: '입어요', note: 'For shoes and socks, use 신다.' }),
    v(25, '돕다', 'to help', { polite: '도와요', level: 2, note: '도와주다 is also common.' }),
    ref('u05-i14', { english: 'to clean, as in a room', polite: '청소해요' }), // 청소하다
    ref('u04-i20', { english: 'to like', polite: '좋아해요' }), // 좋아하다
    ref('u08-i11', { english: 'to get angry', polite: '화나요', note: 'For "I\'m angry," say 화났어요.' }), // 화나다
    ref('u10-i06', { english: 'to invite', polite: '초대해요' }), // 초대하다
    ref('u10-i13', { english: 'to prepare', polite: '준비해요' }), // 준비하다
    ref('u10-i14', { english: 'to cancel', polite: '취소해요' }), // 취소하다
    ref('u06-i03', { english: 'to eat or drink (honorific)', polite: '드세요' }), // 드시다
    ref('u06-i10', { english: 'to sleep (honorific)', polite: '주무세요' }), // 주무시다
    ref('u06-i06', { english: 'to be somewhere, or to stay (honorific)', polite: '계세요' }), // 계시다
  ],
};
