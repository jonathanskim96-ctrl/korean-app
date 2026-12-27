// Typing as on the standard Korean two-set keyboard. The text itself is the only state.
import { compose, decompose, FINAL_PAIRS, FINALS, INITIALS, VOWEL_PAIRS, VOWELS } from './jamo.ts';

/** The two keys that make a double vowel or double final, or null. */
function split(letter: string): [string, string] | null {
  for (const pairs of [VOWEL_PAIRS, FINAL_PAIRS]) {
    const keys = Object.keys(pairs).find((key) => pairs[key] === letter);
    if (keys) return [keys[0], keys[1]];
  }
  return null;
}

/** The last character after a vowel key. */
function addVowel(last: string, vowel: string): string {
  const s = decompose(last);
  if (s?.final) {
    // The final, or the second half of a double final, starts the next syllable.
    const [stays, moves] = split(s.final) ?? ['', s.final];
    return compose(s.initial, s.vowel, stays)! + compose(moves, vowel)!;
  }
  if (s) {
    const joined = VOWEL_PAIRS[s.vowel + vowel];
    return joined ? compose(s.initial, joined)! : last + vowel;
  }
  if (INITIALS.includes(last)) return compose(last, vowel)!;
  if (VOWELS.includes(last)) return VOWEL_PAIRS[last + vowel] ?? last + vowel;
  const halves = split(last); // a lone double final, such as ㄳ
  if (halves) return halves[0] + compose(halves[1], vowel)!;
  return last + vowel;
}

/** The last character after a consonant key. */
function addConsonant(last: string, consonant: string): string {
  const s = decompose(last);
  if (!s) return last + consonant;
  // ㄸ, ㅃ, and ㅉ aren't in FINALS, so they start a new syllable.
  const final = s.final ? FINAL_PAIRS[s.final + consonant] : FINALS.includes(consonant) ? consonant : undefined;
  return final ? compose(s.initial, s.vowel, final)! : last + consonant;
}

/**
 * The text after one key. `jamo` is the letter on the key, with Shift already applied (ㄲ, ㅒ).
 * Anything that isn't a Hangul letter, such as a space, is added as it is.
 */
export function press(text: string, jamo: string): string {
  const chars = [...text];
  const last = chars.pop() ?? '';
  if (VOWELS.includes(jamo)) return chars.join('') + addVowel(last, jamo);
  if (INITIALS.includes(jamo)) return chars.join('') + addConsonant(last, jamo);
  return text + jamo;
}

/** The text with one key taken back. */
export function erase(text: string): string {
  const chars = [...text];
  const last = chars.pop();
  if (last === undefined) return '';
  const head = chars.join('');
  const s = decompose(last);
  if (!s) return head + (split(last)?.[0] ?? '');
  if (s.final) return head + compose(s.initial, s.vowel, split(s.final)?.[0])!;
  const halves = split(s.vowel);
  return head + (halves ? compose(s.initial, halves[0])! : s.initial);
}
