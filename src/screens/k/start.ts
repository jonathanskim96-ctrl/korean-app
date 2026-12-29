import { dayKey } from '../../dates';
import { askForWorker, CLOSE_OTHERS, otherWindows, REOPEN, waitForOthers } from '../../tabs';
import { button, el, korean, MACHINE_VOICE, once, trySave, type App } from '../../ui';

/** What the new course is, and the one button that starts it. Nothing is written until that button. */

/**
 * Whether another window of the app still runs old code, which could overwrite the course's records, and how
 * long Start waits for that to pass. Properties, so tests can replace them. `waitMs` unset means the usual wait.
 */
export const oldWindows: { check: typeof otherWindows; waitMs?: number } = { check: otherWindows };

/** The first word of lesson 1. */
const SAMPLE = '아이';
/** Voices can load after the page. This long without one, and the screen says there is none. */
const VOICE_WAIT = 1500;
const SAY_AFTER = 500;

const LOOKING = 'Looking for a Korean voice…';
const FOUND = 'A Korean voice was found. Play it to make sure you can hear it.';
const NO_VOICE = "No Korean voice was found, so you couldn't pass lessons yet.";
const NO_VOICE_HOW = "On an Android phone, open the phone's Settings, search for “text-to-speech”, and install "
  + 'Korean. Then close this app completely, and reopen it.';
const NOT_HEARD = "If you heard nothing, turn up the volume. If it's still silent, install Korean in your phone's "
  + 'text-to-speech settings.';

/**
 * A line with room kept for the longest thing it will say, so that nothing below it moves. A button that moves
 * as it is tapped can put Start under a finger aimed at Home.
 */
function held(line: HTMLElement, ...texts: string[]): HTMLElement {
  // Drawn by the stylesheet and never seen or read out.
  const room = texts.map((text) => {
    const space = el('p', { className: `k-room ${line.className}` });
    space.dataset.room = text;
    space.setAttribute('aria-hidden', 'true');
    return space;
  });
  return el('div', { className: 'k-held' }, ...room, line);
}

function voiceTest(app: App): HTMLElement {
  const state = el('p', { textContent: LOOKING });
  state.setAttribute('role', 'status');
  const advice = el('p', { className: 'soft', textContent: NOT_HEARD });
  advice.style.visibility = 'hidden';
  const say = (text: string) => {
    advice.textContent = text;
    advice.style.visibility = '';
  };
  const play: HTMLButtonElement = button('Play a test word', async () => {
    play.setAttribute('aria-busy', 'true');
    state.textContent = 'Playing…';
    const played = await app.audio.play(SAMPLE).catch(() => 'unavailable' as const);
    // Left the screen, which stops the sound. That isn't a broken voice.
    if (!play.isConnected) return;
    play.removeAttribute('aria-busy');
    state.textContent = played === 'unavailable' ? "The test word didn't play." : 'You should have heard the word above.';
    say(NOT_HEARD);
  });
  play.style.visibility = 'hidden';
  let timer: ReturnType<typeof setTimeout>;
  const found = () => {
    if (app.audio.source(SAMPLE) === null) return false;
    clearTimeout(timer);
    state.textContent = FOUND;
    advice.style.visibility = 'hidden';
    play.style.visibility = '';
    return true;
  };
  if (!found()) {
    timer = setTimeout(() => {
      if (found()) return;
      state.textContent = NO_VOICE;
      say(NO_VOICE_HOW);
      app.announce(NO_VOICE_HOW);
    }, VOICE_WAIT);
    app.voice.whenAvailable(found);
  }
  const word = korean(SAMPLE);
  word.classList.add('big');
  return el('div', { className: 'card' }, el('h2', { textContent: 'Test the Korean voice' }),
    word, el('p', { textContent: "This means “child.” You don't need to read it yet, only hear it." }),
    held(state, FOUND, NO_VOICE), play, held(advice, NOT_HEARD, NO_VOICE_HOW));
}

export async function kStartScreen(app: App, root: HTMLElement): Promise<void> {
  const title = el('h1', { tabIndex: -1, textContent: 'Start the new course' });
  const home = button('Home', () => app.go('home'));
  const started = async () => (await app.db.getSetting('course')) !== undefined;
  if (await started()) {
    root.append(title, el('p', { textContent: "You've already started the new course." }), home);
    return;
  }

  const run = once();
  const blocked = el('p', { className: 'notice', hidden: true });

  const begin = async (tapped: HTMLButtonElement) => {
    // Another tab, or sync, may have started it meanwhile. The first date stays.
    const write = async () => {
      if (!await started()) await app.db.putSetting('course', { started: dayKey(app.now()) });
    };
    if (await trySave(app, tapped, write)) app.go('home', 'The new course has started.');
  };

  const start: HTMLButtonElement = button('Start the new course', () => run(async () => {
    if (start.textContent === 'Try again') askForWorker();
    blocked.hidden = true;
    anyway.hidden = true;
    start.setAttribute('aria-busy', 'true');
    // Said only if the check isn't quick, so it doesn't flash by.
    const slow = setTimeout(() => {
      if (!start.isConnected) return;
      blocked.textContent = 'Finishing the update…';
      blocked.hidden = false;
      app.announce('Finishing the update…');
    }, SAY_AFTER);
    const others = await waitForOthers({ ...oldWindows });
    clearTimeout(slow);
    blocked.hidden = true;
    start.removeAttribute('aria-busy');
    if (!start.isConnected) return; // left the screen while it waited
    if (others === 'clear') return begin(start);
    const text = others === 'open' ? CLOSE_OTHERS : REOPEN;
    blocked.textContent = text;
    blocked.hidden = false;
    start.textContent = 'Try again';
    anyway.hidden = false;
    app.announce(text);
  }), 'primary');
  // His choice, for this once only.
  const anyway: HTMLButtonElement = button('Continue anyway', () => run(() => begin(anyway)));
  anyway.hidden = true;

  root.append(title,
    el('p', { textContent: 'This course starts from the first letter. You learn letters, then words, then sentences.' }),
    el('p', { textContent: 'A word counts as learned only when you spell it yourself, with no hints. '
      + 'You move on when you pass a check, or after several tries if only similar sounds hold you up.' }),
    el('p', { textContent: 'Each lesson aims for about 20 minutes.' }),
    el('p', { textContent: 'Your old progress is kept, but not shown.' }),
    el('p', { className: 'notice', textContent: 'All the Korean is AI-written. No fluent speaker has checked it, '
      + "or the voice you'll hear." }),
    el('p', { className: 'soft', textContent: MACHINE_VOICE }),
    voiceTest(app),
    el('p', { textContent: 'Before you start, close this app everywhere else on this device.' }),
    blocked, start, anyway, home);
}
