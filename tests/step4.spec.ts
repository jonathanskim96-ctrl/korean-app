/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { UNITS } from '../src/content';
import { createCard } from '../src/schedule';
import {
  all, btn, count, finish, h1, h2, partA, phraseOfCue, progress, put, rows, screen, spell,
} from './lesson-helpers';

/** The unit quiz, the coffee fund, and what Home says when there's no lesson. All data is made up. */

const day = (d: string, content = 'fixture') => `/?today=2027-01-${d}&content=${content}`;
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
const NOW = new Date(2027, 0, 4, 9);
const row = (unit: number, lesson: number, more: object) => ({
  uid: `u${String(unit).padStart(2, '0')}-l${lesson}`, unit, lesson, startedDay: '2027-01-04', updatedAt: NOW,
  reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...more,
});
const done = (unit: number, lesson: number) => row(unit, lesson, { step: 'done', completedDay: '2027-01-04' });
const units = (n: number) => Array.from({ length: n }, (_, u) => [1, 2, 3, 4, 5].map((l) => done(u + 1, l))).flat();
const cardOf = async (page: Page, id: string) => (await rows(page, 'cards')).find((c) => c.phraseId === id)!;
const localDay = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

test('a whole unit, lesson 1 to 5 across days, with an ungraded quiz', async ({ page, context }) => {
  test.setTimeout(180_000);
  const errors = watch(page);
  await partA(page, day('04'), new Date(2027, 0, 4));
  for (const [i, date] of ['04', '05', '07', '08'].entries()) {
    await page.goto(day(date));
    await expect(page.getByText(`Unit 1: Introductions · Lesson ${i + 1} of 5`)).toBeVisible();
    await btn(page, "Start today's lesson").click();
    await expect(h1(page, i === 0 ? 'Quick check' : 'Review').or(h1(page, 'New'))).toBeVisible();
    await finish(page);
    expect((await progress(page, `u01-l${i + 1}`)).newIds.length).toBeLessThanOrEqual(5);
  }

  await page.goto(day('11'));
  await expect(page.getByText('Unit 1: Introductions · Lesson 5 of 5')).toBeVisible();
  await btn(page, "Start today's lesson").click();
  await expect(h1(page, 'Review')).toBeVisible();
  while (await h1(page, 'Review').isVisible()) {
    const unknown = btn(page, "I don't know");
    await (await unknown.isVisible() ? unknown : btn(page, 'Next')).click();
    await page.waitForTimeout(80);
  }

  // A correct answer, resumed before and after answering, leaves the card as it was.
  await expect(h1(page, 'Unit quiz')).toBeVisible();
  const quizIds: string[] = (await progress(page, 'u01-l5')).quizIds;
  expect(quizIds.length).toBe(17);
  const first = await phraseOfCue(page);
  await screen(page, '20-quiz');
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(page.locator('.cue')).toHaveText(first.cue);
  const unchanged = await cardOf(page, first.id);
  const reviewsBefore = await count(page, 'reviews');
  await spell(page, first.korean);
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await expect(page.getByText(/comes back/)).toBeHidden();
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await btn(page, 'Next').click();
  await expect(page.locator('.cue')).not.toHaveText(first.cue);
  expect(await cardOf(page, first.id)).toEqual(unchanged);
  expect((await rows(page, 'reviews')).at(-1)).toMatchObject({ phraseId: first.id, correct: true, context: 'quiz' });

  // A miss comes back the next day. A second tab on the same answer adds nothing.
  const missed = await phraseOfCue(page);
  await btn(page, "I don't know").click();
  await expect(page.getByText('This one comes back for another go.')).toBeVisible();
  await screen(page, '21-quiz-miss');
  const other = await context.newPage();
  const otherErrors = watch(other);
  await other.goto(day('11'));
  await btn(other, 'Continue lesson').click();
  await expect(h2(other, "Here's the answer")).toBeVisible();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  await btn(other, 'Next').click();
  await expect(other.getByText('This lesson changed somewhere else. Here is where it is now.').first()).toBeVisible();
  await other.close();
  expect(await count(page, 'reviews')).toBe(reviewsBefore + 2);
  expect(localDay((await cardOf(page, missed.id)).fsrs.due)).toBe('2027-01-12');

  // The rest correctly. No score, count, or grade anywhere.
  for (let i = 0; i < 20 && await btn(page, "I don't know").isVisible(); i++) {
    await expect(page.getByText(/score|correct answers|\d+ of 17|%/i)).toHaveCount(0);
    const phrase = await phraseOfCue(page);
    const input = page.getByLabel('Type it in Korean');
    if (await input.isVisible()) { await input.fill(phrase.korean); await input.press('Enter'); } else {
      await spell(page, phrase.korean);
      await btn(page, 'Check').click();
    }
    await btn(page, 'Next').click();
    await page.waitForTimeout(80);
  }
  await expect(h2(page, 'Coming back for another go')).toBeVisible();
  await expect(page.locator('.card p.ko')).toHaveText([missed.korean]);
  await screen(page, '22-quiz-end');
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(h2(page, 'Coming back for another go')).toBeVisible();
  await btn(page, 'Next').click();
  await expect(h1(page, 'Read')).toBeVisible();
  await finish(page);
  await expect(page.getByText('Unit 1 done. $3 added to your coffee fund.').first()).toBeVisible();
  await screen(page, '23-home-unit-done');

  await btn(page, 'Coffee fund').click();
  await expect(page.locator('.big')).toHaveText('$15');
  await expect(page.getByText('Earned this month: $15 of $65')).toBeVisible();
  await expect(page.locator('.entry > div > div:first-child'))
    .toHaveText([5, 4, 3, 2, 1].map((l) => `Unit 1, Lesson ${l}`));
  await screen(page, '24-fund');

  await page.goto(day('12'));
  await expect(page.getByText('Unit 2: Food · Lesson 1 of 5')).toBeVisible();
  await btn(page, 'Short review (5 min)').click();
  await expect(page.getByText(missed.cue)
    .or(btn(page, "I don't know"))).not.toHaveCount(0);
  expect(errors.concat(otherErrors)).toEqual([]);
});

