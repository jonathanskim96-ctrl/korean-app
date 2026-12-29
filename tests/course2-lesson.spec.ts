/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { CURRICULUM } from '../src/course2/content';
import type { Exercise, Screenful } from '../src/course2/driver-types';
import { checkFor, completed, parseStep, screenFor, seedOf } from '../src/course2/session';
import { newStepCard } from '../src/course2/steps';
import type { KRow, Result } from '../src/course2/types';
import { LAYOUT, SHIFTED } from '../src/letters/keyboard';
import { keysOf } from '../src/letters/tiles';
import { btn, h1, h2, noClips, shots } from './lesson-helpers';

// The lesson and review screens of the new course, with the real lessons and a made-up Korean voice. Home is
// built elsewhere, so it is replaced here by plain buttons that open the screens.

const HOME = `
import { button, el } from '/src/ui.ts';
export async function kHomeScreen(app, root) {
  root.append(el('h1', { tabIndex: -1, textContent: 'Test home' }),
    ...[['Lesson', 'k-lesson'], ['Review', 'k-review'], ['Short review', 'k-review-short'], ['Settings', 'settings']]
      .map(([label, screen]) => button(label, () => app.go(screen))));
}`;

type Sound = 'ok' | 'none' | 'fail' | 'hang';

/** A Korean voice that says nothing. `window.sound` says how it behaves, and can be changed on the way. */
const fakeVoice = (page: Page, sound: Sound) => page.addInitScript((first) => {
  const w = window as unknown as { sound: string; spoken: string[] };
  w.sound = first;
  w.spoken = [];
  const voices = [{ lang: 'ko-KR', localService: true, name: 'test', voiceURI: 'test' }];
  type U = { text: string; onstart?: () => void; onend?: () => void; onerror?: (e: { error: string }) => void };
  Object.defineProperty(window, 'speechSynthesis', {
    value: {
      getVoices: () => (w.sound === 'none' ? [] : voices), addEventListener: () => {}, cancel: () => {}, resume: () => {},
      speak: (u: U) => {
        w.spoken.push(u.text);
        if (w.sound === 'hang') return;
        if (w.sound === 'fail') return void setTimeout(() => u.onerror?.({ error: 'synthesis-failed' }), 5);
        setTimeout(() => u.onstart?.(), 1);
        setTimeout(() => u.onend?.(), 60);
      },
    },
  });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
}, sound);

const setSound = (page: Page, sound: Sound) => page.evaluate((s) => { (window as unknown as { sound: string }).sound = s; }, sound);

const DAY = '2027-01-04';
const url = (day = DAY) => `/?course=new&today=${day}`;

const put = (page: Page, stores: Record<string, object[]>) => page.evaluate((data) => new Promise<void>((done) => {
  const open = indexedDB.open('korean-app-test');
  open.onsuccess = () => {
    const tx = open.result.transaction(Object.keys(data), 'readwrite');
    for (const [store, list] of Object.entries(data)) for (const row of list) tx.objectStore(store).put(row);
    tx.oncomplete = () => { open.result.close(); done(); };
  };
}), stores);

const rows = (page: Page, store: string) => page.evaluate((name) => new Promise<any[]>((done) => {
  const open = indexedDB.open('korean-app-test');
  open.onsuccess = () => {
    const get = open.result.transaction(name).objectStore(name).getAll();
    get.onsuccess = () => { done(get.result); open.result.close(); };
  };
}), store);

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/src/screens/k/home.ts*', (route) => route.fulfill({ contentType: 'text/javascript', body: HOME }));
  await page.setViewportSize({ width: 360, height: 640 });
});
test.afterEach(() => expect(errors).toEqual([]));

/** A started course, with `stores` in it, on the test's home. The app's own clips are off unless `clips`. */
async function start(
  page: Page, sound: Sound = 'ok', stores: Record<string, object[]> = {}, day = DAY, clips = false,
): Promise<void> {
  if (!clips) await noClips(page);
  await fakeVoice(page, sound);
  await page.goto(url(day));
  await expect(h1(page, 'Test home')).toBeVisible();
  await put(page, { ...stores, settings: [{ key: 'course', value: { started: '2027-01-01' } }] });
}

/** A progress row that only carries results, such as lessons passed before. */
const past = (results: Result[]) => ({
  uid: 'seed', unit: 3001, lesson: 1, startedDay: '2027-01-01', updatedAt: new Date(2027, 0, 1, 12), step: 'done',
  completedDay: '2027-01-01', reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0,
  picks: {}, k: { lessonId: 's1-01', type: 'lesson', queue: [], done: [], answers: [], results, setAside: [] },
});
const result = (lessonId: string, more: Partial<Result> = {}): Result => ({
  id: `${lessonId}-${more.day ?? 'x'}`, lessonId, day: '2027-01-01', outcome: 'passed', right: [], missed: [], sets: [], ...more,
});
/** Every lesson before `lessonId`, passed. */
const passedBefore = (lessonId: string) => CURRICULUM.lessons
  .slice(0, CURRICULUM.lessons.findIndex((l) => l.id === lessonId)).map((l) => result(l.id));

interface Now { id: string; screen: Screenful; row: { uid: string; startedDay: string; k: KRow } }

