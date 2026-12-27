import { unitPhrases } from '../course';
import { allResults } from '../course2/position';
import { canRead, taughtUnits } from '../course2/taught';
import type { Curriculum, Item } from '../course2/types';
import { dayKey, weekStart } from '../dates';
import type { TalkRecord } from '../db';
import { PHRASES } from '../data/phrases';
import type { Card } from '../schedule';
import { shuffle } from '../random';
import type { Phrase } from '../types';
import { button, el, korean, loadItems, once, trySave, withKorean, type App, type Screen } from '../ui';
import { ASKED, HIDDEN, saidNote } from './reading';

const RECENT = 6;

/**
 * Up to three casual phrases (never single words) that have been introduced, from the built-ins unless a
 * pool is given. The wanted group comes first, so others are borrowed only when it has fewer than three;
 * within each, lines offered recently come last.
 */
export function pickLines(
  cards: readonly Card[], talks: readonly TalkRecord[], hidden: ReadonlySet<string>, group: number, seed: number,
  pool: readonly Phrase[] = PHRASES,
): Phrase[] {
  const card = new Map(cards.map((c) => [c.phraseId, c]));
  const recent = new Set(talks.slice(-RECENT).map((t) => t.phraseId));
  const rank = (p: Phrase) => (p.group === group ? 0 : 2) + (recent.has(p.id) ? 1 : 0);
  const usable = pool.filter((p) => {
    const c = card.get(p.id);
    return p.style === 'C' && p.kind !== 'word' && !hidden.has(p.id) && !!c && c.introducedAt !== null
      && (c.stage === 'understand' || c.stage === 'recall');
  });
  return shuffle(usable, seed).sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}

/**
 * The new course's lines: items marked as lines that are casual, readable with the letters taught, and can be
 * heard. There may be none. Lines offered recently come last.
 */
export function pickCourseLines(
  items: readonly Item[], taught: ReadonlySet<string>, talks: readonly TalkRecord[], hidden: ReadonlySet<string>,
  playable: (text: string) => boolean, seed: number,
): Item[] {
  const recent = new Set(talks.slice(-RECENT).map((t) => t.phraseId));
  const usable = items.filter((i) => i.line && i.politeness === 'C' && !hidden.has(i.id)
    && canRead(i.korean, taught) && playable(i.korean));
  return shuffle(usable, seed).sort((a, b) => Number(recent.has(a.id)) - Number(recent.has(b.id))).slice(0, 3);
}

const VOICE_WAIT = 1500;

/** Today's choice of the new course's lines, from what is saved now. */
export async function courseLines(app: App, course: Curriculum, wait = true): Promise<Item[]> {
  const [items, progress, talks] = await Promise.all([loadItems(app), app.db.getProgress(), app.db.getTalks()]);
  const taught = taughtUnits(course, allResults(progress));
  const seed = Number(dayKey(app.now()).replace(/-/g, ''));
  const pick = (playable: (text: string) => boolean) =>
    pickCourseLines(course.items, taught, talks, items.hidden, playable, seed);
  // Voices can load after the page. Waited for only when there is a line that one could say.
  if (wait && !app.voice.available() && pick(() => true).length) {
    await new Promise<void>((done) => {
      const timer = setTimeout(done, VOICE_WAIT);
      app.voice.whenAvailable(() => {
        clearTimeout(timer);
        done();
      });
    });
  }
  return pick((text) => app.audio.source(text) !== null);
}

/** `onChoose(null)` means the chosen line was hidden. */
export function lineChoices(
  app: Pick<App, 'announce'>, lines: readonly Phrase[], onChoose: (id: string | null) => void,
  onSoundsOff: (id: string) => Promise<unknown>,
  onPlay?: (phrase: Phrase) => unknown,
): HTMLFieldSetElement {
  const list = el('fieldset', {}, el('legend', { textContent: 'Choose one to say to her' }));
  /** Clear this page's confirmations, including one that came with the page. */
  const unsay = () => {
    for (const note of list.closest('section')?.querySelectorAll(':scope > p.notice') ?? []) {
      const text = note.textContent ?? '';
      if (note.classList.contains('said') || text.startsWith(HIDDEN) || text.startsWith(ASKED)) note.remove();
    }
  };
  list.append(...lines.map((p) => {
    const radio = el('input', { type: 'radio', name: 'line', value: p.id });
    radio.addEventListener('change', () => { unsay(); onChoose(p.id); });
    const line = korean(p.korean, 'span');
    line.id = `line-${p.id}`;
    const run = once();
    const off = button('This sounds off', () => run(async () => {
      if (!await trySave(app, off, () => onSoundsOff(p.id))) return;
      if (radio.checked) onChoose(null);
      row.remove();
      unsay();
      const note = saidNote(HIDDEN);
      list.before(note); // under the page's heading
      app.announce(HIDDEN);
      const next = list.querySelector('input');
      if (next) next.focus();
      else {
        const none = el('p', { tabIndex: -1, textContent: 'No casual phrases are ready yet.' });
        list.replaceWith(none);
        none.focus();
      }
      note.scrollIntoView({ block: 'nearest' }); // it may be above a short screen
    }));
    off.setAttribute('aria-describedby', line.id); // says which line this button is for
    const row = el('div', { className: 'line-choice' },
      el('label', { className: 'choice card' }, radio,
        el('span', {}, line, el('br'), el('span', { className: 'soft' }, ...withKorean(p.cue)))),
      off);
    if (onPlay) {
      const play = button('Play', () => onPlay(p));
      play.setAttribute('aria-describedby', line.id);
      off.before(play);
    }
    return row;
  }));
  return list;
}

export const lineScreen: Screen = async (app, root) => {
  const { db } = app;
  const items = await loadItems(app);
  const now = app.now();
  const course = app.course;
  const firstUse = (await db.getSetting<string>('firstUse')) ?? dayKey(now);
  const [y, m, d] = firstUse.split('-').map(Number);
  const weeks = Math.round((weekStart(now).getTime() - weekStart(new Date(y!, m! - 1, d)).getTime()) / (7 * 86_400_000));
  const group = ((weeks % 10) + 10) % 10 + 1;
  const lines = course
    ? (await courseLines(app, course)).map((i) => items.byId.get(i.id)!)
    : pickLines(await db.getCards(), await db.getTalks(), items.hidden, group,
      Number(dayKey(now).replace(/-/g, '')), [...PHRASES, ...unitPhrases(app.units)]);

  const run = once();
  let chosen: string | null = null;
  const done: HTMLButtonElement = button('Done', () => run(async () => {
    if (!chosen) return;
    const talk = { day: dayKey(app.now()), phraseId: chosen, used: null };
    if (await trySave(app, done, () => db.addTalk(talk))) app.go('home', 'Line saved. Say it to her when it fits.');
  }), 'primary');
  done.disabled = true;

  const options = lineChoices(app, lines, (id) => { chosen = id; done.disabled = !id; }, async (id) => {
    await db.putItem({ ...items.record(id), hidden: true, hiddenAt: Date.now() });
    items.hidden.add(id);
  }, course ? (phrase) => app.audio.play(phrase.korean) : undefined);
  // In the list, so it goes when the last line is hidden.
  if (course) options.append(el('p', { className: 'soft', textContent: 'The voice is not checked by a fluent speaker.' }));

  root.append(
    el('h1', { tabIndex: -1, textContent: "Today's line" }),
    lines.length ? options : el('p', { textContent: 'No casual phrases are ready yet.' }),
    button('Add something she fixed', () => app.go('fixes')),
    done,
    button('Skip today', () => app.go('home')));
};
