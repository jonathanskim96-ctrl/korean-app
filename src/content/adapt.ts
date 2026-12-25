import type { Phrase } from '../types';
import type { Unit, UnitItem, WordItem } from './types';

/** A unit item in the shape that cards, the judge, and tiles use. */
export function toPhrase(unit: Unit, item: UnitItem): Phrase {
  return {
    id: item.id, group: unit.number, pattern: unit.mainPattern, korean: item.korean, cue: item.cue,
    style: item.politeness, level: item.level, source: item.source, status: item.status,
    accepted: [...item.accepted], wrongStyle: [...(item.wrongStyle ?? [])], kind: item.kind,
  };
}

/** A word's example phrase, for practice only. It never gets a card. */
export function examplePhrase(unit: Unit, item: WordItem): Phrase {
  const { example } = item;
  return {
    id: `${item.id}-example`, group: unit.number, pattern: unit.mainPattern, korean: example.korean,
    cue: example.english, style: example.politeness, level: example.level, source: example.source,
    status: example.status, accepted: [...example.accepted], wrongStyle: [], kind: 'phrase',
  };
}
