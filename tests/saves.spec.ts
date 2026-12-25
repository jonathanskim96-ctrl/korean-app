/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { PHRASES } from '../src/data/phrases';
import { createCard } from '../src/schedule';
import { btn, count, h1, h2, partA, put, rows, screen, voice } from './lesson-helpers';

/** Saving answers, failed saves, "This sounds off", and the line count. Made-up data only. */

const URL = '/?today=2027-01-04&content=none';
const NOT_SAVED = "That didn't save. Nothing was changed.";
const STOP_AGAIN = "That didn't save. Tap Stop again to leave without saving this answer.";
const HIDDEN = 'Hidden. You can show it again in Settings.';
const p001 = PHRASES.find((p) => p.id === 'p001')!;
const notSaved = (page: Page) => page.locator('.not-saved');
const hiddenIds = async (page: Page) => (await rows(page, 'items')).filter((i) => i.hidden).map((i) => i.id);
const card = async (page: Page, id = 'p001') => (await rows(page, 'cards')).find((c) => c.phraseId === id)!;

/** Make every add and put to these stores (or "store:key" records) fail, until called again with others or none. */
const breakWrites = (page: Page, ...stores: string[]) => page.evaluate((names) => {
  const w = window as unknown as { broken?: string[] };
  if (!w.broken) {
    for (const method of ['add', 'put'] as const) {
      const real = IDBObjectStore.prototype[method] as (...args: unknown[]) => IDBRequest<IDBValidKey>;
      IDBObjectStore.prototype[method] = function (this: IDBObjectStore, ...args: unknown[]) {
        const key = (args[0] as { key?: string }).key;
        if (w.broken?.includes(this.name) || w.broken?.includes(`${this.name}:${key}`)) throw new DOMException('forced', 'QuotaExceededError');
        return real.apply(this, args);
      };
    }
  }
  w.broken = names;
}, stores);

/** The two due cards are typed, so any answer can be given. */
async function typedCards(page: Page, url = URL): Promise<void> {
  await partA(page, url, new Date(2027, 0, 4));
  const cards = (await rows(page, 'cards')).filter((c) => ['p001', 'p002'].includes(c.phraseId));
  // Dates come back from the page as text, so the change is made there.
  await page.evaluate((ids) => new Promise<void>((done) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => {
      const tx = open.result.transaction('cards', 'readwrite');
      for (const id of ids) {
        const get = tx.objectStore('cards').get(id);
        get.onsuccess = () => { tx.objectStore('cards').put({ ...get.result, mode: 'keyboard' }); };
      }
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }), cards.map((c) => c.phraseId));
  await page.reload();
}

async function answer(page: Page, text: string): Promise<void> {
  await page.getByLabel('Type it in Korean').fill(text);
  await btn(page, 'Check').click();
}
const startReview = async (page: Page) => {
  await btn(page, "Start today's review").click();
  await expect(page.getByLabel('Type it in Korean')).toBeVisible();
};

const judged = [
  { name: 'a matched answer', heading: 'Matched', correct: true, give: (page: Page) => answer(page, p001.korean) },
  { name: 'the wrong style', heading: 'Not matched', correct: false, give: (page: Page) => answer(page, '저는 커피가 좋아요') },
  { name: '"I don\'t know"', heading: "Here's the answer", correct: false, give: (page: Page) => btn(page, "I don't know").click() },
];

for (const { name, heading, correct, give } of judged) {
  test(`Review saves ${name} before showing it, once`, async ({ page }) => {
    await typedCards(page);
    await startReview(page);
    const before = await card(page);
    await give(page);
    await expect(h2(page, heading)).toBeVisible();
    expect(await rows(page, 'reviews')).toMatchObject([{ phraseId: 'p001', correct }]);
    expect(await card(page)).not.toEqual(before);
    expect(await count(page, 'lessons')).toBe(1);
    await expect(btn(page, 'Mine may be right')).toHaveCount(0);
    await btn(page, 'Next').dblclick();
    await expect(page.getByLabel('Type it in Korean')).toBeVisible();
    expect(await count(page, 'reviews')).toBe(1);
    await page.reload();
    expect(await count(page, 'reviews')).toBe(1);
    expect(await count(page, 'lessons')).toBe(1);
  });
}

for (const exit of ['Next', 'Stop', 'This sounds off', 'reload', 'closing the tab']) {
  test(`a saved answer is stored once after ${exit}`, async ({ page, context }) => {
    await typedCards(page);
    await startReview(page);
    await answer(page, p001.korean);
    await expect(h2(page, 'Matched')).toBeVisible();
    const saved = await card(page);
    let now = page;
    if (exit === 'reload') await page.reload();
    else if (exit === 'closing the tab') {
      await page.close();
      now = await context.newPage();
      await now.goto(URL);
    } else await btn(page, exit).click();
    if (exit === 'Next' || exit === 'This sounds off') await expect(now.getByLabel('Type it in Korean')).toBeVisible();
    else await expect(h1(now, 'Korean App')).toBeVisible();
    expect(await count(now, 'reviews')).toBe(1);
    expect(await card(now)).toEqual(saved);
    expect(await count(now, 'lessons')).toBe(1);
    expect(await hiddenIds(now)).toEqual(exit === 'This sounds off' ? ['p001'] : []);
  });
}

