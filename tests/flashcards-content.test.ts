import { describe, expect, it } from 'vitest';
import { UNITS } from '../src/content';
import { DECKS } from '../src/flashcards/decks';

const COURSE = new Map(UNITS.flatMap((u) => u.items).filter((i) => i.kind === 'word').map((i) => [i.id, i]));

/** Every deck word, with a ref filled in from its course word. */
const CARDS = DECKS.flatMap((deck) => deck.words.map((word) => {
  if (!('ref' in word)) return { ...word, deck: deck.id, isRef: false };
  const item = COURSE.get(word.ref);
  if (!item) throw new Error(`${deck.id}: ${word.ref} is not a course word`);
  const { korean, level, politeness, source, status } = item;
  return {
    id: item.id, korean, level, politeness, source, status,
    english: word.english ?? item.cue, note: word.note, polite: word.polite, deck: deck.id, isRef: true,
  };
}));
const NEW = CARDS.filter((c) => !c.isRef);
const deck = (id: string) => CARDS.filter((c) => c.deck === id);
const twice = (values: string[]) => values.filter((v, n) => values.indexOf(v) !== n);
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
/** One-word cards that end in 다 but aren't dictionary forms: nouns, and greetings that are already polite. Listed one by one, so a verb such as 다니다 is still caught. */
const NOT_DICTIONARY_FORMS = ['바다', '감사합니다', '죄송합니다'];

/** The 해요 form of every verb and adjective, typed separately from the decks as a second check. */
const POLITE: Record<string, string> = {
  하다: '해요', 있다: '있어요', 없다: '없어요', 가다: '가요', 오다: '와요', 먹다: '먹어요', 마시다: '마셔요', 자다: '자요',
  일어나다: '일어나요', 보다: '봐요', 듣다: '들어요', 말하다: '말해요', 읽다: '읽어요', 쓰다: '써요', 알다: '알아요',
  모르다: '몰라요', 배우다: '배워요', 공부하다: '공부해요', 가르치다: '가르쳐요', 일하다: '일해요', 출근하다: '출근해요',
  퇴근하다: '퇴근해요', 쉬다: '쉬어요', 놀다: '놀아요', 살다: '살아요', 만나다: '만나요', 기다리다: '기다려요',
  전화하다: '전화해요', 걷다: '걸어요', 앉다: '앉아요', 타다: '타요', 내리다: '내려요', 사다: '사요', 주다: '줘요',
  받다: '받아요', 찾다: '찾아요', 열다: '열어요', 닫다: '닫아요', 만들다: '만들어요', 입다: '입어요', 돕다: '도와요',
  청소하다: '청소해요', 좋아하다: '좋아해요', 화나다: '화나요', 초대하다: '초대해요', 준비하다: '준비해요',
  취소하다: '취소해요', 드시다: '드세요', 주무시다: '주무세요', 계시다: '계세요',
  좋다: '좋아요', 나쁘다: '나빠요', 괜찮다: '괜찮아요', 크다: '커요', 작다: '작아요', 많다: '많아요', 적다: '적어요',
  길다: '길어요', 짧다: '짧아요', 예쁘다: '예뻐요', 맛있다: '맛있어요', 맛없다: '맛없어요', 맵다: '매워요',
  재미있다: '재미있어요', 재미없다: '재미없어요', 쉽다: '쉬워요', 어렵다: '어려워요', 바쁘다: '바빠요', 피곤하다: '피곤해요',
  아프다: '아파요', 배고프다: '배고파요', 기쁘다: '기뻐요', 슬프다: '슬퍼요', 덥다: '더워요', 춥다: '추워요',
  뜨겁다: '뜨거워요', 차갑다: '차가워요', 가깝다: '가까워요', 멀다: '멀어요', 빠르다: '빨라요', 비싸다: '비싸요', 싸다: '싸요',
};

