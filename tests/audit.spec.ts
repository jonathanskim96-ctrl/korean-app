import { expect, test, type Locator, type Page } from '@playwright/test';
import { UNITS } from '../src/content';
import { PHRASES } from '../src/data/phrases';
import { btn, copy, count, h1, h2, partA, put, rows, screen, spell, voice } from './lesson-helpers';

/** The small fixes from the audit. Made-up data only. */

const p001 = PHRASES.find((p) => p.id === 'p001')!;
const HIDDEN = 'Hidden. You can show it again in Settings.';
const ASKED = 'Added to the Fix list to ask her.';
const day4 = new Date(2027, 0, 4);
const URL = '/?today=2027-01-04&content=fixture';
/** With no course, Home offers the full review. */
const PLAIN = '/?today=2027-01-04&content=none';
const said = (page: Page) => page.locator('section p.notice.said');

const row = (lesson: number, fields: object) => ({
  uid: `u01-l${lesson}`, unit: 1, lesson, startedDay: '2027-01-04', updatedAt: new Date(2027, 0, 4, 12),
  reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...fields,
});
async function openAt(page: Page, lesson: number, fields: object): Promise<void> {
  await put(page, {
    progress: [
      ...Array.from({ length: lesson - 1 }, (_, i) => row(i + 1, { step: 'done', completedDay: `2026-12-${20 + i}` })),
      row(lesson, fields),
    ],
  });
  await page.reload();
  await btn(page, 'Continue lesson').click();
}

/** The two due cards are typed, so any answer can be given. */
async function typedCards(page: Page, url = URL): Promise<void> {
  await partA(page, url, day4);
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => {
      const tx = open.result.transaction('cards', 'readwrite');
      for (const id of ['p001', 'p002']) {
        const get = tx.objectStore('cards').get(id);
        get.onsuccess = () => { tx.objectStore('cards').put({ ...get.result, mode: 'keyboard' }); };
      }
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }));
  await page.reload();
}

const input = (page: Page) => page.getByLabel('Type it in Korean');
const answer = async (page: Page, text: string) => {
  await input(page).fill(text);
  await btn(page, 'Check').click();
};

/** How many lines the text of an element takes. */
const lines = (at: Locator) => at.evaluate((node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
});
const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test('"This sounds off" fits on one line at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await partA(page, URL, day4);
  await put(page, { talks: [{ day: '2027-01-03', phraseId: 'p001', used: null }] });
  await page.reload();
  const fits = async (where: string) => {
    const off = btn(page, 'This sounds off').first();
    await expect(off, where).toBeVisible();
    expect(await lines(off), where).toBe(1);
    expect(await width(page), where).toBeLessThanOrEqual(320);
    await expect(btn(page, 'Sounds off'), where).toHaveCount(0);
  };
  await fits('home');
  await btn(page, 'Short review (5 min)').click();
  await btn(page, "I don't know").click();
  await fits('answer');
  await openAt(page, 1, { step: 'take' });
  await expect(h1(page, 'Take it with you')).toBeVisible();
  await fits('line choices');
  await openAt(page, 1, { step: 'read', ruleSeen: true });
  await expect(h1(page, 'Read')).toBeVisible();
  await fits('reading');
});

test('the Fix list shows what you answered beside the listed answer', async ({ page }) => {
  await partA(page, URL, day4);
  await put(page, { asks: [{ uid: 'a', at: new Date(2027, 0, 3), phraseId: 'p001', answer: '물 주세요', status: 'open' }] });
  await page.reload();
  await btn(page, 'Fix list').click();
  const card = page.locator('.card', { has: btn(page, 'She says OK') });
  await expect(card.locator(':scope > p')).toHaveText(
    [`Casual · ${p001.cue}`, 'You answered:', '물 주세요', 'Answer:', p001.korean]);
  await expect(card.locator(':scope > p.soft')).toHaveCount(3);
  await screen(page);
});

test('day names stay whole with large text', async ({ page }) => {
  await partA(page, URL, day4);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const days = page.locator('.week li > span:first-child');
  await expect(days).toHaveCount(7);
  for (const name of await days.all()) expect(await lines(name), await name.innerText()).toBe(1);
  expect(await width(page)).toBeLessThanOrEqual(360);
});

