import { describe, expect, test } from 'vitest';
import type { Curriculum } from '../src/course2/types';
import { press } from '../src/hangul/input';
import { unitsOf } from '../src/hangul/jamo';
import { canType, LAYOUT, SHIFTED } from '../src/letters/keyboard';
import { keysOf, letterTiles } from '../src/letters/tiles';
import { practiceSet } from '../src/screens/k/practice';
import { FIXTURE_CURRICULUM } from './course2-fixture';

const build = (keys: readonly string[]) => keys.reduce(press, '');
const set = (letters: string) => new Set([...letters]);
const onKeyboard = [...LAYOUT.flat().map(([, letter]) => letter), ...Object.values(SHIFTED)];

describe('the keyboard layout', () => {
  test('has ten keys at most in a row, and every letter once', () => {
    expect(LAYOUT.map((row) => row.length)).toEqual([10, 9, 7]);
    expect(new Set(onKeyboard).size).toBe(33);
  });
  test('a letter is typable once taught at the start, as a vowel, or as a final', () => {
    expect(canType('ㄴ', new Set(['ㄴ']))).toBe(true);
    expect(canType('ㄴ', new Set(['-ㄴ']))).toBe(true);
    expect(canType('ㄴ', new Set(['ㅁ']))).toBe(false);
  });
});

describe('letter tiles', () => {
  test('pressing the keys of any syllable builds it, using only keyboard letters', () => {
    const wrong: string[] = [];
    for (let code = 0xac00; code <= 0xd7a3; code++) {
      const ch = String.fromCharCode(code);
      const keys = keysOf(ch);
      if (build(keys) !== ch || !keys.every((k) => onKeyboard.includes(k))) wrong.push(ch);
    }
    expect(wrong).toEqual([]);
  });
  test('words build across syllables, and spaces and punctuation have no tile', () => {
    for (const word of ['아기', '음악', '읽어', '없어요', '각시', '왜', '아빠']) expect(build(keysOf(word))).toBe(word);
    expect(keysOf('아, 이.')).toEqual(['ㅇ', 'ㅏ', 'ㅇ', 'ㅣ']);
    expect(keysOf('과')).toEqual(['ㄱ', 'ㅗ', 'ㅏ']);
  });
  test('wrong tiles are taught similar sounds first', () => {
    const taught = set('ㄱㅋㄲㄷㅏㅣㅗㅓ');
    for (let seed = 0; seed < 50; seed++) {
      const { answer, tiles } = letterTiles('고', taught, seed);
      const extra = [...tiles];
      for (const key of answer) extra.splice(extra.indexOf(key), 1);
      expect(extra.length).toBe(2 + (seed % 2));
      // Exactly ㅋ, ㄲ, and ㅓ sound like ㄱ or ㅗ. Any two or three of them come before anything else.
      for (const key of extra) expect(['ㅋ', 'ㄲ', 'ㅓ']).toContain(key);
    }
  });
  test('wrong tiles are always taught', () => {
    const taught = set('ㅇㅏㅣㅗㅜ');
    for (let seed = 0; seed < 100; seed++) {
      for (const target of ['아', '아이', '오우']) {
        const { answer, tiles } = letterTiles(target, taught, seed);
        for (const tile of tiles) expect(taught.has(tile)).toBe(true);
        expect(tiles.length).toBeGreaterThan(answer.length);
      }
    }
  });
  test('the order of the tiles gives nothing away', () => {
    const taught = set('ㅇㅏㅣㅗㅜ');
    const runs = 4000;
    let vowelFirst = 0; // ㅏ left of ㅇ, which reads in the wrong order
    const second = { consonant: 0, all: 0 };
    for (let seed = 0; seed < runs; seed++) {
      const { tiles } = letterTiles('아', taught, seed);
      if (tiles.indexOf('ㅏ') < tiles.indexOf('ㅇ')) vowelFirst++;
      if (tiles.length === 4) {
        second.all++;
        if (tiles[1] === 'ㅇ') second.consonant++;
      }
    }
    expect(vowelFirst / runs).toBeGreaterThan(0.45);
    expect(vowelFirst / runs).toBeLessThan(0.55);
    expect(second.consonant / second.all).toBeGreaterThan(0.2);
    expect(second.consonant / second.all).toBeLessThan(0.3);
  });
  test('the same seed gives the same tiles, and nothing taught gives only the answer', () => {
    expect(letterTiles('아', set('ㅇㅏㅣㅗ'), 7)).toEqual(letterTiles('아', set('ㅇㅏㅣㅗ'), 7));
    expect(letterTiles('아', new Set(), 1).tiles.sort()).toEqual(['ㅇ', 'ㅏ'].sort());
  });
});

describe('what practice covers', () => {
  test('the letters and syllables of the made-up course', () => {
    const { taught, syllables } = practiceSet(FIXTURE_CURRICULUM);
    expect([...taught].sort()).toEqual([...'ㅇㅏㅣㅗㅜ'].sort());
    expect(syllables).toEqual(['아', '이', '오', '우']);
  });
  test('lessons after the fifth, and syllables with untaught letters, are left out', () => {
    const [first] = FIXTURE_CURRICULUM.lessons;
    const course: Curriculum = {
      ...FIXTURE_CURRICULUM,
      lessons: [{ ...first!, syllables: ['아', '가'] }, { ...first!, id: 's1-06', units: ['ㄱ'], syllables: ['고'] }],
    };
    const { taught, syllables } = practiceSet(course);
    expect(taught.has('ㄱ')).toBe(false);
    for (const s of syllables) expect(unitsOf(s).every((u) => taught.has(u))).toBe(true);
    expect(syllables).not.toContain('가');
    expect(syllables).not.toContain('고');
  });
  test('an empty course has nothing to practice', () => {
    expect(practiceSet({ items: [], lessons: [], checks: [] }).syllables).toEqual([]);
  });
});