/** The screen the saved sitting is on, worked out the way the app does. */
async function current(page: Page): Promise<Now | undefined> {
  const all = (await rows(page, 'progress')).filter((r) => r.k && r.uid !== 'seed');
  const row = all.sort((a, b) => a.unit - b.unit || a.lesson - b.lesson).at(-1);
  const done = new Set(row.k.done);
  const id = (row.k.queue as string[]).find((step) => !done.has(step));
  if (!id) return undefined;
  return { id, row, screen: screenFor({ curriculum: CURRICULUM }, seedOf(`${row.uid}|${row.startedDay}`), id) };
}

/** Do something, and wait for the screen to be drawn again. */
async function redraws(page: Page, action: () => Promise<unknown>): Promise<void> {
  const heading = (await page.locator('h1').elementHandle())!;
  await action();
  await expect.poll(() => heading.evaluate((h) => h.isConnected)).toBe(false);
}

const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/k-${name}.png` });
};
const seen = new Set<string>();

/** No sideways scroll, nothing to tap under 48 px, and the main button on screen without scrolling. */
async function fits(page: Page, name: string): Promise<void> {
  const problems = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    short: [...document.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent)
      .filter((b) => b.getBoundingClientRect().height < 48 || b.getBoundingClientRect().right > innerWidth)
      .map((b) => b.textContent),
    below: [...document.querySelectorAll<HTMLElement>('.k-actions button.primary, .kb-check')].filter((b) => b.offsetParent)
      .filter((b) => b.getBoundingClientRect().bottom > innerHeight + 0.5 || b.getBoundingClientRect().top < 0)
      .map((b) => `${b.textContent} ${Math.round(b.getBoundingClientRect().bottom)}`),
  }));
  expect(problems, name).toEqual({ over: 0, short: [], below: [] });
  const empty = await page.locator('[role="group"]:visible:not(:has(*))').count();
  expect(empty, `${name} has an empty group`).toBe(0);
  // And no sideways scroll on the narrowest phone.
  const size = page.viewportSize()!;
  if (size.width > 320) {
    await page.setViewportSize({ width: 320, height: size.height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} at 320`).toBeLessThanOrEqual(320);
    await page.setViewportSize(size);
  }
  if (!seen.has(name)) {
    seen.add(name);
    await shot(page, name);
  }
}

const choice = (page: Page, text: string) => page.getByRole('group', { name: 'Choices' }).getByRole('button', { name: text, exact: true });

/** Type on the app's keyboard. */
async function type(page: Page, text: string): Promise<void> {
  const keys = page.getByRole('group', { name: 'Korean keyboard' });
  const plain = new Set(LAYOUT.flat().map(([, letter]) => letter));
  for (const [i, word] of text.split(' ').entries()) {
    if (i) await keys.getByRole('button', { name: 'Space', exact: true }).click();
    for (const letter of keysOf(word)) {
      if (!plain.has(letter)) {
        expect(Object.values(SHIFTED)).toContain(letter);
        await keys.getByRole('button', { name: 'Shift', exact: true }).click();
      }
      await keys.getByRole('button', { name: letter, exact: true }).click();
    }
  }
}

/** Give the right answer, or with `right` false, "I don't know". The feedback is then showing. */
async function answer(page: Page, exercise: Exercise, right = true): Promise<void> {
  await redraws(page, async () => {
    if (!right) return btn(page, "I don't know").click();
    if (exercise.choices) return choice(page, exercise.answer).click();
    if (exercise.tiles) {
      const bank = page.getByRole('group', { name: /^(Word|Letter) tiles$/ });
      const parts = exercise.kind === 'buildWords' ? exercise.answer.replace(/\p{P}/gu, '').split(' ') : keysOf(exercise.answer);
      for (const part of parts) await bank.locator('button:enabled').getByText(part, { exact: true }).first().click();
      return btn(page, 'Check').click();
    }
    await type(page, exercise.answer);
    return btn(page, 'Check').click();
  });
}

/** Play the sound of an exercise, and wait until it is over. */
async function play(page: Page): Promise<void> {
  await page.locator('button.k-play').click();
  await expect(page.locator('button.k-play')).toHaveText(/^Play/);
}

interface Options {
  right?: (exercise: Exercise) => boolean;
  /** Stop before the first screen this is true for. */
  until?: (now: Now) => boolean;
}

