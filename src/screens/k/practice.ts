import '../../letters.css';
import { CURRICULUM } from '../../course2/content';
import type { Curriculum } from '../../course2/types';
import { press } from '../../hangul/input';
import { unitsOf, type TaughtUnit } from '../../hangul/jamo';
import { soundsSame } from '../../hangul/sounds';
import { letterKeyboard } from '../../letters/keyboard';
import { keepsFocus, onTap } from '../../letters/tap';
import { letterTiles } from '../../letters/tiles';
import { shuffle } from '../../random';
import { button, el, enterGoesOn, korean, type App } from '../../ui';

/** Optional letter practice: build a syllable by keyboard or from tiles. Nothing here is saved. */

const FIRST_LESSONS = /^s1-0[1-5]$/;

/** The letters of lessons 1 to 5, and the syllables made only of them. */
export function practiceSet(course: Curriculum): { taught: Set<TaughtUnit>; syllables: string[] } {
  const lessons = course.lessons.filter((l) => FIRST_LESSONS.test(l.id));
  const taught = new Set(lessons.flatMap((l) => l.units));
  const items = new Set(lessons.flatMap((l) => l.items));
  const syllables = [
    ...lessons.flatMap((l) => l.syllables),
    ...course.items.flatMap((i) => (i.kind === 'letter' && items.has(i.id) ? i.syllables : [])),
  ];
  return { taught, syllables: [...new Set(syllables)].filter((s) => unitsOf(s).every((u) => taught.has(u))) };
}

/** How long taps are ignored after Next, so a double tap can't act on the new question. */
const SETTLE_MS = 350;

const VOICE_NOTES = {
  device: 'Phone voice. Not checked by a fluent speaker.',
  clip: 'Computer voice. Not checked by a fluent speaker.',
};

