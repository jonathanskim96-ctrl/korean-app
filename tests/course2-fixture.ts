// A tiny made-up curriculum for tests. Not real lesson content, though it is shaped like it.
import type { Curriculum, Item, Question, TaughtUnit } from '../src/course2/types';

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;

const letter = (id: string, unit: TaughtUnit, hint: string, syllable: string): Item =>
  ({ ...meta, id, kind: 'letter', unit, korean: unit, english: '', accepted: [], hint, syllables: [syllable] });
const word = (id: string, korean: string, english: string): Item =>
  ({ ...meta, id, kind: 'word', korean, english, accepted: [] });
const spell = (korean: string, unpracticed = false): Question =>
  ({ key: `q-${korean}`, korean, accepted: [], ...(unpracticed ? { unpracticed: true } : {}) });

export const FIXTURE_CURRICULUM: Curriculum = {
  items: [
    letter('kl-01', 'ㅇ', 'Silent at the start of a syllable', '아'),
    letter('kl-02', 'ㅏ', 'As in "father"', '아'),
    letter('kl-03', 'ㅣ', 'As in "see"', '이'),
    letter('kl-04', 'ㅗ', 'Round your lips', '오'),
    letter('kl-05', 'ㅜ', 'As in "moon"', '우'),
    word('kw-1-001', '아이', 'child'),
    word('kw-1-002', '오이', 'cucumber'),
  ],
  lessons: [
    {
      id: 's1-01', stage: 1, title: 'First letters', type: 'letters', units: ['ㅇ', 'ㅏ', 'ㅣ', 'ㅗ', 'ㅜ'],
      items: ['kl-01', 'kl-02', 'kl-03', 'kl-04', 'kl-05', 'kw-1-001', 'kw-1-002'],
      syllables: ['아', '이', '오', '우'], pages: ['A made-up explanation page.'], earSets: [],
    },
    {
      id: 's1-02', stage: 1, title: 'Test check', type: 'check', units: [], items: [], syllables: [], pages: [],
      earSets: [], checkId: 'test-check',
    },
  ],
  checks: [
    {
      id: 'test-check',
      parts: [{ id: 'spell', mode: 'spell', count: 2, need: 2, pool: [spell('아'), spell('이'), spell('우아', true), spell('이오', true)] }],
      words: { ids: ['kw-1-001', 'kw-1-002'], everPassed: 1, learnedNow: 0.9 },
    },
  ],
};