/** Go through the sitting from where it is, checking each screen. */
async function walk(page: Page, { right = () => true, until }: Options = {}): Promise<string[]> {
  const kinds: string[] = [];
  for (let i = 0; i < 300; i++) {
    const now = await current(page);
    if (!now || until?.(now)) return kinds;
    const { screen, id } = now;
    const phase = parseStep(id).phase;
    await expect(page.locator('h1')).toBeFocused(); // a screen reader starts at the top of each screen
    if (screen.type === 'exercise') {
      const { exercise } = screen;
      const name = `${exercise.kind}${phase === 'check' ? '-check' : ''}`;
      kinds.push(name);
      const first = !seen.has(name);
      await expect(page.locator('.k-top')).toContainText(' of ');
      if (first) await fits(page, name);
      if (exercise.audio !== undefined) {
        await expect(page.locator('button.k-play')).toBeVisible();
        if (first) {
          await play(page);
          await expect(page.locator('section').getByText('Phone voice. Not checked by a fluent speaker.')).toBeVisible();
        }
      } else await expect(page.locator('button.k-play')).toHaveCount(0);
      await expect(btn(page, "I don't know")).toBeVisible();
      const ok = right(exercise);
      await answer(page, exercise, ok);
      // A check question answered from sound says only that it was saved.
      if (phase === 'check' && (exercise.kind === 'spell' || exercise.kind === 'ear')) {
        await expect(page.locator('.k-saved')).toHaveText('Answer saved.');
        await expect(page.locator('.k-answer')).toHaveCount(0);
        for (const title of ['Right', 'Not quite', "Here's the answer"]) await expect(h1(page, title)).toHaveCount(0);
        continue;
      }
      await expect(h1(page, ok ? 'Right' : "Here's the answer")).toBeVisible();
      await expect(page.locator('.k-answer .k-big')).toHaveText(completed(exercise, exercise.answer));
      await expect(btn(page, 'Play again')).toBeVisible();
      await expect(page.locator('section')).not.toContainText(/score|\d+ (right|correct)/i);
      if (first) await fits(page, `${name}-answer`);
    } else {
      kinds.push(screen.type);
      const item = CURRICULUM.items.find((x) => x.id === parseStep(id).ref);
      const name = screen.type === 'listen' ? 'listen' : item ? `page-${item.kind}` : 'page-text';
      if (!seen.has(name)) await fits(page, name);
    }
    await redraws(page, () => btn(page, screen.type === 'listen' ? 'Done' : 'Next').click());
  }
  throw new Error('The sitting did not end.');
}

const openLesson = async (page: Page) => {
  await redraws(page, () => btn(page, 'Lesson').click());
};

test('lesson 1 from start to finish: every screen fits, a reload comes back to the same place, and it pays', async ({ page }) => {
  seen.clear();
  await start(page);
  await openLesson(page);
  await expect(page.locator('.k-top')).toContainText('Lesson 1 · New · 1 of ');

  // An explanation page offers its Korean.
  await expect(btn(page, 'Play 아')).toBeVisible();
  await btn(page, 'Play 아').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).toContain('아');
  await page.setViewportSize({ width: 320, height: 640 });
  await fits(page, 'page-text-320');
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot(page, 'page-text-dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 360, height: 640 });

  // Partway, leave and come back, and then reload.
  await walk(page, { until: (now) => parseStep(now.id).kind === 'blankType' });
  const place = await page.locator('.k-top p').textContent();
  const title = await page.locator('h1').textContent();
  await btn(page, 'Home').click();
  await openLesson(page);
  await expect(page.locator('.k-top p')).toHaveText(place!);
  await page.reload();
  await openLesson(page);
  await expect(page.locator('.k-top p')).toHaveText(place!);
  await expect(page.locator('h1')).toHaveText(title!);

  const kinds = await walk(page);
  for (const kind of ['blankType', 'buildLetters', 'listen', 'spell-check']) expect(kinds).toContain(kind);
  expect(seen).toContain('page-letter');
  expect(seen).toContain('match');
  expect(seen).toContain('blankChoice');
  await expect(h1(page, 'Ready')).toBeVisible();
  await expect(page.locator('section > p')).toHaveText([
    'Answer saved.',
    'You passed Stage 1, lesson 1, "First vowels, and a silent letter."',
    'Next, tomorrow: Stage 1, lesson 2, "Relaxed lips, and sounds through the nose."',
    '$3 added to your coffee fund.',
  ]);
  await expect(h2(page, 'What you missed')).toHaveCount(0);
  await expect(page.locator('section')).not.toContainText(/\d+ of \d+/);
  await fits(page, 'end-passed');
  expect((await rows(page, 'rewards')).map((r) => r.cents)).toEqual([300]);
  expect((await rows(page, 'reviews')).every((r) => r.correct)).toBe(true);

  await btn(page, 'Home').click();
  await openLesson(page);
  await expect(h1(page, "Today's lesson is done")).toBeVisible();
  await fits(page, 'closed-day-done');
});

test('a missed check says so without a score, and the retake on a later day passes', async ({ page }) => {
  await start(page);
  await openLesson(page);
  await walk(page, { right: (e) => e.graded !== 'check' });
  await expect(h1(page, 'Not yet, these come back')).toBeVisible();
  await expect(page.locator('section').getByText('$3 added to your coffee fund.')).toBeVisible();
  await expect(page.locator('section')).toContainText('Stage 1, lesson 1, "First vowels, and a silent letter."');
  await expect(page.locator('section')).toContainText('you take the check again, and then go over what you missed');
  const items = page.locator('.k-misses > li');
  await expect(items).toHaveCount(10);
  await expect(items.first()).toContainText('Answer');
  await expect(items.first()).toContainText("Yours: I don't know");
  await items.first().getByRole('button', { name: /^Play / }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.length)).toBeGreaterThan(0);
  await page.evaluate(() => scrollTo(0, 0));
  await fits(page, 'end-not-yet');

  // The end screen is gone after a reload, and the list is still there to be opened.
  const listed = await items.allInnerTexts();
  await page.reload();
  await openLesson(page);
  await expect(h1(page, "Today's lesson is done")).toBeVisible();
  await expect(items).toHaveText(listed, { useInnerText: true });
  await fits(page, 'day-done-missed');

  await page.goto(url('2027-01-05'));
  await openLesson(page);
  await expect(page.locator('.k-top')).toContainText('Lesson 1 · Check · 1 of ');
  // One miss this time: practice of it follows the check, with its feedback, and the end still lists it.
  let missed = false;
  const kinds = await walk(page, {
    right: (e) => {
      if (e.graded !== 'check' || missed) return true;
      missed = true;
      return false;
    },
  });
  expect(kinds[0]).toBe('spell-check');
  expect(kinds.lastIndexOf('spell')).toBeGreaterThan(kinds.lastIndexOf('spell-check'));
  await expect(h1(page, 'Ready')).toBeVisible();
  await expect(items).toHaveCount(1);
  await fits(page, 'end-passed-missed');
});

