import './styles.css';
import { SafetyCopyError } from './backup';
import { UNITS } from './content';
import type { Unit } from './content/types';
import { createPlayer } from './course2/audio/player';
import { CURRICULUM } from './course2/content';
import { databaseName, readFlags, syncConfig, type Flags } from './course2/flag';
import type { Curriculum } from './course2/types';
import { dayKey } from './dates';
import { openAppDb, readAppData, requestPersistence, UpgradeError } from './db';
import { downloadJson, exportName } from './export';
import { DECKS } from './flashcards/decks';
import type { Deck } from './flashcards/types';
import { newDayWatcher, pendingTalk } from './newday';
import { registerServiceWorker } from './register-sw';
import { checkScreen } from './screens/check';
import { fixesScreen } from './screens/fixes';
import { flashcardsScreen } from './screens/flashcards';
import { fundScreen } from './screens/fund';
import { homeScreen } from './screens/home';
import { kLessonScreen } from './screens/k/lesson';
import { kPracticeScreen } from './screens/k/practice';
import { kReviewScreen } from './screens/k/review';
import { kStartScreen } from './screens/k/start';
import { kWhereScreen } from './screens/k/where';
import { lessonScreen } from './screens/lesson';
import { lineScreen } from './screens/line';
import { mapScreen } from './screens/map';
import { reviewScreen } from './screens/review';
import { seasonScreen } from './screens/season';
import { settingsScreen } from './screens/settings';
import { signinScreen } from './screens/signin';
import { createSync } from './sync/engine';
import { askForWorker, CLOSE_OTHERS, REOPEN, waitForOthers } from './tabs';
import { supabaseAdapter } from './sync/supabase';
import { button, el, NO_AUDIO, withKorean, type App, type Screen, type ScreenName } from './ui';
import { createVoice } from './voice';

/** ?today=YYYY-MM-DD moves the clock, in dev and test builds only. */
function makeClock(): () => Date {
  if (import.meta.env.DEV) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(new URLSearchParams(location.search).get('today') ?? '');
    if (m) {
      const real = new Date();
      const fake = new Date(+m[1]!, +m[2]! - 1, +m[3]!, real.getHours(), real.getMinutes(), real.getSeconds());
      const offset = fake.getTime() - real.getTime();
      return () => new Date(Date.now() + offset);
    }
  }
  return () => new Date();
}

/** ?content=fixture or ?content=none replaces the course, in dev and test builds only. */
async function courseUnits(): Promise<readonly Unit[]> {
  if (import.meta.env.DEV) {
    const content = new URLSearchParams(location.search).get('content');
    if (content === 'none') return [];
    if (content === 'fixture') return (await import('../tests/unit-fixture')).FIXTURE_UNITS;
  }
  return UNITS;
}

/** ?decks=fixture replaces the flashcard decks, in dev and test builds only. */
async function flashDecks(): Promise<readonly Deck[]> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('decks') === 'fixture') {
    return (await import('../tests/flashcards-fixture')).FIXTURE_DECKS;
  }
  return DECKS;
}

/** Null while the new course is off. ?course=fixture, in dev and test builds only, uses the made-up one. */
async function newCourse(flags: Flags): Promise<Curriculum | null> {
  if (import.meta.env.DEV && flags.fixture) return (await import('../tests/course2-fixture')).FIXTURE_CURRICULUM;
  return flags.course ? CURRICULUM : null;
}

const screens: Record<ScreenName, Screen> = {
  home: homeScreen,
  check: checkScreen,
  review: (app, root) => reviewScreen(app, root, 'full'),
  'review-short': (app, root) => reviewScreen(app, root, 'short'),
  lesson: lessonScreen,
  line: lineScreen,
  fixes: (app, root) => fixesScreen(app, root),
  'lesson-fixes': (app, root) => fixesScreen(app, root, true),
  fund: fundScreen,
  settings: settingsScreen,
  signin: signinScreen,
  map: mapScreen,
  season: seasonScreen,
  flashcards: flashcardsScreen,
  'k-start': kStartScreen,
  'k-lesson': kLessonScreen,
  'k-review': (app, root) => kReviewScreen(app, root, false),
  'k-review-short': (app, root) => kReviewScreen(app, root, true),
  'k-where': kWhereScreen,
  'k-practice': kPracticeScreen,
};

