import { describe, expect, it } from 'vitest';
import { erase, press } from '../src/hangul/input.ts';
import { compose, decompose, FINAL_PAIRS, FINALS, INITIALS, unitsOf, VOWEL_PAIRS, VOWELS } from '../src/hangul/jamo.ts';
import { mixupOf, pronKey, SOUND_SETS, soundsSame } from '../src/hangul/sounds.ts';

const syllables = Array.from({ length: 11172 }, (_, i) => String.fromCharCode(0xac00 + i));
const type = (keys: string, start = '') => [...keys].reduce(press, start);

/** The keys that type one letter: two for a double vowel or double final. */
const keysFor = (letter: string) =>
  Object.entries({ ...VOWEL_PAIRS, ...FINAL_PAIRS }).find(([, made]) => made === letter)?.[0] ?? letter;
const keysOf = (syllable: string) => {
  const s = decompose(syllable)!;
  return s.initial + keysFor(s.vowel) + (s.final ? keysFor(s.final) : '');
};

describe('jamo', () => {
  it('has the modern letters', () => {
    expect([INITIALS.length, VOWELS.length, FINALS.length]).toEqual([19, 21, 27]);
  });

  it('round-trips all 11,172 syllables', () => {
    const wrong = syllables.filter((ch) => {
      const s = decompose(ch)!;
      return compose(s.initial, s.vowel, s.final) !== ch;
    });
    expect(wrong).toEqual([]);
  });

  it('returns null for what is not one syllable, or cannot be built', () => {
    for (const text of ['', 'a', '1', ' ', 'ㄱ', 'ㅏ', '가나', String.fromCharCode(0xabff), String.fromCharCode(0xd7a4)]) {
      expect(decompose(text)).toBeNull();
    }
    for (const final of ['ㄸ', 'ㅃ', 'ㅉ', 'ㅏ']) expect(compose('ㅇ', 'ㅏ', final)).toBeNull();
    expect(compose('ㅏ', 'ㅏ')).toBeNull();
    expect(compose('ㄱ', 'ㄱ')).toBeNull();
  });

  it('lists units once each, with finals marked', () => {
    expect(unitsOf('아기')).toEqual(['ㅇ', 'ㅏ', 'ㄱ', 'ㅣ']);
    expect(unitsOf('한국')).toEqual(['ㅎ', 'ㅏ', '-ㄴ', 'ㄱ', 'ㅜ', '-ㄱ']);
    expect(unitsOf('왜 읽')).toEqual(['ㅇ', 'ㅙ', 'ㅣ', '-ㄺ']);
  });

  it('counts lone letters and ignores non-Hangul', () => {
    expect(unitsOf('')).toEqual([]);
    expect(unitsOf('abc 123, !?')).toEqual([]);
    expect(unitsOf('TV 코 (nose)')).toEqual(['ㅋ', 'ㅗ']);
    expect(unitsOf('ㄱㅘㄳ')).toEqual(['ㄱ', 'ㅘ', '-ㄳ']);
    expect(unitsOf('가'.normalize('NFD'))).toEqual(['ㄱ', 'ㅏ']);
  });
});