test('an ear check, with "I don\'t know", and sounds that will keep coming back', async ({ page }) => {
  seen.clear();
  // Two earlier days on which only the ㄱ sounds were still being mixed up.
  const tries = ['2027-01-02', '2027-01-03'].map((day) => result('s1-19', { day, outcome: 'failed', sets: ['g'] }));
  await start(page, 'ok', { progress: [past([...passedBefore('s1-19'), ...tries])] });
  await openLesson(page);
  await expect(page.locator('.k-top')).toContainText('Lesson 19 · Check');
  let missed = 0;
  let reloaded = false;
  // Every ㄱ question is answered with another sound of its set.
  for (let i = 0; i < 80; i++) {
    const now = await current(page);
    if (!now || parseStep(now.id).phase !== 'check') {
      if (!now) break;
      await walk(page, { until: (n) => parseStep(n.id).phase === 'check' });
      continue;
    }
    const exercise = (now.screen as Screenful & { type: 'exercise' }).exercise;
    // Partway, the app is closed. The list at the end must still be whole.
    if (missed === 5 && !reloaded) {
      reloaded = true;
      await page.reload();
      await openLesson(page);
    }
    if (parseStep(now.id).partId !== 'ear-g') {
      await answer(page, exercise);
    } else {
      await expect(btn(page, "I don't know")).toBeVisible();
      if (!missed++) {
        await fits(page, 'ear-check');
        await play(page);
        await redraws(page, () => choice(page, exercise.choices!.find((c) => c !== exercise.answer)!).click());
        // The next question, with no right, wrong, or answer.
        await expect(h1(page, 'Which one do you hear?')).toBeFocused();
        await expect(page.locator('.k-saved')).toHaveText('Answer saved.');
        await expect(page.locator('.k-answer')).toHaveCount(0);
        await expect(page.locator('section')).not.toContainText(/Not quite|Right|Yours/);
        await fits(page, 'ear-check-next');
      } else await redraws(page, () => choice(page, exercise.choices!.find((c) => c !== exercise.answer)!).click());
    }
  }
  await walk(page);
  await expect(h1(page, 'Ready')).toBeVisible();
  await expect(page.locator('section').getByText('they will keep coming back for practice')).toBeVisible();
  await expect(page.locator('section').getByText('ㄱ, ㅋ, and ㄲ')).toBeVisible();
  await expect(page.locator('section')).toContainText('You can move on from Stage 1, lesson 19');
  expect(reloaded).toBe(true);
  await expect(page.locator('.k-misses > li')).toHaveCount(20);
  await expect(page.locator('.k-misses > li').first().getByRole('button', { name: /^Play / })).toHaveCount(2);
  await fits(page, 'end-sounds');
});

const due = (id: string) => ({
  ...newStepCard(id, new Date(2027, 0, 1, 12)), introducedAt: new Date(2027, 0, 1, 12), step: 4, mode: 'keyboard',
});

