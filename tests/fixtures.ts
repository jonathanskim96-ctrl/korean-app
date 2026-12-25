import type { Phrase } from '../src/types';

export function phrase(id: string, group: number, korean: string, extra: Partial<Phrase> = {}): Phrase {
  return {
    id, group, pattern: `g${group}`, korean, cue: 'cue', style: 'C', level: 1,
    source: 'AI-written', status: 'unchecked', accepted: [], wrongStyle: [], ...extra,
  };
}

/** 100 made-up phrases, 10 per group. */
export const FAKE: Phrase[] = Array.from({ length: 100 }, (_, i) =>
  phrase(`p${String(i + 1).padStart(3, '0')}`, Math.floor(i / 10) + 1, `가${i} 나${i}.`));
