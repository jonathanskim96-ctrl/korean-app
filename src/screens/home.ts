import { catchingUp } from '../away';
import { LESSONS, position, SEASON, untaught } from '../course';
import { addDays, dayKey } from '../dates';
import { activePause, type Pause } from '../pause';
import { button, el, field, loadItems, once, tappable, trySave, withKorean, type App, type Screen } from '../ui';
import { kHomeScreen } from './k/home';
import { HIDDEN } from './reading';
import { linesUsed, weekView, type DayStatus } from '../week';

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STATUS: Record<DayStatus, string> = {
  done: 'Done', skip: 'Skip day', missed: 'Missed', today: 'Today', upcoming: 'Coming up', before: 'Not started',
  paused: 'Paused',
};

/** Said once the season is over. It names no date for what comes next. */
export const NO_NEXT_SEASON = "The next season isn't written yet. Reviews, today's line, and the Fix list keep working.";

const card = (heading: string, text: string, ...more: Node[]) =>
  el('div', { className: 'card' }, el('h2', { textContent: heading }), el('p', { textContent: text }), ...more);

/** Today's lesson when there is one to take, and the review buttons otherwise. */
async function courseButtons(app: App, pauses: readonly Pause[], waiting: boolean): Promise<Node[]> {
  const at = position(app.units, await app.db.getProgress(), dayKey(app.now()), pauses, waiting);
  const short = button('Short review (5 min)', () => app.go('review-short'));
  const review = [button("Start today's review", () => app.go('review'), 'primary'), short];
  // For when something else on the screen is the main thing to do.
  const plainReview = () => [button("Start today's review", () => app.go('review')), short];
  if (at.kind === 'none') return review;
  const done = () => el('p', { className: 'notice', textContent: "Today's lesson is done." });
  if (at.kind === 'unwritten') {
    return [...(at.doneToday ? [done()] : []), el('p', { textContent: `Unit ${at.unit} isn't written yet.` }), ...review];
  }
  if (at.kind === 'season-done') {
    return [card(`Season ${SEASON} is done`, NO_NEXT_SEASON, button('Season summary', () => app.go('season'))), ...review];
  }
  if (at.kind === 'season-check') {
    return [card('Season check', 'A short look back. There is no score. Anything missed comes back in Review.',
      button(at.progress ? 'Continue season check' : 'Start season check', () => app.go('lesson'), 'primary')),
    ...plainReview()];
  }
  const catchUpButton = (started: boolean) => button(started ? 'Continue lesson' : 'Start catch-up lesson',
    () => app.go('lesson'), 'primary');
  if (at.kind === 'free') {
    const about = card('Free week', 'Do anything you like. Reviews are here if you want them.');
    return at.lesson && !at.doneToday ? [about, catchUpButton(true), ...plainReview()] : [about, ...review];
  }
  if (at.kind === 'catchup') {
    const about = at.over
      ? card('Catch-up', "A catch-up lesson reviews, and teaches what you haven't reached yet. "
        + 'The free week comes after that.')
      : card('Catch-up week',
        "No new unit this week. A catch-up lesson reviews, and teaches anything you haven't reached yet.");
    if (at.doneToday) return [done(), about, short];
    if (!at.lesson) return [about, el('p', { textContent: 'Your catch-up lessons are done.' }), ...review];
    return [about, catchUpButton(!!at.progress), short];
  }
  if (at.doneToday) return [done(), short];
  const where = el('p', {},
    ...withKorean(`Unit ${at.unit.number}: ${at.unit.theme} · Lesson ${at.lesson} of ${LESSONS.length}`));
  const label = at.progress ? 'Continue lesson' : "Start today's lesson";
  return [where, button(label, () => app.go('lesson'), 'primary'), short];
}

export const homeScreen: Screen = async (app, root) => {
  if (app.course) return kHomeScreen(app, root);
  const { db } = app;
  const title = el('h1', { tabIndex: -1, textContent: 'Korean App' });
  const moment = await db.getSetting<string>('moment');
  const run = once();

  if (moment === undefined) {
    const input = el('input', { type: 'text', placeholder: 'After breakfast' });
    const save = (value: string) => run(async () => {
      if (await trySave(app, root, () => db.putSetting('moment', value))) app.go('home');
    });
    root.append(title,
      el('p', { textContent: 'When will you usually do a lesson?' }),
      field('moment', 'Your usual moment', input),
      button('Save', () => save(input.value.trim()), 'primary'),
      button('Skip', () => save('')));
    return;
  }

  const now = app.now();
  const firstUse = (await db.getSetting<string>('firstUse')) ?? dayKey(now);
  const skipDays = (await db.getSetting<number>('skipDays')) ?? 2;
  const items = await loadItems(app);
  root.append(title);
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
    root.append(el('div', { className: 'card' },
      el('h2', { textContent: 'Did you use it?' }),
      tappable(app, phrase.korean),
      answers,
      off));
  }

  const check = await db.getCheckState();
  const pauses = await db.getPauses();
  if (activePause(pauses, dayKey(now))) {
    const resume: HTMLButtonElement = button('Resume', () => run(async () => {
      if (await trySave(app, resume, () => db.endPause(dayKey(app.now())))) app.go('home', 'Welcome back.');
    }), 'primary');
    root.append(el('div', { className: 'card' },
      el('h2', { textContent: 'Paused' }),
      el('p', { textContent: 'Nothing is piling up. Your place is saved.' }),
      resume));
  } else if (check?.finished) {
    const known = (await db.getCards()).filter((c) => items.byId.has(c.phraseId));
    if (catchingUp(known, (await db.getLessons()).map((l) => l.day), dayKey(now), pauses, items.hidden)) {
      root.append(el('p', { textContent: 'Welcome back. Review can run up to 10 minutes while you catch up.' }));
    }
    root.append(...await courseButtons(app, pauses, untaught(app.units, known, items.hidden)));
  } else {
    root.append(button(check ? 'Continue starting check' : 'Starting check', () => app.go('check'), 'primary'));
  }
  // The fund is offered once lessons exist, and stays while it has entries.
  if ((check?.finished && app.units.length) || (await db.getRewards()).length) {
    root.append(button('Coffee fund', () => app.go('fund')));
  }
  if (app.practice) root.append(button('Letter practice', () => app.go('k-practice')));
  root.append(button('Flashcards', () => app.go('flashcards')),
    button('Fix list', () => app.go('fixes')), button('Level map', () => app.go('map')),
    button('Settings', () => app.go('settings')));

  const week = weekView(await db.getLessons(), now, skipDays, firstUse, pauses);
  root.append(
    el('h2', { textContent: 'This week' }),
    el('ul', { className: 'week' }, ...week.days.map((d, i) => {
      const li = el('li', {}, el('span', { textContent: NAMES[i]! }), el('span', { textContent: STATUS[d.status] }));
      if (d.day === dayKey(now)) li.setAttribute('aria-current', 'date');
      return li;
    })),
    el('p', { textContent: `Skip days left: ${week.skipsLeft}` }));
  // Shown once any line has been saved.
  if (talks.length) root.append(el('p', { textContent: `Lines you used with her this week: ${linesUsed(talks, now)}` }));
};
