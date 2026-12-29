import { CURRICULUM } from '../../course2/content';
import { createDriver } from '../../course2/driver';
import { databaseName, readFlags } from '../../course2/flag';
import { allResults, clearedLessons } from '../../course2/position';
import type { Curriculum, KRow } from '../../course2/types';
import { addDays, dayKey } from '../../dates';
import { activePause } from '../../pause';
import { button, el, loadItems, MACHINE_VOICE, once, tappable, trySave, withKorean, type App } from '../../ui';
import type { Voice } from '../../voice';
import { linesUsed, weekView, type DayStatus } from '../../week';
import { courseLines } from '../line';
import { HIDDEN } from '../reading';
import { todaysMisses } from './missed';
import { plansNow } from './plans';
import { lessonNumber, stageDone } from './where';

/** Home while the new course is on: one main button for whatever comes next. */

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STATUS: Record<DayStatus, string> = {
  done: 'Done', skip: 'Skip day', missed: 'Missed', today: 'Today', upcoming: 'Coming up', before: 'Not started',
  paused: 'Paused',
};

const FEEDBACK = "You've finished your first five lessons. Note anything that felt too slow, too hard, or unclear, "
  + 'and ask for it to be changed. Nothing is locked.';

const LABELS: Record<KRow['type'], { begin: string; again: string; on: string; silent: string }> = {
  lesson: {
    begin: "Start today's lesson", again: "Start today's lesson", on: 'Continue lesson', silent: 'Open the lesson anyway',
  },
  practice: {
    begin: "Start today's practice", again: "Start today's practice", on: 'Continue practice',
    silent: 'Open the practice anyway',
  },
  check: { begin: 'Start the check', again: 'Retake the check', on: 'Continue the check', silent: 'Open the check anyway' },
};

const NO_VOICE = 'No Korean voice was found on this device. Lessons wait until it has one, because they can\'t be '
  + 'passed without sound. On an Android phone, open Settings, search for “text-to-speech”, and install Korean. Then '
  + 'close this app completely, and reopen it. Flashcards and review still work where they don\'t need sound.';

/**
 * How long with no voice before Home says so. Voices can load after the page, and Home never waits for them:
 * it is drawn as usual, and changed in place.
 */
const VOICE_WAIT = 2500;
/** Taps are ignored for this long after a change, so one can't land on a button that has just moved. */
const SETTLE_MS = 350;
let noVoice = false; // the wait has run out before, so a later Home can say so as it is drawn

/** Whether any of the course can be heard here, by a clip or a voice. */
const audible = (app: App, course: Curriculum) => [
  ...course.items.flatMap((i) => (i.kind === 'letter' ? i.syllables : [i.korean])),
  ...course.lessons.flatMap((l) => l.syllables),
].some((text) => app.audio.source(text) !== null);

const voiceNote = () => el('p', { className: 'notice', textContent: NO_VOICE });

/** Stops the watch of the Home drawn last. There is only ever one. */
let stopWatching = () => {};
/** What a voice that loads late is told to. The voice keeps callbacks until then, so it is given only one. */
let lateVoice = () => {};
const asked = new WeakSet<Voice>();

function whenVoice(voice: Voice, call: () => void): void {
  lateVoice = call;
  if (asked.has(voice)) return;
  asked.add(voice);
  voice.whenAvailable(() => {
    asked.delete(voice);
    lateVoice();
  });
}

/**
 * Changes a Home that is already on screen, when it turns out there is no voice, or one turns up: loaded
 * late, or installed while away. Nothing moves the focus or scrolls, and a focused button is left in place.
 */
function watchForVoice(app: App, course: Curriculum, root: HTMLElement, at: {
  next: HTMLElement; note: HTMLElement; lines: HTMLElement;
}): void {
  let gone = false;
  let pressed = false;
  let release = () => {};
  let wait: ReturnType<typeof setTimeout> | undefined;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const down = () => { pressed = true; };
  const up = () => {
    pressed = false;
    setTimeout(release); // after the click this press makes
  };
  const events = [['pointerdown', down], ['pointerup', up], ['pointercancel', up]] as const;
  for (const [name, listener] of events) document.addEventListener(name, listener, true);

  // Left, by whatever way: the root is taken off the page.
  const left = new MutationObserver((changes) => {
    if (changes.some((change) => [...change.removedNodes].includes(root))) stop();
  });
  left.observe(document.body, { childList: true, subtree: true });
  const stop = () => {
    gone = true;
    left.disconnect();
    clearTimeout(wait);
    clearTimeout(settle);
    for (const [name, listener] of events) document.removeEventListener(name, listener, true);
    document.removeEventListener('visibilitychange', look);
    lateVoice = () => {};
    pressed = false;
    release();
  };
  stopWatching = stop;

  let latest = 0;
  const show = async (silent: boolean) => {
    const mine = ++latest;
    const nodes = await nextUp(app, course, silent);
    const line = await lineButton(app, course);
    // Not under a finger.
    while (pressed) await new Promise<void>((done) => { release = done; });
    if (gone || mine !== latest) return;
    at.note.replaceChildren(...(silent ? [voiceNote()] : []));
    const fresh = el('div', {}, ...nodes);
    if (fresh.textContent !== at.next.textContent && !at.next.contains(document.activeElement)) {
      at.next.replaceChildren(...nodes);
    }
    if (!at.lines.contains(document.activeElement)) at.lines.replaceChildren(...line);
    root.style.pointerEvents = 'none';
    clearTimeout(settle);
    settle = setTimeout(() => { root.style.pointerEvents = ''; }, SETTLE_MS);
    if (silent) app.announce(NO_VOICE);
  };

  const look = () => {
    if (gone || document.visibilityState !== 'visible' || !audible(app, course)) return;
    if (at.note.hasChildNodes() || !at.lines.hasChildNodes()) void show(false);
  };
  document.addEventListener('visibilitychange', look);
  whenVoice(app.voice, look);
  if (!at.note.hasChildNodes()) {
    wait = setTimeout(() => {
      if (audible(app, course)) return look();
      noVoice = true;
      void show(true);
    }, VOICE_WAIT);
  }
}

