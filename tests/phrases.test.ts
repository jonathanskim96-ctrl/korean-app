import { describe, expect, it } from 'vitest';
import plan from './data/phrase-table.md?raw';
import { PHRASES } from '../src/data/phrases';
import { normalize } from '../src/judge';

interface PlanRow {
  id: string;
  group: number;
  pattern: string;
  korean: string;
  cue: string;
  style: string;
  level: number;
}

function readPlan(): PlanRow[] {
  const rows: PlanRow[] = [];
  let group = 0;
  let pattern = '';
  let inSection = false;
  for (const line of plan.split(/\r?\n/)) {
    if (line.startsWith('## ')) inSection = line.startsWith('## 6.');
    if (!inSection) continue;
    const heading = /^### Group (\d+): (.+)$/.exec(line);
    if (heading) {
      group = Number(heading[1]);
      pattern = heading[2]!;
      continue;
    }
    const cells = line.split('|').map((cell) => cell.trim());
    if (!/^\d+$/.test(cells[1] ?? '')) continue;
    rows.push({
      id: `p${cells[1]!.padStart(3, '0')}`,
      group,
      pattern,
      korean: cells[2]!,
      cue: cells[3]!,
      style: cells[4]!,
      level: Number(cells[5]),
    });
  }
  return rows;
}

describe('phrases', () => {
  it('has 100 phrases, 10 in each of 10 groups', () => {
    expect(PHRASES).toHaveLength(100);
    for (let group = 1; group <= 10; group++) {
      expect(PHRASES.filter((p) => p.group === group), `group ${group}`).toHaveLength(10);
    }
  });

  it('has ids p001 to p100 in order, and unique Korean', () => {
    expect(PHRASES.map((p) => p.id)).toEqual(
      Array.from({ length: 100 }, (_, i) => `p${String(i + 1).padStart(3, '0')}`),
    );
    expect(new Set(PHRASES.map((p) => normalize(p.korean))).size).toBe(100);
  });

  it('matches the phrase table exactly', () => {
    const rows = PHRASES.map(({ id, group, pattern, korean, cue, style, level }) => ({
      id, group, pattern, korean, cue, style, level,
    }));
    expect(rows).toEqual(readPlan());
  });

  it('is labeled as AI-written and unchecked', () => {
    for (const p of PHRASES) {
      expect([p.source, p.status], p.id).toEqual(['AI-written', 'unchecked']);
    }
  });

  it('has no empty fields', () => {
    for (const p of PHRASES) {
      for (const text of [p.pattern, p.korean, p.cue, ...p.accepted, ...p.wrongStyle]) {
        expect(normalize(text), p.id).not.toBe('');
      }
      expect(p.accepted.length, p.id).toBeGreaterThan(0);
      expect(p.wrongStyle.length, p.id).toBeGreaterThanOrEqual(1);
      expect(p.wrongStyle.length, p.id).toBeLessThanOrEqual(3);
    }
  });

  it('never repeats an answer within a phrase', () => {
    for (const p of PHRASES) {
      const accepted = [p.korean, ...p.accepted].map(normalize);
      const wrong = p.wrongStyle.map(normalize);
      expect(new Set(accepted).size, `${p.id} accepted`).toBe(accepted.length);
      expect(new Set(wrong).size, `${p.id} wrongStyle`).toBe(wrong.length);
    }
  });

  it('never lists a wrong-style sentence as a right answer', () => {
    for (const p of PHRASES) {
      const right = new Set([p.korean, ...p.accepted].map(normalize));
      expect(p.wrongStyle.filter((text) => right.has(normalize(text))), p.id).toEqual([]);
    }
  });

  it('keeps every right answer in the politeness of its style', () => {
    for (const p of PHRASES) {
      for (const text of [p.korean, ...p.accepted]) {
        // Polite answers end in 요 or a formal -ㅂ니다. Casual answers end in neither.
        const polite = p.style !== 'C';
        expect(/(요|습니다|합니다)$/.test(normalize(text)), `${p.id}: ${text}`).toBe(polite);
        if (!polite) expect(normalize(text).endsWith('니다'), `${p.id}: ${text}`).toBe(false);
      }
    }
  });
});