test('Korean inside an explanation and an announcement is marked, at the same size', async ({ page }) => {
  await partA(page, '/?today=2027-01-04', day4);
  await openAt(page, 1, { step: 'new', newIds: [] });
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  const size = (at: Locator) => at.evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e.parentElement!).fontSize]);
  const run = page.locator('section .card > p [lang="ko"]').first();
  await expect(run).toHaveText(/^\p{Script=Hangul}+$/u);
  await expect(run).not.toHaveClass(/ko/);
  const [own, around] = await size(run);
  expect(own).toBe(around);

  await btn(page, 'Stop').click();
  await btn(page, "Fix list").click();
  await btn(page, 'Home').click();
  await page.goto(PLAIN);
  await btn(page, "Start today's review").click();
  await btn(page, "I don't know").click();
  const live = page.locator('[aria-live]');
  await expect(live).toContainText(p001.korean);
  const spoken = live.locator('span[lang="ko"]');
  await expect(spoken.first()).toHaveText('나는');
  await expect(spoken.first()).not.toHaveClass(/ko/);
  const [a, b] = await size(spoken.first());
  expect(a).toBe(b);
});

test('what was just done in review shows on the next question, until it is answered', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await typedCards(page, PLAIN);
  await btn(page, "Start today's review").click();
  await answer(page, '물 주세요');
  await btn(page, 'Mine may be right').click();
  await expect(input(page)).toBeVisible();
  await expect(said(page)).toHaveText(ASKED);
  await expect(page.locator('section h1 + p.said')).toBeVisible();
  await expect(page.locator('[aria-live]')).toHaveText(ASKED);
  await expect(btn(page, 'Check')).toBeInViewport({ ratio: 1 });
  await screen(page, 'audit-said-review');
  await answer(page, '물');
  await expect(h2(page, 'Not matched')).toBeVisible();
  await expect(said(page)).toHaveCount(0);
  await btn(page, 'Next').click();
  await expect(input(page)).toBeVisible(); // the disputed one again
  await expect(said(page)).toHaveCount(0);
});

test('at the end of a review it is said once, before "Review done."', async ({ page }) => {
  await partA(page, PLAIN, day4);
  await btn(page, "Start today's review").click();
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await btn(page, "I don't know").click();
  // This answer's announcement, not the one before, has been made before listening starts.
  const listed = (await page.locator('section .card p.ko').first().textContent())!;
  await expect(page.locator('[aria-live]')).toContainText(listed);
  await page.evaluate(() => {
    const heard = ((window as unknown as { heard: string[] }).heard = [] as string[]);
    const live = document.querySelector('[aria-live]')!;
    new MutationObserver(() => { if (live.textContent) heard.push(live.textContent); })
      .observe(live, { childList: true, subtree: true, characterData: true });
  });
  await btn(page, 'This sounds off').click();
  await expect(h1(page, "Today's line")).toBeVisible();
  await expect(page.locator('section > p.notice').first()).toHaveText(`${HIDDEN} Review done.`);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual([`${HIDDEN} Review done.`]);
});

test('it shows on the next new item and quiz question too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await partA(page, URL, day4);
  await openAt(page, 1, { step: 'new', newIds: ['u01-i04', 'u01-i05'], introPages: 2 });
  await spell(page, '저는 회사원이에요.', true);
  await btn(page, 'Check').click();
  await btn(page, 'Mine may be right').click();
  await expect(page.getByText('Item 2 of 2')).toBeVisible();
  await expect(said(page)).toHaveText(ASKED);
  await expect(btn(page, 'Check')).toBeInViewport({ ratio: 1 });
  await screen(page, 'audit-said-new');
  await spell(page, '만나서 정말 반가워.');
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await expect(said(page)).toHaveCount(0);

  await openAt(page, 5, { step: 'quiz', quizIds: ['p001', 'p002'] });
  await btn(page, "I don't know").click();
  await btn(page, 'This sounds off').click();
  await expect(said(page)).toHaveText(HIDDEN);
  await expect(btn(page, 'Check')).toBeInViewport({ ratio: 1 });
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  await expect(said(page)).toHaveCount(0);
});

