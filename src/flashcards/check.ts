import { normalize } from '../judge';
import type { FlashCard } from './resolve';
import type { Direction } from './round';

/**
 * Whether a typed flashcard answer is right. English can be put in many ways, so this only knows the ways a
 * card itself gives. The screen lets the learner count an answer as right when this says no.
 */

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SMALL = new Map([...ONES.map((w, i) => [w, i] as const), ...TENS.map((w, i) => [w, (i + 2) * 10] as const)]);
const BIG = new Map([['hundred', 100], ['thousand', 1000], ['million', 1_000_000]]);

/** Number words as digits, so "twenty-one", "twenty one", and "21" are the same. */
function digits(words: readonly string[]): string[] {
  const out: string[] = [];
  let total: number | null = null; // the number being read
  let last = 0; // its last small word
  const end = () => {
    if (total !== null) out.push(String(total));
    total = null;
  };
  for (const word of words) {
    const small = SMALL.get(word) ?? (/^\d+$/.test(word) ? Number(word) : undefined);
    const big = BIG.get(word);
    if (big) {
      total = (total ?? 1) * big;
      last = 0;
    } else if (small !== undefined) {
      // Only "twenty" and then "one" make one number. "One two" is two.
      if (total !== null && !(last >= 20 && small > 0 && small < 10)) end();
      total = (total ?? 0) + small;
      last = small;
    } else {
      end();
      out.push(word);
    }
  }
  end();
  return out;
}

/** Without case, accents, punctuation, a first "to", "to be", "a", or "the". */
function plain(text: string): string {
  const words = text.normalize('NFKD').toLowerCase().replace(/[-–—/]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/).filter(Boolean);
  if (words.length > 1 && words[0] === 'to') words.shift();
  if (words.length > 1 && words[0] === 'be') words.shift();
  if (words.length > 1 && ['a', 'an', 'the'].includes(words[0]!)) words.shift();
  return digits(words).join(' ');
}

/** Part of a card's English that only explains, such as "as in 2:30". */
const EXPLAINS = /^(as in|as from|such as|before a) /;

/** Every way of putting it that the card's English gives. */
function englishAnswers(english: string): Set<string> {
  const quoted = /: "([^"]+)"/.exec(english)?.[1]; // To a friend: "Hi!"
  const also = [...english.matchAll(/also means "?([^")]+)/g)].map((m) => m[1]!);
  const main = quoted ?? english.replace(/\([^)]*\)/g, ' ').trim();
  const parts = quoted ? [] : main.split(/,\s+(?:or\s+)?/).filter((part) => !EXPLAINS.test(part));
  const ways = [main, ...parts, ...parts.flatMap((part) => part.split(' or ')), ...also];
  return new Set(ways.flatMap((way) => [way, way.replace(/^counter for /, ''), way.replace(/^a (?:wo)?man's /, '')])
    .map(plain).filter(Boolean));
}

export function isRight(card: Pick<FlashCard, 'korean' | 'english' | 'polite'>, direction: Direction, typed: string): boolean {
  if (direction === 'ek') {
    const answer = normalize(typed);
    return !!answer && [card.korean, card.polite ?? card.korean].some((k) => normalize(k) === answer);
  }
  const answers = englishAnswers(card.english);
  if (answers.has(plain(typed))) return true;
  // "head, hair" gives two of the card's meanings.
  const parts = typed.split(/[,;/]/).map(plain).filter(Boolean);
  return parts.length > 1 && parts.every((part) => answers.has(part));
}
