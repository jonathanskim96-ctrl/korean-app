import { afterEach, describe, expect, it, vi } from 'vitest';
import { entersNext, withKorean } from '../src/ui';

/** Small rules behind the screens. The screens themselves are tested in the browser (audit.spec.ts). */

afterEach(() => { vi.unstubAllGlobals(); });

describe('marking Korean inside English', () => {
  const pieces = (text: string) => {
    vi.stubGlobal('document', {
      createElement: (tag: string) => ({ tag, append() {} }),
      createTextNode: (textContent: string) => ({ textContent }),
    });
    return withKorean(text) as unknown as { tag?: string; lang?: string; className?: string; textContent: string }[];
  };

  it('marks each Hangul run, and the pieces join back to the input', () => {
    const texts = [
      'To her: "Me, I like 커피." Use 이 here.', '은/는 and 이/가', '나는 커피가 좋아.', 'No Korean at all.', '', 'ㅏ and 아',
      '<b>물</b> & "빵"',
    ];
    for (const text of texts) expect(pieces(text).map((p) => p.textContent).join(''), text).toBe(text);
    const marked = pieces('은/는 and 이/가').filter((p) => p.tag);
    expect(marked.map((p) => [p.tag, p.lang, p.textContent, p.className])).toEqual(
      ['은', '는', '이', '가'].map((t) => ['span', 'ko', t, undefined]));
    expect(pieces('No Korean at all.').some((p) => p.tag)).toBe(false);
  });
});

describe('Enter after an answer', () => {
  const enter = {
    key: 'Enter', repeat: false, isComposing: false, keyCode: 13, defaultPrevented: false,
    altKey: false, ctrlKey: false, metaKey: false, shiftKey: false,
  };

  it('goes on only for a fresh, plain Enter outside a control, a moment after the feedback', () => {
    expect(entersNext(enter, 300, false)).toBe(true);
    expect(entersNext(enter, 299, false)).toBe(false);
    expect(entersNext(enter, 5000, true)).toBe(false);
    const not = [
      { key: ' ' }, { repeat: true }, { isComposing: true }, { keyCode: 229 }, { defaultPrevented: true },
      { altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true },
    ];
    for (const change of not) expect(entersNext({ ...enter, ...change }, 5000, false), JSON.stringify(change)).toBe(false);
  });
});