for (const exit of ['Next', 'Stop', 'This sounds off', 'Mine may be right', 'reload']) {
  test(`a "Not matched" answer waits, then ${exit}`, async ({ page }) => {
    await typedCards(page);
    await startReview(page);
    const before = await card(page);
    await answer(page, '물 주세요');
    await expect(h2(page, 'Not matched')).toBeVisible();
    expect(await count(page, 'reviews')).toBe(0);
    expect(await card(page)).toEqual(before);
    if (exit === 'reload') await page.reload();
    else await btn(page, exit).dblclick();
    if (exit === 'Stop' || exit === 'reload') await expect(h1(page, 'Korean App')).toBeVisible();
    else await expect(page.getByLabel('Type it in Korean')).toBeVisible();
    const kept = exit === 'Mine may be right' || exit === 'reload';
    expect(await count(page, 'reviews')).toBe(kept ? 0 : 1);
    expect(await count(page, 'asks')).toBe(exit === 'Mine may be right' ? 1 : 0);
    if (kept) expect(await card(page)).toEqual(before);
    else expect(await card(page)).not.toEqual(before);
  });
}

test('the day keeps the time spent on the answer screen', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 4, 12) });
  await typedCards(page, '/?content=none');
  await startReview(page);
  await page.clock.fastForward('01:00');
  await answer(page, p001.korean);
  await expect(h2(page, 'Matched')).toBeVisible();
  expect(await rows(page, 'lessons')).toMatchObject([{ day: '2027-01-04', minutes: 1 }]);
  await page.clock.fastForward('02:00');
  await btn(page, 'Next').click();
  await expect(page.getByLabel('Type it in Korean')).toBeVisible();
  expect(await rows(page, 'lessons')).toMatchObject([{ day: '2027-01-04', minutes: 3 }]);
  expect(await count(page, 'lessons')).toBe(1);
});

test('two tabs do not add a saved answer again', async ({ page, context }) => {
  await typedCards(page);
  const other = await context.newPage();
  await other.goto(URL);
  await startReview(page);
  await answer(page, p001.korean);
  await expect(h2(page, 'Matched')).toBeVisible();
  // The other tab is not asked for the card again.
  await startReview(other);
  await btn(other, "I don't know").click();
  await btn(other, 'Stop').click();
  await btn(page, 'Next').click();
  await expect(page.getByLabel('Type it in Korean')).toBeVisible();
  expect((await rows(page, 'reviews')).map((r) => r.phraseId)).toEqual(['p001', 'p002']);
});

for (const store of ['reviews', 'cards']) {
  test(`an early save that fails on ${store} saves neither, says so, and works later`, async ({ page }) => {
    await typedCards(page);
    await startReview(page);
    const before = await card(page);
    await breakWrites(page, store);
    await answer(page, p001.korean);
    await expect(h2(page, 'Matched')).toBeVisible();
    await expect(notSaved(page)).toHaveText(NOT_SAVED);
    await expect(page.locator('[aria-live]')).toContainText(NOT_SAVED);
    await expect(page.locator('[aria-live]')).toContainText('Matched.');
    await screen(page, 'not-saved-answer');
    for (const name of ['Next', 'Stop', 'This sounds off']) {
      await btn(page, name).click();
      await expect(notSaved(page)).toHaveCount(1);
      await expect(h2(page, 'Matched')).toBeVisible();
    }
    expect(await count(page, 'reviews')).toBe(0);
    expect(await count(page, 'lessons')).toBe(0);
    expect(await card(page)).toEqual(before);
    expect(await hiddenIds(page)).toEqual([]);
    await breakWrites(page);
    await btn(page, 'Next').click();
    await expect(page.getByLabel('Type it in Korean')).toBeVisible();
    await expect(notSaved(page)).toHaveCount(0);
    expect(await count(page, 'reviews')).toBe(1);
    expect(await count(page, 'lessons')).toBe(1);
  });
}

test('failed saves of a waiting answer, "This sounds off", and "Mine may be right" change nothing', async ({ page }) => {
  await typedCards(page);
  await startReview(page);
  const before = await card(page);
  await answer(page, '물 주세요');
  await breakWrites(page, 'items', 'asks');
  await btn(page, 'This sounds off').click();
  await expect(notSaved(page)).toHaveText(NOT_SAVED);
  await btn(page, 'Mine may be right').click();
  await expect(notSaved(page)).toHaveCount(1);
  expect(await count(page, 'reviews')).toBe(0);
  expect(await count(page, 'asks')).toBe(0);
  expect(await card(page)).toEqual(before);
  await breakWrites(page);
  await btn(page, 'This sounds off').click();
  await expect(page.getByLabel('Type it in Korean')).toBeVisible();
  expect(await count(page, 'reviews')).toBe(1);
  expect(await hiddenIds(page)).toEqual(['p001']);
});

