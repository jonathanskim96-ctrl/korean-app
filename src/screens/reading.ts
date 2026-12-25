import type { Explanation, LessonNo, Line, Question, Reading, SoundRule, Unit } from '../content/types';
import { button, el, korean, once, playButton, tappable, trySave, withKorean, type App } from '../ui';

/** The reading texts of a lesson: explanations, the sound rule, the story, and its questions. */

/** Ids for hiding a whole text with "This sounds off". They share the store of hidden phrases. */
export const textId = {
  pattern: (unit: Unit) => `text:${unit.id}-pattern`,
  basic: (unit: Unit) => `text:${unit.id}-basic`,
  rule: (unit: Unit) => `text:${unit.id}-rule`,
  read: (unit: Unit, lesson: LessonNo) => `text:${unit.id}-read-${lesson}`,
};

/** Every text this build has, by id, with a label for Settings. */
export function textLabels(units: readonly Unit[]): Map<string, string> {
  return new Map(units.flatMap((u): [string, string][] => {
    const unit = `Unit ${u.number} ·`;
    return [
      [textId.pattern(u), `${unit} Explanation: ${u.pattern.title}`],
      ...(u.basic ? [[textId.basic(u), `${unit} Explanation: ${u.basic.title}`] as [string, string]] : []),
      ...(u.soundRule ? [[textId.rule(u), `${unit} Sound rule: ${u.soundRule.title}`] as [string, string]] : []),
      ...u.readings.map((r): [string, string] => [textId.read(u, r.lesson), `${unit} Lesson ${r.lesson} reading: ${r.title}`]),
    ];
  }));
}

export interface TextOptions {
  id: string;
  hidden: boolean;
  onSoundsOff: (id: string) => Promise<unknown>;
}

export const HIDDEN = 'Hidden. You can show it again in Settings.';
export const ASKED = 'Added to the Fix list to ask her.';

/** The same words as were announced, for the page that follows. */
export const saidNote = (text: string) => el('p', { className: 'notice said', textContent: text });

/** A hidden text shows only its title. */
const hiddenCard = (title: Node[]) => el('div', { className: 'card', tabIndex: -1 },
  el('h2', {}, ...title),
  el('p', { textContent: HIDDEN }));

/** One "This sounds off" button for a whole block, which is replaced where it stands. */
function soundsOffButton(app: App, title: string, block: HTMLElement, { id, onSoundsOff }: TextOptions) {
  const run = once();
  const off = button('This sounds off', () => run(async () => {
    if (!await trySave(app, off, () => onSoundsOff(id))) return;
    app.voice.stop();
    const card = hiddenCard(withKorean(title));
    block.replaceWith(card);
    app.announce(HIDDEN);
    card.focus();
  }));
  return off;
}

const english = (text: string) => el('p', { className: 'soft' }, ...withKorean(text));

/** A line with a small Play button beside it. */
function lineRow(app: App, spoken: string, ...content: (Node | null)[]): HTMLElement {
  const play = playButton(app, spoken);
  play.classList.add('small');
  return el('div', { className: 'line' }, el('div', {}, ...content), play);
}

const exampleLine = (app: App, line: Line) => lineRow(app, line.korean, tappable(app, line.korean), english(line.english));

export function explanationCard(app: App, explanation: Explanation, options: TextOptions): HTMLElement {
  if (options.hidden) return hiddenCard(withKorean(explanation.title));
  const card = el('div', { className: 'card' },
    el('h2', {}, ...withKorean(explanation.title)),
    el('p', {}, ...withKorean(explanation.text)),
    ...explanation.examples.map((e) => exampleLine(app, e)));
  card.append(soundsOffButton(app, explanation.title, card, options));
  return card;
}

export function soundRuleCard(app: App, rule: SoundRule, options: TextOptions): HTMLElement {
  const title = `Sound rule: ${rule.title}`;
  if (options.hidden) return hiddenCard(withKorean(title));
  const card = el('div', { className: 'card' },
    el('h2', {}, ...withKorean(title)),
    el('p', {}, ...withKorean(rule.text)),
    ...rule.examples.map((e) => lineRow(app, e.written,
      el('p', {}, tappable(app, e.written, 'span'), ' sounds like ', korean(e.sounds, 'span')),
      english(e.english))));
  card.append(soundsOffButton(app, title, card, options));
  return card;
}

