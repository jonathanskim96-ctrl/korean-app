/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { lessonUid, SEASON_CHECK_LESSON, SEASON_CHECK_UNIT, UNIT_COUNT } from '../src/course';
import { btn, h1, h2, screen, voice, type Row } from './lesson-helpers';

// Flashcards, Fix list, Settings, and the coffee fund while the new course is on. The course is the made-up
// one, whose first lesson teaches ㅇ, ㅏ, ㅣ, ㅗ, and ㅜ, so only a few real flashcards can be read with it.
const ON = '/?course=fixture';
const DB = 'korean-app-test';

const put = (page: Page, stores: Record<string, object[]>, name = DB) => page.evaluate(([db, data]) =>
  new Promise<void>((done) => {
    const open = indexedDB.open(db);
    open.onsuccess = () => {
      const tx = open.result.transaction(Object.keys(data), 'readwrite');
      for (const [store, list] of Object.entries(data)) for (const row of list) tx.objectStore(store).put(row);
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }), [name, stores] as const);

const rows = (page: Page, store: string) => page.evaluate(([db, name]) => new Promise<Row[]>((done) => {
  const open = indexedDB.open(db);
  open.onsuccess = () => {
    const get = open.result.transaction(name).objectStore(name).getAll();
    get.onsuccess = () => { done(get.result); open.result.close(); };
  };
}), [DB, store] as const);

/** The first lesson, passed. */
const taught = {
  progress: [{
    uid: 'u3001-l1', unit: 3001, lesson: 1, step: 'take', startedDay: '2026-12-01', updatedAt: new Date(),
    k: {
      lessonId: 's1-01', type: 'lesson', queue: [], done: [], answers: [], setAside: [],
      results: [{ id: 'r1', lessonId: 's1-01', day: '2026-12-01', outcome: 'passed', right: [], missed: [], sets: [] }],
    },
  }],
};

async function start(page: Page): Promise<void> {
  await voice(page, false);
  await page.goto(ON);
  await expect(btn(page, 'Flashcards')).toBeVisible();
}

const MACHINE = 'Recorded audio in this app is made by a computer voice (Supertonic), not a person.';
const NATIVE = 'Native Korean numbers, 1 to 49 and more (51 words)';
const WEEK = 'Days of the week (7 words)';
const decks = (page: Page) => page.getByRole('button', { name: / words?\)$/ });

test('flashcards wait for their letters, and keep the old marks as they are', async ({ page }) => {
  await start(page);
  await btn(page, 'Flashcards').click();
  // The numbers and the days of the week are there from the start.
  await expect(decks(page)).toHaveText([NATIVE, WEEK]);
  await expect(page.getByText('More words appear as you learn their letters.')).toBeVisible();
  await expect(page.getByText(MACHINE, { exact: true })).toBeVisible();
  await screen(page, 'course-flash-none');
  await btn(page, 'Home').click();
  await btn(page, 'Settings').click();
  await expect(page.getByText(MACHINE, { exact: true })).toBeVisible();
  await btn(page, 'Home').click();
  await btn(page, 'Flashcards').click();

  const old = { got: false, at: 1 };
  await put(page, { ...taught, settings: [{ key: 'flashcards', value: { 'fc-family-016:ke': old } }] });
  await btn(page, 'Home').click();
  await btn(page, 'Flashcards').click();
  await expect(decks(page)).toHaveText(['Sino-Korean numbers (2 words)', NATIVE, WEEK, 'Family (1 word)', 'Body and health (1 word)']);
  await expect(page.getByText('More words appear as you learn their letters.')).toBeVisible();
  await screen(page, 'course-flash-some');
  const cards = await rows(page, 'cards');

  // A round of one card: "Again" brings the same card back.
  await btn(page, 'Family (1 word)').click();
  await btn(page, 'Start').click();
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(page.locator('.flash.asks')).toHaveText('아이');
  await page.getByLabel('Type it in English').fill('child');
  await btn(page, 'Check').click();
  await btn(page, 'Next').click();
  await expect(page.getByText('Round done.')).toBeVisible();

  const marks = (await rows(page, 'settings')).find((r) => r.key === 'flashcards')!.value;
  expect(Object.keys(marks).sort()).toEqual(['fc-family-016:ke', 'new:fc-family-016:ke']);
  expect(marks['fc-family-016:ke']).toEqual(old);
  expect(marks['new:fc-family-016:ke'].got).toBe(false); // the first answer of the round
  expect(await rows(page, 'cards')).toEqual(cards);
  expect(await rows(page, 'reviews')).toEqual([]);

  // A hidden word leaves the deck, and the deck says so.
  await btn(page, 'Another round').click();
  await btn(page, 'This sounds off').click();
  await btn(page, 'All decks').click();
  await btn(page, 'Family (0 words)').click();
  await expect(page.getByText('Every word ready here is hidden.')).toBeVisible();
});

