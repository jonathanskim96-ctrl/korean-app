/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { UNITS } from '../src/content';
import { unitPhrases } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { createCard } from '../src/schedule';
import { btn, copy, count, finish, h1, h2, partA, progress, put, rows, screen, shots } from './lesson-helpers';

/** The end of a season at 360 px: catch-up week, free week, season check, and summary. All data is made up. */

const items = unitPhrases(UNITS);
const day = (d: string) => `/?today=2027-${d}`;
const NOW = new Date(2027, 2, 1, 9);
const row = (unit: number, lesson: number, more: object) => ({
  uid: `u${String(unit).padStart(2, '0')}-l${lesson}`, unit, lesson, startedDay: '2027-03-01', updatedAt: NOW,
  reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...more,
});
const done = (unit: number, lesson: number) => row(unit, lesson, { step: 'done', completedDay: '2027-02-01' });
/** Every lesson of the ten units but the very last, which is under way. */
const course = [
  ...Array.from({ length: 10 }, (_, u) => [1, 2, 3, 4, 5].map((l) => done(u + 1, l))).flat().slice(0, 49),
  row(10, 5, { step: 'review' }),
];
const known = (ids: string[]) => ids.map((id) => {
  const made = createCard(id, NOW, 'understand');
  return { ...made, introducedAt: NOW, fsrs: { ...made.fsrs, due: new Date(2028, 0, 1) } };
});

const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('forced')) errors.push(m.text()); });
  return errors;
};
/** Light and dark, both at phone size. */
async function both(page: Page, name: string): Promise<void> {
  await screen(page, `season-${name}`);
  if (!shots) return;
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: `${shots}/season-${name}-dark.png`, fullPage: true });
  await page.emulateMedia({ colorScheme: 'light' });
}
const home = async (page: Page, d: string) => {
  await page.goto(day(d));
  await expect(h1(page, 'Korean App')).toBeVisible();
};
const snapshot = (page: Page) => Promise.all(['reviews', 'cards', 'lessons', 'asks', 'items', 'progress', 'rewards']
  .map((store) => rows(page, store)));
const breakWrites = (page: Page, store: string | null) => page.evaluate((name) => {
  const w = window as unknown as { broken?: string | null; patched?: boolean };
  w.broken = name;
  if (w.patched) return;
  w.patched = true;
  for (const method of ['add', 'put'] as const) {
    const real = IDBObjectStore.prototype[method] as (...args: unknown[]) => IDBRequest<IDBValidKey>;
    IDBObjectStore.prototype[method] = function (this: IDBObjectStore, ...args: unknown[]) {
      if (w.broken === this.name) throw new DOMException('forced', 'QuotaExceededError');
      return real.apply(this, args);
    };
  }
}, store);