/**
 * The safety copies can't be used, or the storage couldn't be updated, so nothing may be written.
 * The data can still be exported.
 */
function stopped(view: HTMLElement, status: HTMLElement, problem: string, database: string): void {
  const say = (text: string) => { status.textContent = text; result.textContent = text; };
  const result = el('p', {});
  view.replaceChildren(
    el('h1', { textContent: 'Korean App' }),
    el('p', { textContent: `${problem}, so it stopped. Nothing was changed.` }),
    el('p', { textContent: 'Likely causes are a full disk, damaged browser storage, a newer version of the app used in this browser, or a private (Incognito) window.' }),
    el('p', { textContent: 'Export your data first and keep the file. Then close other tabs of this app, free some space, and reload. Do not clear the browser data for this app.' }),
    button('Export my data', async () => {
      try {
        const now = new Date();
        const name = exportName(now);
        downloadJson(name, { exportedAt: now.toISOString(), ...(await readAppData(database)) });
        say(`Downloaded ${name}.`);
      } catch (error) {
        console.error(error);
        say("Couldn't read your data, so nothing was downloaded.");
      }
    }, 'primary'),
    result);
}

/**
 * Comes back once no other window runs old code (see tabs.ts). After a wait it says what to do, and lets him
 * continue anyway, which isn't remembered. `outdated` means another message has taken the screen for good.
 */
function onlyNewWindows(view: HTMLElement, status: HTMLElement, outdated: () => boolean): Promise<void> {
  const show = (...nodes: HTMLElement[]) => view.replaceChildren(el('h1', { textContent: 'Korean App' }), ...nodes);
  return new Promise((done) => {
    const attempt = async () => {
      status.textContent = '';
      // Said only if the check isn't quick, so it doesn't flash by.
      const slow = setTimeout(() => {
        if (!outdated()) show(el('p', { textContent: 'Finishing the update…' }));
      }, 500);
      const others = await waitForOthers();
      clearTimeout(slow);
      if (outdated()) return;
      if (others === 'clear') return done();
      const text = others === 'open' ? CLOSE_OTHERS : REOPEN;
      const again = () => {
        show(); // the buttons go at once, so a second tap can't start a second wait
        askForWorker();
        void attempt();
      };
      show(el('p', { textContent: text }), button('Try again', again, 'primary'), button('Continue anyway', () => {
        status.textContent = '';
        done();
      }));
      status.textContent = text;
    };
    void attempt();
  });
}