test('review alone, typed from sound and hidden on "This sounds off", pays nothing', async ({ page }) => {
  seen.clear();
  await start(page, 'ok', { progress: [past(passedBefore('s1-03'))], cards: [due('kw-1-001'), due('kw-1-002')] });
  await redraws(page, () => btn(page, 'Short review').click());
  await expect(page.locator('.k-top')).toContainText('Review · 1 of 2');
  await expect(h1(page, 'Spell what you hear')).toBeVisible();
  await fits(page, 'review-spell');
  await expect(btn(page, 'This sounds off')).toHaveCount(0); // nothing has sounded yet
  await play(page);
  await expect(btn(page, 'This sounds off')).toBeVisible();

  await redraws(page, () => btn(page, "I don't know").click());
  await btn(page, 'This sounds off').click();
  await expect(btn(page, 'The audio')).toBeVisible();
  await shot(page, 'sounds-off');
  await btn(page, 'This word').click();
  const hiddenNote = page.locator('section').getByText('That word is hidden. You can bring it back in Settings.');
  await expect(hiddenNote).toBeFocused(); // not lost with the button
  await redraws(page, () => btn(page, 'Next').click());

  // The second word: its sound is flagged, so with one voice it can't play, and the word is set aside.
  await expect(page.locator('.k-top')).toContainText('2 of 2');
  await play(page);
  await btn(page, 'This sounds off').click();
  await expect(page.locator('section').getByText("That audio won't be used.")).toBeFocused();
  await expect(page.locator('section').getByText('Audio not available')).toBeVisible();
  await expect(btn(page, 'Set aside')).toBeVisible();
  await expect(btn(page, "I don't know")).toBeHidden();
  await expect(page.getByRole('group', { name: 'Korean keyboard' })).toBeHidden();
  await fits(page, 'no-audio-set-aside');
  await redraws(page, () => btn(page, 'Set aside').click());
  await expect(h1(page, 'Review done')).toBeVisible();
  await expect(page.locator('section')).not.toContainText('coffee fund');
  await fits(page, 'end-review');
  expect(await rows(page, 'rewards')).toEqual([]);

  const hidden = (await rows(page, 'items')).filter((r) => r.hidden).map((r) => r.id);
  expect(hidden.filter((id) => id.startsWith('audio:device:'))).toHaveLength(1);
  await btn(page, 'Home').click();
  await btn(page, 'Settings').click();
  await expect(h2(page, 'Hidden')).toBeVisible();
  const flagged = page.locator('.card', { hasText: 'Flagged audio (phone voice)' });
  await expect(flagged.locator('.ko')).toHaveText(/^(아이|오이)$/);
  await expect(page.locator('.card', { hasText: 'child' }).or(page.locator('.card', { hasText: 'cucumber' }))).toHaveCount(1);
  await flagged.scrollIntoViewIfNeeded();
  await shot(page, 'settings-hidden');
  await expect(h2(page, 'Keyboard')).toHaveCount(0); // not before lesson s2-25
  await flagged.getByRole('button', { name: 'Show again' }).click();
  await expect(page.locator('section').getByText('That audio will play again.')).toBeVisible();

  await btn(page, 'Home').click();
  await redraws(page, () => btn(page, 'Review').click());
  // The word that was set aside comes back, now that its sound does.
  await expect(page.locator('.k-top')).toContainText('1 of 1');
  await expect(h1(page, 'Spell what you hear')).toBeVisible();
});

test('with no Korean voice, nothing is given away, and the check waits', async ({ page }) => {
  await start(page, 'none');
  await openLesson(page);
  await expect(page.getByRole('button', { name: /^Play / })).toHaveCount(0);
  let setAside = 0;
  for (let i = 0; i < 100; i++) {
    const now = await current(page);
    if (!now) break;
    const { screen } = now;
    if (screen.type !== 'exercise') {
      if (screen.type !== 'done' && screen.audio) await expect(page.locator('.k-note')).toHaveText('Audio not available');
      await redraws(page, () => btn(page, screen.type === 'listen' ? 'Done' : 'Next').click());
    } else if (screen.exercise.english && screen.exercise.kind.startsWith('b')) {
      // The meaning is shown, so it can be done without the sound.
      await answer(page, screen.exercise);
      await redraws(page, () => btn(page, 'Next').click());
    } else {
      await expect(btn(page, "I don't know")).toBeHidden();
      await expect(page.getByRole('group', { name: 'Choices' })).toBeHidden();
      if (!setAside++) await fits(page, 'no-voice');
      await redraws(page, () => btn(page, 'Set aside').click());
    }
  }
  expect(setAside).toBeGreaterThan(0);
  await expect(h1(page, 'The check is waiting')).toBeVisible();
  await expect(page.locator('section').getByText('This phone has no Korean voice')).toBeVisible();
  // Nothing can be reviewed without sound, so it isn't offered.
  await expect(page.locator('section')).not.toContainText('You can keep reviewing');
  await fits(page, 'end-no-voice');
});

test('with no Korean voice, the app\'s own clips play, and nothing has to be set aside', async ({ page }) => {
  // A phone with no Korean voice, at the review where "Spell what you hear" comes up.
  await start(page, 'none', { progress: [past(passedBefore('s1-03'))], cards: [due('kw-1-001'), due('kw-1-002')] }, DAY, true);
  await openLesson(page);
  const note = page.locator('.k-note');
  let played = 0;
  for (let i = 0; i < 300; i++) {
    const now = await current(page);
    if (!now) break;
    const { screen } = now;
    if (screen.type === 'done') break;
    if ((screen.type === 'exercise' ? screen.exercise.audio : screen.audio) !== undefined) {
      await expect(note).toHaveText('Computer voice. Not checked by a fluent speaker.');
      if (played++ < 3) {
        await play(page);
        await expect(note).toHaveText('Computer voice. Not checked by a fluent speaker.');
      }
    }
    await expect(btn(page, 'Set aside')).toHaveCount(0);
    if (screen.type !== 'exercise') {
      await redraws(page, () => btn(page, screen.type === 'listen' ? 'Done' : 'Next').click());
      continue;
    }
    await answer(page, screen.exercise);
    if (await btn(page, 'Next').isVisible()) await redraws(page, () => btn(page, 'Next').click());
  }
  expect(played).toBeGreaterThan(5);
  await expect(h1(page, 'The check is waiting')).toHaveCount(0);
});