test('failed Pause, Resume, and Show again say so, and work on the next tap', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  await put(page, { items: [{ id: 'p001', hidden: true }, { id: 'text:u01-read-1', hidden: true }] });
  await page.goto('/?today=2027-01-04&content=fixture');
  const pauses = async () => (await rows(page, 'settings')).find((r) => r.key === 'pauses')?.value;
  const fails = async (name: string, nth = 0) => {
    await btn(page, name).nth(nth).click();
    await expect(notSaved(page)).toHaveText(NOT_SAVED);
    await expect(page.locator('[aria-live]')).toHaveText(NOT_SAVED);
    await screen(page);
  };

  await btn(page, 'Settings').click();
  await expect(h2(page, 'Hidden')).toBeVisible();
  await expect(h2(page, 'Hidden phrases')).toHaveCount(0);
  await breakWrites(page, 'items', 'settings');
  await fails('Show again');
  await fails('Show again', 1);
  await expect(notSaved(page)).toHaveCount(1);
  expect(await hiddenIds(page)).toHaveLength(2);
  await fails('Pause from today');
  expect(await pauses()).toBeUndefined();
  await breakWrites(page);
  await btn(page, 'Pause from today').click();
  await expect(page.getByText('Paused since Jan 4, 2027.')).toBeVisible();

  await breakWrites(page, 'settings');
  await fails('Resume now');
  await btn(page, 'Home').click();
  await fails('Resume');
  await expect(h2(page, 'Paused')).toBeVisible();
  expect((await pauses())[0].end).toBeUndefined();
  await breakWrites(page);
  await btn(page, 'Resume').click();
  await expect(page.locator('.notice', { hasText: 'Welcome back.' })).toBeVisible();

  await btn(page, 'Settings').click();
  await btn(page, 'Pause from today').click();
  await btn(page, 'Resume now').click();
  await expect(page.locator('.notice', { hasText: 'Welcome back.' })).toBeVisible();
  await btn(page, 'Show again').first().click();
  await expect(btn(page, 'Show again')).toHaveCount(1);
  await btn(page, 'Show again').click();
  await expect(btn(page, 'Show again')).toHaveCount(0);
  expect(await hiddenIds(page)).toEqual([]);
});

/** A lesson of the made-up unit, opened at a given point. */
async function openAt(page: Page, more: object): Promise<void> {
  await put(page, {
    progress: [{
      uid: 'u01-l1', unit: 1, lesson: 1, startedDay: '2027-01-04', updatedAt: new Date(2027, 0, 4, 12),
      reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...more,
    }],
  });
  await page.reload();
  await btn(page, 'Continue lesson').click();
}

test('failed "This sounds off" in a lesson changes nothing, and works on the next tap', async ({ page }) => {
  await partA(page, '/?today=2027-01-04&content=fixture', new Date(2027, 0, 4));
  const fails = async (stores: string[]) => {
    const before = [await rows(page, 'progress'), await rows(page, 'reviews'), await rows(page, 'cards')];
    await breakWrites(page, ...stores);
    await btn(page, 'This sounds off').click();
    await expect(notSaved(page)).toHaveText(NOT_SAVED);
    expect(await hiddenIds(page)).toEqual(hidden);
    expect([await rows(page, 'progress'), await rows(page, 'reviews'), await rows(page, 'cards')]).toEqual(before);
    await breakWrites(page);
    await btn(page, 'This sounds off').click();
    await expect(notSaved(page)).toHaveCount(0);
  };
  let hidden: string[] = [];

  await openAt(page, { step: 'read', ruleSeen: true }); // a reading
  await fails(['items']);
  await expect(page.getByText(HIDDEN, { exact: true })).toBeVisible();
  hidden = await hiddenIds(page);
  expect(hidden).toEqual(['text:u01-read-1']);

  await openAt(page, { step: 'new', newIds: ['u01-i02'], introPages: 2 }); // a new item's answer
  for (const syllable of '물') await page.getByRole('group', { name: /tiles$/ }).getByText(syllable, { exact: true }).click();
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await fails(['items']);
  await expect(h1(page, 'Read')).toBeVisible();
  hidden = await hiddenIds(page);
  expect(hidden).toHaveLength(2);

  await openAt(page, { step: 'review' }); // a review answer
  await btn(page, "I don't know").click();
  await fails(['items']);
  await expect(btn(page, "I don't know").or(h1(page, 'New'))).toBeVisible();
  hidden = await hiddenIds(page);
  expect(hidden).toHaveLength(3);

  await openAt(page, { step: 'quiz', quizIds: ['p002'] }); // a quiz answer
  await btn(page, "I don't know").click();
  await fails(['items']);
  await expect(btn(page, 'Next')).toBeVisible();
  expect(await hiddenIds(page)).toContain('p002');
});

const linesShown = (page: Page) => page.locator('label.choice .ko').allInnerTexts();

