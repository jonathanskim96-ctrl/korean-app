/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { createCard } from '../src/schedule';
import { btn, count, h1, h2, partA, progress, put, rows, screen, shots } from './lesson-helpers';
import { FIXTURE_UNITS } from './unit-fixture';

/** Made-up data only. Cards p001 and p002 are due from the start; p003 falls due on the 6th. */

const day = (d: number, content = 'none') => `/?today=2027-10-${String(d).padStart(2, '0')}&content=${content}`;
/** In review since the 2nd, and due on the d-th. */
const dueCard = (id: string, d: number) => {
  const made = createCard(id, new Date(2027, 9, 2, 12), 'understand');
  return { ...made, introducedAt: new Date(2027, 9, 2, 12), fsrs: { ...made.fsrs, due: new Date(2027, 9, d, 12) } };
};
const today = (page: Page) => page.locator('[aria-current="date"]');
/** Answer "I don't know" to everything due, and say how many were asked. */
async function reviewAll(page: Page): Promise<number> {
  await btn(page, "Start today's review").click();
  let asked = 0;
  for (let i = 0; i < 20; i++) {
    await expect(btn(page, "I don't know").or(h1(page, "Today's line"))).toBeVisible();
    if (await h1(page, "Today's line").isVisible()) break;
    await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
    asked++;
    await page.waitForTimeout(100);
  }
  return asked;
}
/** "Not yet" to every item of the quick check, waiting for each one to be drawn. */
async function skipCheck(page: Page): Promise<void> {
  for (const item of FIXTURE_UNITS[0]!.items) {
    await expect(page.locator('.cue')).toHaveText(item.cue);
    await btn(page, 'Not yet').click();
  }
  await expect(h1(page, 'Review')).toBeVisible();
}
const shot = async (page: Page, name: string) => {
  if (!shots) return;
  await page.screenshot({ path: `${shots}/pause-${name}.png`, fullPage: true });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: `${shots}/pause-${name}-dark.png`, fullPage: true });
  await page.emulateMedia({ colorScheme: 'light' });
};

test('pause, two weeks away, and resume with the same reviews due', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await partA(page, day(4), new Date(2027, 9, 4));
  await put(page, { cards: [dueCard('p050', 6)] });
  const cards = await rows(page, 'cards');

  await btn(page, 'Settings').click();
  await expect(h2(page, 'Pause')).toBeVisible();
  await expect(page.getByText('Going away or busy? A pause freezes reviews, skip days, and your course. Nothing piles up.')).toBeVisible();
  const back = page.getByLabel('Back on (optional)');
  expect(await back.getAttribute('min')).toBe('2027-10-05');
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await screen(page);
  // Works with no connection.
  await context.setOffline(true);
  await btn(page, 'Pause from today').click();
  await expect(page.getByText('Paused since Oct 4, 2027.')).toBeVisible();
  await expect(page.getByText(/^Back on /)).toHaveCount(0);
  await screen(page);
  await shot(page, 'settings');
  await btn(page, 'Home').click();

  await expect(h2(page, 'Paused')).toBeVisible();
  await expect(page.getByText('Nothing is piling up. Your place is saved.')).toBeVisible();
  for (const name of ["Start today's review", 'Short review (5 min)', 'Starting check']) await expect(btn(page, name)).toHaveCount(0);
  for (const name of ['Resume', 'Fix list', 'Settings']) await expect(btn(page, name)).toBeVisible();
  await expect(today(page)).toContainText('Paused');
  await screen(page);
  await shot(page, 'home');
  await context.setOffline(false);

  await page.goto(day(18));
  await expect(h2(page, 'Paused')).toBeVisible();
  await expect(page.locator('.week li', { hasText: 'Missed' })).toHaveCount(0);
  await context.setOffline(true);
  await btn(page, 'Resume').click();
  await expect(page.locator('.notice', { hasText: 'Welcome back.' })).toBeVisible();
  await expect(h2(page, 'Paused')).toHaveCount(0);
  expect(await rows(page, 'cards')).toEqual(cards);
  expect(await reviewAll(page)).toBe(2);
  await context.setOffline(false);
  const stored = (await rows(page, 'settings')).find((r) => r.key === 'pauses')!;
  expect(stored.value).toMatchObject([{ start: '2027-10-04', end: '2027-10-18' }]);
  expect(errors).toEqual([]);
});