const lineButton = async (app: App, course: Curriculum) => ((await courseLines(app, course, false)).length
  ? [button("Today's line", () => app.go('line'))] : []);

/** Whether today's lesson left misses of a check answered from sound, to be looked at again. */
async function hasMisses(app: App, course: Curriculum): Promise<boolean> {
  return todaysMisses(course, await app.db.getProgress(), dayKey(app.now())).length > 0;
}

const card = (heading: string, ...more: Node[]) => el('div', { className: 'card' }, el('h2', { textContent: heading }), ...more);
const line = (text: string, className = '') => el('p', { className }, ...withKorean(text));

/** The main card or button, and the short review, for whatever comes next. */
async function nextUp(app: App, course: Curriculum, silent: boolean): Promise<Node[]> {
  const { db } = app;
  const driver = createDriver({
    db, curriculum: course, audio: app.audio, voice: app.voice, now: app.now,
    name: databaseName(readFlags(location.search)),
  });
  const state = await driver.home();
  if (!state.started) {
    return [card('A new course', line('It starts from the first letter. Your old progress is kept, but not shown.')),
      button('Get started', () => app.go('k-start'), 'primary')];
  }

  const today = dayKey(app.now());
  if (activePause(await db.getPauses(), today)) {
    const run = once();
    const resume: HTMLButtonElement = button('Resume', () => run(async () => {
      if (await trySave(app, resume, () => db.endPause(dayKey(app.now())))) app.go('home', 'Welcome back.');
    }), 'primary');
    return [card('Paused', line('Nothing is piling up. Your place is saved.'), resume)];
  }

  const short = button('Short review (5 min)', () => app.go('k-review-short'));
  // The end screen's list is gone once the app is closed, so it can be opened again for the rest of the day.
  const missed = state.doneToday && await hasMisses(app, course)
    ? [button('See what you missed', () => app.go('k-lesson'))] : [];
  // Without sound, or with answers that review leaves out today, only what would hold something is offered.
  const plans = silent || missed.length ? await plansNow(app, course) : { lesson: true, review: true };
  const review = () => (plans.review ? [button('Start review', () => app.go('k-review'), 'primary'), short] : []);
  const lesson = course.lessons.find((l) => l.id === state.lessonId);
  if (state.outOfLessons || !lesson || !state.type) {
    const done = stageDone(course);
    return [card(done.title, line(done.text)), ...review(), ...missed];
  }
  if (state.doneToday) {
    return [el('p', { className: 'notice', textContent: "Today's lesson is done." }), ...review(), ...missed];
  }

  // It would end at once, so it isn't offered as today's lesson.
  if (!state.open && !plans.lesson) return review();
  const labels = LABELS[state.type];
  const ids = new Set(course.items.map((i) => i.id));
  // Before anything has been learned, there is nothing to review.
  const reviewable = (await db.getCards()).some((c) => ids.has(c.phraseId) && c.introducedAt);
  return [
    card(`Stage ${lesson.stage}, lesson ${lessonNumber(lesson)}`, line(lesson.title),
      ...(state.type === 'practice' ? [line('Nothing new today. You take the check again, and then go over what you missed.', 'soft')] : [])),
    // With no voice it can't be passed, so it isn't offered as if it could. A voice can still load late.
    button(silent ? labels.silent : state.open ? labels.on : state.retake ? labels.again : labels.begin,
      () => app.go('k-lesson'), silent ? '' : 'primary'),
    ...(reviewable && plans.review ? [short] : []),
  ];
}

