import { shuffle } from './random';
import { applyAnswer, createCard, type Card } from './schedule';
import type { Phrase } from './types';

export type CheckRating = 'new' | 'understand' | 'say';
export const PER_GROUP = 6;
export const SPOT_COUNT = 6;

export interface CheckState {
  id: 'check';
  seed: number;
  order: string[]; // the sampled phrases, in the order shown
  ratings: Record<string, CheckRating>;
  spot: string[] | null; // chosen once everything is rated
  spotResults: Record<string, boolean>;
  finished: boolean;
}

export type CheckStep = { kind: 'rate' | 'spot'; phraseId: string } | { kind: 'done' };

export function startCheck(phrases: readonly Phrase[], seed: number): CheckState {
  const builtIn = phrases.filter((p) => p.group > 0);
  const groups = [...new Set(builtIn.map((p) => p.group))].sort((a, b) => a - b);
  const sample = groups.flatMap((g) =>
    shuffle(builtIn.filter((p) => p.group === g), seed + g).slice(0, PER_GROUP).map((p) => p.id));
  return { id: 'check', seed, order: shuffle(sample, seed), ratings: {}, spot: null, spotResults: {}, finished: false };
}

export function nextStep(state: CheckState): CheckStep {
  const unrated = state.order.find((id) => !(id in state.ratings));
  if (unrated !== undefined) return { kind: 'rate', phraseId: unrated };
  const unchecked = state.spot?.find((id) => !(id in state.spotResults));
  if (unchecked !== undefined) return { kind: 'spot', phraseId: unchecked };
  return { kind: 'done' };
}

function expect(state: CheckState, kind: 'rate' | 'spot', phraseId: string): void {
  if (state.finished) throw new Error('The starting check is finished and locked.');
  const step = nextStep(state);
  if (step.kind !== kind || step.phraseId !== phraseId) throw new Error(`Not waiting to ${kind} ${phraseId}.`);
}

export function rate(state: CheckState, phraseId: string, rating: CheckRating, phrases: readonly Phrase[]): CheckState {
  expect(state, 'rate', phraseId);
  const next: CheckState = { ...state, ratings: { ...state.ratings, [phraseId]: rating } };
  if (next.order.every((id) => id in next.ratings)) {
    const groupOf = new Map(phrases.map((p) => [p.id, p.group]));
    const used = new Set<number>();
    next.spot = shuffle(next.order.filter((id) => next.ratings[id] === 'say'), next.seed + 99)
      .filter((id) => {
        const g = groupOf.get(id)!;
        if (used.has(g)) return false;
        used.add(g);
        return true;
      })
      .slice(0, SPOT_COUNT);
  }
  return next;
}

/** passed = the typed answer matched. "I can't" is false. */
export function answerSpot(state: CheckState, phraseId: string, passed: boolean): CheckState {
  expect(state, 'spot', phraseId);
  return { ...state, spotResults: { ...state.spotResults, [phraseId]: passed } };
}

/** Sort every built-in phrase into a card, and lock the check. */
export function finishCheck(state: CheckState, phrases: readonly Phrase[], now: Date): { state: CheckState; cards: Card[] } {
  if (state.finished) throw new Error('The starting check is finished and locked.');
  if (nextStep(state).kind !== 'done') throw new Error('The starting check is not complete.');
  const builtIn = phrases.filter((p) => p.group > 0);
  const newInGroup = new Map<number, number>();
  for (const p of builtIn) {
    if (state.ratings[p.id] === 'new') newInGroup.set(p.group, (newInGroup.get(p.group) ?? 0) + 1);
  }
  const cards = builtIn.map((p): Card => {
    const rating = state.ratings[p.id];
    if (rating === 'new') return createCard(p.id, now, 'new');
    if (rating === 'understand') return createCard(p.id, now, 'understand');
    if (rating === 'say') {
      const passed = state.spotResults[p.id];
      // Passed: it has been typed once, so it enters review as Recall.
      if (passed === true) return applyAnswer(createCard(p.id, now, 'understand', 'keyboard'), true, 'keyboard', now);
      if (passed === false) return createCard(p.id, now, 'understand');
      return createCard(p.id, now, 'understand', 'keyboard');
    }
    return createCard(p.id, now, (newInGroup.get(p.group) ?? 0) >= 4 ? 'new' : 'understand');
  });
  return { state: { ...state, finished: true }, cards };
}
