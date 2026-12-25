import { describe, expect, it } from 'vitest';
import { answerSpot, finishCheck, nextStep, rate, startCheck, type CheckRating, type CheckState } from '../src/check';
import { FAKE } from './fixtures';

const now = new Date(2027, 0, 4, 9);
const group = (id: string) => FAKE.find((p) => p.id === id)!.group;

function rateAll(pick: (id: string) => CheckRating): CheckState {
  let s = startCheck(FAKE, 7);
  for (const id of s.order) s = rate(s, id, pick(id), FAKE);
  return s;
}

describe('starting check', () => {
  it('samples 6 of 10 per group, shuffled and repeatable', () => {
    const s = startCheck(FAKE, 7);
    expect(new Set(s.order).size).toBe(60);
    for (let g = 1; g <= 10; g++) expect(s.order.filter((id) => group(id) === g)).toHaveLength(6);
    expect(s.order).not.toEqual([...s.order].sort());
    expect(startCheck(FAKE, 7)).toEqual(s);
  });
  it('resumes from saved state', () => {
    let s = startCheck(FAKE, 7);
    s = rate(s, s.order[0]!, 'say', FAKE);
    expect(nextStep(JSON.parse(JSON.stringify(s)) as CheckState)).toEqual({ kind: 'rate', phraseId: s.order[1] });
  });
  it('spot checks 6 from different groups', () => {
    const s = rateAll(() => 'say');
    expect(new Set(s.spot!.map(group)).size).toBe(6);
  });
  it('skips the spot check when nothing was "I can say it"', () => {
    expect(nextStep(rateAll(() => 'new'))).toEqual({ kind: 'done' });
  });
  it('sorts every row of the table, then locks', () => {
    // Group 1: 4 New. Group 2: 3 New. Group 3: Understand. Others: I can say it.
    const counts = new Map<number, number>();
    let s = rateAll((id) => {
      const g = group(id);
      const n = counts.get(g) ?? 0;
      counts.set(g, n + 1);
      if ((g === 1 && n < 4) || (g === 2 && n < 3)) return 'new';
      return g <= 3 ? 'understand' : 'say';
    });
    const [pass, ...rest] = s.spot!;
    const fail = rest[0]!;
    s = answerSpot(s, pass!, true);
    for (const id of rest) s = answerSpot(s, id, false);
    const done = finishCheck(s, FAKE, now);
    expect(done.cards).toHaveLength(100);
    const card = (id: string) => done.cards.find((c) => c.phraseId === id)!;
    const ratedAs = (r: CheckRating) => s.order.find((id) => s.ratings[id] === r)!;
    const unshown = (g: number) => FAKE.find((p) => p.group === g && !s.order.includes(p.id))!.id;

    expect(card(ratedAs('new')).stage).toBe('new');
    expect(card(ratedAs('understand')).stage).toBe('understand');
    expect(card(pass!)).toMatchObject({ stage: 'recall', mode: 'keyboard', confirmed: true, introducedAt: now });
    expect(card(fail)).toMatchObject({ stage: 'understand', mode: 'tiles', introducedAt: null });
    const unchecked = s.order.find((id) => s.ratings[id] === 'say' && !s.spot!.includes(id))!;
    expect(card(unchecked)).toMatchObject({ stage: 'understand', mode: 'keyboard', confirmed: false });
    expect(card(unshown(1)).stage).toBe('new');
    expect(card(unshown(2)).stage).toBe('understand');

    expect(done.state.finished).toBe(true);
    expect(() => finishCheck(done.state, FAKE, now)).toThrow(/locked/);
    expect(() => rate(done.state, s.order[0]!, 'new', FAKE)).toThrow(/locked/);
    expect(() => answerSpot(done.state, pass!, false)).toThrow(/locked/);
  });
  it('cannot finish early', () => {
    expect(() => finishCheck(startCheck(FAKE, 1), FAKE, now)).toThrow(/not complete/);
  });
});