describe('typing', () => {
  it('types words', () => {
    expect(type('ㅇㅏㄱㅣ')).toBe('아기');
    expect(type('ㅇㅡㅁㅇㅏㄱ')).toBe('음악');
    expect(type('ㅇㅣㄹㄱㅇㅓ')).toBe('읽어');
    expect(type('ㅇㅗㅐ')).toBe('왜');
    expect(type('ㅇㅓㅂㅅㅇㅓㅇㅛ')).toBe('없어요');
  });

  it('types every syllable, and erase takes back one key at a time', () => {
    const wrong = syllables.filter((ch) => {
      const keys = keysOf(ch);
      let text = type(keys);
      if (text !== ch) return true;
      for (let n = keys.length - 1; n >= 0; n--) {
        text = erase(text);
        if (text !== type(keys.slice(0, n))) return true;
      }
      return false;
    });
    expect(wrong).toEqual([]);
  });

  it('starts a new syllable for ㄸ, ㅃ, and ㅉ, which are never finals', () => {
    for (const key of ['ㄸ', 'ㅃ', 'ㅉ']) expect(type(key, '아')).toBe(`아${key}`);
    expect(type('ㅇㅗㅃㅏ')).toBe('오빠');
    expect(type('ㄱㅏㅉㅏ')).toBe('가짜');
    expect(type('ㄸ', '달')).toBe('달ㄸ');
  });

  it('takes Shift letters', () => {
    expect(type('ㅇㅣㅆ')).toBe('있');
    expect(type('ㅂㅏㄲ')).toBe('밖');
    expect(type('ㅇㅒ')).toBe('얘');
    expect(type('ㅅㅣㄱㅖ')).toBe('시계');
    expect(type('ㄲㅗㅊ')).toBe('꽃');
    expect(type('ㅇㅣㅆㅓ')).toBe('이써'); // the whole Shift final moves
    expect(type('ㅇㅣㅆㅇㅓ')).toBe('있어');
    expect(erase('있')).toBe('이');
    expect(erase('밖')).toBe('바');
  });

  it('does not join two plain keys into a Shift letter', () => {
    expect(type('ㄱㅏㄱㄱ')).toBe('각ㄱ');
    expect(type('ㅅㅅ', '이')).toBe('잇ㅅ');
    expect(type('ㄱㄱ')).toBe('ㄱㄱ');
  });

  it('moves one half of a double final before a vowel', () => {
    expect(type('ㅏ', '읽')).toBe('일가');
    expect(type('ㅣ', '없')).toBe('업시');
    expect(type('ㅏ', '앉')).toBe('안자');
    expect(type('ㅏ', '많')).toBe('만하');
    for (const [keys, final] of Object.entries(FINAL_PAIRS)) {
      expect(type('ㅏ', compose('ㅇ', 'ㅏ', final)!)).toBe(compose('ㅇ', 'ㅏ', keys[0])! + compose(keys[1], 'ㅏ')!);
    }
  });

  it('works with lone letters and other characters in the text', () => {
    expect(type('ㅏ')).toBe('ㅏ');
    expect(type('ㅗㅏ')).toBe('ㅘ');
    expect(type('ㅏㅏ')).toBe('ㅏㅏ');
    expect(type('ㅏㄱ')).toBe('ㅏㄱ');
    expect(type('ㅏㄱㅏ')).toBe('ㅏ가');
    expect(type('ㅏ', 'ㄳ')).toBe('ㄱ사');
    expect(type('ㅏ', '아ㄱ')).toBe('아가');
    expect(type('ㅏ', 'a')).toBe('aㅏ');
    expect(type('ㄱㅏ', 'TV ')).toBe('TV 가');
    expect(press('안', ' ')).toBe('안 ');
    expect(type('ㅏ', '안 ')).toBe('안 ㅏ');
    expect(press('각', '?')).toBe('각?');
  });

  it('erases lone letters, other characters, and nothing', () => {
    expect(erase('')).toBe('');
    expect(erase('ㄱ')).toBe('');
    expect(erase('ㅘ')).toBe('ㅗ');
    expect(erase('ㄳ')).toBe('ㄱ');
    expect(erase('ab')).toBe('a');
    expect(erase('가 ')).toBe('가');
    expect(erase('a😀')).toBe('a');
    expect(erase('아기')).toBe('아ㄱ');
  });
});

