import { describe, expect, it } from 'vitest';
import type { FlashMarks } from '../src/db';
import { markKey, pickRound, Round, ROUND_SIZE } from '../src/flashcards/round';

const cards = (n: number, prefix = 'c') => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}` }));
const ids = (list: { id: string }[]) => list.map((c) => c.id).sort();

describe('choosing a round', () => {
  const all = [...cards(5, 'got'), ...cards(10, 'new'), ...cards(8, 'learn')];
  const marks: FlashMarks = Object.fromEntries([
    ...cards(8, 'learn').map((c, i) => [markKey(c.id, 'ke'), { got: false, at: 100 + i }] as const),
    // got0 was got longest ago
    ...cards(5, 'got').map((c, i) => [markKey(c.id, 'ke'), { got: true, at: i + 1 }] as const),
  ]);

  it('takes still learning, then unseen, then the longest-ago got, up to 20', () => {
    expect(ROUND_SIZE).toBe(20);
    const round = pickRound(all, marks, 'ke', 1);
    expect(ids(round)).toEqual(ids([...cards(8, 'learn'), ...cards(10, 'new'), { id: 'got0' }, { id: 'got1' }]));
  });

  it('tracks each direction on its own', () => {
    expect(ids(pickRound(all, marks, 'ek', 1))).toEqual(ids(all.slice(0, 20)));
  });

  it('shuffles the same way for the same seed, and takes a short deck whole', () => {
    expect(pickRound(all, marks, 'ke', 7)).toEqual(pickRound(all, marks, 'ke', 7));
    expect(pickRound(all, marks, 'ke', 7)).not.toEqual(pickRound(all, marks, 'ke', 8));
    expect(ids(pickRound(cards(3), {}, 'ke', 1))).toEqual(['c0', 'c1', 'c2']);
    expect(pickRound([], {}, 'ke', 1)).toEqual([]);
  });
});

describe('a round', () => {
  const run = (round: Round<{ id: string }>, got: boolean) => {
    const seen = { id: round.current()!.id, first: round.isFirst() };
    round.answer(got);
    return seen;
  };

  it('brings a missed card back three places later, and ends when every card is got', () => {
    const round = new Round(cards(6));
    expect(run(round, false)).toEqual({ id: 'c0', first: true });
    const rest = [];
    while (round.current()) rest.push(run(round, true));
    expect(rest.map((s) => s.id)).toEqual(['c1', 'c2', 'c3', 'c0', 'c4', 'c5']);
    expect(rest.map((s) => s.first)).toEqual([true, true, true, false, true, true]);
    expect(round.isFirst()).toBe(false);
  });

  it('puts it at the end when fewer cards are left', () => {
    const round = new Round(cards(2));
    run(round, false);
    expect(round.current()!.id).toBe('c1');
    run(round, true);
    expect(round.current()!.id).toBe('c0');
    run(round, false); // the only card comes straight back
    expect(round.current()!.id).toBe('c0');
    run(round, true);
    expect(round.current()).toBeUndefined();
  });

  it('drops a hidden card', () => {
    const round = new Round(cards(2));
    round.drop();
    expect(round.current()!.id).toBe('c1');
    round.drop();
    expect(round.current()).toBeUndefined();
  });
});
