import type { Phrase } from './types';

export interface Judgement {
  result: 'match' | 'wrongStyle' | 'notMatched';
  spacingDiffers: boolean;
  /** The listed sentence that was matched (correct spacing), or null. */
  matched: string | null;
  normalizedInput: string;
  normalizedTarget: string;
}

// Punctuation and symbols (includes ~ … ' " and fullwidth forms), and invisible format characters.
const IGNORED = /[\p{P}\p{S}\p{Cf}]/gu;

const spaced = (s: string) => s.normalize('NFC').replace(IGNORED, '').trim().replace(/\s+/g, ' ');

/** Comparison form: NFC, no spacing, no punctuation. Particles are never removed. */
export const normalize = (s: string): string => spaced(s).replace(/ /g, '');

// First-person words by politeness.
const TO_POLITE: Record<string, string[]> = {
  나는: ['저는', '전'], 난: ['저는', '전'], 나: ['저'], 내가: ['제가'], 내: ['제'],
};
const TO_CASUAL: Record<string, string[]> = {
  저는: ['나는', '난'], 전: ['나는', '난'], 저: ['나'], 제가: ['내가'], 제: ['내'],
};

/**
 * What the input would be in the phrase's politeness style: first-person words swapped,
 * and the final 요 or copula changed. Only ever used to explain a non-match.
 */
function otherStyle(input: string, style: Phrase['style']): string[] {
  const casual = style === 'C';
  const swaps = casual ? TO_CASUAL : TO_POLITE;
  const sentences = input.split(' ').reduce<string[]>(
    (done, word) => done.flatMap((start) => [word, ...(swaps[word] ?? [])].map((w) => start + w)), ['']);
  return sentences.filter(Boolean).flatMap((s) => {
    const endings = casual
      ? [s.replace(/요$/, ''), s.replace(/이에요$/, '이야'), s.replace(/예요$/, '야')]
      : [`${s}요`, s.replace(/이야$/, '이에요'), s.replace(/야$/, '예요'), s.replace(/야$/, '에요')];
    return [s, ...endings];
  });
}

export function judge(
  input: string,
  phrase: Pick<Phrase, 'korean' | 'accepted' | 'wrongStyle'> & Partial<Pick<Phrase, 'style'>>,
  extraAccepted: readonly string[] = [],
): Judgement {
  const normalizedInput = normalize(input);
  const find = (list: readonly string[]) =>
    normalizedInput ? list.find((s) => normalize(s) === normalizedInput) : undefined;
  const good = find([phrase.korean, ...phrase.accepted, ...extraAccepted]);
  const bad = good === undefined ? find(phrase.wrongStyle) : undefined;
  const matched = good ?? bad ?? null;
  const byRule = matched === null && phrase.style !== undefined && phrase.style !== 'N' &&
    otherStyle(spaced(input), phrase.style).some((v) =>
      [phrase.korean, ...phrase.accepted, ...extraAccepted].some((s) => normalize(s) === v));
  return {
    result: good !== undefined ? 'match' : bad !== undefined || byRule ? 'wrongStyle' : 'notMatched',
    spacingDiffers: matched !== null && spaced(input) !== spaced(matched),
    matched,
    normalizedInput,
    normalizedTarget: normalize(matched ?? phrase.korean),
  };
}