test('it shows above the line choices, until a line is chosen', async ({ page }) => {
  await partA(page, URL, day4);
  await openAt(page, 1, { step: 'take' });
  await expect(page.getByRole('radio')).toHaveCount(3);
  await btn(page, 'This sounds off').first().click();
  await expect(said(page)).toHaveText(HIDDEN);
  await expect(page.locator('section p.said + fieldset')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await btn(page, 'This sounds off').first().click();
  await expect(page.getByRole('radio')).toHaveCount(1);
  await expect(said(page)).toHaveCount(1);
  await page.getByRole('radio').check();
  await expect(said(page)).toHaveCount(0);
});

test('after hiding a line on a short screen, the confirmation is in view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await partA(page, URL, day4);
  await openAt(page, 1, { step: 'take' });
  await expect(page.getByRole('radio')).toHaveCount(3);
  await btn(page, 'This sounds off').last().click();
  await expect(page.getByRole('radio')).toHaveCount(2);
  const first = page.getByRole('radio').first();
  await expect(first).toBeFocused();
  await expect(said(page)).toBeInViewport({ ratio: 1 });
  await expect(first).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Space');
  await expect(first).toBeChecked();
});

/** The confirmations on the page, wherever they came from. */
const confirmations = (page: Page) => page.locator('section > p.notice', { hasText: HIDDEN });

test('hiding a line after hiding the last answer of a review shows one confirmation', async ({ page }) => {
  await partA(page, PLAIN, day4);
  await btn(page, "Start today's review").click();
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await btn(page, "I don't know").click();
  await btn(page, 'This sounds off').click();
  await expect(h1(page, "Today's line")).toBeVisible();
  await expect(confirmations(page)).toHaveText(`${HIDDEN} Review done.`);
  const lines = await page.getByRole('radio').count();
  await btn(page, 'This sounds off').first().click();
  await expect(page.getByRole('radio')).toHaveCount(lines - 1);
  await expect(confirmations(page)).toHaveText(HIDDEN);
  await page.getByRole('radio').first().check();
  await expect(confirmations(page)).toHaveCount(0);
});

test('a catch-up lesson that goes from New to the lines shows one confirmation', async ({ page }) => {
  await partA(page, '/?today=2027-03-02', new Date(2027, 2, 2));
  const row = (unit: number, lesson: number, fields: object) => ({
    uid: `u${String(unit).padStart(2, '0')}-l${lesson}`, unit, lesson, startedDay: '2027-03-01',
    updatedAt: new Date(2027, 2, 1, 9), reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [],
    quizSecondsUsed: 0, picks: {}, ...fields,
  });
  await put(page, {
    progress: [
      ...Array.from({ length: 50 }, (_, i) => row(Math.floor(i / 5) + 1, i % 5 + 1,
        { step: 'done', completedDay: '2027-03-01' })),
      row(101, 1, { step: 'new', newIds: [UNITS[0]!.items[0]!.id] }),
    ],
  });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await copy(page);
  await btn(page, 'Check').click();
  await btn(page, 'This sounds off').click();
  await expect(h1(page, 'Take it with you')).toBeVisible();
  await expect(confirmations(page)).toHaveText(HIDDEN);
  const lines = await page.getByRole('radio').count();
  await btn(page, 'This sounds off').first().click();
  await expect(page.getByRole('radio')).toHaveCount(lines - 1);
  await expect(confirmations(page)).toHaveCount(1);
  await page.getByRole('radio').first().check();
  await expect(confirmations(page)).toHaveCount(0);
});

test('a screen reader is given the whole announcement', async ({ page }) => {
  await page.goto(PLAIN);
  await expect(page.locator('[aria-live]')).toHaveAttribute('aria-atomic', 'true');
});