test('from Unit 10, Lesson 5 to the season summary', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page);
  await partA(page, day('03-01'), new Date(2027, 2, 1));
  const before = items.slice(0, 3).map((p) => p.id);
  await put(page, {
    cards: known(before), progress: course,
    settings: [{ key: 'firstUse', value: '2027-01-01' }],
    // By hand: one item typed correctly this season, and no line used yet.
    reviews: [{ uid: 'typed', phraseId: before[0], at: new Date(2027, 1, 1), correct: true, mode: 'keyboard', answer: '', context: 'review' }],
  });
  await page.reload();

  // The last lesson of Unit 10.
  await expect(page.getByText('Unit 10: Making plans · Lesson 5 of 5')).toBeVisible();
  await btn(page, 'Continue lesson').click();
  await expect(h1(page, 'Review')).toBeVisible();
  await finish(page);
  await expect(page.getByText('Unit 10 done. $3 added to your coffee fund.').first()).toBeVisible();
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  await expect(h2(page, 'Catch-up week')).toBeVisible();
  await expect(btn(page, 'Start catch-up lesson')).toHaveCount(0);
  await both(page, '01-unit-10-done');

  // The next day: a catch-up lesson teaches five things never introduced, and pays.
  await home(page, '03-02');
  await expect(h2(page, 'Catch-up week')).toBeVisible();
  await both(page, '02-catch-up');
  await btn(page, 'Start catch-up lesson').click();
  await expect(page.getByText(/^Catch-up · Lesson 1/)).toBeVisible();
  await both(page, '03-catch-up-lesson');
  const already = (await rows(page, 'cards')).filter((c) => c.introducedAt).map((c) => c.phraseId);
  await expect(h1(page, 'Review').or(h1(page, 'New'))).toBeVisible();
  await finish(page);
  await expect(page.getByText('Lesson done. $3 added to your coffee fund.').first()).toBeVisible();
  await expect(page.getByText(/Unit 101/)).toHaveCount(0);
  const taught: string[] = (await progress(page, 'u101-l1')).newIds;
  expect(taught).toHaveLength(5);
  expect(taught.filter((id) => already.includes(id))).toEqual([]);
  await btn(page, 'Coffee fund').click();
  await expect(page.getByText('Catch-up lesson 1')).toBeVisible();
  await both(page, '04-fund');

  // Everything not yet reached is hidden, so there is nothing to wait for.
  const reached = [...before, ...taught];
  await put(page, { items: items.filter((p) => !reached.includes(p.id)).map((p) => ({ id: p.id, hidden: true })) });
  await home(page, '03-09');
  await expect(h2(page, 'Free week')).toBeVisible();
  await expect(page.getByText('Do anything you like. Reviews are here if you want them.')).toBeVisible();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(page.getByRole('button', { name: /lesson/ })).toHaveCount(0);
  await both(page, '05-free-week');
  await btn(page, 'Coffee fund').click();
  await expect(page.getByText("This season's lessons are done, so nothing new is being added.")).toBeVisible();
  await expect(page.getByText(/Each finished lesson adds/)).toHaveCount(0);
  await both(page, '05b-fund-no-lessons');

  // The season check: a failed save changes nothing, and it can be left and resumed.
  await home(page, '03-16');
  await expect(h2(page, 'Season check')).toBeVisible();
  await both(page, '06-check-home');
  await btn(page, 'Start season check').click();
  await expect(h1(page, 'Season check')).toBeFocused();
  await expect(page.locator('.cue')).toBeVisible();
  await both(page, '07-check-question');
  const asked: string[] = (await progress(page, 'u201-l5')).quizIds;
  expect([...asked].sort()).toEqual([...before, ...taught].sort());
  const kept = await snapshot(page);
  await breakWrites(page, 'progress');
  await btn(page, "I don't know").click();
  await expect(page.locator('.not-saved')).toHaveText("That didn't save. Nothing was changed.");
  expect(await snapshot(page)).toEqual(kept);
  await breakWrites(page, null);
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  await breakWrites(page, 'reviews');
  await btn(page, 'Next').click();
  await expect(page.locator('.not-saved')).toBeVisible();
  expect(await count(page, 'reviews')).toBe(kept[0]!.length);
  await breakWrites(page, null);
  await btn(page, 'Next').click();
  await btn(page, 'Stop').click();
  await expect(page.getByText('Stopped. Your place is saved.').first()).toBeVisible();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await btn(page, 'Continue season check').click();

  // "Mine may be right" on a wrong answer leaves the card as it was.
  const cue = await page.locator('.cue').innerText();
  const phrase = items.find((p) => p.cue === cue && asked.includes(p.id))!;
  const cardBefore = (await rows(page, 'cards')).find((c) => c.phraseId === phrase.id);
  const typing = page.getByLabel('Type it in Korean');
  if (await typing.isVisible()) await typing.fill('가');
  else {
    // Every tile, the spare ones too, can't be the answer.
    const spare = page.getByRole('group', { name: /tiles$/ }).locator('button:not(:disabled)');
    while (await spare.count()) await spare.first().click();
  }
  await btn(page, 'Check').click();
  await btn(page, 'Mine may be right').click();
  await expect(h2(page, 'Not matched')).toHaveCount(0);
  expect((await rows(page, 'cards')).find((c) => c.phraseId === phrase.id)).toEqual(cardBefore);
  expect(await count(page, 'asks')).toBe(1);
  for (let i = 0; i < 20 && await btn(page, "I don't know").isVisible(); i++) {
    await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
    await page.waitForTimeout(100);
  }
  await expect(h2(page, 'Coming back for another go')).toBeVisible();
  await expect(page.getByText(/score|%|out of/i)).toHaveCount(0);
  await btn(page, 'Next').click();

  await expect(h1(page, 'Season 1 summary')).toBeFocused();
  await expect(page.getByText('Moved to Recall: 1 word or phrase', { exact: true })).toBeVisible();
  await expect(page.getByText('Moved to Used: 0 words and phrases', { exact: true })).toBeVisible();
  await expect(page.getByText("The next season isn't written yet. Reviews, today's line, and the Fix list keep working.")).toBeVisible();
  await both(page, '08-summary');
  expect((await progress(page, 'u201-l5')).step).toBe('take');
  expect((await progress(page, 'u201-l5')).completedDay).toBeUndefined();
  expect((await rows(page, 'rewards')).map((r) => r.uid).sort()).toEqual(['lesson:u10-l5', 'lesson:u101-l1']);

  // After the season, Home still works, and a clock set back changes nothing.
  for (const date of ['03-16', '03-03', '12-01']) {
    await home(page, date);
    await expect(h2(page, 'Season 1 is done'), date).toBeVisible();
    await expect(page.getByRole('button', { name: /lesson|season check/i })).toHaveCount(0);
  }
  await both(page, '09-home-after');
  await btn(page, 'Level map').click();
  await expect(h1(page, 'Level map')).toBeVisible();
  await both(page, '10-map');
  await btn(page, 'Home').click();
  await btn(page, 'Fix list').click();
  await expect(h1(page, 'Fix list')).toBeVisible();
  await btn(page, 'Home').click();
  await btn(page, 'Season summary').click();
  await expect(h1(page, 'Season 1 summary')).toBeVisible();
  await btn(page, 'Home').click();
  await btn(page, "Start today's review").click();
  await expect(h1(page, "Today's review")).toBeVisible();
  while (await h1(page, "Today's review").isVisible()) {
    const unknown = btn(page, "I don't know");
    await (await unknown.isVisible() ? unknown : btn(page, 'Next')).click();
    await page.waitForTimeout(80);
  }
  await expect(h1(page, "Today's line")).toBeVisible();
  expect(errors).toEqual([]);
});