test('a deck ahead of the lessons can be typed in Korean, with every letter on the keyboard', async ({ page }) => {
  await start(page);
  await btn(page, 'Flashcards').click();
  await btn(page, WEEK).click();
  await page.getByRole('radio', { name: 'English to Korean' }).check();
  await btn(page, 'Start').click();
  const days: Record<string, string> = {
    Monday: 'ㅇㅜㅓㄹㅇㅛㅇㅣㄹ', Tuesday: 'ㅎㅗㅏㅇㅛㅇㅣㄹ', Wednesday: 'ㅅㅜㅇㅛㅇㅣㄹ', Thursday: 'ㅁㅗㄱㅇㅛㅇㅣㄹ',
    Friday: 'ㄱㅡㅁㅇㅛㅇㅣㄹ', Saturday: 'ㅌㅗㅇㅛㅇㅣㄹ', Sunday: 'ㅇㅣㄹㅇㅛㅇㅣㄹ',
  };
  await expect(btn(page, 'Not learned yet')).toHaveCount(0);
  await screen(page, 'course-flash-typing');
  for (let i = 0; i < 7; i++) {
    const day = await page.locator('.flash.asks').innerText();
    for (const letter of days[day]!) await btn(page, letter).click();
    await btn(page, 'Check').click();
    await expect(page.locator('.flash')).toContainText('Right');
    if (!i) await screen(page, 'course-flash-right');
    await btn(page, 'Next').click();
  }
  await expect(page.getByText('Round done.')).toBeVisible();
});

test('with no Korean voice, a flashcard plays the app\'s own clip', async ({ page }) => {
  // The device's voices are emptied by hand, because `voice` would switch the clips off too.
  await page.addInitScript(() => Object.defineProperty(window, 'speechSynthesis', {
    value: { getVoices: () => [], addEventListener: () => {}, cancel: () => {}, resume: () => {}, speak: () => {} },
  }));
  await page.goto(ON);
  await btn(page, 'Flashcards').click();
  await btn(page, WEEK).click();
  await btn(page, 'Start').click();
  const clip = page.waitForResponse((r) => r.url().endsWith('.mp3'));
  await btn(page, 'Play').click();
  expect((await clip).ok()).toBe(true);
  await page.waitForTimeout(1500);
  await expect(btn(page, 'Play')).toBeVisible(); // it would say "Audio not available"
});

test('a Fix list note says when its card will appear', async ({ page }) => {
  await start(page);
  await put(page, { asks: [{ at: new Date(), phraseId: 'p001', answer: '안녕', status: 'open' }] });
  await btn(page, 'Fix list').click();
  await expect(h1(page, 'Fix list')).toBeVisible();
  // A question about an old course phrase has nothing to show, so it gets no heading.
  await expect(h2(page, 'Ask her about these')).toHaveCount(0);

  const save = async (korean: string) => {
    await page.getByLabel('What you meant (in English)').fill('made-up meaning');
    await page.getByLabel('What she said').fill(korean);
    await btn(page, 'Save').click();
  };
  await save('아이');
  await expect(page.locator('p.notice').first())
    .toHaveText("Saved. It comes up for review once you've learned all of its letters.");
  await put(page, taught);
  await save('아이');
  await expect(page.locator('p.notice').first()).toHaveText('Saved. It comes up for review tomorrow.');
  await save('나비');
  await expect(page.locator('p.notice').first())
    .toHaveText("Saved. It comes up for review once you've learned all of its letters.");
  expect((await rows(page, 'cards')).filter((c) => c.phraseId.startsWith('fix-'))).toHaveLength(3);
  await screen(page, 'course-fixes');
});

test('the Hidden list names course items, and keeps what was hidden before', async ({ page }) => {
  await start(page);
  await put(page, { items: [{ id: 'kw-1-001', hidden: true }, { id: 'kl-04', hidden: true }, { id: 'p001', hidden: true }] });
  await btn(page, 'Settings').click();
  const cards = page.locator('.card').filter({ has: btn(page, 'Show again') });
  await expect(cards).toHaveCount(3);
  await expect(cards.filter({ hasText: 'child' })).toContainText('아이');
  await expect(cards.filter({ hasText: 'Round your lips' })).toContainText('ㅗ');
  await screen(page, 'course-settings');
  await cards.filter({ hasText: 'child' }).getByRole('button').click();
  await expect(cards).toHaveCount(2);
});

test('the coffee fund says nothing about the old course while the new one is on', async ({ page }) => {
  // Every old lesson and the season check done, which ends the season, and one new sitting paid.
  const done = (unit: number, lesson: 1 | 2 | 3 | 4 | 5) => ({
    uid: lessonUid(unit, lesson), unit, lesson, step: 'take', startedDay: '2026-12-01', completedDay: '2026-12-01',
    updatedAt: new Date(),
  });
  const season = {
    progress: [
      ...Array.from({ length: UNIT_COUNT }, (_, u) => ([1, 2, 3, 4, 5] as const).map((l) => done(u + 1, l))).flat(),
      done(SEASON_CHECK_UNIT, SEASON_CHECK_LESSON),
    ],
    rewards: [{ uid: 'lesson:u3001-l1', at: new Date(), day: '2026-12-01', kind: 'earned', cents: 300 }],
  };
  const over = page.getByText("This season's lessons are done, so nothing new is being added.");

  // Off first: the same rows are what the old course shows.
  await voice(page, false);
  await page.goto('/?content=fixture');
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Starting check')).toBeVisible();
  await put(page, season, 'korean-app');
  await page.reload();
  await btn(page, 'Coffee fund').click();
  await expect(over).toBeVisible();
  await expect(page.getByText('Unit 3001, Lesson 1')).toBeVisible();

  await page.goto(`${ON}&content=fixture`);
  await expect(btn(page, 'Flashcards')).toBeVisible();
  await put(page, season);
  await btn(page, 'Coffee fund').click();
  await expect(h1(page, 'Coffee fund')).toBeVisible();
  await expect(page.getByText('Lesson', { exact: true })).toBeVisible();
  await expect(over).toHaveCount(0);
  await expect(page.getByText('Each finished lesson adds $3')).toBeVisible();
});