test('the new wording: the answer label and the starting check result', async ({ page }) => {
  await partA(page, PLAIN, day4);
  await btn(page, "Start today's review").click();
  await btn(page, "I don't know").click();
  await expect(page.locator('section .card p.soft')).toHaveText([`Casual · ${p001.cue}`, 'Answer', 'Yours']);

  await put(page, {
    checkState: [{
      id: 'check', seed: 1, order: [], ratings: {}, spot: [], finished: false,
      spotResults: { p001: false, p002: false, p003: false, p004: false },
    }],
  });
  await page.goto(PLAIN);
  await btn(page, 'Continue starting check').click();
  await expect(page.getByText("Some typed checks were hard. That's fine, and reviews will sort it out.", { exact: true }))
    .toBeVisible();
});

test('the reading page is called Read when there is no voice', async ({ page }) => {
  await voice(page, false);
  await partA(page, URL, day4);
  await openAt(page, 1, { step: 'read' });
  await expect(h1(page, 'Read')).toBeVisible();
  await btn(page, 'Next').click();
  await expect(btn(page, 'Show English')).toBeVisible();
  await expect(h1(page, 'Read')).toBeVisible();
});

test('a screen reader hears the cue with the typed answer box', async ({ page }) => {
  await typedCards(page, PLAIN);
  await btn(page, "Start today's review").click();
  await expect(input(page)).toHaveAccessibleDescription(p001.cue);
  await expect(input(page)).toHaveAttribute('aria-describedby', 'cue');
});

for (const where of ['Review', 'a lesson review', 'a quiz']) {
  test(`Enter goes on from the answer in ${where}, but not by accident`, async ({ page }) => {
    await typedCards(page, where === 'Review' ? PLAIN : URL);
    if (where === 'Review') await btn(page, "Start today's review").click();
    else if (where === 'a quiz') await openAt(page, 5, { step: 'quiz', quizIds: ['p001', 'p002'] });
    else await openAt(page, 2, { step: 'review' });
    await input(page).fill('물 주세요');
    await input(page).press('Enter');
    await expect(h2(page, 'Not matched')).toBeVisible();
    await page.waitForTimeout(100);
    await expect(h2(page, 'Not matched')).toBeVisible(); // the same Enter doesn't go on
    await page.keyboard.press('Enter'); // too soon
    await expect(h2(page, 'Not matched')).toBeVisible();
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const fire = (more: KeyboardEventInit) => document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, ...more }));
      fire({ keyCode: 229 });
      fire({ isComposing: true });
      fire({ repeat: true });
      fire({ ctrlKey: true });
    });
    await page.waitForTimeout(100);
    await expect(h2(page, 'Not matched')).toBeVisible();
    expect(await count(page, 'reviews')).toBe(0);
    await page.keyboard.press('Enter');
    await expect(h2(page, 'Not matched')).toHaveCount(0);
    await expect.poll(() => count(page, 'reviews')).toBe(1);
  });
}

test('holding Enter does not skip the feedback', async ({ page }) => {
  await typedCards(page, PLAIN);
  await btn(page, "Start today's review").click();
  await input(page).fill('물 주세요');
  await page.keyboard.down('Enter');
  await expect(h2(page, 'Not matched')).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.down('Enter'); // the key repeats
  await page.keyboard.down('Enter');
  await page.waitForTimeout(100);
  await page.keyboard.up('Enter');
  await expect(h2(page, 'Not matched')).toBeVisible();
  expect(await count(page, 'reviews')).toBe(0);
  await page.keyboard.press('Enter'); // a new press does go on
  await expect(h2(page, 'Not matched')).toHaveCount(0);
});

test('Enter on a new item answer goes on, and on a focused button acts only once', async ({ page }) => {
  await partA(page, URL, day4);
  await openAt(page, 1, { step: 'new', newIds: ['u01-i04', 'u01-i05'], introPages: 2 });
  await spell(page, '저는 회사원이에요.');
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await page.waitForTimeout(400);
  await btn(page, 'Stop').focus();
  await btn(page, 'Next').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Item 2 of 2')).toBeVisible();
  await page.waitForTimeout(200);
  expect(await count(page, 'reviews')).toBe(1);
  expect((await rows(page, 'progress')).find((p) => p.uid === 'u01-l1')!.newDone).toEqual(['u01-i04']);

  await spell(page, '만나서 정말 반가워.');
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(h2(page, 'Matched')).toHaveCount(0);
  await expect.poll(() => count(page, 'reviews')).toBe(2);
});
