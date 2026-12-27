import '../letters.css';
import { decompose, FINAL_PAIRS, FINALS, INITIALS, VOWEL_PAIRS, VOWELS, type TaughtUnit } from '../hangul/jamo';
import { SOUND_SETS } from '../hangul/sounds';
import { shuffle } from '../random';
import { canType } from './keyboard';

export interface LetterTiles {
  answer: string[]; // the keys in order: pressing each in turn (hangul/input) builds the target
  tiles: string[];  // the answer's keys and a few wrong ones, mixed
}

const PAIRS = Object.entries({ ...VOWEL_PAIRS, ...FINAL_PAIRS });

/** A double vowel or double final is two keys, as on the keyboard. */
const split = (letter: string): string[] => [...(PAIRS.find(([, joined]) => joined === letter)?.[0] ?? letter)];

/** The keys that type the text. Spaces and punctuation are left out. */
export function keysOf(text: string): string[] {
  return [...text.normalize('NFC')].flatMap((ch) => {
    const s = decompose(ch);
    if (s) return [s.initial, ...split(s.vowel), ...(s.final ? split(s.final) : [])];
    return INITIALS.includes(ch) || VOWELS.includes(ch) || FINALS.includes(ch) ? split(ch) : [];
  });
}

/** Every letter with a key of its own. */
const KEYS = [...INITIALS, ...VOWELS].filter((letter) => split(letter).length === 1);

/**
 * Tiles for building the target from letters. The wrong tiles are taught letters that sound like ones in the
 * answer. Early on there are too few of those, so other taught letters of the same kind make up the number.
 */
export function letterTiles(target: string, taught: ReadonlySet<TaughtUnit>, seed: number): LetterTiles {
  const answer = keysOf(target);
  const wrong = KEYS.filter((k) => canType(k, taught) && !answer.includes(k));
  const similar = wrong.filter((k) =>
    Object.values(SOUND_SETS).some((set) => set.includes(k) && answer.some((a) => set.includes(a))));
  const sameKind = wrong.filter((k) =>
    !similar.includes(k) && answer.some((a) => VOWELS.includes(a) === VOWELS.includes(k)));
  const extra = [...shuffle(similar, seed), ...shuffle(sameKind, seed)].slice(0, 2 + (Math.abs(seed) % 2));
  // A plain shuffle: any rule about the order would give part of the answer away.
  const tiles = shuffle([...answer, ...extra], seed + 1);
  return { answer, tiles };
}
