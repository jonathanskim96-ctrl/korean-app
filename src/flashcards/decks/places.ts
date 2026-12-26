import type { Deck } from '../types';
import { ref, wordsFor } from './make';

const p = wordsFor('places');
export const places: Deck = {
  id: 'places',
  title: 'Places and countries',
  words: [
    p(1, '집', 'house, or home'),
    ref('u03-i03'), // 방
    ref('u03-i06', { note: '주방 is also common.' }), // 부엌
    ref('u03-i11'), // 거실
    p(2, '화장실', 'bathroom, or restroom'),
    p(3, '학교', 'school'),
    p(4, '회사', 'company, or the office where you work'),
    p(5, '도서관', 'library'),
    p(6, '식당', 'restaurant'),
    p(7, '카페', 'café'),
    p(8, '시장', 'market (with stalls and small shops)'),
    p(9, '마트', 'supermarket', { note: '슈퍼마켓 is also correct. 슈퍼 is often a small neighborhood store.' }),
    ref('u07-i06'), // 편의점
    ref('u07-i03'), // 백화점
    p(10, '은행', 'bank (for money)'),
    ref('u07-i14'), // 우체국
    ref('u07-i11'), // 병원
    p(11, '약국', 'pharmacy'),
    p(12, '공원', 'park'),
    p(13, '영화관', 'movie theater', { note: '극장 is also used.' }),
    p(14, '나라', 'country (a nation)'),
    ref('u01-i03'), // 한국
    p(15, '서울', 'Seoul'),
    ref('u01-i07'), // 미국
    p(16, '일본', 'Japan'),
    p(17, '중국', 'China'),
  ],
};

const g = wordsFor('around');
export const around: Deck = {
  id: 'around',
  title: 'Getting around',
  words: [
    ref('u07-i01'), // 지하철
    ref('u07-i05'), // 버스
    g(1, '택시', 'taxi'),
    g(2, '차', 'car', { note: 'The same word also means tea.' }),
    g(3, '기차', 'train (between cities)'),
    g(4, '비행기', 'airplane'),
    g(5, '자전거', 'bicycle'),
    g(6, '역', 'station (train or subway)'),
    g(7, '공항', 'airport'),
    g(8, '길', 'road, or the way somewhere'),
    ref('u07-i02'), // 왼쪽
    ref('u07-i09'), // 오른쪽
    g(9, '앞', 'front, or in front'),
    g(10, '뒤', 'back, or behind'),
    g(11, '옆', 'side, or next to'),
    g(12, '여기', 'here'),
    g(13, '거기', 'there (near the listener, or just mentioned)'),
    g(14, '저기', 'over there (away from you and the listener)'),
  ],
};

const w = wordsFor('weather');
export const weather: Deck = {
  id: 'weather',
  title: 'Weather and seasons',
  words: [
    w(1, '날씨', 'weather'),
    w(2, '계절', 'season (of the year)', { level: 2 }),
    ref('u08-i01'), // 봄
    ref('u08-i05'), // 여름
    ref('u08-i09'), // 가을
    ref('u08-i13'), // 겨울
    ref('u08-i06', { note: '비가 와요 means "It\'s raining."' }), // 비
    w(3, '눈', 'snow', { note: '눈이 와요 means "It\'s snowing."' }),
    ref('u08-i14', { note: '바람이 불어요 means "It\'s windy."' }), // 바람
    w(4, '하늘', 'sky'),
    w(5, '구름', 'cloud'),
    w(6, '우산', 'umbrella'),
  ],
};