test('a catch-up lesson with nothing left to teach goes straight on', async ({ page }) => {
  const errors = watch(page);
  await partA(page, day('03-02'), new Date(2027, 2, 2));
  await put(page, { cards: known(items.map((p) => p.id)), progress: [...course.slice(0, 49), row(10, 5, { step: 'done', completedDay: '2027-03-01' })] });
  await page.reload();
  await btn(page, 'Start catch-up lesson').click();
  await expect(h1(page, 'Review')).toBeVisible();
  while (await h1(page, 'Review').isVisible()) {
    const unknown = btn(page, "I don't know");
    await (await unknown.isVisible() ? unknown : btn(page, 'Next')).click();
    await page.waitForTimeout(80);
  }
  await expect(h1(page, 'Take it with you')).toBeVisible();
  await expect(page.getByText('Nothing new today.')).toHaveCount(0);
  expect((await progress(page, 'u101-l1')).newIds).toEqual([]);
  await btn(page, 'Skip today').click();
  await expect(page.getByText('Lesson done. $3 added to your coffee fund.').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('two tabs on the season check save one answer, and pay nothing', async ({ page, context }) => {
  const errors = watch(page);
  await partA(page, day('03-20'), new Date(2027, 2, 20));
  await put(page, {
    cards: known(items.map((p) => p.id)),
    progress: [...course.slice(0, 49), row(10, 5, { step: 'done', completedDay: '2027-03-01' })],
  });
  await page.reload();
  await btn(page, 'Start season check').click();
  await expect(h1(page, 'Season check')).toBeVisible();
  const other = await context.newPage();
  await other.goto(day('03-20'));
  await btn(other, 'Continue season check').click();
  await expect(btn(other, "I don't know")).toBeVisible(); // it has read the row before it changes
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect.poll(() => count(page, 'reviews')).toBe(1);
  await btn(other, "I don't know").click();
  await expect(other.getByText('This lesson changed somewhere else. Here is where it is now.').first()).toBeVisible();
  expect(await count(page, 'reviews')).toBe(1);
  expect(await rows(page, 'rewards')).toEqual([]);
  expect(errors).toEqual([]);
});

/** The course finished on March 1, with `left` items never introduced. */
async function afterCourse(page: Page, d: string, left: number, more: object[] = []): Promise<void> {
  await partA(page, day(d), new Date(2027, +d.slice(0, 2) - 1, +d.slice(3)));
  await put(page, {
    cards: known(items.slice(0, items.length - left).map((p) => p.id)),
    progress: [...course.slice(0, 49), row(10, 5, { step: 'done', completedDay: '2027-03-01' }), ...more],
  });
  await page.reload();
  await expect(h1(page, 'Korean App')).toBeVisible();
}
const caughtUp = (lesson: number, d: string) =>
  row(101, lesson, { step: 'done', completedDay: d, startedDay: d, updatedAt: new Date(`${d}T12:00:00`) });

test('after a long break, catch-up waits, teaches the rest, and then gives the free week', async ({ page }) => {
  const errors = watch(page);
  await afterCourse(page, '05-01', 3, [1, 2, 3, 4, 5].map((l) => caughtUp(l, `2027-03-0${l + 1}`)));
  await expect(h2(page, 'Catch-up')).toBeVisible();
  await expect(page.getByText('The free week comes after that.', { exact: false })).toBeVisible();
  await expect(page.getByText(/this week\./)).toHaveCount(0);
  await both(page, '11-still-catching-up');
  await btn(page, 'Start catch-up lesson').click();
  await expect(page.getByText(/^Catch-up · Lesson 6/)).toBeVisible();
  await expect(h1(page, 'Review').or(h1(page, 'New'))).toBeVisible();
  await finish(page);
  await expect(page.getByText('Lesson done. $3 added to your coffee fund.').first()).toBeVisible();
  expect((await progress(page, 'u1101-l1')).newIds).toHaveLength(3);
  await btn(page, 'Coffee fund').click();
  await expect(page.getByText('Catch-up lesson 6')).toBeVisible();
  await home(page, '05-02');
  await expect(h2(page, 'Free week')).toBeVisible();
  await home(page, '05-09');
  await expect(h2(page, 'Season check')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Home with the catch-up lessons done, and with one still open in the free week', async ({ page }) => {
  const errors = watch(page);
  await afterCourse(page, '03-07', 0, [1, 2, 3, 4, 5].map((l) => caughtUp(l, `2027-03-0${l + 1}`)));
  await expect(h2(page, 'Catch-up week')).toBeVisible();
  await expect(page.getByText('Your catch-up lessons are done.')).toBeVisible();
  await expect(page.getByRole('button', { name: /lesson/ })).toHaveCount(0);
  await expect(btn(page, "Start today's review")).toBeVisible();
  await both(page, '12-all-done');
  await btn(page, 'Coffee fund').click();
  await expect(page.getByText("This season's lessons are done, so nothing new is being added.")).toBeVisible();

  await put(page, { progress: [row(101, 5, { step: 'take', startedDay: '2027-03-07', updatedAt: new Date(2027, 2, 7, 12) })] });
  await home(page, '03-09');
  await expect(h2(page, 'Free week')).toBeVisible();
  await expect(btn(page, 'Continue lesson')).toBeVisible();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(page.locator('button.primary')).toHaveText(['Continue lesson']);
  await both(page, '13-free-continue');
  await btn(page, 'Coffee fund').click();
  await expect(page.getByText('Each finished lesson adds $3, up to $65 a month.')).toBeVisible();
  await btn(page, 'Home').click();
  await btn(page, 'Continue lesson').click();
  await expect(h1(page, 'Take it with you')).toBeVisible();
  await btn(page, 'Skip today').click();
  await expect(page.getByText('Lesson done. $3 added to your coffee fund.').first()).toBeVisible();
  expect(errors).toEqual([]);
});

/** A review that has used all its time, with cards still due. */
const ranOver = { step: 'review', reviewSecondsUsed: 600 };
const overdue = (ids: string[]) => ids.map((id) => {
  const made = createCard(id, new Date(2027, 1, 1), 'understand');
  return { ...made, introducedAt: new Date(2027, 1, 1) };
});

test('a catch-up lesson whose review ran long still teaches five, and a unit lesson none', async ({ page }) => {
  const errors = watch(page);
  await afterCourse(page, '03-02', 20, [row(101, 1, ranOver)]);
  await put(page, { cards: overdue(items.slice(0, 30).map((p) => p.id)) });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(h1(page, 'New')).toBeVisible();
  expect(await progress(page, 'u101-l1')).toMatchObject({ step: 'new', reviewOver: true });
  expect((await progress(page, 'u101-l1')).newIds).toHaveLength(5);

  // The same, part way through Unit 10.
  await put(page, {
    progress: [row(10, 4, { ...ranOver, completedDay: undefined }), row(10, 5, { step: 'review' })],
  });
  await home(page, '03-03');
  await btn(page, 'Continue lesson').click();
  await expect(page.getByText('Nothing new today.')).toBeVisible();
  expect(await progress(page, 'u10-l4')).toMatchObject({ step: 'new', reviewOver: true, newIds: [] });
  expect(errors).toEqual([]);
});

test('with 120 items waiting and a big backlog, every catch-up lesson teaches, and the free week comes', async ({ page }) => {
  test.setTimeout(590_000);
  const errors = watch(page);
  await page.clock.install({ time: new Date(2027, 2, 2, 9) });
  await afterCourse(page, '03-02', 120);
  await put(page, { cards: overdue([...PHRASES.map((p) => p.id), ...items.slice(0, items.length - 120).map((p) => p.id)]) });

  let lessons = 0;
  for (let d = 2; d <= 31; d++) {
    const date = `03-${String(d).padStart(2, '0')}`;
    await home(page, date);
    if (await h2(page, 'Free week').isVisible()) break;
    await btn(page, 'Start catch-up lesson').click();
    await expect(h1(page, 'Review')).toBeVisible();
    let reviewed = 0;
    for (let i = 0; i < 100 && !await h1(page, 'Korean App').isVisible(); i++) {
      const step = await page.locator('h1').innerText();
      const next = btn(page, 'Next');
      if (step === 'Review') {
        if (await next.isVisible()) await next.click();
        else {
          await page.clock.fastForward(90_000); // as long as one card can count for
          await btn(page, "I don't know").click();
          reviewed++;
          await expect(next).toBeVisible();
        }
      } else if (step === 'New') {
        if (await next.isVisible()) await next.click();
        else {
          await copy(page);
          await btn(page, 'Check').click();
          await expect(next).toBeVisible();
        }
      } else if (step === 'Take it with you') {
        const radio = page.getByRole('radio').first();
        if (await radio.isVisible()) await radio.check();
        await btn(page, 'Done').click();
      }
      await page.waitForTimeout(80);
    }
    await expect(h1(page, 'Korean App')).toBeVisible();
    lessons++;
    const done = (await rows(page, 'progress')).find((p) => p.completedDay === `2027-${date}`)!;
    expect(done.newIds.length, date).toBeGreaterThan(0);
    expect(done.newIds.length, date).toBeLessThanOrEqual(5);
    // The review still stops at its limit: ten minutes, plus at most the card on screen.
    expect(done.reviewOver, date).toBe(true);
    expect(done.reviewSecondsUsed, date).toBeLessThanOrEqual(690);
    expect(reviewed, date).toBeLessThanOrEqual(7);
  }
  await expect(h2(page, 'Free week')).toBeVisible();
  expect(lessons).toBeGreaterThanOrEqual(24);
  expect(lessons).toBeLessThanOrEqual(26); // 120 items, five at a time
  const taught = new Set((await rows(page, 'cards')).filter((c) => c.introducedAt).map((c) => c.phraseId));
  expect(items.filter((p) => !taught.has(p.id))).toEqual([]);
  expect(errors).toEqual([]);
});