for (const where of ["Today's line", 'the end of a lesson']) {
  test(`This sounds off on a line choice: ${where}`, async ({ page }) => {
    const lesson = where !== "Today's line";
    await partA(page, lesson ? '/?today=2027-01-04&content=fixture' : URL, new Date(2027, 0, 4));
    if (lesson) await openAt(page, { step: 'take' });
    else {
      await btn(page, "Start today's review").click();
      for (let i = 0; i < 20 && !await h1(page, "Today's line").isVisible(); i++) {
        await btn(page, "I don't know").or(h1(page, "Today's line")).first().waitFor();
        if (await h1(page, "Today's line").isVisible()) break;
        await btn(page, "I don't know").click();
        await btn(page, 'Next').click();
        await page.waitForTimeout(100);
      }
    }
    await expect(page.getByRole('radio')).toHaveCount(3);
    const [first] = await linesShown(page);
    await expect(btn(page, 'Done')).toBeDisabled();
    await page.getByRole('radio').first().check();
    await expect(btn(page, 'Done')).toBeEnabled();
    await screen(page, lesson ? 'lines-take' : 'lines');

    await breakWrites(page, 'items');
    await btn(page, 'This sounds off').first().click();
    await expect(notSaved(page)).toHaveText(NOT_SAVED);
    await expect(page.getByRole('radio')).toHaveCount(3);
    await expect(btn(page, 'Done')).toBeEnabled();
    await breakWrites(page);
    await btn(page, 'This sounds off').first().click();
    await expect(page.getByRole('radio')).toHaveCount(2);
    await expect(btn(page, 'Done')).toBeDisabled();
    await expect(page.locator('[aria-live]')).toHaveText(HIDDEN);
    await expect(page.getByRole('radio').first()).toBeFocused();
    expect(await linesShown(page)).not.toContain(first);
    const [id] = await hiddenIds(page);
    expect(PHRASES.find((p) => p.id === id)!.korean).toBe(first);
    expect((await rows(page, 'items'))[0].hiddenAt).toBeGreaterThan(0);

    // Hiding a line that isn't chosen keeps the choice.
    await page.getByRole('radio').last().check();
    await btn(page, 'This sounds off').first().click();
    await expect(page.getByRole('radio')).toHaveCount(1);
    await expect(btn(page, 'Done')).toBeEnabled();
    await btn(page, 'This sounds off').click();
    await expect(page.getByText('No casual phrases are ready yet.')).toBeVisible();
    await expect(btn(page, 'Done')).toBeDisabled();
    await expect(btn(page, 'Skip today')).toBeVisible();

    await btn(page, lesson ? 'Stop' : 'Skip today').click();
    await btn(page, 'Settings').click();
    for (let left = 3; left > 0; left--) {
      await expect(btn(page, 'Show again')).toHaveCount(left);
      await btn(page, 'Show again').first().click();
    }
    await expect(btn(page, 'Show again')).toHaveCount(0);
    expect(await hiddenIds(page)).toEqual([]);
  });
}

test('This sounds off on "Did you use it?" hides the phrase from lines and review', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  await put(page, { talks: [{ day: '2027-01-03', phraseId: 'p001', used: null }] });
  await page.reload();
  await expect(h2(page, 'Did you use it?')).toBeVisible();
  await screen(page, 'did-you-use-it');
  await breakWrites(page, 'items');
  await btn(page, 'This sounds off').click();
  await expect(notSaved(page)).toHaveText(NOT_SAVED);
  await expect(h2(page, 'Did you use it?')).toBeVisible();
  await breakWrites(page);
  await btn(page, 'This sounds off').click();
  await expect(page.locator('.notice', { hasText: HIDDEN })).toBeVisible();
  await expect(h2(page, 'Did you use it?')).toHaveCount(0);
  expect(await hiddenIds(page)).toEqual(['p001']);
  expect(await rows(page, 'talks')).toMatchObject([{ used: null }]);
  await btn(page, "Start today's review").click();
  await expect(page.locator('.cue')).toHaveText(PHRASES.find((p) => p.id === 'p002')!.cue);
  await btn(page, 'Stop').click();
  await btn(page, 'Settings').click();
  await btn(page, 'Show again').click();
  await btn(page, 'Home').click();
  await btn(page, "Start today's review").click();
  await expect(page.locator('.cue')).toHaveText(p001.cue);
});

test('This sounds off in the starting check still asks for a rating', async ({ page }) => {
  await page.goto(URL);
  await btn(page, 'Skip').click();
  await btn(page, 'Starting check').click();
  await btn(page, 'Start').click();
  await expect(btn(page, 'This sounds off')).toHaveCount(0); // nothing Korean yet
  await btn(page, 'Not sure').click();
  const shown = await page.locator('section p.ko').innerText();
  await screen(page, 'check-sounds-off');
  await breakWrites(page, 'items');
  await btn(page, 'This sounds off').click();
  await expect(notSaved(page)).toHaveText(NOT_SAVED);
  expect(await hiddenIds(page)).toEqual([]);
  await breakWrites(page);
  await btn(page, 'This sounds off').click();
  await expect(page.getByText(HIDDEN, { exact: true })).toBeFocused();
  await expect(btn(page, 'This sounds off')).toHaveCount(0);
  const [id] = await hiddenIds(page);
  expect(PHRASES.find((p) => p.id === id)!.korean).toBe(shown);
  await btn(page, 'New to me').click();
  await expect(page.getByText('2 of 60', { exact: true })).toBeVisible();
});

test('Home counts the lines used this week, once any line is saved', async ({ page }) => {
  await partA(page, '/?today=2027-01-06&content=none', new Date(2027, 0, 6));
  const line = page.getByText(/^Lines you used with her this week:/);
  await expect(h2(page, 'This week')).toBeVisible();
  await expect(line).toHaveCount(0);
  const talk = (day: string, used: boolean | null) => ({ day, phraseId: 'p001', used });
  await put(page, { talks: [talk('2027-01-03', true)] });
  await page.reload();
  await expect(line).toHaveText('Lines you used with her this week: 0');
  await put(page, { talks: [talk('2027-01-04', true), talk('2027-01-05', false), talk('2027-01-05', null)] });
  await page.reload();
  await expect(line).toHaveText('Lines you used with her this week: 1');
  await btn(page, 'Yes').click();
  await expect(line).toHaveText('Lines you used with her this week: 2');
  await screen(page);
});

