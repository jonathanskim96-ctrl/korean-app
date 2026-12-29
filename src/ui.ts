import type { Unit } from './content/types';
import { unitPhrases } from './course';
import type { Audio } from './course2/audio/types';
import type { Curriculum, Item } from './course2/types';
import type { AppDb, ItemRecord } from './db';
import type { Deck } from './flashcards/types';
import { PHRASES } from './data/phrases';
import type { Sync } from './sync/engine';
import type { Phrase, Style } from './types';
import type { Voice } from './voice';

export type ScreenName =
  | 'home' | 'check' | 'review' | 'review-short' | 'lesson' | 'line' | 'fixes' | 'lesson-fixes' | 'fund' | 'settings'
  | 'signin' | 'map' | 'season' | 'flashcards'
  // The new course.
  | 'k-start' | 'k-lesson' | 'k-review' | 'k-review-short' | 'k-where' | 'k-practice';

export interface App {
  db: AppDb;
  units: readonly Unit[]; // the course
  decks: readonly Deck[]; // flashcards, apart from the course
  now: () => Date;
  voice: Voice;
  course: Curriculum | null; // the new course, or null while it is switched off
  practice: boolean; // letter practice is switched on
  audio: Audio; // silent unless one of those two is on
  /** Null unless the build was given a server, and then nothing about sync is shown. */
  sync: Sync | null;
  go: (screen: ScreenName, message?: string) => void;
  announce: (text: string) => void;
  /** The talk that was waiting when the app was opened, for "Did you use it?" */
  askTalkId: number | undefined;
}

export type Screen = (app: App, root: HTMLElement) => Promise<void>;

export const STYLE_NAMES: Record<Style, string> = { C: 'Casual', P: 'Polite', H: 'Respectful', N: 'Neutral' };

type Child = Node | string | null | false | undefined;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c): c is Node | string => !!c));
  return node;
}

/** The second click of a double tap is ignored, so it can't act on the next screen. */
export function button(label: string, onClick: () => unknown, className = ''): HTMLButtonElement {
  const b = el('button', { type: 'button', className, textContent: label });
  b.addEventListener('click', (e) => { if (e.detail <= 1) void onClick(); });
  return b;
}

export const korean = (text: string, tag: 'p' | 'span' = 'p') => el(tag, { lang: 'ko', className: 'ko', textContent: text });

/** English with any Korean in it marked, so it is read in a Korean voice. The text and its size don't change. */
export const withKorean = (text: string): Node[] => text.split(/(\p{Script=Hangul}+)/u)
  // The Korean runs are the odd parts.
  .flatMap((part, i) => (!part ? [] : [i % 2 ? el('span', { lang: 'ko', textContent: part }) : document.createTextNode(part)]));

/**
 * Korean where each word can be tapped to hear it. It is plain text until there is a Korean voice, and the
 * text itself never changes. Punctuation isn't spoken.
 */
export function tappable(app: Pick<App, 'voice'>, text: string, tag: 'p' | 'span' = 'p') {
  const node = korean(text, tag);
  app.voice.whenAvailable(() => {
    // A screen reader can still read the sentence whole.
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', text);
    node.replaceChildren(...text.split(/( )/).map((part) => {
      const word = part.replace(/^[\s\p{P}\p{S}]+|[\s\p{P}\p{S}]+$/gu, '');
      return word ? button(part, () => app.voice.speak(word), 'word') : part;
    }));
  });
  return node;
}

/** Lets one action through at a time; a successful action leaves the screen locked until it redraws. */
export function once() {
  let busy = false;
  return async (action: () => unknown) => {
    if (busy) return;
    busy = true;
    try { await action(); } finally { busy = false; }
  };
}

export const NOT_SAVED = "That didn't save. Nothing was changed.";

export const STOP_AGAIN = "That didn't save. Tap Stop again to leave without saving this answer.";

/** Says so after a button, or at the end of a block. `before` is announced first. */
export function sayNotSaved(app: Pick<App, 'announce'>, at: Element, before = '', text = NOT_SAVED): void {
  at.closest('section')?.querySelector('.not-saved')?.remove();
  const note = el('p', { className: 'notice not-saved', textContent: text });
  if (at.tagName === 'BUTTON' || at.classList.contains('row')) at.after(note);
  else at.append(note);
  note.scrollIntoView({ block: 'nearest' });
  app.announce(`${before} ${text}`.trim());
}

/** Run a write. False, with a message on screen, if it failed. */
export async function trySave(
  app: Pick<App, 'announce'>, at: Element, write: () => unknown, text = NOT_SAVED,
): Promise<boolean> {
  at.closest('section')?.querySelector('.not-saved')?.remove();
  try {
    await write();
    return true;
  } catch (error) {
    console.error(error);
    sayNotSaved(app, at, '', text);
    return false;
  }
}