test('the coffee fund: spending, history, the cap, and a balance below zero, all offline', async ({ page, context }) => {
  const errors = watch(page);
  await partA(page, day('20', 'fixture'), new Date(2027, 0, 20));
  const earned = (i: number) => ({
    uid: `lesson:u${String(Math.floor(i / 5) + 1).padStart(2, '0')}-l${(i % 5) + 1}`, at: new Date(2027, 0, 4 + i, 9),
    day: localDay(new Date(2027, 0, 4 + i)), kind: 'earned', cents: 300,
  });
  await put(page, { rewards: [0, 1, 2].map(earned) });
  await page.reload();
  await expect(btn(page, 'Coffee fund')).toBeVisible();
  await context.setOffline(true);
  await btn(page, 'Coffee fund').click();
  await expect(h1(page, 'Coffee fund')).toBeFocused();
  await expect(page.locator('.big')).toHaveText('$9');
  await expect(page.getByText('Each finished lesson adds $3, up to $65 a month.')).toBeVisible();
  const amount = page.getByLabel('Amount in dollars');
  for (const [typed, problem] of [
    ['', 'Enter an amount, like 4 or 4.50.'], ['0', 'Enter an amount above zero.'], ['-4', 'Enter an amount above zero.'],
    ['9.01', 'That is more than the balance.'],
  ]) {
    await amount.fill(typed!);
    await btn(page, 'Add').click();
    await expect(page.getByText(problem!)).toBeVisible();
  }
  await amount.fill('4.50');
  const note = page.getByLabel('Note (optional)');
  await note.fill('커피');
  await note.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(page.getByRole('heading', { name: /^Record/ })).toBeHidden();
  await note.press('Enter');
  await expect(h2(page, 'Record $4.50 spent?')).toBeFocused();
  await screen(page, '25-fund-confirm');
  await btn(page, 'Cancel').click();
  await expect(amount).toHaveValue('4.50');
  expect(await count(page, 'rewards')).toBe(3);
  await btn(page, 'Add').click();
  await btn(page, 'Yes, record it').dblclick();
  await expect(page.getByText('Recorded $4.50 spent.').first()).toBeVisible();
  await expect(page.locator('.big')).toHaveText('$4.50');
  await expect(page.locator('.entry strong')).toHaveText(['-$4.50', '+$3', '+$3', '+$3']);
  await expect(page.locator('.entry').first()).toContainText('커피');
  await expect(page.getByRole('button', { name: /delete|remove|edit/i })).toHaveCount(0);
  await screen(page, '26-fund-history');
  expect(await count(page, 'rewards')).toBe(4);

  // Two devices each spent the same money.
  await put(page, { rewards: [{ uid: 'spent:other', at: new Date(2027, 0, 19), day: '2027-01-19', kind: 'spent', cents: 700 }] });
  await btn(page, 'Home').click();
  await btn(page, 'Coffee fund').click();
  await expect(page.locator('.big')).toHaveText('-$2.50');
  await expect(page.getByText(/The balance is below zero/)).toBeVisible();
  await expect(amount).toBeHidden();
  await screen(page, '27-fund-below-zero');

  await put(page, { rewards: Array.from({ length: 22 }, (_, i) => ({ ...earned(i), cents: i === 21 ? 200 : 300 })) });
  await btn(page, 'Home').click();
  await btn(page, 'Coffee fund').click();
  await expect(page.getByText('Earned this month: $65 of $65')).toBeVisible();
  await expect(page.getByText(/is all earned. Lessons still count/)).toBeVisible();
  await screen(page, '28-fund-cap');
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('Home with no course, a unit not written yet, and a finished season', async ({ page }) => {
  const errors = watch(page);
  await partA(page, day('05', 'none'), new Date(2027, 0, 5));
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(btn(page, 'Coffee fund')).toBeHidden();
  await expect(page.getByText(/Unit \d/)).toHaveCount(0);

  await put(page, { progress: units(2) });
  await page.goto(day('05'));
  await expect(page.getByText("Unit 3 isn't written yet.")).toBeVisible();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(btn(page, "Start today's lesson")).toBeHidden();
  await expect(btn(page, 'Coffee fund')).toBeVisible();
  await screen(page, '29-home-unwritten');

  // Weeks after the last unit, with the season check done.
  await put(page, { progress: [...units(10), row(201, 5, { step: 'take' })] });
  await page.reload();
  await expect(h2(page, 'Season 1 is done')).toBeVisible();
  await expect(btn(page, 'Season summary')).toBeVisible();
  await expect(btn(page, "Start today's lesson")).toBeHidden();
  await screen(page, '30-home-season-finished');
  // Reviews keep going, and still end on a line to say.
  await btn(page, "Start today's review").click();
  await expect(h1(page, "Today's review")).toBeVisible();
  while (await h1(page, "Today's review").isVisible()) {
    const unknown = btn(page, "I don't know");
    await (await unknown.isVisible() ? unknown : btn(page, 'Next')).click();
    await page.waitForTimeout(80);
  }
  await expect(h1(page, "Today's line")).toBeVisible();
  expect(await count(page, 'rewards')).toBe(0);
  expect(errors).toEqual([]);
});

test('nothing left to teach, and nothing to quiz', async ({ page }) => {
  const errors = watch(page);
  await partA(page, day('05'), new Date(2027, 0, 5));
  await put(page, { progress: [done(1, 1), row(1, 2, { step: 'new' })] });
  const later = new Date(2028, 0, 1);
  const known = all.filter((p) => p.id.startsWith('u01-')).map((p) => {
    const made = createCard(p.id, NOW, 'understand');
    return { ...made, introducedAt: NOW, fsrs: { ...made.fsrs, due: later } };
  });
  await put(page, { cards: known });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(page.getByText('Nothing new today.')).toBeVisible();
  await screen(page, '31-nothing-new');
  await btn(page, 'Next').click();
  await expect(h1(page, 'Read')).toBeVisible();

  await put(page, { progress: [done(1, 2), done(1, 3), done(1, 4), row(1, 5, { step: 'quiz' })] });
  await put(page, { items: known.map((c) => ({ id: c.phraseId, hidden: true })) });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(page.getByText('Nothing to quiz this time.')).toBeVisible();
  await btn(page, 'Next').click();
  await expect(h1(page, 'Read')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const unit of UNITS) test(`${unit.id}: the quiz fits the phone`, async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page);
  await partA(page, '/?today=2027-06-01', new Date(2027, 5, 1));
  const later = new Date(2028, 0, 1);
  const cards = unit.items.map((item, i) => {
    const made = createCard(item.id, NOW, 'understand', i % 4 === 0 ? 'keyboard' : 'tiles');
    return { ...made, introducedAt: NOW, fsrs: { ...made.fsrs, due: later } };
  });
  // The units before this one are finished, and so are this one's first four lessons.
  await put(page, { cards, progress: [...units(unit.number - 1), ...[1, 2, 3, 4].map((l) => done(unit.number, l))] });
  await put(page, { progress: [row(unit.number, 5, { step: 'quiz', quizIds: unit.items.map((i) => i.id) })] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  for (const [i, item] of unit.items.entries()) {
    await expect(page.locator('.cue'), item.id).toHaveText(item.cue);
    await screen(page);
    await btn(page, "I don't know").click();
    await expect(h2(page, "Here's the answer")).toBeVisible();
    await screen(page, i === 0 ? `quiz-${unit.id}` : undefined);
    await btn(page, 'Next').click();
  }
  await expect(h2(page, 'Coming back for another go'), unit.id).toBeVisible();
  await screen(page, `quiz-end-${unit.id}`);
  await put(page, { progress: [done(unit.number, 5)] });
  expect(errors).toEqual([]);
});
