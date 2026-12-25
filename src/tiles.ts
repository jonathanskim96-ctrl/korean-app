import { normalize } from './judge';
import { shuffle } from './random';
import type { Phrase } from './types';

export interface TileSet {
  answer: string[]; // the words (for a word item, the syllables) in the right order
  tiles: string[];  // what to show, including distractors
  joiner: ' ' | ''; // put between chosen tiles to make the typed answer
}

const words = (s: string) =>
  s.normalize('NFC').split(/\s+/).map((w) => w.replace(/[\p{P}\p{S}]/gu, '')).filter(Boolean);

export function buildTiles(
  phrase: Phrase,
  others: readonly Phrase[],
  seed: number,
  extraAccepted: readonly string[] = [],
): TileSet {
  const syllables = phrase.kind === 'word';
  const parts = syllables ? (s: string) => [...words(s).join('')] : words;
  const answer = parts(phrase.korean);
  const accepted = [phrase.korean, ...phrase.accepted, ...extraAccepted].map(normalize);
  const pool = [...new Set(others.filter((p) => p.id !== phrase.id).flatMap((p) => parts(p.korean)))]
    .filter((w) => !accepted.some((a) => a.includes(w)));
  const distractors = shuffle(pool, seed).slice(0, 2 + (Math.abs(seed) % 2));
  let tiles = shuffle([...answer, ...distractors], seed + 1);

  const inRightOrder = () => {
    if (new Set(answer).size < 2) return tiles[0] === answer[0];
    return tiles.filter((t) => answer.includes(t)).join(' ') === answer.join(' ');
  };
  // Rotating, then swapping two different words, always breaks the right order.
  for (let i = 1; i < tiles.length && inRightOrder(); i++) tiles = [...tiles.slice(1), tiles[0]!];
  if (tiles.length > 1 && inRightOrder()) {
    const i = tiles.indexOf(answer[0]!);
    const j = tiles.findIndex((t) => t !== answer[0] && answer.includes(t));
    if (j >= 0) [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  return { answer, tiles, joiner: syllables ? '' : ' ' };
}