test('a catch-up Review past 7 minutes adds no new phrase', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 20, 12) });
  await partA(page, '/?content=none', new Date(2027, 0, 4));
  const fresh = createCard('p050', new Date(2027, 0, 2, 12));
  await put(page, { cards: [fresh], lessons: [{ day: '2027-01-04', kind: 'full', minutes: 5 }] });
  await page.reload();
  await expect(page.getByText('Welcome back. Review can run up to 10 minutes while you catch up.')).toBeVisible();
  await btn(page, "Start today's review").click();
  await btn(page, "I don't know").click();
  await page.clock.fastForward('08:00');
  await btn(page, 'Next').click();
  // A due card is still asked, and then it ends, with the new one left for another day.
  await expect(page.locator('.cue')).toHaveText(PHRASES.find((p) => p.id === 'p002')!.cue);
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(h1(page, "Today's line")).toBeVisible();
  expect((await rows(page, 'reviews')).map((r) => r.phraseId)).toEqual(['p001', 'p002']);
  expect((await card(page, 'p050')).introducedAt).toBeNull();
});

/** Everything a save could change, to show that a failed one changed nothing. */
const everything = (page: Page) => Promise.all(['reviews', 'cards', 'lessons', 'asks', 'items', 'talks', 'fixes',
  'settings', 'checkState', 'progress', 'rewards'].map((store) => rows(page, store)));

/** With `stores` broken, the tap says so and changes nothing. The writes work again afterwards. */
async function failsWith(page: Page, stores: string[], tap: () => Promise<unknown>): Promise<void> {
  const before = await everything(page);
  await breakWrites(page, ...stores);
  await tap();
  await expect(notSaved(page)).toHaveText(NOT_SAVED);
  await expect(page.locator('[aria-live="polite"]')).toContainText(NOT_SAVED);
  expect(await everything(page)).toEqual(before);
  await breakWrites(page);
}

test('a day row that cannot be written saves no answer at all', async ({ page }) => {
  await typedCards(page);
  await startReview(page);
  const before = await everything(page);
  await breakWrites(page, 'lessons');
  await answer(page, p001.korean);
  await expect(h2(page, 'Matched')).toBeVisible();
  for (const name of ['Next', 'This sounds off']) {
    await btn(page, name).click();
    await expect(notSaved(page)).toHaveText(NOT_SAVED);
    await expect(h2(page, 'Matched')).toBeVisible();
    expect(await everything(page)).toEqual(before);
  }
  await breakWrites(page);
  await btn(page, 'Next').click();
  await expect(page.getByLabel('Type it in Korean')).toBeVisible();
  expect(await count(page, 'reviews')).toBe(1);

  // A waiting answer, and the question for her.
  await answer(page, '물 주세요');
  for (const name of ['Next', 'Mine may be right', 'This sounds off']) {
    await failsWith(page, ['lessons'], () => btn(page, name).click());
    await expect(h2(page, 'Not matched')).toBeVisible();
  }
  await btn(page, 'Mine may be right').click();
  await expect(h2(page, 'Not matched')).toHaveCount(0);
  expect(await count(page, 'asks')).toBe(1);
  expect(await count(page, 'reviews')).toBe(1);
  expect(await count(page, 'lessons')).toBe(1);
});

test('minutes that cannot be added are dropped quietly, and nothing is held up', async ({ page }) => {
  await typedCards(page);
  await startReview(page);
  await answer(page, p001.korean);
  await expect(h2(page, 'Matched')).toBeVisible();
  await breakWrites(page, 'lessons');
  await btn(page, 'Next').click();
  await expect(page.getByLabel('Type it in Korean')).toBeVisible();
  await expect(notSaved(page)).toHaveCount(0);
  await btn(page, 'Stop').click(); // on the question screen
  await expect(h1(page, 'Korean App')).toBeVisible();
  await expect(notSaved(page)).toHaveCount(0);
  expect(await count(page, 'reviews')).toBe(1);
});

for (const first of ['this tab', 'the other tab']) {
  test(`two tabs on one card, ${first} first: both answers are kept, and the first one's card`, async ({ page, context }) => {
    await typedCards(page);
    const other = await context.newPage();
    await other.goto(URL);
    await startReview(page);
    await startReview(other);
    const [one, two] = first === 'this tab' ? [page, other] : [other, page];
    await answer(one, p001.korean);
    await expect(h2(one, 'Matched')).toBeVisible();
    const after = await card(page);
    await btn(two, "I don't know").click();
    await expect(h2(two, "Here's the answer")).toBeVisible();
    await expect(notSaved(two)).toHaveCount(0);
    expect(await card(page)).toEqual(after);
    expect((await rows(page, 'reviews')).map((r) => r.correct)).toEqual([true, false]);
  });
}

test('an answer that waited does not overwrite the card another tab saved, and keeps its own time', async ({ page, context }) => {
  await page.clock.install({ time: new Date(2027, 0, 4, 12) });
  await typedCards(page, '/?content=none');
  await startReview(page);
  await answer(page, '물 주세요');
  await expect(h2(page, 'Not matched')).toBeVisible();
  const other = await context.newPage();
  await other.goto(URL);
  await startReview(other);
  await answer(other, p001.korean);
  await expect(h2(other, 'Matched')).toBeVisible();
  const after = await card(other);
  await page.clock.fastForward('01:00:00');
  await btn(page, 'Next').click();
  await expect(h1(page, "Today's line")).toBeVisible(); // an hour is past the limit
  expect(await card(page)).toEqual(after);
  const times = await page.evaluate(() => new Promise<[boolean, number][]>((done) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => {
      const all = open.result.transaction('reviews').objectStore('reviews').getAll();
      all.onsuccess = () => { done(all.result.map((r) => [r.correct, r.at.getHours()])); open.result.close(); };
    };
  }));
  expect(times.find(([correct]) => !correct)![1]).toBe(12);
});

