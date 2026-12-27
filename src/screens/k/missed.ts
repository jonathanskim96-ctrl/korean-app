import { missedQuestions, rowsToday } from '../../course2/session';
import type { Curriculum, KRow } from '../../course2/types';
import type { LessonProgress } from '../../course';
import { decompose } from '../../hangul/jamo';
import { button, el, withKorean, type App } from '../../ui';
import { keepsFocus } from '../../letters/tap';
import { NO_SOUND, VOICE_NOTES } from './exercise';

/**
 * What was missed in the checks answered from sound, which show no answer while they are being taken. It is
 * read from the sitting's saved first answers, so it is the same after a reload.
 */

export interface Miss { answer: string; typed: string; english?: string }

export function soundMisses(curriculum: Curriculum, sitting: Pick<KRow, 'lessonId' | 'answers'>): Miss[] {
  return missedQuestions(curriculum, sitting).map(({ question: q, typed }) => (
    { answer: q.korean, typed, ...(q.english ? { english: q.english } : {}) }));
}

/** Every miss of every sitting worked on today, each once. */
export function todaysMisses(curriculum: Curriculum, rows: readonly LessonProgress[], today: string): Miss[] {
  const all = rowsToday(rows, today).flatMap((r) => (r.k ? soundMisses(curriculum, r.k) : []));
  return [...new Map(all.map((m) => [`${m.answer}|${m.typed}`, m])).values()];
}

/** Only whole blocks are spoken: a lone letter would be read by its name. */
const speakable = (text: string) => [...text].every((ch) => ch === ' ' || !!decompose(ch));

export function missedList(
  app: App, misses: readonly Miss[], play: (text: string) => Promise<'clip' | 'device' | 'unavailable' | 'stopped'>,
): Node[] {
  if (!misses.length) return [];
  const silence = el('p', { className: 'notice', textContent: NO_SOUND, hidden: true });
  let source: 'clip' | 'device' | null = null;
  const row = (label: string, text: string) => {
    const nodes: Node[] = [el('div', {}, el('p', { className: 'soft', textContent: label }),
      el('p', { lang: 'ko', className: 'ko', textContent: text }))];
    const from = speakable(text) ? app.audio.source(text) : null;
    if (from) {
      source ??= from;
      const b = keepsFocus(button('▶ Play', async () => {
        b.setAttribute('aria-busy', 'true');
        silence.hidden = true;
        const played = await play(text).catch(() => 'unavailable' as const);
        b.removeAttribute('aria-busy');
        if (played !== 'unavailable') return;
        silence.hidden = false;
        b.after(silence);
        app.announce(NO_SOUND);
      }));
      b.setAttribute('aria-label', `Play ${text}${label === 'Yours' ? ', your answer' : ''}`);
      nodes.push(b);
    }
    return el('div', { className: 'k-miss-row' }, ...nodes);
  };
  const cards = misses.map((miss) => el('li', { className: 'card' },
    row('Answer', miss.answer),
    ...(miss.english ? [el('p', {}, ...withKorean(miss.english))] : []),
    miss.typed ? row('Yours', miss.typed) : el('p', { className: 'soft', textContent: "Yours: I don't know" })));
  return [el('h2', { textContent: 'What you missed' }),
    ...(source ? [el('p', { className: 'soft k-note', textContent: VOICE_NOTES[source] })] : []),
    el('ul', { className: 'k-misses' }, ...cards), silence];
}
