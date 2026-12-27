import { CURRICULUM } from '../../course2/content';
import { allResults, position } from '../../course2/position';
import { isLearned } from '../../course2/steps';
import type { Curriculum, Item, LessonDef, Result, SoundSet } from '../../course2/types';
import { SOUND_SETS } from '../../hangul/sounds';
import type { Card } from '../../schedule';
import { button, el, withKorean, type App } from '../../ui';

/** Where the learner is in the new course. Counts of what was gained, with no scores or shares. */

export const lessonNumber = (lesson: LessonDef): number => Number(lesson.id.split('-')[1]);

/** Said after the last lesson that is written. A later stage's first lesson then appears by itself. */
export function stageDone(course: Curriculum): { title: string; text: string } {
  const stage = course.lessons.at(-1)?.stage ?? 1;
  return stage === 4
    ? { title: 'The course is done', text: 'Review and flashcards keep working.' }
    : { title: `Stage ${stage} is done`, text: `Stage ${stage + 1} will come as an update. Review and flashcards keep working.` };
}

/** "ㅅ and ㅆ", or "ㄱ, ㅋ, and ㄲ". */
const listed = (words: readonly string[]) => (words.length < 3 ? words.join(' and ')
  : `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`);

/** Sets that have held a check back on two or more days, or were moved past. */
export function stubbornSets(results: readonly Result[]): SoundSet[] {
  return (Object.keys(SOUND_SETS) as SoundSet[]).filter((set) => {
    const held = results.filter((r) => r.sets.includes(set));
    return new Set(held.map((r) => r.day)).size >= 2 || held.some((r) => r.outcome === 'sounds');
  });
}

/** A hidden item isn't asked, so it isn't being practiced. What was learned before stays counted. */
export function tally(
  items: readonly Item[], cards: ReadonlyMap<string, Card>, hidden: ReadonlySet<string>,
): { learned: Item[]; practicing: Item[] } {
  const met = items.filter((i) => cards.get(i.id)?.introducedAt);
  return {
    learned: met.filter((i) => isLearned(cards.get(i.id)!)),
    practicing: met.filter((i) => !isLearned(cards.get(i.id)!) && !hidden.has(i.id)),
  };
}

export async function kWhereScreen(app: App, root: HTMLElement): Promise<void> {
  const course = app.course ?? CURRICULUM;
  const [progress, rows, records] = await Promise.all([app.db.getProgress(), app.db.getCards(), app.db.getItems()]);
  const results = allResults(progress);
  const cards = new Map(rows.map((c) => [c.phraseId, c]));
  const { lesson } = position(course, results);
  const isFinal = (i: Item) => i.kind === 'letter' && i.unit.startsWith('-');
  const ids = new Set(course.items.map((i) => i.id));
  const hiddenIds = new Set(records.filter((r) => r.hidden && (ids.has(r.id) || r.id.startsWith('fix-'))).map((r) => r.id));
  const hidden = hiddenIds.size;

  const card = (heading: string, ...more: Node[]) => el('div', { className: 'card' }, el('h2', { textContent: heading }), ...more);
  const line = (text: string, className = '') => el('p', { className }, ...withKorean(text));

  const done = stageDone(course);
  const next = lesson
    ? card(`Stage ${lesson.stage} of 4`,
      line(`Next: lesson ${lessonNumber(lesson)}`, 'soft'), line(lesson.title))
    : card(done.title, line(done.text));

  /** `show` names the learned ones too. */
  const counts = (heading: string, items: readonly Item[], show: boolean) => {
    const { learned, practicing } = tally(items, cards, hiddenIds);
    return card(heading,
      line(`Learned: ${learned.length}`),
      ...(show && learned.length ? [el('p', { lang: 'ko', className: 'ko', textContent: learned.map((i) => i.korean).join(' ') })] : []),
      line(`Practicing now: ${practicing.length}`));
  };
  const finals = course.items.filter(isFinal);
  const final = tally(finals, cards, hiddenIds);
  const sets = stubbornSets(results);

  root.append(el('h1', { tabIndex: -1, textContent: 'Where you are' }),
    next,
    counts('Letters', course.items.filter((i) => i.kind === 'letter' && !isFinal(i)), true),
    ...(final.learned.length || final.practicing.length
      ? [counts('Final sounds', finals, true)] : []),
    counts('Words', course.items.filter((i) => i.kind === 'word' && !i.recognizeOnly), false),
    line('Something counts as learned once you spell it from sound, on a later day than you first met it.', 'soft'),
    card('Sounds that keep coming back',
      ...(sets.length
        ? [...sets.map((s) => line(listed(SOUND_SETS[s]))),
          line('These are hard to tell apart, and mixing them up is normal. They stay in practice.', 'soft')]
        : [line('None so far.')])),
    card('Hidden items',
      line(hidden ? `Hidden: ${hidden}. You can show them again in Settings.` : 'Nothing is hidden.'),
      ...(hidden ? [button('Settings', () => app.go('settings'))] : [])),
    button('Home', () => app.go('home')));
}
