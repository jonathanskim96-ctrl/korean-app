import type { FlashMarks } from '../db';
import { shuffle } from '../random';

export type Direction = 'ke' | 'ek'; // Korean to English, or English to Korean
export const ROUND_SIZE = 20;
/** "Again" brings a card back after this many others. */
export const AGAIN_GAP = 3;

/** Each direction is tracked on its own. */
export const markKey = (wordId: string, direction: Direction) => `${wordId}:${direction}`;

/** Up to ROUND_SIZE cards: still learning first, then unseen, then got (longest ago first). Then shuffled. */
export function pickRound<T extends { id: string }>(
  cards: readonly T[], marks: FlashMarks, direction: Direction, seed: number,
): T[] {
  const mark = (c: T) => marks[markKey(c.id, direction)];
  const oldest = (a: T, b: T) => mark(a)!.at - mark(b)!.at;
  const learning = cards.filter((c) => mark(c)?.got === false).sort(oldest);
  const unseen = cards.filter((c) => !mark(c));
  const got = cards.filter((c) => mark(c)?.got).sort(oldest);
  return shuffle([...learning, ...unseen, ...got].slice(0, ROUND_SIZE), seed);
}

/** One round. It ends when every card has been got. */
export class Round<T extends { id: string }> {
  private readonly queue: T[];
  private readonly answered = new Set<string>();

  constructor(cards: readonly T[]) {
    this.queue = [...cards];
  }

  /** The card to show, or undefined once the round is over. */
  current(): T | undefined {
    return this.queue[0];
  }

  /** Only the first answer for a card in a round is saved. */
  isFirst(): boolean {
    const card = this.current();
    return !!card && !this.answered.has(card.id);
  }

  answer(got: boolean): void {
    const card = this.queue.shift();
    if (!card) return;
    this.answered.add(card.id);
    if (!got) this.queue.splice(AGAIN_GAP, 0, card); // past the end means at the end
  }

  /** "This sounds off": the card leaves the round. */
  drop(): void {
    this.queue.shift();
  }
}