describe('flashcard decks', () => {
  it('has each deck, with its count of course words and new words', () => {
    expect(DECKS.map((d) => [d.id, deck(d.id).filter((c) => c.isRef).length, deck(d.id).filter((c) => !c.isRef).length])).toEqual([
      ['sino', 14, 8], ['native', 12, 39], ['counters', 0, 24], ['weekdays', 7, 0], ['days', 0, 11], ['months', 4, 8], ['time', 7, 16],
      ['family', 4, 21], ['food', 3, 27], ['body', 5, 15], ['places', 9, 17], ['things', 5, 16], ['around', 4, 14],
      ['weather', 6, 6], ['clothes', 5, 13], ['verbs', 25, 25], ['adjectives', 8, 24], ['questions', 7, 5], ['people', 8, 12],
    ]);
  });
  it('uses each of the 133 course words exactly once', () => {
    expect(COURSE.size).toBe(133);
    expect(CARDS.filter((c) => c.isRef).map((c) => c.id).sort()).toEqual([...COURSE.keys()].sort());
  });
  it('has unique ids, in the permanent form', () => {
    expect(twice(CARDS.map((c) => c.id))).toEqual([]);
    for (const c of NEW) expect(c.id).toMatch(new RegExp(`^fc-${c.deck}-\\d{3}$`));
  });
  it('never repeats a cue, or a Korean word within a deck', () => {
    expect(twice(CARDS.map((c) => plain(c.english)))).toEqual([]);
    for (const d of DECKS) expect(twice(deck(d.id).map((c) => c.korean)), d.id).toEqual([]);
  });
  it('labels every new word', () => {
    for (const c of NEW) {
      expect([1, 2, 3, 4, 5, 6], c.id).toContain(c.level);
      expect(['C', 'P', 'H', 'N'], c.id).toContain(c.politeness);
      expect([c.source, c.status], c.id).toEqual(['AI-written', 'unchecked']);
      expect(c.english.trim(), c.id).not.toBe('');
      expect(c.note?.trim(), c.id).not.toBe('');
    }
    expect([...new Set(CARDS.map((c) => c.politeness))].sort()).toEqual(['C', 'H', 'N', 'P']);
  });
  it('writes Korean in whole Hangul syllables only', () => {
    for (const c of CARDS) expect(c.korean, c.id).toMatch(/^[가-힣]+( [가-힣]+)*$/);
  });
  it('gives the right polite form to every verb and adjective, and to nothing else', () => {
    const doing = [...deck('verbs'), ...deck('adjectives')];
    expect(Object.fromEntries(doing.map((c) => [c.korean, c.polite]))).toEqual(POLITE);
    for (const c of doing) expect([c.korean.at(-1), c.politeness], c.id).toEqual(['다', 'N']);
    expect(CARDS.filter((c) => c.polite && !doing.includes(c))).toEqual([]);
  });
  it('has no one-word card ending in 다 without a polite form, in any deck', () => {
    expect(CARDS.filter((c) => /^\S+다$/.test(c.korean) && !NOT_DICTIONARY_FORMS.includes(c.korean) && !c.polite).map((c) => c.id)).toEqual([]);
  });
  it('labels multi-word cards N only for numbers and times, a deliberate exception', () => {
    const phrases = CARDS.filter((c) => c.korean.includes(' ') && c.politeness === 'N');
    expect([...new Set(phrases.map((c) => c.deck))]).toEqual(['counters', 'days', 'time']);
  });
  it('says which number system every number card uses', () => {
    for (const c of deck('sino')) expect(c.english, c.id).toContain('Sino-Korean');
    for (const c of deck('native')) expect(c.english, c.id).toContain('native');
  });
});

describe('fixed tables', () => {
  it('Sino-Korean numbers', () => expect(deck('sino').map((c) => [c.korean, c.english.split(' (')[0]])).toEqual([
    ['영', 'zero'], ['일', 'one'], ['이', 'two'], ['삼', 'three'], ['사', 'four'], ['오', 'five'], ['육', 'six'], ['칠', 'seven'],
    ['팔', 'eight'], ['구', 'nine'], ['십', 'ten'], ['십일', 'eleven'], ['십오', 'fifteen'], ['이십', 'twenty'],
    ['이십오', 'twenty-five'], ['삼십', 'thirty'], ['오십', 'fifty'], ['백', 'hundred'], ['천', 'thousand'],
    ['만', 'ten thousand'], ['십만', 'one hundred thousand'], ['백만', 'one million'],
  ]));
  it('native numbers, every one from 1 to 49', () => {
    // Built from the parts, as a second check on the ones typed out in the deck.
    const ones = [['하나', 'one'], ['둘', 'two'], ['셋', 'three'], ['넷', 'four'], ['다섯', 'five'], ['여섯', 'six'], ['일곱', 'seven'],
      ['여덟', 'eight'], ['아홉', 'nine']];
    const teens = ['eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    const tens = [['스물', 'twenty'], ['서른', 'thirty'], ['마흔', 'forty']];
    expect(deck('native').map((c) => [c.korean, c.english.split(' (')[0]])).toEqual([
      ...ones,
      ['열', 'ten'], ...ones.map(([ko], i) => [`열${ko}`, teens[i]]),
      ...tens.flatMap(([ten, english]) => [[ten, english], ...ones.map(([ko, en]) => [`${ten}${ko}`, `${english}-${en}`])]),
      ['쉰', 'fifty'], ['예순', 'sixty'],
    ]);
  });
  it('days of the week', () => expect(deck('weekdays').map((c) => [c.korean, c.english])).toEqual([
    ['월요일', 'Monday'], ['화요일', 'Tuesday'], ['수요일', 'Wednesday'], ['목요일', 'Thursday'], ['금요일', 'Friday'],
    ['토요일', 'Saturday'], ['일요일', 'Sunday'],
  ]));
  it('only the native numbers and the days of the week are open before their letters are taught', () =>
    expect(DECKS.filter((d) => d.open).map((d) => d.id)).toEqual(['native', 'weekdays']));
  it('months', () => expect(deck('months').map((c) => [c.korean, c.english])).toEqual([
    ['일월', 'January'], ['이월', 'February'], ['삼월', 'March'], ['사월', 'April'], ['오월', 'May'], ['유월', 'June'],
    ['칠월', 'July'], ['팔월', 'August'], ['구월', 'September'], ['시월', 'October'], ['십일월', 'November'], ['십이월', 'December'],
  ]));
  it('short forms', () => expect(deck('counters').slice(0, 5).map((c) => [c.korean, c.english])).toEqual([
    ['한', 'one, before a counter (native)'], ['두', 'two, before a counter (native)'], ['세', 'three, before a counter (native)'],
    ['네', 'four, before a counter (native)'], ['스무', 'twenty, before a counter (native)'],
  ]));
});