for (const what of [
  'reviewed', 'confirmed', 'set to be confirmed', 'reset',
]) {
  test(`a card ${what} by sync while its question shows is left as it is`, async ({ page }) => {
    await typedCards(page);
    await startReview(page);
    await page.evaluate((how) => new Promise<void>((done) => {
      const open = indexedDB.open('korean-app');
      open.onsuccess = () => {
        const tx = open.result.transaction('cards', 'readwrite');
        const get = tx.objectStore('cards').get('p001');
        get.onsuccess = () => {
          const card = get.result;
          if (how === 'reviewed') card.fsrs.last_review = new Date(2027, 0, 3, 12);
          else if (how === 'confirmed') card.confirmed = true;
          else if (how === 'set to be confirmed') card.confirm = true;
          else card.introducedAt = null;
          tx.objectStore('cards').put(card);
        };
        tx.oncomplete = () => { open.result.close(); done(); };
      };
    }), what);
    const replaced = await card(page);
    await answer(page, p001.korean);
    await expect(h2(page, 'Matched')).toBeVisible();
    expect(await card(page)).toEqual(replaced);
    expect(await count(page, 'reviews')).toBe(1);
  });
}

test('Stop twice leaves without saving when storage stays broken', async ({ page }) => {
  await typedCards(page);
  await startReview(page);
  await breakWrites(page, 'reviews');
  await answer(page, p001.korean);
  await btn(page, 'Stop').click();
  await expect(notSaved(page)).toHaveText(STOP_AGAIN);
  await expect(page.locator('[aria-live]')).toHaveText(STOP_AGAIN);
  await screen(page, 'stop-again');
  await btn(page, 'Next').click(); // anything else starts it over
  await expect(notSaved(page)).toHaveText(NOT_SAVED);
  await btn(page, 'Stop').click();
  await expect(notSaved(page)).toHaveText(STOP_AGAIN);
  await expect(h2(page, 'Matched')).toBeVisible();
  await btn(page, 'Stop').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
  await expect(page.getByText('Your answers are saved.')).toHaveCount(0);
  expect(await count(page, 'reviews')).toBe(0);
});

test('failed Save on the first screen and in Settings keeps what was typed', async ({ page }) => {
  await page.goto(URL);
  const moment = page.getByLabel('Your usual moment');
  await moment.fill('After lunch');
  for (const name of ['Save', 'Skip']) await failsWith(page, ['settings'], () => btn(page, name).click());
  await expect(moment).toHaveValue('After lunch');
  await btn(page, 'Save').click();
  await expect(page.getByText('Your moment: After lunch')).toBeVisible();

  await btn(page, 'Settings').click();
  await moment.fill('After dinner');
  await page.getByLabel('Skip days a week').selectOption('4');
  // Either half failing saves neither.
  for (const stores of [['settings:skipDays'], ['settings:moment']]) {
    await failsWith(page, stores, () => btn(page, 'Save').click());
  }
  await expect(moment).toHaveValue('After dinner');
  await expect(page.getByLabel('Skip days a week')).toHaveValue('4');
  await btn(page, 'Save').click();
  await expect(page.locator('.notice', { hasText: 'Saved.' })).toBeVisible();
});

test('failed Fix list actions keep what was typed, and work on the next tap', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  const ask = (answer: string) => ({ at: new Date(2027, 0, 3), phraseId: 'p001', answer, status: 'open' });
  await put(page, { asks: [ask('하나'), ask('둘')] });
  await btn(page, 'Fix list').click();
  await page.getByLabel('What you meant').fill('Test fix.');
  await page.getByLabel('What she said').fill('우산 챙겼어?');
  for (const store of ['fixes', 'items', 'cards']) await failsWith(page, [store], () => btn(page, 'Save').click());
  await expect(page.getByLabel('What you meant')).toHaveValue('Test fix.');
  await btn(page, 'Save').click();
  await expect(page.locator('.notice', { hasText: 'Saved.' })).toBeVisible();
  expect(await count(page, 'fixes')).toBe(1);

  for (const store of ['asks', 'items']) {
    await failsWith(page, [store], () => btn(page, 'She says OK').first().click());
  }
  await failsWith(page, ['asks'], () => btn(page, 'She says no').first().click());
  await btn(page, 'She says OK').first().click();
  await expect(btn(page, 'She says OK')).toHaveCount(1);
  await btn(page, 'She says no').click();
  await expect(btn(page, 'She says no')).toHaveCount(0);
  expect((await rows(page, 'asks')).map((a) => a.status)).toEqual(['ok', 'no']);
});

test('failed "Did you use it?" saves neither the answer nor the card', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  await put(page, { talks: [{ day: '2027-01-03', phraseId: 'p001', used: null }] });
  await page.reload();
  await expect(h2(page, 'Did you use it?')).toBeVisible();
  for (const store of ['talks', 'cards']) await failsWith(page, [store], () => btn(page, 'Yes').click());
  await failsWith(page, ['talks'], () => btn(page, 'Not yet').click());
  await btn(page, 'Yes').click();
  await expect(h2(page, 'Did you use it?')).toHaveCount(0);
  expect(await rows(page, 'talks')).toMatchObject([{ used: true }]);
  expect((await card(page)).stage).toBe('used');
});