test('a planned pause ends by itself, and a return day must be after today', async ({ page }) => {
  await partA(page, day(4), new Date(2027, 9, 4));
  await btn(page, 'Settings').click();
  const back = page.getByLabel('Back on (optional)');
  await back.fill('2027-10-04');
  await btn(page, 'Pause from today').click();
  await expect(page.getByText('Choose a day after today, or leave the date empty.')).toBeVisible();
  await expect(back).toBeFocused();
  await expect(back).toHaveValue('2027-10-04');
  expect((await rows(page, 'settings')).find((r) => r.key === 'pauses')).toBeUndefined();

  await back.fill('2027-10-11');
  await btn(page, 'Pause from today').click();
  await expect(page.getByText('Back on Oct 11, 2027.')).toBeVisible();
  await expect(btn(page, 'Resume now')).toBeVisible();
  await page.goto(day(10));
  await expect(h2(page, 'Paused')).toBeVisible();
  await page.goto(day(11));
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(h2(page, 'Paused')).toHaveCount(0);
  await btn(page, 'Settings').click();
  await expect(btn(page, 'Pause from today')).toBeVisible();
});

test('a planned return shows on Home when the app stays open past midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 9, 4, 23, 58) });
  await partA(page, '/?content=none', new Date(2027, 9, 4));
  await btn(page, 'Settings').click();
  await page.getByLabel('Back on (optional)').fill('2027-10-05');
  await btn(page, 'Pause from today').click();
  await btn(page, 'Home').click();
  await expect(h2(page, 'Paused')).toBeVisible();
  await page.clock.fastForward('03:00');
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(h2(page, 'Paused')).toHaveCount(0);
});

test('a half-done lesson keeps its place and waiting answer through a pause', async ({ page }) => {
  await partA(page, day(4, 'fixture'), new Date(2027, 9, 4));
  await btn(page, "Start today's lesson").click();
  // Finish the quick check, then leave an answer waiting in Review.
  await skipCheck(page);
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  const held = await progress(page, 'u01-l1');
  expect(held.pending).toBeDefined();
  const reviews = await count(page, 'reviews');

  await page.reload();
  await btn(page, 'Settings').click();
  await btn(page, 'Pause from today').click();
  await btn(page, 'Home').click();
  await expect(btn(page, 'Continue lesson')).toHaveCount(0);
  await page.goto(day(18, 'fixture'));
  await btn(page, 'Resume').click();
  expect(await progress(page, 'u01-l1')).toEqual(held);
  await btn(page, 'Continue lesson').click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  await btn(page, 'Next').click();
  await expect.poll(() => count(page, 'reviews')).toBe(reviews + 1);
});

const lesson = (d: number) => ({ day: `2027-10-${String(d).padStart(2, '0')}`, kind: 'full', minutes: 1, uid: `l${d}` });
const WELCOME = 'Welcome back. Review can run up to 10 minutes while you catch up.';

test('after a two-week break, Review says so and stops at 10 minutes', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 9, 15, 12) });
  await partA(page, '/?content=none', new Date(2027, 9, 15));
  await expect(page.getByText(WELCOME)).toHaveCount(0); // no lessons yet, so no break
  await put(page, { lessons: [{ ...lesson(1), id: 1 }] });
  await page.reload();
  await expect(page.getByText(WELCOME)).toBeVisible();
  await screen(page);
  await shot(page, 'welcome');

  await btn(page, "Start today's review").click();
  await page.clock.fastForward('08:00'); // past the usual 7 minutes
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  await page.clock.fastForward('03:00');
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(h1(page, "Today's line")).toBeVisible();
});

test('catching up ends when the backlog is clear', async ({ page }) => {
  await partA(page, day(15), new Date(2027, 9, 15));
  await put(page, { lessons: [{ ...lesson(1), id: 1 }] });
  await page.reload();
  await expect(page.getByText(WELCOME)).toBeVisible();
  expect(await reviewAll(page)).toBe(2);
  await page.goto(day(15));
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(page.getByText(WELCOME)).toHaveCount(0);
});

test('a lesson review past 7 minutes while catching up adds nothing new, even with none left', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 9, 15, 12) });
  await partA(page, '/?content=fixture', new Date(2027, 9, 15));
  await put(page, { lessons: [{ ...lesson(1), id: 1 }], cards: ['p050', 'p051', 'p052'].map((id) => dueCard(id, 3)) });
  await page.reload();
  await btn(page, "Start today's lesson").click();
  await skipCheck(page);
  // A lesson review counts at most 90 seconds a card. Five cards make 7.5 minutes: under the first lesson's
  // 8 while catching up, so all five are asked, and past the 7 after which nothing new is added.
  for (let i = 0; i < 5; i++) {
    await expect(btn(page, "I don't know")).toBeVisible();
    await page.clock.fastForward('01:30');
    await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
  }
  await expect(h1(page, 'New')).toBeVisible();
  await expect.poll(async () => (await progress(page, 'u01-l1')).newIds).toEqual([]);
  expect((await progress(page, 'u01-l1')).reviewOver).toBe(true);
});
