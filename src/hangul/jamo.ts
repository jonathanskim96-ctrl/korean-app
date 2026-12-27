// Splits and builds Hangul syllables. Letters are the compatibility jamo (ㄱ, ㅏ) the keyboard types.

/** 'ㄱ' (a starting consonant or a vowel), '-ㄴ' (that final), or 'rule:link'. */
export type TaughtUnit = string;

export const INITIALS: readonly string[] = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
export const VOWELS: readonly string[] = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
/** ㄸ, ㅃ, and ㅉ are never finals. */
export const FINALS: readonly string[] = [...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];

/** Vowels made of two keys. */
export const VOWEL_PAIRS: Readonly<Record<string, string>> = {
  ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ',
};
/** Double finals made of two keys. ㄲ and ㅆ are single Shift keys, so they aren't here. */
export const FINAL_PAIRS: Readonly<Record<string, string>> = {
  ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
};

export interface Syllable { initial: string; vowel: string; final?: string }

const FIRST = 0xac00; // 가
const LAST = 0xd7a3; // 힣

/** The parts of one precomposed syllable, or null for anything else (a lone letter included). */
export function decompose(ch: string): Syllable | null {
  const code = ch.charCodeAt(0);
  if (ch.length !== 1 || code < FIRST || code > LAST) return null;
  const offset = code - FIRST;
  const finals = FINALS.length + 1; // one more for "no final"
  const syllable: Syllable = {
    initial: INITIALS[Math.floor(offset / (VOWELS.length * finals))],
    vowel: VOWELS[Math.floor(offset / finals) % VOWELS.length],
  };
  if (offset % finals) syllable.final = FINALS[(offset % finals) - 1];
  return syllable;
}

/** One syllable from its parts, or null if a part can't go in that place. */
export function compose(initial: string, vowel: string, final?: string): string | null {
  const i = INITIALS.indexOf(initial);
  const v = VOWELS.indexOf(vowel);
  const f = final ? FINALS.indexOf(final) + 1 : 0;
  if (i < 0 || v < 0 || (final && f === 0)) return null;
  return String.fromCharCode(FIRST + (i * VOWELS.length + v) * (FINALS.length + 1) + f);
}

/**
 * Every letter the text uses, once each, in order of first use. A final is its own unit ('-ㄴ'), and a
 * double vowel or double final is one unit. A lone letter counts as itself. Non-Hangul is ignored.
 */
export function unitsOf(text: string): TaughtUnit[] {
  const units = new Set<TaughtUnit>();
  for (const ch of text.normalize('NFC')) {
    const syllable = decompose(ch);
    if (syllable) {
      units.add(syllable.initial).add(syllable.vowel);
      if (syllable.final) units.add(`-${syllable.final}`);
    } else if (INITIALS.includes(ch) || VOWELS.includes(ch)) units.add(ch);
    else if (FINALS.includes(ch)) units.add(`-${ch}`); // a lone double final, such as ㄳ
  }
  return [...units];
}