test('failed line Done keeps the choice', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  await btn(page, "Start today's review").click();
  for (let i = 0; i < 2; i++) {
    await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
  }
  await page.getByRole('radio').first().check();
  await failsWith(page, ['talks'], () => btn(page, 'Done').click());
  await expect(page.getByRole('radio').first()).toBeChecked();
  await btn(page, 'Done').click();
  await expect(page.locator('.notice', { hasText: 'Line saved.' })).toBeVisible();
  expect(await count(page, 'talks')).toBe(1);
});

test('failed starting check ratings and spot checks can be tried again', async ({ page }) => {
  await page.goto(URL);
  await btn(page, 'Skip').click();
  await btn(page, 'Starting check').click();
  await failsWith(page, ['checkState'], () => btn(page, 'Start').click());
  await btn(page, 'Start').click();
  await expect(page.getByText('1 of 60', { exact: true })).toBeVisible();
  await failsWith(page, ['checkState'], () => btn(page, 'I can say it').click());
  await btn(page, 'I can say it').click();
  for (let i = 2; i <= 60; i++) {
    await expect(page.getByText(`${i} of 60`, { exact: true })).toBeVisible();
    await btn(page, 'Not sure').click();
    await btn(page, 'New to me').click();
  }
  // One phrase was "I can say it", so there is one spot check, and it finishes the check.
  await expect(page.getByText(/^Spot check 1 of 1/)).toBeVisible();
  await page.getByLabel('Your answer').fill('물');
  // The last answer and the cards are saved together.
  for (const store of ['cards', 'checkState']) await failsWith(page, [store], () => btn(page, 'Check').click());
  await expect(page.getByLabel('Your answer')).toHaveValue('물');
  await btn(page, 'Check').click();
  await expect(page.getByText('Done. Your phrases are sorted.')).toBeVisible();
});

/** A lesson of the made-up unit at a given point, with the ones before it done. */
async function openLesson(page: Page, lesson: number, more: object): Promise<void> {
  const row = (l: number, fields: object) => ({
    uid: `u01-l${l}`, unit: 1, lesson: l, startedDay: '2027-01-04', updatedAt: new Date(2027, 0, 4, 12),
    reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...fields,
  });
  await put(page, {
    progress: [...Array.from({ length: lesson - 1 }, (_, i) => row(i + 1, { step: 'done', completedDay: '2027-01-03' })),
      row(lesson, more)],
  });
  await page.reload();
  await btn(page, 'Continue lesson').click();
}

test('failed Check, Next, "Mine may be right", and Stop in a lesson change nothing', async ({ page }) => {
  await partA(page, '/?today=2027-01-04&content=fixture', new Date(2027, 0, 4));
  const tap = (name: string) => () => btn(page, name).click();

  await openLesson(page, 1, { step: 'check' });
  await failsWith(page, ['progress'], tap('Not yet'));
  await failsWith(page, ['cards'], tap('I can say it'));
  await btn(page, 'Not yet').click();
  await expect(page.locator('.cue')).toHaveText('cue for u01-i02');

  await openLesson(page, 1, { step: 'review' });
  await failsWith(page, ['progress'], tap("I don't know")); // Check
  await btn(page, "I don't know").click();
  await failsWith(page, ['lessons'], tap('Next'));
  await expect(h2(page, "Here's the answer")).toBeVisible();
  // Stop says how to leave, and the second one does. The answer is still held for later.
  await breakWrites(page, 'progress');
  await btn(page, 'Stop').click();
  await expect(notSaved(page)).toHaveText(STOP_AGAIN);
  await btn(page, 'Stop').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
  expect(await count(page, 'reviews')).toBe(0);
  await breakWrites(page);

  // Stop on a question loses only the time, so it just leaves.
  await openLesson(page, 1, { step: 'review' });
  await breakWrites(page, 'progress');
  await btn(page, 'Stop').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
  await breakWrites(page);

  await openLesson(page, 1, { step: 'new', newIds: ['u01-i05'] });
  await failsWith(page, ['progress'], tap('Next')); // an explanation page
  await openLesson(page, 1, { step: 'new', newIds: ['u01-i02'], introPages: 2 });
  for (const syllable of '물') await page.getByRole('group', { name: /tiles$/ }).getByText(syllable, { exact: true }).click();
  await failsWith(page, ['progress'], tap('Check'));
  await btn(page, 'Check').click();
  await failsWith(page, ['reviews'], tap('Next'));
  await expect(h2(page, 'Matched')).toBeVisible();

  await openLesson(page, 2, { step: 'new', newIds: [] });
  await failsWith(page, ['progress'], tap('Next')); // nothing new

  await openLesson(page, 1, { step: 'read' });
  await failsWith(page, ['progress'], tap('Next')); // the sound rule
  await btn(page, 'Next').click();
  await failsWith(page, ['progress'], tap('Nobody')); // a pick
  await expect(btn(page, 'Nobody')).toBeEnabled();
  await btn(page, 'Nobody').click();
  await expect(btn(page, 'Nobody')).toHaveCount(0);
  await failsWith(page, ['progress'], tap('Next'));
  await btn(page, 'Next').click();
  await expect(h1(page, 'Take it with you')).toBeVisible();

  await page.getByRole('radio').first().check();
  for (const store of ['rewards', 'talks', 'lessons']) await failsWith(page, [store], tap('Done'));
  await expect(page.getByRole('radio').first()).toBeChecked();
  await btn(page, 'Done').click();
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  expect(await count(page, 'rewards')).toBe(1);
});

