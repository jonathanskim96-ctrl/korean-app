import { judge, type Judgement } from '../judge';
import { buildTiles } from '../tiles';
import type { Mode, Phrase } from '../types';
import {
  button, el, enterGoesOn, field, korean, koreanInput, onEnter, once, playButton, STYLE_NAMES, tappable, withKorean,
  type App, type loadItems,
} from '../ui';

/** One question and its answer, shared by Review and lessons. Nothing here is saved. */

type Items = Awaited<ReturnType<typeof loadItems>>;

export interface QuestionOptions {
  app: App;
  items: Items;
  phrase: Phrase;
  mode: Mode;
  /** An empty answer is "I don't know". */
  onAnswer: (answer: string) => unknown;
  onStop: () => unknown;
  /** Replaces the cue card, for an item being taught. It offers no "I don't know", as the Korean is shown. */
  intro?: Node;
  /** Called each time a tile is added to the answer. */
  onTile?: () => void;
}

export function questionView({ app, items, phrase, mode, onAnswer, onStop, intro, onTile }: QuestionOptions) {
  const run = once();
  let typed: () => string;
  let answerArea: HTMLElement;
  let clear: () => void;
  let focus = () => {};

  const submit = (answer: string) => run(() => {
    app.voice.answered();
    return onAnswer(answer);
  });
  const check = () => {
    const answer = typed();
    if (answer.trim()) void submit(answer);
  };

  if (mode === 'keyboard') {
    const input = koreanInput();
    if (!intro) input.setAttribute('aria-describedby', 'cue');
    onEnter(input, check);
    typed = () => input.value;
    clear = () => { input.value = ''; input.focus(); };
    focus = () => input.focus();
    answerArea = field('answer', 'Type it in Korean', input);
  } else {
    const { tiles, joiner } = buildTiles(phrase, items.all.filter((p) => !items.hidden.has(p.id)),
      app.now().getDate() + Number(phrase.id.replace(/\D/g, '').slice(-6)), items.extra(phrase.id));
    const chosen: number[] = [];
    const built = el('div', { className: 'tiles built' });
    built.setAttribute('role', 'group');
    built.setAttribute('aria-label', 'Your answer');
    const bank = el('div', { className: 'tiles' });
    bank.setAttribute('role', 'group');
    bank.setAttribute('aria-label', joiner ? 'Word tiles' : 'Syllable tiles');
    const tile = (i: number, onClick: () => void) => {
      const b = el('button', { type: 'button', lang: 'ko', className: 'ko', textContent: tiles[i]! });
      b.addEventListener('click', onClick);
      return b;
    };
    const redraw = () => {
      built.replaceChildren(...chosen.map((i, at) => tile(i, () => { chosen.splice(at, 1); redraw(); bank.querySelector<HTMLElement>(`[data-i="${i}"]`)?.focus(); })));
      bank.replaceChildren(...tiles.map((_, i) => {
        const b = tile(i, () => {
          chosen.push(i);
          onTile?.();
          redraw();
          bank.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
        });
        b.dataset.i = String(i);
        b.disabled = chosen.includes(i);
        return b;
      }));
    };
    redraw();
    typed = () => chosen.map((i) => tiles[i]).join(joiner);
    clear = () => { chosen.length = 0; redraw(); };
    answerArea = el('div', {}, built, bank);
  }

  const nodes: Node[] = [
    intro ?? el('div', { className: 'card' },
      el('p', { className: 'soft', textContent: STYLE_NAMES[phrase.style] }),
      el('p', { className: 'cue', id: 'cue' }, ...withKorean(phrase.cue))),
    answerArea,
    button('Check', check, 'primary'),
    // A new item keeps Clear and Stop in one row, so the whole card fits a phone.
    el('div', { className: 'row' },
      button('Clear', () => clear()),
      intro ? button('Stop', () => run(onStop)) : button("I don't know", () => submit(''))),
    ...(intro ? [] : [button('Stop', () => run(onStop))]),
  ];
  return { nodes, focus: () => { requestAnimationFrame(focus); } };
}

export const judgeAnswer = (items: Items, phrase: Phrase, answer: string): Judgement | null =>
  answer ? judge(answer, phrase, items.extra(phrase.id)) : null;

export interface AnswerActions {
  next: () => unknown;
  mayBeRight?: () => unknown; // offered only when the answer wasn't matched
  soundsOff: () => unknown;
  stop: () => unknown;
}

export function answerView(
  app: App, phrase: Phrase, answer: string, judgement: Judgement | null, actions: AnswerActions, after?: string,
) {
  const run = once();
  const correct = judgement?.result === 'match';
  let heading = 'Not matched';
  const notes: string[] = [];
  if (!judgement) heading = "Here's the answer";
  else if (correct) heading = 'Matched';
  else if (judgement.result === 'wrongStyle') {
    notes.push(`Same meaning, but a different politeness level. This one needs ${STYLE_NAMES[phrase.style].toLowerCase()} speech.`);
  }
  const listed = judgement?.matched && correct ? judgement.matched : phrase.korean;
  const { mayBeRight } = actions;
  app.voice.speakAnswer(listed);
  /** Leaving the answer stops the speech. */
  const leave = (action: () => unknown) => run(() => {
    app.voice.stop();
    return action();
  });

  const next = button('Next', () => leave(actions.next), 'primary');
  const nodes: Node[] = [
    el('h2', { textContent: heading }),
    ...notes.map((n) => el('p', { textContent: n })),
    el('div', { className: 'card' },
      el('p', { className: 'soft' }, ...withKorean(`${STYLE_NAMES[phrase.style]} · ${phrase.cue}`)),
      el('p', { className: 'soft', textContent: 'Answer' }),
      tappable(app, phrase.korean),
      el('p', { className: 'soft', textContent: 'Yours' }),
      answer ? korean(answer) : el('p', { textContent: "I don't know" }),
      ...(judgement?.spacingDiffers ? [el('p', { className: 'soft', textContent: 'Correct spacing' }), tappable(app, judgement.matched!)] : [])),
    playButton(app, listed),
    ...(after ? [el('p', { className: 'notice', textContent: after })] : []),
    next,
    ...(mayBeRight && judgement?.result === 'notMatched' ? [button('Mine may be right', () => leave(mayBeRight))] : []),
    button('This sounds off', () => leave(actions.soundsOff)),
    button('Stop', () => leave(actions.stop)),
  ];
  return {
    nodes, announcement: [`${heading}.`, ...notes, phrase.korean, after ?? ''].join(' ').trim(),
    /** Call once the answer is on screen. */
    shown: () => enterGoesOn(next),
  };
}