export async function kHomeScreen(app: App, root: HTMLElement): Promise<void> {
  stopWatching(); // one that never reached the page would not see itself leave
  const { db } = app;
  const course = app.course ?? CURRICULUM;
  const run = once();
  const now = app.now();
  const firstUse = (await db.getSetting<string>('firstUse')) ?? dayKey(now);
  const moment = await db.getSetting<string>('moment');
  const started = (await db.getSetting('course')) !== undefined;
  root.append(el('h1', { tabIndex: -1, textContent: 'Korean App' }));
  if (moment) root.append(el('p', { className: 'soft', textContent: `Your moment: ${moment}` }));

  const since = (await db.getSetting<string>('lastExport')) ?? firstUse;
  if (since < dayKey(addDays(now, -30))) {
    root.append(el('div', { className: 'notice' },
      el('p', { textContent: 'It has been over 30 days since your last export.' }),
      button('Back up in Settings', () => app.go('settings'))));
  }

  const account = await app.sync?.status();
  if (account && !account.email) {
    root.append(el('div', { className: 'notice' },
      el('p', { textContent: account.needsSignIn
        ? 'Sign in again to keep syncing. Your progress is safe on this device.'
        : 'Sign in to sync your progress between your devices.' }),
      button('Sign in', () => app.go('signin'))));
  }
  if (account?.updateNeeded) root.append(el('p', { className: 'notice', textContent: 'Update the app to finish syncing.' }));

  const items = await loadItems(app);
  const talks = await db.getTalks();
  const talk = talks.find((t) => t.id === app.askTalkId);
  const phrase = talk && items.byId.get(talk.phraseId);
  if (talk && talk.used === null && phrase && !items.hidden.has(phrase.id)) {
    const close = (used: boolean) => run(async () => {
      let marked = false;
      const write = async () => { marked = await db.closeTalk({ ...talk, id: talk.id! }, used, app.now()); };
      if (await trySave(app, answers, write)) {
        app.go('home', !used ? 'No problem.' : marked ? 'Nice. That one is marked as Used.' : 'Nice. Noted.');
      }
    });
    const answers: HTMLElement = el('div', { className: 'row' },
      button('Yes', () => close(true)), button('Not yet', () => close(false)));
    const off: HTMLButtonElement = button('This sounds off', () => run(async () => {
      const hidden = { ...items.record(phrase.id), hidden: true, hiddenAt: Date.now() };
      if (await trySave(app, off, () => db.putItem(hidden))) app.go('home', HIDDEN);
    }));
    root.append(card('Did you use it?', tappable(app, phrase.korean), answers, off));
  }

  if (started) {
    const cleared = clearedLessons(allResults(await db.getProgress()));
    if (cleared.has('s1-05') && !cleared.has('s1-06')) root.append(el('p', { className: 'notice', textContent: FEEDBACK }));
  }
  const heard = !started || audible(app, course);
  const silent = !heard && noVoice;
  // Each in a place of its own, to be changed where it stands.
  const next = el('div', {}, ...await nextUp(app, course, silent));
  const note = el('div', {}, ...(silent ? [voiceNote()] : []));
  const lines = el('div', {}, ...(started ? await lineButton(app, course) : []));
  root.append(next, note);
  if (!heard) watchForVoice(app, course, root, { next, note, lines });

  if (started) {
    root.append(button('Where you are', () => app.go('k-where')));
    root.append(lines);
  }
  root.append(button('Coffee fund', () => app.go('fund')));
  if (app.practice) root.append(button('Letter practice', () => app.go('k-practice')));
  root.append(button('Flashcards', () => app.go('flashcards')), button('Fix list', () => app.go('fixes')),
    button('Settings', () => app.go('settings')));

  if (started) {
    const skipDays = (await db.getSetting<number>('skipDays')) ?? 2;
    const week = weekView(await db.getLessons(), now, skipDays, firstUse, await db.getPauses());
    root.append(
      el('h2', { textContent: 'This week' }),
      el('ul', { className: 'week' }, ...week.days.map((d, i) => {
        const li = el('li', {}, el('span', { textContent: NAMES[i]! }), el('span', { textContent: STATUS[d.status] }));
        if (d.day === dayKey(now)) li.setAttribute('aria-current', 'date');
        return li;
      })),
      el('p', { textContent: `Skip days left: ${week.skipsLeft}` }));
    if (talks.length) root.append(el('p', { textContent: `Lines you used with her this week: ${linesUsed(talks, now)}` }));
    // Before the course starts, its start screen says it.
    root.append(el('p', { className: 'soft', textContent: MACHINE_VOICE }));
  }

  // Signed out, the notice above says so instead.
  if (account?.email) {
    root.append(el('p', { className: 'soft', textContent: account.failed
      ? "Sync: the last sync didn't finish. It will be tried again."
      : account.lastSync ? `Sync: last synced ${new Date(account.lastSync).toLocaleString('en-US')}.` : 'Sync: not synced yet.' }));
  }
}