/**
 * The saves of one answer screen. If "Stop" can't save, it says so, and a second "Stop" straight after leaves
 * without saving. Anything else in between starts that over.
 */
export function answerSaves(app: Pick<App, 'announce'>, at: Element) {
  let stopFailed = false;
  return {
    save(write: () => unknown): Promise<boolean> {
      stopFailed = false;
      return trySave(app, at, write);
    },
    async stop(write: () => unknown, leave: () => unknown, abandon: () => unknown = leave): Promise<void> {
      if (stopFailed) await abandon();
      else if (await trySave(app, at, write, STOP_AGAIN)) await leave();
      else stopFailed = true;
    },
  };
}

/** Enter submits, but not while a Korean syllable is still being composed. */
export function onEnter(input: HTMLInputElement, action: () => unknown): void {
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.repeat) return;
    e.preventDefault();
    void action();
  });
}

type Key = Pick<KeyboardEvent, 'key' | 'repeat' | 'isComposing' | 'keyCode' | 'defaultPrevented'
  | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>;

/** Long enough that the Enter which gave an answer can't also leave its feedback. */
const READING_MS = 300;

/** Whether this key press goes on from an answer. `since` is how long the feedback has shown, in ms. */
export function entersNext(e: Key, since: number, inControl: boolean): boolean {
  return e.key === 'Enter' && !e.repeat && !e.isComposing && e.keyCode !== 229 && !e.defaultPrevented
    && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && since >= READING_MS && !inControl;
}

let waiting: { next: HTMLButtonElement; since: number } | undefined;
let listening = false;

/** Enter clicks this Next button, for as long as it is on the page. A control with the focus keeps its own Enter. */
export function enterGoesOn(next: HTMLButtonElement): void {
  waiting = { next, since: performance.now() };
  if (listening) return;
  listening = true;
  document.addEventListener('keydown', (e) => {
    if (!waiting?.next.isConnected) return;
    const inControl = e.target instanceof Element && !!e.target.closest('button, input, select, textarea, a');
    if (!entersNext(e, performance.now() - waiting.since, inControl)) return;
    e.preventDefault();
    waiting.next.click();
  });
}

export function field<T extends HTMLElement>(id: string, label: string, control: T): HTMLElement {
  control.id = id;
  return el('div', { className: 'field' }, el('label', { htmlFor: id, textContent: label }), control);
}

export const koreanInput = () =>
  el('input', { type: 'text', lang: 'ko', autocomplete: 'off', spellcheck: false, className: 'ko' });

/** Shown only once there is a Korean voice. */
export function playButton(app: Pick<App, 'voice'>, text: string): HTMLButtonElement {
  const play = button('Play', () => app.voice.speak(text));
  play.hidden = true;
  app.voice.whenAvailable(() => { play.hidden = false; });
  return play;
}

/** For while the new course and letter practice are off. */
export const NO_AUDIO: Audio = {
  source: () => null, play: async () => 'unavailable', flag: async () => {}, stop: () => {},
};

/** A new course item as a phrase. Its group only has to differ from 0, which means a Fix list card. */
const coursePhrase = (item: Item): Phrase => ({
  id: item.id, group: 1, pattern: item.kind === 'sentence' ? item.pattern : item.kind,
  korean: item.korean, cue: item.english, style: item.politeness, level: item.level, source: item.source,
  status: item.status, accepted: item.accepted, wrongStyle: [], kind: item.kind === 'sentence' ? 'phrase' : 'word',
});

/**
 * Built-ins, the course's words and phrases, and Fix list cards, plus the user's changes to them. While the
 * new course is on, its items take the place of the built-ins and the old course.
 */
export async function loadItems({ db, units, course }: Pick<App, 'db' | 'units'> & Partial<Pick<App, 'course'>>) {
  const items = await db.getItems();
  const records = new Map<string, ItemRecord>(items.map((i) => [i.id, i]));
  const taught = course ? course.items.map(coursePhrase) : [...PHRASES, ...unitPhrases(units)];
  const all: Phrase[] = [...taught, ...items.flatMap((i) => (i.phrase ? [i.phrase] : []))];
  return {
    all,
    byId: new Map(all.map((p) => [p.id, p])),
    hidden: new Set(items.filter((i) => i.hidden).map((i) => i.id)),
    extra: (id: string) => records.get(id)?.extraAccepted ?? [],
    record: (id: string): ItemRecord => records.get(id) ?? { id },
  };
}

/** The voice models' license asks that what they make is plainly labeled as machine made. */
export const MACHINE_VOICE = 'Recorded audio in this app is made by a computer voice (Supertonic), not a person.';
