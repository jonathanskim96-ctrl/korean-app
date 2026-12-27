/**
 * Typing with two thumbs. A browser sends no `click` when a second finger lands before the first has lifted,
 * so letter keys and tiles take each finger from pointer events. Shared by the keyboard, practice, and lessons.
 *
 * - Actions run in the order the fingers went down, whatever order they lift in.
 * - The next finger settles the ones still down: a short press counts then, and a long one (a resting thumb,
 *   or a lift that never arrived) is dropped, so nothing waits for it.
 * - A finger that slides off its button, or is cancelled (a scroll, say), does nothing. A few pixels of
 *   drift are allowed, but never onto another button.
 * - `click` still works for a keyboard or a screen reader, and one tap never counts twice.
 * - A tap or click doesn't move the focus, so that Enter afterwards doesn't press the same button again.
 */

interface Press { pointerId: number; button: HTMLButtonElement; action: () => void; state: 'down' | 'up' | 'off'; at: number }

/** A finger down this long when the next one lands is resting, not typing. In milliseconds. */
const RESTING_MS = 500;
/** How far outside a button still counts as on it. In CSS pixels. */
const REACH = 5;

const actions = new WeakMap<HTMLButtonElement, () => void>();
/** Buttons that count however long they are held: Shift may be, while looking for the letter. */
export const holds = new WeakSet<HTMLButtonElement>();

const presses: Press[] = []; // oldest first
let listening = false;

/** Runs what has lifted, stopping at a finger that is still down. */
function flush(): void {
  while (presses.length && presses[0]!.state !== 'down') {
    const { state, button, action } = presses.shift()!;
    if (state === 'up' && button.isConnected) action();
  }
}

/** How far the point is outside the node; 0 inside it. */
const distance = (e: PointerEvent, node: Element): number => {
  const r = node.getBoundingClientRect();
  return Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
};

/** On the button, or just off it and not on another one. */
function within(e: PointerEvent, button: HTMLButtonElement): boolean {
  if (distance(e, button) > REACH) return false;
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('button');
  return !over || over === button;
}

/** A screen reader's made-up pointer has no type, and is left to `click`. */
const real = (e: PointerEvent): boolean => !!e.pointerType && e.button === 0;

function down(e: PointerEvent, button: HTMLButtonElement, action: () => void): void {
  for (const p of presses) if (p.state === 'down') p.state = holds.has(p.button) || e.timeStamp - p.at < RESTING_MS ? 'up' : 'off';
  flush();
  presses.push({ pointerId: e.pointerId, button, action, state: 'down', at: e.timeStamp });
}

/** On the document, so a finger is followed even if its button has left the page. */
function listen(): void {
  if (listening) return;
  listening = true;
  const follow = (type: 'pointermove' | 'pointerup' | 'pointercancel') =>
    document.addEventListener(type, (e) => {
      const press = presses.find((p) => p.pointerId === e.pointerId && p.state === 'down');
      if (!press) return;
      if (type === 'pointercancel' || !within(e, press.button)) press.state = 'off';
      else if (type === 'pointerup') press.state = 'up';
      flush();
    }, true);
  follow('pointermove');
  follow('pointerup');
  follow('pointercancel');
}

/** Stops a tap or click from moving the focus to this button. A keyboard can still reach it. */
export function keepsFocus<T extends HTMLElement>(node: T): T {
  node.addEventListener('mousedown', (e) => e.preventDefault());
  return node;
}

/**
 * A finger that lands between the buttons in `area`, which were given to `onTap`, presses the nearest one
 * if it is close enough.
 */
export function tapGaps<T extends HTMLElement>(area: T): T {
  area.addEventListener('pointerdown', (e) => {
    if (!real(e) || (e.target as Element).closest('button')) return;
    const [nearest] = [...area.querySelectorAll('button')]
      .map((button) => ({ button, away: distance(e, button) }))
      .sort((a, b) => a.away - b.away);
    const action = nearest && actions.get(nearest.button);
    if (action && nearest.away <= REACH && !nearest.button.disabled) down(e, nearest.button, action);
  });
  // As on the buttons: no click after a touch.
  area.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); });
  return keepsFocus(area);
}

/** Calls `action` once for each tap, click, or activation of the button. */
export function onTap(button: HTMLButtonElement, action: () => void): HTMLButtonElement {
  listen();
  actions.set(button, action);
  let pressed = false; // a pointer is on it, or has only just left
  button.addEventListener('pointerdown', (e) => {
    if (!real(e) || button.disabled) return;
    pressed = true;
    down(e, button, action);
  });
  // A mouse's click follows at once, before this timer.
  const release = () => { setTimeout(() => { pressed = false; }); };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  // No click or mouse events after a touch: they could land on whatever the action has just put there.
  button.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); });
  button.addEventListener('click', (e) => {
    // `detail` is 0 when a keyboard or a screen reader activates the button.
    if (!pressed || e.detail === 0) action();
  });
  return keepsFocus(button);
}
