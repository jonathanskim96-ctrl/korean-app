// Which spellings sound alike, and which misses are only similar-sound mix-ups.
//
// Article numbers below are from the Standard Pronunciation Rules (표준발음법), as remembered. Nobody has
// checked them against the published text, and no fluent speaker has checked these rules.
import { compose, decompose, type Syllable } from './jamo.ts';

export type SoundSet = 'g' | 'd' | 'b' | 'j' | 's' | 'eo-o' | 'eu-u';

export const SOUND_SETS: Readonly<Record<SoundSet, readonly string[]>> = {
  g: ['ㄱ', 'ㅋ', 'ㄲ'],
  d: ['ㄷ', 'ㅌ', 'ㄸ'],
  b: ['ㅂ', 'ㅍ', 'ㅃ'],
  j: ['ㅈ', 'ㅊ', 'ㅉ'],
  s: ['ㅅ', 'ㅆ'],
  'eo-o': ['ㅓ', 'ㅗ'],
  'eu-u': ['ㅡ', 'ㅜ'],
};

/** Vowels most speakers today say the same way. */
const SAME_VOWEL: Readonly<Record<string, string>> = {
  ㅐ: 'ㅔ', // UNVERIFIED: a merger in present-day speech. The rules themselves keep the two apart.
  ㅒ: 'ㅖ', // UNVERIFIED: the same merger.
  ㅚ: 'ㅞ', // Article 4 allows ㅚ to be said as ㅞ.
  ㅙ: 'ㅞ', // UNVERIFIED: the ㅐ and ㅔ merger again.
};

/** After ㅈ, ㅉ, and ㅊ, the "y" isn't heard. */
const NO_Y: Readonly<Record<string, string>> = {
  ㅕ: 'ㅓ', // Article 5, first proviso, which names the verb forms 져, 쪄, and 쳐.
  ㅑ: 'ㅏ', // UNVERIFIED, as are the four below: extended from the ㅕ case.
  ㅛ: 'ㅗ',
  ㅠ: 'ㅜ',
  ㅒ: 'ㅐ',
  ㅖ: 'ㅔ',
};

/** How a final sounds at the end of a word or before a consonant. */
const FINAL_SOUND: Readonly<Record<string, string>> = {
  ㄲ: 'ㄱ', ㅋ: 'ㄱ', // Article 9.
  ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', // Article 9.
  ㅍ: 'ㅂ', // Article 9.
  ㅎ: 'ㄷ', // UNVERIFIED: article 9 doesn't list ㅎ, which changes its neighbors instead (article 12).
  // Double finals keep one of their two sounds (articles 10 and 11). Not worked out: a verb's ㄺ before
  // ㄱ sounds like ㄹ (맑게), and ㄶ and ㅀ make the next consonant breathy (article 12).
  ㄳ: 'ㄱ', ㄺ: 'ㄱ',
  ㄵ: 'ㄴ', ㄶ: 'ㄴ',
  ㅄ: 'ㅂ', ㄿ: 'ㅂ',
  ㄻ: 'ㅁ',
  ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ',
};

/** The vowel as it sounds after this starting consonant. */
function vowelSound(initial: string, written: string): string {
  const heard = 'ㅈㅉㅊ'.includes(initial) ? NO_Y[written] ?? written : written;
  const vowel = SAME_VOWEL[heard] ?? heard;
  // Article 5, third proviso: ㅢ after a consonant is said as ㅣ (희, 띄, 씌). ㅇ isn't one here.
  if (vowel === 'ㅢ' && initial !== 'ㅇ') return 'ㅣ';
  // Article 5, second proviso: ㅖ other than 예 and 례 may be said as ㅔ (계, 폐). The rules allow both, and
  // they are treated as the same here. That only reaches made-up syllables, because real words need exact
  // spelling. ㅒ has already become ㅖ, so it follows (UNVERIFIED for ㅒ).
  if (vowel === 'ㅖ' && !'ㅇㄹ'.includes(initial)) return 'ㅔ';
  return vowel;
}

/** The characters that are compared: spaces and punctuation have no sound. */
const letters = (text: string): string[] => [...text.normalize('NFC').replace(/[\s\p{P}]/gu, '')];

/**
 * A spelling of how the text sounds, for comparing. It isn't meant to be shown.
 * Sounds carrying into the next syllable, and other changes between syllables, aren't worked out.
 */
export function pronKey(text: string): string {
  const chars = letters(text);
  return chars.map((ch, i) => {
    const s = decompose(ch);
    if (!s) return SAME_VOWEL[ch] ?? ch;
    // Before a syllable starting with ㅇ, a final carries over and keeps its own sound (옷이), so it stays.
    const carries = decompose(chars[i + 1] ?? '')?.initial === 'ㅇ';
    let final = s.final;
    // Article 10's exception: 밟 keeps the ㅂ of ㄼ.
    if (final && !carries) final = ch === '밟' ? 'ㅂ' : FINAL_SOUND[final] ?? final;
    return compose(s.initial, vowelSound(s.initial, s.vowel), final)!;
  }).join('');
}

export function soundsSame(a: string, b: string): boolean {
  return pronKey(a) === pronKey(b);
}

/** A syllable as [initial, vowel, final], and anything else as itself. */
function slots(ch: string): string[] {
  const s: Syllable | null = decompose(ch);
  return s ? [s.initial, s.vowel, s.final ?? ''] : [ch];
}

/**
 * The one sound set that explains every difference, or null: also for no difference, a missing or extra
 * letter, or differences in two sets. Spellings are compared as written, not by sound.
 *
 * To judge a made-up syllable, where any spelling that sounds the same is right:
 * 1. soundsSame(expected, typed): if true, it's correct.
 * 2. Otherwise, mixupOf(pronKey(expected), pronKey(typed)), so that a sound-alike spelling (ㅐ for ㅔ)
 *    doesn't hide the mix-up.
 * A real word needs exact spelling, so it is passed to mixupOf as written.
 */
export function mixupOf(expected: string, typed: string): SoundSet | null {
  const want = letters(expected);
  const got = letters(typed);
  if (want.length !== got.length) return null;
  let found: SoundSet | null = null;
  for (let i = 0; i < want.length; i++) {
    const a = slots(want[i]);
    const b = slots(got[i]);
    if (a.length !== b.length) return null;
    for (let j = 0; j < a.length; j++) {
      if (a[j] === b[j]) continue;
      const set = (Object.keys(SOUND_SETS) as SoundSet[])
        .find((name) => SOUND_SETS[name].includes(a[j]) && SOUND_SETS[name].includes(b[j]));
      if (!set || (found && set !== found)) return null;
      found = set;
    }
  }
  return found;
}