test('audio that fails in a check makes it wait, and says why', async ({ page }) => {
  await start(page);
  await openLesson(page);
  await walk(page, { until: (now) => parseStep(now.id).phase === 'check' });
  await setSound(page, 'fail');
  for (let i = 0; i < 100 && await current(page); i++) {
    await page.locator('button.k-play').click();
    await redraws(page, () => btn(page, 'Set aside').click());
  }
  await expect(h1(page, 'The check is waiting')).toBeVisible();
  await expect(page.locator('section').getByText("Some audio didn't play, so the check waits for it.")).toBeVisible();
  await fits(page, 'end-waiting');
});

test('stopping the sound on purpose says nothing about it', async ({ page }) => {
  await start(page);
  await openLesson(page);
  await walk(page, { until: (now) => now.screen.type === 'exercise' });
  await setSound(page, 'hang');
  await page.locator('button.k-play').click();
  await expect(btn(page, 'Listen…')).toBeVisible();
  await shot(page, 'listen-wait');
  await expect(btn(page, 'Still trying to play…')).toBeVisible({ timeout: 5000 });
  await shot(page, 'still-trying');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(btn(page, 'Play')).toBeVisible();
  await expect(page.locator('section').getByText('Audio not available')).toHaveCount(0);
  await expect(btn(page, 'Set aside')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Choices' })).toBeVisible();
});

test('a review that ran long drops the new material, and the end says so', async ({ page }) => {
  await start(page, 'ok', { progress: [past(passedBefore('s1-02'))], cards: [due('kw-1-001'), due('kw-1-002')] });
  await openLesson(page);
  const { row, id } = (await current(page))!;
  expect(parseStep(id).phase).toBe('review');
  await page.evaluate((value) => localStorage.setItem('course2:korean-app-test:seconds', value),
    JSON.stringify({ sitting: `${row.uid}|${row.startedDay}`, seconds: 500 }));
  await answer(page, ((await current(page))!.screen as Screenful & { type: 'exercise' }).exercise);
  await redraws(page, () => btn(page, 'Next').click());
  await expect(h1(page, 'Done for today')).toBeVisible();
  await expect(page.locator('section').getByText('Review ran long today')).toBeVisible();
  await expect(page.locator('section').getByText('$3 added to your coffee fund.')).toBeVisible();
  await fits(page, 'end-cut');
});

/** Today's row of a lesson whose check missed this answer. */
function missedRow(korean: string, day = DAY) {
  for (const lesson of CURRICULUM.lessons) {
    const q = checkFor(CURRICULUM, lesson).parts.filter((p) => p.mode !== 'english').flatMap((p) => p.pool)
      .find((x) => x.korean === korean);
    if (!q) continue;
    const at = new Date(`${day}T12:00`);
    const k = { ...past([]).k, lessonId: lesson.id, type: 'check', answers: [{ key: q.key, ok: false, typed: '' }] };
    return { ...past([]), uid: 'today', lesson: 2, startedDay: day, completedDay: day, updatedAt: at, k };
  }
  throw new Error(`No check asks ${korean}.`);
}

test('what a check missed today is not asked again in review until another day', async ({ page }) => {
  await start(page, 'ok', { progress: [past(passedBefore('s1-03'))], cards: [due('kw-1-003'), due('kw-1-004')] });
  // A review already under way when the check is missed.
  await redraws(page, () => btn(page, 'Review').click());
  await expect(page.locator('.k-top')).toContainText('Review · 1 of 2');
  await btn(page, 'Home').click();
  await expect(h1(page, 'Test home')).toBeVisible();
  const word = CURRICULUM.items.find((i) => i.id === 'kw-1-003')!.korean;
  await put(page, { progress: [missedRow(word)] });
  for (const name of ['Review', 'Short review']) {
    await redraws(page, () => btn(page, name).click());
    await expect(page.locator('.k-top')).toContainText(name === 'Review' ? ' of 2' : 'Review · 1 of 1');
    if (name === 'Review') await expect(page.locator('.k-top')).toContainText('2 of 2');
    await btn(page, 'Home').click();
  }
  await page.goto(url('2027-01-05'));
  await redraws(page, () => btn(page, 'Short review').click());
  await expect(page.locator('.k-top')).toContainText('Review · 1 of 2');
});

test('after the last lesson, what was missed opens without promising tomorrow', async ({ page }) => {
  const word = CURRICULUM.items.find((i) => i.id === 'kw-1-003')!.korean;
  await start(page, 'ok', { progress: [past(CURRICULUM.lessons.map((l) => result(l.id))), missedRow(word)] });
  await openLesson(page);
  await expect(h1(page, "Today's lesson is done")).toBeVisible();
  await expect(page.locator('section')).toContainText('That was the last lesson so far.');
  await expect(page.locator('section')).not.toContainText('Come back tomorrow');
  await expect(page.locator('.k-misses > li')).toHaveCount(1);
});

for (const paused of [false, true]) {
  test(`another lesson already finished today${paused ? ', and a pause arrives' : ''}: the end doesn't move on`, async ({ page }) => {
    const { k: _, ...old } = past([]);
    await start(page, 'ok', { progress: [{ ...old, uid: 'old', unit: 1, completedDay: DAY }] });
    await openLesson(page);
    if (paused) await put(page, { settings: [{ key: 'pauses', value: [{ id: 'p', start: DAY, updatedAt: 1 }] }] });
    await walk(page);
    await expect(page.locator('section')).toContainText(
      `You already finished a lesson today. Open this again ${paused ? 'after your pause' : 'tomorrow'} to finish it.`);
    await expect(page.locator('section')).not.toContainText('Next,');
  });
}

test('after the last lesson, it says more is coming and offers review', async ({ page }) => {
  await start(page, 'ok', { progress: [past(CURRICULUM.lessons.map((l) => result(l.id)))] });
  await openLesson(page);
  await expect(h1(page, "You've finished every lesson so far")).toBeVisible();
  await fits(page, 'closed-out-of-lessons');
  await redraws(page, () => btn(page, 'Review').click());
  await expect(h1(page, 'Nothing to review right now')).toBeVisible();
});

test("the phone's keyboard is offered from lesson s2-25, and then used", async ({ page }) => {
  // Stage 2 waits for its review, so a made-up lesson of that name stands in, in a part that isn't hidden.
  await page.route('**/src/course2/content/s4-u01-02.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export default { items: [], checks: [], lessons: [{ id: 's2-25', stage: 2, title: 'Your phone', type: 'words',
      units: [], items: [], syllables: [], pages: [], earSets: [] }] };`,
  }));
  await start(page, 'ok', {
    progress: [past(CURRICULUM.lessons.map((l) => result(l.id)))], cards: [due('kw-1-001')],
  });
  await btn(page, 'Settings').click();
  const off = btn(page, "Use your phone's keyboard: Off");
  await off.click();
  const on = btn(page, "Use your phone's keyboard: On");
  await expect(on).toHaveAttribute('aria-pressed', 'true');
  await on.scrollIntoViewIfNeeded();
  await shot(page, 'settings-keyboard');
  await btn(page, 'Home').click();
  await redraws(page, () => btn(page, 'Review').click());
  await expect(page.getByRole('group', { name: 'Korean keyboard' })).toHaveCount(0);
  await fits(page, 'phone-keyboard');
  await page.getByLabel('Your answer').fill('아이');
  await redraws(page, () => page.getByLabel('Your answer').press('Enter'));
  await expect(h1(page, 'Right')).toBeVisible();
  // Kept on this device only.
  expect((await rows(page, 'settings')).map((r) => r.key).filter((k) => /keyboard/i.test(k))).toEqual([]);
});

test('typed from English: "Mine may be right" swaps the question, once', async ({ page }) => {
  // Stage 3 waits for its review, so a made-up lesson stands in, in the next part's place. Its check types earlier words from English.
  await page.route('**/src/course2/content/s4-u01-02.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export default { items: [], checks: [], lessons: [{ id: 's4-01', stage: 4, title: 'From English',
      type: 'sentences', units: [], items: [], syllables: [], pages: [], earSets: [] }] };`,
  }));
  // Every item has been met, and none is due, so the lesson is its check alone.
  const known = CURRICULUM.items.map((item) => {
    const card = due(item.id);
    return { ...card, step: 5, fsrs: { ...card.fsrs, due: new Date(2028, 0, 1) } };
  });
  await start(page, 'ok', { progress: [past(CURRICULUM.lessons.map((l) => result(l.id)))], cards: known });
  await openLesson(page);
  await expect(h1(page, 'Type it in Korean')).toBeVisible();
  await expect(page.locator('button.k-play')).toHaveCount(0); // it would give the answer away
  await expect(page.locator('.k-top')).toContainText('Lesson 1 · Check · 1 of 5'); // numbered within its stage
  await fits(page, 'english-check');
  const asked = await page.locator('.k-meaning').textContent();
  await type(page, '아');
  await redraws(page, () => btn(page, 'Check').click());
  await expect(h1(page, 'Not quite')).toBeVisible();
  await expect(btn(page, 'Play again')).toBeVisible();
  await fits(page, 'english-check-wrong');
  await redraws(page, () => btn(page, 'Mine may be right').click());
  await expect(page.locator('section').getByText('Another question was added.')).toBeVisible();
  await expect(page.locator('.k-meaning')).not.toHaveText(asked!);
  await redraws(page, () => btn(page, "I don't know").click());
  await expect(btn(page, 'Mine may be right')).toHaveCount(0); // once a check
});

