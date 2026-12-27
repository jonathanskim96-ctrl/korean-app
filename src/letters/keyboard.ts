import '../letters.css';
import { erase, press } from '../hangul/input';
import type { TaughtUnit } from '../hangul/jamo';
import { el } from '../ui';
import { holds, onTap, tapGaps } from './tap';

/**
 * The standard Korean two-set keyboard, showing only letters the learner has been taught. It has no text
 * input, so the phone's own keyboard and its suggestions never appear.
 */

/** Physical key to letter, in the three rows of a QWERTY keyboard. */
export const LAYOUT: readonly (readonly (readonly [code: string, letter: string])[])[] = [
  [['KeyQ', 'ㅂ'], ['KeyW', 'ㅈ'], ['KeyE', 'ㄷ'], ['KeyR', 'ㄱ'], ['KeyT', 'ㅅ'],
    ['KeyY', 'ㅛ'], ['KeyU', 'ㅕ'], ['KeyI', 'ㅑ'], ['KeyO', 'ㅐ'], ['KeyP', 'ㅔ']],
  [['KeyA', 'ㅁ'], ['KeyS', 'ㄴ'], ['KeyD', 'ㅇ'], ['KeyF', 'ㄹ'], ['KeyG', 'ㅎ'],
    ['KeyH', 'ㅗ'], ['KeyJ', 'ㅓ'], ['KeyK', 'ㅏ'], ['KeyL', 'ㅣ']],
  [['KeyZ', 'ㅋ'], ['KeyX', 'ㅌ'], ['KeyC', 'ㅊ'], ['KeyV', 'ㅍ'], ['KeyB', 'ㅠ'], ['KeyN', 'ㅜ'], ['KeyM', 'ㅡ']],
];

export const SHIFTED: Readonly<Record<string, string>> = { ㅂ: 'ㅃ', ㅈ: 'ㅉ', ㄷ: 'ㄸ', ㄱ: 'ㄲ', ㅅ: 'ㅆ', ㅐ: 'ㅒ', ㅔ: 'ㅖ' };

/** Taught as a starting consonant or vowel, or as a final. */
export const canType = (letter: string, taught: ReadonlySet<TaughtUnit>): boolean =>
  taught.has(letter) || taught.has(`-${letter}`);

export interface KeyboardOptions {
  taught: ReadonlySet<TaughtUnit>;
  /** Called after each key that changes the text. */
  onChange?: (text: string) => void;
  /** Called by the Check key, and by Enter, without spaces at the ends. Not called while nothing is typed. */
  onSubmit: (text: string) => void;
}

export interface LetterKeyboard {
  node: HTMLElement; // the typed text, with the keys under it
  value: () => string;
  clear: () => void; // doesn't call onChange
}

interface Active { node: HTMLElement; key: (e: KeyboardEvent) => void }
let active: Active | undefined; // the newest keyboard gets the computer's keys
let listening = false;

function listen(): void {
  if (listening) return;
  listening = true;
  document.addEventListener('keydown', (e) => {
    if (!active?.node.isConnected || active.node.closest('[hidden]')) return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('input, select, textarea')) return;
    active.key(e);
  });
}

export function letterKeyboard({ taught, onChange, onSubmit }: KeyboardOptions): LetterKeyboard {
  let text = '';
  let shift = false;

  const output = el('output', { lang: 'ko', className: 'ko kb-text' });
  output.setAttribute('aria-label', 'What you typed');

  const set = (next: string) => {
    if (next === text) return;
    // Typing takes the focus off a button outside the keys (Play, say), so that Enter then means Check.
    const focused = document.activeElement;
    if (focused instanceof HTMLButtonElement && !keys.contains(focused)) focused.blur();
    text = next;
    output.textContent = text;
    onChange?.(text);
  };
  const type = (letter: string) => {
    if (canType(letter, taught)) set(press(text, letter));
  };
  let submitted = -Infinity;
  const submit = () => {
    // A double tap on Check sends the answer once.
    if (!text.trim() || performance.now() - submitted < 400) return;
    submitted = performance.now();
    onSubmit(text.trim());
  };
  const space = () => {
    if (text && !text.endsWith(' ')) set(press(text, ' '));
  };

  /** Every tap counts, unlike `button()` in ui.ts, which drops the second click of a quick pair. */
  const key = (className: string, action: () => void, label = '') =>
    onTap(el('button', { type: 'button', className: `kb-key ${className}`, textContent: label }), action);

  const letters = LAYOUT.map((row) => row.map(([, plain]) => {
    const b = key('ko', () => {
      const letter = shift ? SHIFTED[plain] ?? plain : plain;
      setShift(false);
      type(letter);
    });
    b.lang = 'ko';
    return { b, plain };
  }));
  const shiftKey = key('kb-wide kb-shift', () => setShift(!shift), 'Shift');
  holds.add(shiftKey);
  shiftKey.disabled = !Object.values(SHIFTED).some((letter) => canType(letter, taught));
  const eraseKey = key('kb-wide', () => set(erase(text)), 'Erase');

  function setShift(on: boolean): void {
    shift = on;
    shiftKey.setAttribute('aria-pressed', String(on));
    for (const { b, plain } of letters.flat()) {
      const letter = on ? SHIFTED[plain] ?? plain : plain;
      const known = canType(letter, taught);
      b.textContent = known ? letter : '';
      b.disabled = !known;
      if (known) b.removeAttribute('aria-label');
      else b.setAttribute('aria-label', 'Not learned yet');
    }
  }
  setShift(false);

  const row = (className: string, ...keys: Node[]) => el('div', { className: `kb-row ${className}` }, ...keys);
  const keys = tapGaps(el('div', { className: 'kb-keys' },
    row('', ...letters[0]!.map((k) => k.b)),
    row('kb-middle', ...letters[1]!.map((k) => k.b)),
    row('', shiftKey, ...letters[2]!.map((k) => k.b), eraseKey),
    row('', key('kb-space', space, 'Space'), key('kb-check primary', submit, 'Check'))));
  keys.setAttribute('role', 'group');
  keys.setAttribute('aria-label', 'Korean keyboard');

  const node = el('div', { className: 'kb' }, output, keys);
  active = {
    node,
    key(e) {
      const onButton = e.target instanceof Element && !!e.target.closest('button, a');
      if (e.key === 'Backspace') set(erase(text));
      else if (e.key === 'Enter' || e.key === ' ') {
        if (onButton || e.repeat) return; // a focused button keeps its own Enter and Space
        if (e.key === 'Enter') submit();
        else space();
      } else {
        const plain = LAYOUT.flat().find(([code, letter]) => code === e.code || letter === e.key)?.[1];
        // Some keyboards send the double letter itself.
        const double = Object.values(SHIFTED).includes(e.key) ? e.key : undefined;
        const letter = double ?? (plain && (e.shiftKey ? SHIFTED[plain] ?? plain : plain));
        if (!letter) return;
        setShift(false);
        type(letter);
      }
      e.preventDefault();
    },
  };
  listen();

  return {
    node,
    value: () => text,
    clear() {
      text = '';
      output.textContent = '';
      setShift(false);
    },
  };
}
