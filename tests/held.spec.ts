/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { btn, h1, h2, partA, put, rows, spell, copy, count, progress } from './lesson-helpers';

/** An answer held on screen, a second tab, and imported data. All data is made up. */

const day = (d: number) => `/?today=2027-01-0${d}&content=fixture`;

const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

const NOW = new Date(2027, 0, 4, 9);
const lessonRow = (more: object) => ({
  uid: 'u01-l1', unit: 1, lesson: 1, startedDay: '2027-01-04', updatedAt: NOW, reviewSecondsUsed: 0, reviewOver: false,
  newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...more,
});
const card = async (page: Page, id: string) => (await rows(page, 'cards')).find((c) => c.phraseId === id)!;

/** To the first New item, past the explanation pages. */
async function toNew(page: Page): Promise<void> {
  await put(page, { progress: [lessonRow({ step: 'new', introPages: 2 })] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(page.getByText(/Item 1 of/)).toBeVisible();
}

async function toReviewAnswer(page: Page): Promise<void> {
  await put(page, { progress: [lessonRow({ step: 'review' })] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
}

test('a held answer does not overwrite a newer one', async ({ page }) => {
  await partA(page, day(4), new Date(2027, 0, 4));
  await toReviewAnswer(page);
  await page.reload();
  await btn(page, 'Short review (5 min)').click();
  await spell(page, '나는 커피가 좋아.');
  await btn(page, 'Check').click();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  await btn(page, 'Stop').click();
  const newer = await card(page, 'p001');
  await btn(page, 'Continue lesson').click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  expect(await card(page, 'p001')).toEqual(newer);
  expect((await rows(page, 'reviews')).map((r) => [r.phraseId, r.correct])).toEqual([['p001', true], ['p001', false]]);
});

test('a second tab does not overwrite newer state, and says what happened', async ({ page, context }) => {
  const errors = watch(page);
  await partA(page, day(4), new Date(2027, 0, 4));
  await btn(page, "Start today's lesson").click();
  await expect(h1(page, 'Quick check')).toBeVisible();
  const other = await context.newPage();
  const otherErrors = watch(other);
  await other.goto(day(4));
  await btn(other, 'Continue lesson').click();
  await expect(h1(other, 'Quick check')).toBeVisible();

  await toNew(page);
  await copy(page);
  await btn(page, 'Check').click();
  await btn(page, 'Next').click();
  await expect(page.getByText(/Now in a phrase/)).toBeVisible();
  const before = JSON.stringify([await rows(page, 'progress'), await rows(page, 'cards')]);

  await btn(other, 'I can say it').click();
  await expect(other.getByText('This lesson changed somewhere else. Here is where it is now.').first()).toBeVisible();
  await expect(other.getByText(/Now in a phrase/)).toBeVisible();
  expect(JSON.stringify([await rows(page, 'progress'), await rows(page, 'cards')])).toBe(before);
  // The redrawn screen works.
  await copy(other);
  await btn(other, 'Check').click();
  await expect(h2(other, 'Matched')).toBeVisible();
  expect([...errors, ...otherErrors]).toEqual([]);
});

test('two tabs never add the same answer twice, or finish a lesson from old state', async ({ page, context }) => {
  const errors = watch(page);
  await partA(page, day(4), new Date(2027, 0, 4));
  await toNew(page);
  await copy(page);
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  const other = await context.newPage();
  const otherErrors = watch(other);
  await other.goto(day(4));
  await btn(other, 'Continue lesson').click();
  await expect(h2(other, 'Matched')).toBeVisible();
  await btn(page, 'Next').click();
  await expect(page.getByText(/Now in a phrase/)).toBeVisible();
  await btn(other, 'Next').click();
  await expect(other.getByText(/Now in a phrase/)).toBeVisible();
  expect(await count(page, 'reviews')).toBe(1);

  // One tab finishes. The other, still on the last step, can't finish it again.
  await put(page, { progress: [lessonRow({ step: 'take' })] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await other.reload();
  await btn(other, 'Continue lesson').click();
  await expect(h1(other, 'Take it with you')).toBeVisible();
  await btn(page, 'Skip today').click();
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  await btn(other, 'Skip today').click();
  await expect(other.getByText("Today's lesson is done.")).toBeVisible();
  expect(await count(page, 'rewards')).toBe(1);
  expect([...errors, ...otherErrors]).toEqual([]);
});

test('an answer already recorded elsewhere is not added again', async ({ page }) => {
  await partA(page, day(4), new Date(2027, 0, 4));
  await toReviewAnswer(page);
  const held = (await progress(page, 'u01-l1')).pending;
  // As an import from another device would leave it: the answer is recorded, and still held here.
  await put(page, { reviews: [{ uid: held.uid, phraseId: held.id, at: NOW, correct: false, mode: 'tiles', answer: '' }] });
  const before = await card(page, held.id);
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  expect(await count(page, 'reviews')).toBe(1);
  expect(await card(page, held.id)).toEqual(before);
});

for (const action of ['Next', 'Stop']) {
  test(`${action} on an answer from an earlier day does not count today`, async ({ page }) => {
    await partA(page, day(4), new Date(2027, 0, 4));
    await toReviewAnswer(page);
    await page.goto(day(7));
    await btn(page, 'Continue lesson').click();
    await btn(page, action).click();
    await expect(action === 'Stop' ? h1(page, 'Korean App') : btn(page, "I don't know")).toBeVisible();
    expect((await rows(page, 'lessons')).map((l) => l.day)).toEqual(['2027-01-04']);
    expect((await rows(page, 'reviews')).map((r) => new Date(r.at).getDate())).toEqual([4]);
  });
}

test('focus stays put after "Show it again", and the pattern opens one explanation at a time', async ({ page }) => {
  await partA(page, day(4), new Date(2027, 0, 4));
  await toNew(page);
  await page.locator('.tiles:not(.built) button').first().press('Enter');
  await btn(page, 'Show it again').press('Enter');
  await expect(page.locator('.intro p.ko')).toBeFocused();

  await btn(page, 'Show the pattern').click();
  await expect(h2(page, 'Topic and subject')).toBeVisible();
  await expect(h2(page, 'Word order')).toBeHidden();
  await btn(page, 'Next explanation').click();
  await expect(h2(page, 'Word order')).toBeVisible();
  await expect(h2(page, 'Topic and subject')).toBeHidden();
  await btn(page, 'Hide the pattern').click();
  await expect(h2(page, 'Word order')).toBeHidden();
});

test('the lesson screen copes with imported ids this version does not have', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?today=2027-01-04&content=fixture');
  await btn(page, 'Skip').click();
  const at = NOW.toISOString();
  const unknown = {
    phraseId: 'u09-i01', stage: 'understand', mode: 'tiles', tileStreak: 0, confirmed: false, introducedAt: at,
    fsrs: { due: at, stability: 1, difficulty: 1, scheduled_days: 1, reps: 1, lapses: 0, state: 2, last_review: at },
  };
  const file = (step: string, more: object) => ({
    schemaVersion: 2,
    stores: {
      cards: [unknown], items: [{ id: 'u09-i02', hidden: true }],
      talks: [{ uid: 't', day: '2027-01-03', phraseId: 'u09-i01', used: null }],
      progress: [{ ...lessonRow({ step, updatedAt: '2028-01-01T00:00:00.000Z', ...more }), version: `v-${step}` }],
      checkState: [{ id: 'check', seed: 1, order: [], ratings: {}, spot: null, spotResults: {}, finished: true }],
    },
  });
  const held = { uid: 'h', id: 'u09-i01', answer: '가', mode: 'tiles', at: NOW.getTime(), confirm: false, introduced: true };
  const steps: [string, object, string][] = [
    ['check', { check: { answers: { 'u09-i01': true }, secondsUsed: 1 } }, 'Quick check'],
    ['review', { pending: held, disputed: ['u09-i01'] }, 'New'],
    ['new', { newIds: ['u09-i01', 'u09-i02'], introPages: 2, pending: { ...held, introduced: false }, exampleFor: 'u09-i01' },
      'Read'],
    ['read', { picks: { 7: 9 } }, 'Read'],
    ['take', {}, 'Take it with you'],
  ];
  for (const [step, more, shown] of steps) {
    // Each file is further along than the last, so it replaces the saved lesson.
    await btn(page, 'Settings').click();
    await page.locator('input[type=file]').setInputFiles(
      { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file(step, more))) });
    await btn(page, 'Add to this app').click();
    await expect(page.getByText('Imported. Nothing was removed.').first()).toBeVisible();
    await btn(page, 'Home').click();
    await btn(page, 'Continue lesson').click();
    await expect(h1(page, shown), step).toBeVisible();
    if (step === 'review') await expect(page.getByText('Page 1 of 2').or(page.getByText(/Item 1 of/))).toBeVisible();
    await btn(page, 'Stop').click();
  }
  expect(errors).toEqual([]);
});

test('two very fast picks on the reading questions are both saved', async ({ page }) => {
  const errors = watch(page);
  await partA(page, day(4), new Date(2027, 0, 4));
  await put(page, { progress: [lessonRow({ step: 'read', ruleSeen: true })] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await expect(h1(page, 'Read')).toBeVisible();
  // Both in the same moment, before the first save can finish.
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.card')].filter((c) => c.querySelector(':scope > button'));
    for (const c of cards) c.querySelector<HTMLButtonElement>(':scope > button')!.click();
  });
  await expect.poll(async () => Object.keys((await progress(page, 'u01-l1')).picks)).toEqual(['0', '1']);
  await expect(page.getByText(/changed somewhere else/)).toHaveCount(0);
  await expect(h1(page, 'Read')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the quiz does not list a held miss that a newer answer overrode', async ({ page }) => {
  const errors = watch(page);
  await partA(page, day(4), new Date(2027, 0, 4));
  const earlier = [1, 2, 3, 4].map((l) => lessonRow({ uid: `u01-l${l}`, lesson: l, step: 'done', completedDay: '2027-01-03' }));
  await put(page, { progress: [...earlier, lessonRow({ uid: 'u01-l5', lesson: 5, step: 'quiz', quizIds: ['p001'] })] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  // The card is answered again elsewhere while the miss waits.
  const before = await card(page, 'p001');
  const newer = { ...before, fsrs: { ...before.fsrs, last_review: new Date(2027, 0, 5) } };
  await put(page, { cards: [newer] });
  await btn(page, 'Next').click();
  await expect(page.getByText('Nothing to bring back this time.')).toBeVisible();
  await expect(h2(page, 'Coming back for another go')).toHaveCount(0);
  expect((await card(page, 'p001')).fsrs).toEqual(newer.fsrs);
  expect((await rows(page, 'reviews')).map((r) => [r.phraseId, r.correct])).toEqual([['p001', false]]);
  expect(errors).toEqual([]);
});
