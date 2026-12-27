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

const decks = (page: Page) => page.getByRole('button', { name: / words?\)$/ });

test('flashcards wait for their letters, and keep the old marks as they are', async ({ page }) => {
  await start(page);
  await btn(page, 'Flashcards').click();
  await expect(page.getByText('No flashcards are ready yet.')).toBeVisible();
  await expect(decks(page)).toHaveCount(0);
  await screen(page, 'course-flash-none');

  const old = { got: false, at: 1 };
  await put(page, { ...taught, settings: [{ key: 'flashcards', value: { 'fc-family-016:ke': old } }] });
  await btn(page, 'Home').click();
  await btn(page, 'Flashcards').click();
  await expect(decks(page)).toHaveText(['Sino-Korean numbers (2 words)', 'Family (1 word)', 'Body and health (1 word)']);
  await expect(page.getByText('More words appear as you learn their letters.')).toBeVisible();
  await screen(page, 'course-flash-some');
  const cards = await rows(page, 'cards');

  // A round of one card: "Again" brings the same card back.
  await btn(page, 'Family (1 word)').click();
  await btn(page, 'Start').click();
  await btn(page, 'Show answer').click();
  await btn(page, 'Again').click();
  await expect(page.locator('button.flash')).toHaveText('아이');
  await btn(page, 'Show answer').click();
  await btn(page, 'Got it').click();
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