async function start(shell: HTMLElement): Promise<void> {
  const view = el('div');
  const status = el('p', { className: 'sr-only' });
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true'); // Korean is marked in pieces, and it is read as one message
  shell.replaceChildren(view, status);

  const fail = (text: string) => view.replaceChildren(el('h1', { textContent: 'Korean App' }), el('p', { textContent: text }));
  void requestPersistence();
  // Opening can wait on another tab with nothing to say so, and the page must not stay blank.
  const opening = el('div', {}, el('p', { textContent: 'Opening…' }));
  view.replaceChildren(opening);
  const slow = setTimeout(() => {
    if (!opening.isConnected) return; // another message took its place
    const hint = 'If this stays, close other tabs of this app.';
    opening.append(el('p', { textContent: hint }));
    status.textContent = hint;
  }, 5000);
  // Chosen before anything is opened, so an override never touches the real database.
  const flags = readFlags(location.search);
  const database = databaseName(flags);
  let db;
  let outdated = false; // a newer version took over, and this tab's database is closed
  try {
    db = await openAppDb(database, {
      onBlocked: () => fail('Close the other tabs of this app to finish updating. This page will then continue.'),
      onBlocking: () => {
        outdated = true;
        fail('A newer version of the app is open in another tab. Close the other tabs of this app, then reload this one.');
      },
    });
  } catch (error) {
    console.error(error);
    if (error instanceof SafetyCopyError) stopped(view, status, "The app couldn't open or write its safety copy", database);
    else if (error instanceof UpgradeError) stopped(view, status, "The app couldn't update its storage", database);
    else fail("The app can't open its storage, so nothing can be saved. Use a normal Chrome window (not Incognito), then reload.");
    return;
  } finally {
    clearTimeout(slow);
    status.textContent = ''; // the advice mustn't stay for screen readers
  }

  const now = makeClock();
  if (!(await db.getSetting('firstUse'))) await db.putSetting('firstUse', dayKey(now()));
  let current: ScreenName = 'home';
  let notice: string | undefined; // the message on the current screen
  const units = await courseUnits();
  const decks = await flashDecks();
  const course = await newCourse(flags);
  // Before sync, which can bring in records of the course, or be how an old window overwrites them.
  if (course) await onlyNewWindows(view, status, () => outdated);
  // Typing that a redraw would lose.
  let typed = false;
  view.addEventListener('input', () => { typed = true; });

  const config = syncConfig(flags);
  // Not once a newer version has closed this tab's database.
  const syncNow = () => { if (!outdated) void sync?.run(); };
  const sync = config && createSync({
    db, adapter: supabaseAdapter(config), host: config.url, stateName: `${database}-sync`,
    canApply: () => !outdated && (current === 'home' || current === 'settings'),
    async changed() {
      app.askTalkId = pendingTalk(await db.getTalks(), dayKey(now()));
      // The message stays on screen, and isn't announced again.
      if ((current === 'home' || current === 'settings') && !typed && !view.querySelector('[data-keep]')) {
        render(current, notice, false);
      }
    },
  });

  const voice = createVoice();
  const audio = course || flags.practice ? await createPlayer({ db, voice }) : NO_AUDIO;
  const app: App = {
    db,
    units,
    decks,
    now,
    voice,
    course,
    practice: flags.practice,
    audio,
    sync,
    askTalkId: pendingTalk(await db.getTalks(), dayKey(now())),
    announce(text) {
      status.textContent = '';
      setTimeout(() => { status.replaceChildren(...withKorean(text)); }, 50);
    },
    go(name, message) {
      if (outdated) return;
      voice.stop();
      audio.stop();
      notice = message;
      render(name, message, true);
    },
  };
  function render(name: ScreenName, message: string | undefined, speak: boolean): void {
    if (outdated) return;
    current = name;
    const root = el('section');
    screens[name](app, root).then(() => {
      if (outdated) return;
      if (message) {
        root.prepend(el('p', { className: 'notice', textContent: message }));
        if (speak) app.announce(message);
      }
      view.replaceChildren(root);
      typed = false;
      window.scrollTo(0, 0);
      root.querySelector<HTMLElement>('h1')?.focus();
    }).catch((error: unknown) => {
      console.error(error);
      if (!outdated) fail('Something went wrong. Reload the page. Your saved progress is kept.');
    });
    if (name === 'home') syncNow();
  }
  app.go('home');

  // A tab left open overnight: refresh Home. Other screens are left alone and catch up on the next visit to Home.
  // It is also checked every minute, so a planned return shows up on a screen that stays on past midnight.
  const checkDay = newDayWatcher(now, async () => {
    if (outdated) return;
    app.askTalkId = pendingTalk(await db.getTalks(), dayKey(now()));
    if (current === 'home' && !typed) app.go('home');
  });
  setInterval(checkDay, 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      voice.stop();
      return audio.stop();
    }
    checkDay();
    syncNow();
  });
  window.addEventListener('online', syncNow);
}

const shell = document.querySelector<HTMLElement>('#app');
if (shell) void start(shell);
registerServiceWorker();