test('failed quiz saves change nothing, and "Mine may be right" works on the next tap', async ({ page }) => {
  await typedCards(page, '/?today=2027-01-04&content=fixture');
  await openLesson(page, 5, { step: 'quiz', quizIds: ['p001'] });
  await page.getByLabel('Type it in Korean').fill('물 주세요');
  await failsWith(page, ['progress'], () => btn(page, 'Check').click());
  await expect(page.getByLabel('Type it in Korean')).toHaveValue('물 주세요');
  await btn(page, 'Check').click();
  await expect(h2(page, 'Not matched')).toBeVisible();
  await failsWith(page, ['asks'], () => btn(page, 'Mine may be right').click());
  await failsWith(page, ['reviews'], () => btn(page, 'Next').click());
  await btn(page, 'Mine may be right').click();
  await expect(page.getByText('Nothing to bring back this time.')).toBeVisible();
  expect(await count(page, 'asks')).toBe(1);
  await failsWith(page, ['progress'], () => btn(page, 'Next').click()); // the quiz's last page
  await btn(page, 'Next').click();
  await expect(h1(page, 'Read')).toBeVisible();
});

test('"Did you use it?" yes for a phrase with no card records the talk and makes no card', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  await put(page, { talks: [{ day: '2027-01-03', phraseId: 'p050', used: null }] });
  await page.reload();
  expect(await card(page, 'p050')).toBeUndefined();
  const cards = await rows(page, 'cards');
  await failsWith(page, ['talks'], () => btn(page, 'Yes').click());
  await btn(page, 'Yes').click();
  await expect(page.getByText('Nice. Noted.').first()).toBeVisible();
  await expect(page.getByText(/marked as Used/)).toHaveCount(0);
  expect(await rows(page, 'cards')).toEqual(cards); // none made, so a lesson can still teach it
  expect(await rows(page, 'talks')).toMatchObject([{ used: true }]);
});

test('"Did you use it?" yes marks a phrase that has a card, or saves neither', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  await put(page, { talks: [{ day: '2027-01-03', phraseId: 'p001', used: null }] });
  await page.reload();
  await failsWith(page, ['cards'], () => btn(page, 'Yes').click());
  await btn(page, 'Yes').click();
  await expect(page.getByText('Nice. That one is marked as Used.').first()).toBeVisible();
  expect((await card(page, 'p001')).stage).toBe('used');
  expect(await rows(page, 'talks')).toMatchObject([{ used: true }]);
});

test('an export says the file downloaded even if its date cannot be saved', async ({ page }) => {
  await partA(page, URL, new Date(2027, 0, 4));
  await btn(page, 'Settings').click();
  await breakWrites(page, 'settings:lastExport');
  const waiting = page.waitForEvent('download');
  await btn(page, 'Export my data').click();
  expect((await waiting).suggestedFilename()).toBe('korean-app-export-2027-01-04.json');
  await expect(page.locator('.notice', { hasText: 'Downloaded korean-app-export-2027-01-04.json.' })).toBeVisible();
  await expect(page.getByText('Last export: never')).toBeVisible();
  await expect(notSaved(page)).toHaveCount(0);
});

/** Early saving draws the answer screen after the save, and it must still be read aloud once. */
for (const where of ['Review', 'a lesson']) {
  test(`an answer in ${where} is read once, through a failed save and retry`, async ({ page }) => {
    await voice(page, true);
    await typedCards(page, '/?today=2027-01-04&content=fixture');
    const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
    if (where === 'Review') {
      await btn(page, 'Short review (5 min)').click();
      await breakWrites(page, 'reviews');
      await answer(page, p001.korean);
      await expect(notSaved(page)).toHaveText(NOT_SAVED);
      await expect.poll(spoken).toEqual([p001.korean]);
    } else {
      await openLesson(page, 1, { step: 'review' });
      await breakWrites(page, 'progress');
      await answer(page, p001.korean);
      await expect(notSaved(page)).toHaveText(NOT_SAVED);
      expect(await spoken()).toEqual([]); // still on the question
      await breakWrites(page);
      await btn(page, 'Check').click();
      await expect(h2(page, 'Matched')).toBeVisible();
      await expect.poll(spoken).toEqual([p001.korean]);
      await breakWrites(page, 'reviews');
    }
    await btn(page, 'Next').click(); // fails again
    await expect(notSaved(page)).toHaveText(NOT_SAVED);
    await page.waitForTimeout(200);
    expect(await spoken()).toEqual([p001.korean]);
    await breakWrites(page);
    await btn(page, 'Next').click();
    await expect(h2(page, 'Matched')).toHaveCount(0);
    await page.waitForTimeout(200);
    expect(await spoken()).toEqual([p001.korean]);
  });
}

test('a failed "This sounds off" on a reading leaves the audio and the listening step alone', async ({ page }) => {
  await voice(page, true);
  await partA(page, '/?today=2027-01-04&content=fixture', new Date(2027, 0, 4));
  await openLesson(page, 1, { step: 'read', ruleSeen: true });
  const stops = () => page.evaluate(() => (window as unknown as { stops: number[] }).stops.length);
  await btn(page, 'Play all').click();
  const before = await stops();
  await failsWith(page, ['items'], () => btn(page, 'This sounds off').click());
  expect(await stops()).toBe(before);
  await expect(btn(page, 'Play all')).toBeVisible();
  await btn(page, 'This sounds off').click();
  await expect(page.getByText(HIDDEN, { exact: true })).toBeVisible();
  expect(await stops()).toBeGreaterThan(before);
});
