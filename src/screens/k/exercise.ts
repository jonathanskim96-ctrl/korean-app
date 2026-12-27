import '../../course2.css';
import type { Exercise } from '../../course2/driver-types';
import { allResults, position } from '../../course2/position';
import type { Curriculum } from '../../course2/types';
import type { LessonProgress } from '../../course';
import { press } from '../../hangul/input';
import { decompose } from '../../hangul/jamo';
import { letterKeyboard } from '../../letters/keyboard';
import { keepsFocus, onTap } from '../../letters/tap';
import { button, el, field, korean, koreanInput, onEnter, withKorean, type App } from '../../ui';

/** The pieces of a sitting's screens: the audio controls, and the ways to answer. Nothing here is saved. */

// ---- the phone's keyboard ----

/** The lesson from which the phone's own keyboard is offered. */
const PHONE_FROM = 's2-25';

export function phoneKeyboardOffered(curriculum: Curriculum, progress: readonly LessonProgress[]): boolean {
  const from = curriculum.lessons.findIndex((l) => l.id === PHONE_FROM);
  if (from < 0) return false;
  const next = position(curriculum, allResults(progress)).lesson;
  return !next || curriculum.lessons.indexOf(next) >= from;
}

const phoneKey = (name: string) => `course2:${name}:phoneKeyboard`;

/** Kept on this device only, never synced. `name` is the database's. */
export const phoneKeyboard = {
  get(name: string): boolean {
    try { return localStorage.getItem(phoneKey(name)) === 'on'; } catch { return false; }
  },
  /** False if it couldn't be kept. */
  set(name: string, on: boolean): boolean {
    try {
      localStorage.setItem(phoneKey(name), on ? 'on' : 'off');
      return true;
    } catch {
      return false;
    }
  },
};

// ---- audio ----

export const VOICE_NOTES = {
  device: 'Phone voice. Not checked by a fluent speaker.',
  clip: 'Computer voice. Not checked by a fluent speaker.',
};
export const NO_SOUND = 'Audio not available';
/** A try this long has probably not started. */
const STILL_MS = 3000;

export interface AudioOptions {
  app: App;
  text: string;
  label: string; // 'Play' or 'Play again'
  play: () => Promise<'clip' | 'device' | 'unavailable' | 'stopped'>;
  /** Called after each try, and when the state may have changed. */
  onState?: () => void;
}

export interface AudioControl {
  node: HTMLElement;
  /** True once it has sounded on this screen. */
  heard: () => boolean;
  /** No clip or voice, or the last try gave nothing. */
  silent: () => boolean;
  refresh: () => void;
}

/** A big Play button, with what is known about the sound under it. */
export function audioControl({ app, text, label, play, onState }: AudioOptions): AudioControl {
  let heard = false;
  let failed = false;
  let plays = 0;
  const playButton = keepsFocus(button(label, () => void go(), 'k-play'));
  const note = el('p', { className: 'soft k-note' });
  const node = el('div', { className: 'k-audio' }, playButton, note);
  const silent = () => failed || app.audio.source(text) === null;

  function refresh(): void {
    const source = app.audio.source(text);
    note.textContent = silent() ? NO_SOUND : VOICE_NOTES[source!];
    note.classList.toggle('notice', silent());
  }

  let slow: ReturnType<typeof setTimeout>;
  async function go(): Promise<void> {
    const mine = ++plays;
    // The player doesn't say when the sound starts, so this stays up while it sounds too.
    playButton.textContent = 'Listen…';
    clearTimeout(slow);
    slow = setTimeout(() => { playButton.textContent = 'Still trying to play…'; }, STILL_MS);
    playButton.setAttribute('aria-busy', 'true');
    const result = await play().catch(() => 'unavailable' as const);
    if (mine !== plays) return;
    clearTimeout(slow);
    playButton.textContent = label;
    playButton.removeAttribute('aria-busy');
    // Stopped on purpose: nothing has been learned about the sound.
    if (result === 'stopped') return;
    failed = result === 'unavailable';
    heard ||= !failed;
    refresh();
    if (failed) app.announce(NO_SOUND);
    onState?.();
  }

  refresh();
  return { node, heard: () => heard, silent, refresh: () => { refresh(); onState?.(); } };
}

// ---- answering ----

export interface Answering {
  /** What goes under the question. */
  body: Node[];
  /** What goes in the bar at the bottom, above "I don't know". */
  actions: Node[];
  /** True for a keyboard, which mustn't have the bar lying over it. */
  keyboard?: true;
}