function questionCard(
  app: App, question: Question, picked: number | undefined, onPick: (option: number) => Promise<unknown>,
): HTMLElement {
  const run = once();
  const card = el('div', { className: 'card' });
  /** Right and wrong are said in words and a symbol, not by color alone. */
  const label = (i: number, chosen: number | undefined) => {
    const option = question.options[i]!;
    if (chosen === undefined) return option;
    if (i === question.answer) return `✓ ${option} (${chosen === i ? 'your pick, right' : 'right answer'})`;
    return chosen === i ? `✗ ${option} (your pick, not right)` : option;
  };
  const draw = (chosen: number | undefined) => {
    const result = chosen === undefined ? null : el('p', {
      className: 'notice', tabIndex: -1,
      textContent: chosen === question.answer ? "That's right." : 'Not quite. The right answer has a ✓.',
    });
    card.replaceChildren(
      el('p', {}, ...withKorean(question.prompt)),
      ...question.options.map((_, i) => {
        const b = button('', () => run(async () => {
          if (!await trySave(app, card, () => onPick(i))) return;
          draw(i);
          card.querySelector<HTMLElement>('.notice')?.focus();
        }));
        b.append(...withKorean(label(i, chosen)));
        b.disabled = chosen !== undefined;
        if (chosen !== undefined && i === question.answer) b.className = 'right';
        else if (chosen === i) b.className = 'wrong';
        if (chosen === i) b.setAttribute('aria-pressed', 'true');
        return b;
      }),
      ...(result ? [result] : []));
  };
  draw(picked);
  return card;
}

/**
 * English is hidden until asked for. A pick is shown with the right answer, and nothing is counted.
 * With a Korean voice, a reading with no answers yet starts by listening: first with the words hidden, then
 * reading along, then reading alone. `onAlone` is called once the reading stands on its own, or is hidden.
 */
export function readingView(
  app: App, reading: Reading, picks: Readonly<Record<number, number>>,
  onPick: (question: number, option: number) => Promise<unknown>, options: TextOptions, onAlone: () => void,
): HTMLElement {
  if (options.hidden) {
    onAlone();
    return hiddenCard(withKorean(reading.title));
  }
  const meanings: HTMLElement[] = [];
  const lines = reading.lines.map((line) => {
    const meaning = english(line.english);
    meaning.hidden = true;
    meanings.push(meaning);
    return lineRow(app, line.korean,
      line.speaker ? el('p', { className: 'soft', lang: /[가-힣]/.test(line.speaker) ? 'ko' : 'en', textContent: line.speaker }) : null,
      tappable(app, line.korean), meaning);
  });
  const toggle = button('Show English', () => {
    const show = meanings[0]?.hidden ?? false;
    for (const m of meanings) m.hidden = !show;
    toggle.textContent = show ? 'Hide English' : 'Show English';
  });
  const heading = el('h2', {}, ...withKorean(reading.title));
  const text = el('div', { className: 'card' }, ...lines);
  const block = el('div');
  const sounds = soundsOffButton(app, reading.title, block, options);
  const draw = (...nodes: Node[]) => block.replaceChildren(heading, ...nodes, sounds);
  /** The next step of listening: what was playing stops. */
  const step = (label: string, show: () => void) => button(label, () => {
    app.voice.stop();
    show();
    heading.focus();
  });
  const playAll = () => button('Play all', () => app.voice.speakAll(reading.lines.map((l) => l.korean)), 'primary');
  const alone = () => {
    draw(
      toggle, text,
      el('h2', { textContent: 'Two questions' }),
      ...reading.questions.map((q, i) => questionCard(app, q, picks[i], (option) => onPick(i, option))));
    onAlone();
  };
  const along = () => draw(playAll(), text, step('Read alone', alone));

  if (app.voice.available() && !Object.keys(picks).length) {
    heading.tabIndex = -1; // it takes the focus between the steps
    draw(el('p', { textContent: 'Listen first. The words come next.' }),
      playAll(), step('Read along', along), step('Skip to reading', alone));
  } else alone();
  return block;
}
