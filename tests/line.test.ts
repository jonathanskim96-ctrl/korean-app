import { describe, expect, it } from 'vitest';
import { PHRASES } from '../src/data/phrases';
import type { TalkRecord } from '../src/db';
import { createCard, type Card } from '../src/schedule';
import { pickLines } from '../src/screens/line';
import type { Stage } from '../src/types';

const NOW = new Date(2027, 0, 4, 12);
const GROUP1 = ['p001', 'p002', 'p003', 'p005', 'p006', 'p010'];
const SEEDS = Array.from({ length: 40 }, (_, i) => 20270104 + i);
const casualElsewhere = PHRASES.filter((p) => p.style === 'C' && p.group !== 1).map((p) => p.id);

const card = (id: string, stage: Stage = 'understand', introduced = true): Card =>
  ({ ...createCard(id, NOW, stage), introducedAt: introduced ? NOW : null });
const talked = (...ids: string[]): TalkRecord[] => ids.map((phraseId, i) => ({ id: i + 1, day: '2027-01-03', phraseId, used: null }));
const pick = (cards: Card[], seed: number, talks: TalkRecord[] = [], hidden: string[] = []) =>
  pickLines(cards, talks, new Set(hidden), 1, seed).map((p) => p.id).sort();

describe("Today's line", () => {
  it('never offers a card that has not been introduced', () => {
    const cards = [card('p001'), card('p002', 'understand', false), card('p003', 'recall', false)];
    for (const seed of SEEDS) expect(pick(cards, seed)).toEqual(['p001']);
  });

  it('never offers polite, honorific, hidden, used, or new cards', () => {
    const polite = PHRASES.find((p) => p.style === 'P')!.id;
    const honorific = PHRASES.find((p) => p.style === 'H')!.id;
    const cards = [
      card(polite), card(honorific), card('p001'), card('p002', 'used'), card('p003', 'new'), card('p005', 'recall'),
    ];
    for (const seed of SEEDS) expect(pick(cards, seed, [], ['p001'])).toEqual(['p005']);
  });

  it('gives nothing when nothing is eligible', () => {
    expect(pick([], 1)).toEqual([]);
    expect(pick(GROUP1.map((id) => card(id, 'understand', false)), 1)).toEqual([]);
  });

  it('gives exactly the one or two that are eligible', () => {
    const waiting = ['p003', 'p005', 'p006'].map((id) => card(id, 'understand', false));
    for (const seed of SEEDS) {
      expect(pick([card('p001'), ...waiting], seed)).toEqual(['p001']);
      expect(pick([card('p001'), card('p002', 'recall'), ...waiting], seed)).toEqual(['p001', 'p002']);
    }
  });

  it("stays in this week's group when it has three, even if they are recent", () => {
    const cards = [...['p001', 'p002', 'p003'], ...casualElsewhere].map((id) => card(id));
    for (const seed of SEEDS) {
      expect(pick(cards, seed, talked('p001', 'p002', 'p003'))).toEqual(['p001', 'p002', 'p003']);
    }
  });

  it('borrows one when the group has only two', () => {
    const cards = ['p001', 'p002', ...casualElsewhere].map((id) => card(id));
    for (const seed of SEEDS) {
      const ids = pick(cards, seed, talked('p001', 'p002'));
      expect(ids).toHaveLength(3);
      expect(ids).toEqual(expect.arrayContaining(['p001', 'p002']));
      expect(ids.filter((id) => casualElsewhere.includes(id))).toHaveLength(1);
    }
  });

  it('prefers lines not offered recently when the group has more than three', () => {
    const cards = GROUP1.map((id) => card(id));
    for (const seed of SEEDS) {
      expect(pick(cards, seed, talked('p001', 'p002', 'p003'))).toEqual(['p005', 'p006', 'p010']);
    }
  });
});