export async function kPracticeScreen(app: App, root: HTMLElement): Promise<void> {
  const title = el('h1', { tabIndex: -1, textContent: 'Letter practice' });
  let plays = 0; // only the newest play() is listened to
  const home = button('Home', () => { plays++; app.go('home'); });
  const { taught, syllables } = practiceSet(app.course ?? CURRICULUM);
  if (!syllables.length) {
    root.append(title, el('p', { textContent: 'There are no letters to practice yet.' }), home);
    return;
  }

  const seed = Math.floor(app.now().getTime() / 1000);
  const order = shuffle(syllables, seed);
  let at = 0;
  let tiles = false; // tiles, or the keyboard
  let answered = false;
  let silent = false; // playing failed, so the syllable is shown instead
  let shown = false;
  const target = () => order[at % order.length]!;
  /** Heard and not seen: any spelling that sounds the same is right. */
  const listening = () => !silent && app.audio.source(target()) !== null;

  const prompt = el('div', { className: 'card target' });
  const work = el('div');
  const result = el('div');
  let erasePick = () => {}; // Backspace, in tiles mode

  // Kept for the whole screen, so redrawing the prompt around it doesn't lose the focus.
  const playButton = keepsFocus(button('Play', () => play(), 'primary'));
  const playing = (on: boolean) => {
    playButton.textContent = on ? 'Playing…' : 'Play';
    playButton.setAttribute('aria-busy', String(on));
  };
  const showButton = keepsFocus(button('Show it', () => {
    const focused = document.activeElement === showButton;
    shown = true;
    drawPrompt();
    if (focused) playButton.focus();
  }));
  const controls = el('div', { className: 'row' }, playButton);

  async function play(): Promise<void> {
    const mine = ++plays;
    // Sound that was stopped isn't broken sound. Capture runs before main.ts stops the audio.
    let hidden = false;
    const onHide = () => { if (document.visibilityState === 'hidden') hidden = true; };
    document.addEventListener('visibilitychange', onHide, true);
    playing(true);
    const played = await app.audio.play(target()).catch(() => 'unavailable' as const);
    document.removeEventListener('visibilitychange', onHide, true);
    // Another Play, Next, or Home has taken over.
    if (mine !== plays) return;
    playing(false);
    if (played !== 'unavailable' || hidden || document.visibilityState === 'hidden' || !prompt.isConnected) return;
    silent = true;
    drawPrompt();
    app.announce('Audio not available. Copy the syllable shown instead.');
  }

  function drawPrompt(): void {
    const source = silent ? null : app.audio.source(target());
    prompt.hidden = answered && !source; // the copied syllable is already under the answer
    if (!source) {
      prompt.replaceChildren(
        el('p', { textContent: 'Audio not available. Copy this syllable.' }), korean(target()));
      return;
    }
    if (shown || answered) showButton.remove();
    else if (!showButton.isConnected) controls.append(showButton);
    const before = [el('p', { textContent: 'Listen, then build what you hear.' })];
    const after = [...(shown ? [korean(target())] : []), el('p', { className: 'soft note', textContent: VOICE_NOTES[source] })];
    // The row stays in place, so the focused button isn't taken off the page.
    if (controls.parentElement !== prompt) prompt.replaceChildren(controls);
    for (const node of [...prompt.children]) if (node !== controls) node.remove();
    controls.before(...before);
    controls.after(...after);
  }

  function check(typed: string): void {
    if (answered) return;
    const heard = listening();
    const exact = typed === target();
    const right = exact || (heard && soundsSame(typed, target()));
    answered = true;
    work.hidden = true;
    const heading = !right ? 'Not quite' : exact ? "That's it" : 'That sounds the same';
    const next = button('Next', () => {
      at++;
      plays++;
      playing(false);
      draw();
      title.focus();
      window.scrollTo(0, 0);
      root.style.pointerEvents = 'none';
      setTimeout(() => { root.style.pointerEvents = ''; }, SETTLE_MS);
      if (listening()) void play();
    }, 'primary');
    result.replaceChildren(
      el('h2', { textContent: heading }),
      el('div', { className: 'card target' },
        el('p', { className: 'soft', textContent: 'Answer' }), korean(target()),
        el('p', { className: 'soft', textContent: 'Yours' }), korean(typed)),
      next);
    drawPrompt();
    app.announce(`${heading}. ${target()}`);
    next.scrollIntoView({ block: 'nearest' });
    enterGoesOn(next);
  }

  function keyboardWork(): Node {
    return letterKeyboard({ taught, onSubmit: check }).node;
  }

  function tileWork(): Node {
    const { tiles: letters } = letterTiles(target(), taught, seed + at);
    const picked: number[] = [];
    const text = () => picked.reduce((t, i) => press(t, letters[i]!), '');
    const built = el('output', { lang: 'ko', className: 'ko built-text' });
    built.setAttribute('aria-label', 'What you built');
    const bank = el('div', { className: 'tiles letter-tiles' });
    bank.setAttribute('role', 'group');
    bank.setAttribute('aria-label', 'Letter tiles');
    const redraw = () => {
      built.textContent = text();
      buttons.forEach((b, i) => { b.disabled = picked.includes(i); });
    };
    const submit = el('button', { type: 'button', className: 'primary', textContent: 'Check' });
    const buttons = letters.map((letter, i) => {
      const b = el('button', { type: 'button', lang: 'ko', className: 'ko', textContent: letter });
      return onTap(b, () => {
        if (answered || picked.includes(i)) return;
        const focused = document.activeElement === b;
        picked.push(i);
        redraw();
        // A tile that is used up can't keep the focus.
        if (focused) (buttons.find((other) => !other.disabled) ?? submit).focus();
      });
    });
    bank.append(...buttons);
    erasePick = () => { picked.pop(); redraw(); };
    const undo = onTap(el('button', { type: 'button', textContent: 'Erase' }), () => erasePick());
    // In the same queue as the tiles, so a tile still under one thumb is counted first.
    onTap(submit, () => { if (picked.length) check(text()); });
    return el('div', {}, built, bank, el('div', { className: 'row' }, undo, submit));
  }

  const modes = (['Keyboard', 'Letter tiles'] as const).map((label, i) => keepsFocus(button(label, () => {
    if (tiles === (i === 1)) return;
    tiles = i === 1;
    draw();
  })));
  const modeRow = el('div', { className: 'row modes' }, ...modes);
  modeRow.setAttribute('role', 'group');
  modeRow.setAttribute('aria-label', 'How to answer');

  /** A fresh question. */
  function draw(): void {
    answered = false;
    shown = false;
    silent = false;
    modes.forEach((b, i) => b.setAttribute('aria-pressed', String(tiles === (i === 1))));
    drawPrompt();
    work.replaceChildren(tiles ? tileWork() : keyboardWork());
    work.hidden = false;
    result.replaceChildren();
  }

  root.classList.add('practice');
  root.append(title, modeRow, prompt, work, result, home,
    el('p', { className: 'soft', textContent: 'Practice the letters of lessons 1 to 5. Nothing here is saved.' }));
  const onKey = (e: KeyboardEvent) => {
    if (!root.isConnected) return document.removeEventListener('keydown', onKey);
    if (e.key !== 'Backspace' || !tiles || answered || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    erasePick();
  };
  document.addEventListener('keydown', onKey);
  draw();
  // Voices can load after the screen is drawn. An answer being typed stays.
  app.voice.whenAvailable(() => { if (!answered) drawPrompt(); });
}