describe('sounding alike', () => {
  it.each([
    ['개', '게'], ['얘', '예'], ['왜', '외'], ['외', '웨'],
    ['밖', '박'], ['부엌', '부억'],
    ['옷', '옫'], ['있', '읻'], ['낮', '낟'], ['꽃', '꼳'], ['밑', '믿'], ['히읗', '히읃'],
    ['잎', '입'],
    ['져', '저'], ['쪄', '쩌'], ['쳐', '처'], ['쟈', '자'], ['쵸', '초'], ['쥬', '주'], ['쟤', '제'], ['졔', '제'],
    ['ㅐ', 'ㅔ'], ['좋아요!', '좋아요'], ['안녕 하세요.', '안녕하세요'],
    ['희', '히'], ['띄', '띠'], ['씌', '씨'],
    ['값', '갑'], ['닭', '닥'], ['삯', '삭'], ['앉', '안'], ['많', '만'], ['읊', '읍'], ['삶', '삼'],
    ['여덟', '여덜'], ['외곬', '외골'], ['핥', '할'], ['싫', '실'], ['밟', '밥'],
    ['계', '게'], ['폐', '페'], ['시계', '시게'], ['걔', '게'], ['걔', '개'],
  ])('%s sounds like %s', (a, b) => {
    expect(soundsSame(a, b)).toBe(true);
    expect(soundsSame(b, a)).toBe(true);
  });

  it.each([
    ['가', '카'], ['가', '까'], ['어', '오'], ['셔', '서'], ['예', '에'], ['례', '레'], ['얘', '에'],
    ['의', '이'], ['밟', '발'], ['값이', '갑이'], ['닭이', '닥이'], ['앉아', '안아'], ['밟아', '밥아'],
    ['산', '상'], ['곡', '곧'], ['아', ''], ['아', 'a'],
    ['옷이', '옫이'], ['부엌에', '부억에'], ['앞에', '압에'],
  ])('%s does not sound like %s', (a, b) => {
    expect(soundsSame(a, b)).toBe(false);
  });

  it('gives a key that is its own key, for every syllable', () => {
    expect(syllables.filter((ch) => pronKey(pronKey(ch)) !== pronKey(ch))).toEqual([]);
  });

  it('keeps empty and non-Hangul text steady', () => {
    expect(pronKey('')).toBe('');
    expect(soundsSame('', '')).toBe(true);
    expect(pronKey('TV 3')).toBe('TV3');
  });
});

describe('mix-ups', () => {
  it('has the seven sets', () => {
    expect(Object.values(SOUND_SETS).map((set) => set.join(''))).toEqual(['ㄱㅋㄲ', 'ㄷㅌㄸ', 'ㅂㅍㅃ', 'ㅈㅊㅉ', 'ㅅㅆ', 'ㅓㅗ', 'ㅡㅜ']);
  });

  it.each([
    ['가', '카', 'g'], ['다', '따', 'd'], ['불', '풀', 'b'], ['자', '짜', 'j'], ['사', '싸', 's'],
    ['어', '오', 'eo-o'], ['그', '구', 'eu-u'], ['ㄱ', 'ㅋ', 'g'], ['박', '밖', 'g'], ['고기', '코끼', 'g'],
    ['커 피', '거피', 'g'],
  ])('%s typed as %s is in set %s', (expected, typed, set) => {
    expect(mixupOf(expected, typed)).toBe(set);
  });

  // How a made-up syllable is judged: soundsSame first, then mixupOf on the two sound keys.
  it.each([
    ['걔', '켸', 'g'], ['개', '케', 'g'], ['저', '죠', 'eo-o'], ['희', '끼', null], ['닭', '탁', 'd'],
    ['값', '캅', 'g'], ['계', '께', 'g'],
  ])('by sound, %s typed as %s gives %s', (expected, typed, set) => {
    expect(soundsSame(expected, typed)).toBe(false);
    expect(mixupOf(pronKey(expected), pronKey(typed))).toBe(set);
  });

  it.each([
    ['가', '가'], ['', ''], ['', '가'], ['가', ''], ['abc', 'abd'],
    ['가', '나'], ['가', '카나'], ['강', '카'], ['가', 'ㅋ'], ['가', 'a'],
    ['다', '카'],
    ['가', '커'], // two sets in one syllable
    ['고다', '코타'], // two sets in two syllables
    ['고기', '코니'], // one set, and one other difference
    ['개', '게'], ['개', '케'], // ㅐ and ㅔ are not a set
  ])('%s typed as %s is not a mix-up', (expected, typed) => {
    expect(mixupOf(expected, typed)).toBeNull();
  });
});