test('an answer given in another tab first opens the sitting again', async ({ page, context }) => {
  await start(page, 'ok', { progress: [past(passedBefore('s1-03'))], cards: [due('kw-1-001'), due('kw-1-002')] });
  await redraws(page, () => btn(page, 'Lesson').click());
  await expect(h1(page, 'Spell what you hear')).toBeVisible();

  const other = await context.newPage();
  await other.route('**/src/screens/k/home.ts*', (route) => route.fulfill({ contentType: 'text/javascript', body: HOME }));
  await other.setViewportSize({ width: 360, height: 640 });
  await fakeVoice(other, 'ok');
  await other.goto(url());
  await openLesson(other);
  await redraws(other, () => btn(other, "I don't know").click());

  await page.bringToFront();
  await redraws(page, () => btn(page, "I don't know").click());
  await expect(page.locator('section').getByText('This changed somewhere else, so here it is again.')).toBeVisible();
  await expect(page.locator('.k-top')).toContainText('2 of ');
  expect(await rows(page, 'reviews')).toHaveLength(1);
});

test('a sentence is built from word tiles', async ({ page }) => {
  // Stage 3's sentences wait for their review, so a made-up one stands in, in the next part's place.
  const sentence = {
    id: 'ks-3-001', kind: 'sentence', korean: '아이 나무', english: 'a child, a tree', pattern: 'made-up', words: [],
    accepted: [], level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked',
  };
  await page.route('**/src/course2/content/s4-u01-02.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export default { items: [${JSON.stringify(sentence)}], checks: [], lessons: [{ id: 's3-01', stage: 3,
      title: 'Sentences', type: 'sentences', units: [], items: ['ks-3-001'], syllables: [], pages: [], earSets: [] }] };`,
  }));
  await start(page, 'ok', {
    progress: [past(CURRICULUM.lessons.map((l) => result(l.id)))], cards: [{ ...due('ks-3-001'), step: 3, mode: 'tiles' }],
  });
  await redraws(page, () => btn(page, 'Review').click());
  await expect(h1(page, 'Build the sentence')).toBeVisible();
  await fits(page, 'buildWords');
  const bank = page.getByRole('group', { name: 'Word tiles' });
  for (const word of ['아이', '나무']) await bank.getByRole('button', { name: word, exact: true }).click();
  await expect(page.locator('.built-text')).toHaveText('아이 나무');
  await redraws(page, () => btn(page, 'Check').click());
  await expect(h1(page, 'Right')).toBeVisible();
  await fits(page, 'buildWords-answer');
});

test('quick taps on page sounds never say the audio is missing', async ({ page }) => {
  await start(page);
  await openLesson(page);
  await setSound(page, 'hang'); // each sound is still starting when the next tap cuts it off
  for (const name of ['Play 아', 'Play 오', 'Play 오', 'Play 아']) await btn(page, name).click();
  await expect(page.locator('section p.notice', { hasText: 'Audio not available' })).toBeHidden();
  await expect(btn(page, 'Play 아')).toHaveAttribute('aria-busy', 'true');
});

test('a short review says when more is due', async ({ page }) => {
  const words = CURRICULUM.items.filter((i) => i.kind === 'word').slice(0, 12).map((i) => due(i.id));
  await start(page, 'ok', { progress: [past(passedBefore('s1-06'))], cards: words });
  await redraws(page, () => btn(page, 'Short review').click());
  for (let i = 0; i < 10; i++) {
    await redraws(page, () => btn(page, "I don't know").click());
    await redraws(page, () => btn(page, 'Next').click());
  }
  await expect(h1(page, 'Short review done')).toBeVisible();
  await expect(page.locator('section')).toContainText('More is still due');
  await fits(page, 'end-short-more-due');
  await redraws(page, () => btn(page, 'Keep reviewing').click());
  await expect(page.locator('.k-top')).toContainText('Review · 1 of 2');
});

test('another right answer from English isn\'t called the same sound', async ({ page }) => {
  const fix = {
    id: 'fix-made-up', phrase: {
      id: 'fix-made-up', group: 0, pattern: 'fix', korean: '우유', cue: 'milk, made up', style: 'N', level: 1,
      source: 'fix', status: 'unchecked', accepted: ['우유 하나'], wrongStyle: [],
    },
  };
  await start(page, 'ok', { progress: [past(passedBefore('s1-06'))], items: [fix], cards: [due('fix-made-up')] });
  await redraws(page, () => btn(page, 'Review').click());
  await expect(h1(page, 'Type it in Korean')).toBeVisible();
  await type(page, '우유 하나');
  await redraws(page, () => btn(page, 'Check').click());
  await expect(h1(page, 'Right')).toBeVisible();
  await expect(page.locator('.k-answer')).toContainText('Another way to say it');
  await expect(page.locator('section')).not.toContainText('sounds the same');
});

test('another word that fits a sentence\'s blank isn\'t called the same sound', async ({ page }) => {
  // Every word of the made-up sentence has another right one, so it doesn't matter which is blanked.
  const sentence = {
    id: 'ks-3-901', kind: 'sentence', korean: '아이 나무', english: 'a child, a tree', pattern: 'made-up', words: [],
    accepted: ['아이 이모', '오이 나무'], level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked',
  };
  await page.route('**/src/course2/content/s4-u01-02.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export default { items: [${JSON.stringify(sentence)}], checks: [], lessons: [{ id: 's4-01', stage: 4,
      title: 'Sentences', type: 'sentences', units: [], items: ['ks-3-901'], syllables: [], pages: [], earSets: [] }] };`,
  }));
  await start(page, 'ok', {
    progress: [past(CURRICULUM.lessons.map((l) => result(l.id)))], cards: [{ ...due('ks-3-901'), step: 2, half: true, mode: 'tiles' }],
  });
  await redraws(page, () => btn(page, 'Review').click());
  await expect(page.locator('section')).toContainText('□');
  const first = /□ 나무/.test((await page.locator('section').textContent())!);
  await type(page, first ? '오이' : '이모');
  await redraws(page, () => btn(page, 'Check').click());
  await expect(h1(page, 'Right')).toBeVisible();
  await expect(page.locator('.k-answer')).toContainText('Another way to say it');
  await expect(page.locator('section')).not.toContainText('sounds the same');
});
