import type { Deck } from '../types';
import { ref, wordsFor } from './make';

const f = wordsFor('food');
export const food: Deck = {
  id: 'food',
  title: 'Food and drink',
  words: [
    f(1, '음식', 'food'),
    ref('u02-i01'), // 밥
    f(2, '반찬', 'side dish (eaten with rice)'),
    f(3, '김치', 'kimchi'),
    f(4, '국', 'soup (served with rice)'),
    f(5, '찌개', 'stew, as in kimchi stew'),
    f(6, '김밥', 'gimbap (rice and fillings rolled in seaweed)'),
    f(7, '라면', 'instant noodles, or ramyeon'),
    f(8, '국수', 'noodles, or a noodle dish', { note: '면 also means noodles.' }),
    f(9, '빵', 'bread'),
    f(10, '고기', 'meat'),
    f(11, '소고기', 'beef', { note: '쇠고기 is also correct.' }),
    f(12, '돼지고기', 'pork'),
    f(13, '닭고기', 'chicken (the meat)', { note: 'Fried chicken is 치킨.' }),
    f(14, '생선', 'fish (as food)', { note: 'A live fish is 물고기.' }),
    f(15, '계란', 'egg', { note: '달걀 means the same.' }),
    f(16, '두부', 'tofu'),
    f(17, '채소', 'vegetables', { note: '야채 is also common.' }),
    ref('u02-i14'), // 과일
    f(18, '사과', 'apple'),
    f(19, '배', 'pear', { note: 'The same word also means stomach.' }),
    f(20, '딸기', 'strawberry'),
    f(21, '과자', 'snacks, such as chips and cookies'),
    ref('u02-i05'), // 물
    f(22, '커피', 'coffee'),
    f(23, '차', 'tea', { note: 'The same word also means car.' }),
    f(24, '우유', 'milk'),
    f(25, '맥주', 'beer'),
    f(26, '소금', 'salt'),
    f(27, '설탕', 'sugar'),
  ],
};

const b = wordsFor('body');
export const body: Deck = {
  id: 'body',
  title: 'Body and health',
  words: [
    b(1, '몸', 'body'),
    ref('u06-i01'), // 머리
    b(2, '얼굴', 'face'),
    b(3, '눈', 'eye', { note: 'The same word also means snow.' }),
    b(4, '코', 'nose'),
    b(5, '입', 'mouth'),
    b(6, '귀', 'ear'),
    b(7, '이', 'tooth', { note: 'The same word is also the number two. 치아 is more formal, and 이빨 is casual.' }),
    b(8, '목', 'neck, or throat'),
    b(9, '어깨', 'shoulder'),
    b(10, '팔', 'arm', { note: 'The same word is also the number eight.' }),
    b(11, '손', 'hand'),
    ref('u06-i05'), // 배
    ref('u06-i09'), // 허리
    ref('u06-i13'), // 다리
    b(12, '무릎', 'knee', { level: 2 }),
    b(13, '발', 'foot'),
    ref('u06-i02'), // 감기
    b(14, '열', 'fever', { note: 'The same word is also the number ten.' }),
    b(15, '약', 'medicine'),
  ],
};

const t = wordsFor('things');
export const things: Deck = {
  id: 'things',
  title: 'Things and hobbies',
  words: [
    t(1, '책', 'book'),
    t(2, '가방', 'bag'),
    t(3, '휴대폰', 'cell phone', { note: '핸드폰 is also common.' }),
    t(4, '돈', 'money'),
    t(5, '선물', 'gift'),
    t(6, '사진', 'photo'),
    t(7, '의자', 'chair'),
    t(8, '책상', 'desk'),
    t(9, '침대', 'bed'),
    t(10, '문', 'door'),
    ref('u10-i10', { note: '티켓 is also common.' }), // 표
    ref('u10-i05'), // 약속
    t(11, '일', 'work, or a job', { note: 'The same word is also the number one.' }),
    ref('u10-i01'), // 취미
    t(12, '영화', 'movie'),
    t(13, '음악', 'music'),
    t(14, '노래', 'song'),
    t(15, '운동', 'exercise, or a workout'),
    t(16, '요리', 'cooking'),
    ref('u10-i02'), // 등산
    ref('u10-i09'), // 여행
  ],
};

const c = wordsFor('clothes');
export const clothes: Deck = {
  id: 'clothes',
  title: 'Clothes and colors',
  words: [
    c(1, '옷', 'clothes'),
    ref('u09-i02'), // 바지
    c(2, '치마', 'skirt'),
    c(3, '티셔츠', 'T-shirt'),
    c(4, '코트', 'coat'),
    c(5, '모자', 'hat'),
    c(6, '양말', 'socks'),
    ref('u09-i06'), // 신발
    c(7, '안경', 'eyeglasses'),
    c(8, '색', 'color', { note: '색깔 is also common.' }),
    ref('u09-i07', { note: '까만색 is also common.' }), // 검은색
    ref('u09-i11', { note: '하얀색 is also common.' }), // 흰색
    ref('u09-i14'), // 빨간색
    c(9, '파란색', 'blue (the color)'),
    c(10, '노란색', 'yellow (the color)'),
    c(11, '초록색', 'green (the color)', { note: '녹색 means the same.' }),
    c(12, '회색', 'gray (the color)', { level: 2 }),
    c(13, '분홍색', 'pink (the color)', { level: 2, note: '핑크색 is also common.' }),
  ],
};