export interface AnswerOptions {
  exercise: Exercise;
  taught: ReadonlySet<string>;
  phoneKeys: boolean;
  onAnswer: (value: string) => void;
}

function choiceView({ exercise, onAnswer }: AnswerOptions): Answering {
  const long = exercise.choices!.some((c) => [...c].length > 4);
  const group = el('div', { className: `k-choices${long ? ' k-long' : ''}` }, ...exercise.choices!.map((choice) => {
    const b = button(choice, () => onAnswer(choice), 'ko');
    b.lang = 'ko';
    return b;
  }));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Choices');
  return { body: [group], actions: [] };
}

function tileView({ exercise, onAnswer }: AnswerOptions): Answering {
  const words = exercise.kind === 'buildWords';
  const tiles = exercise.tiles!;
  const picked: number[] = [];
  const text = () => (words ? picked.map((i) => tiles[i]).join(' ') : picked.reduce((t, i) => press(t, tiles[i]!), ''));
  const built = el('output', { lang: 'ko', className: 'ko built-text' });
  built.setAttribute('aria-label', 'What you built');
  const bank = el('div', { className: 'tiles letter-tiles' });
  bank.setAttribute('role', 'group');
  bank.setAttribute('aria-label', words ? 'Word tiles' : 'Letter tiles');
  const submit = el('button', { type: 'button', className: 'primary', textContent: 'Check' });
  const redraw = () => {
    built.textContent = text();
    buttons.forEach((b, i) => { b.disabled = picked.includes(i); });
  };
  const buttons = tiles.map((tile, i) => {
    const b = el('button', { type: 'button', lang: 'ko', className: 'ko', textContent: tile });
    return onTap(b, () => {
      if (picked.includes(i)) return;
      const focused = document.activeElement === b;
      picked.push(i);
      redraw();
      // A tile that is used up can't keep the focus.
      if (focused) (buttons.find((other) => !other.disabled) ?? submit).focus();
    });
  });
  bank.append(...buttons);
  const undo = onTap(el('button', { type: 'button', textContent: 'Erase' }), () => { picked.pop(); redraw(); });
  onTap(submit, () => { if (picked.length) onAnswer(text()); });
  return { body: [built, bank], actions: [el('div', { className: 'row' }, undo, submit)] };
}

function typedView({ exercise, taught, phoneKeys, onAnswer }: AnswerOptions): Answering {
  if (!phoneKeys) return { body: [letterKeyboard({ taught, onSubmit: onAnswer }).node], actions: [], keyboard: true };
  const input = koreanInput();
  const check = () => { if (input.value.trim()) onAnswer(input.value.trim()); };
  onEnter(input, check);
  return { body: [field('k-answer', exercise.masked ? 'The missing part' : 'Your answer', input)], actions: [button('Check', check, 'primary')] };
}

export const answerArea = (options: AnswerOptions): Answering =>
  options.exercise.choices ? choiceView(options)
    : options.exercise.tiles ? tileView(options) : typedView(options);

// ---- the question ----

/** A single letter, not a whole block. */
const isJamo = (text: string) => [...text].length === 1 && !decompose(text) && /[ㄱ-ㅣ]/.test(text);

export function instruction({ kind, itemId, answer }: Exercise): string {
  switch (kind) {
    case 'match':
    case 'ear': return 'Which one do you hear?';
    case 'blankChoice': return 'Fill in the blank';
    case 'blankType': return isJamo(answer) ? 'Type the missing letter' : 'Type the missing part';
    case 'buildLetters': return itemId.startsWith('kl-') ? 'Build the syllable' : 'Build the word';
    case 'buildWords': return 'Build the sentence';
    case 'spell': return 'Spell what you hear';
    case 'english': return 'Type it in Korean';
  }
}

/** The meaning, and the word with its blank. */
export function cue({ kind, english, masked }: Exercise): Node[] {
  const nodes: Node[] = [];
  if (english) {
    nodes.push(kind === 'english'
      ? el('p', { className: 'k-meaning k-big' }, ...withKorean(english))
      : el('p', { className: 'k-meaning' }, 'Meaning: ', ...withKorean(english)));
  }
  if (masked !== undefined) {
    const blank = korean(masked);
    blank.classList.add('k-big');
    blank.setAttribute('role', 'img');
    blank.setAttribute('aria-label', masked.replace('□', ' blank '));
    nodes.push(blank);
  }
  return nodes;
}
