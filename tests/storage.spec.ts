/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

/** A same-origin page without the app, to hold a database connection like another tab. */
async function otherTab(page: Page): Promise<Page> {
  const other = await page.context().newPage();
  await other.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '<p>blank</p>' }));
  await other.goto('/blank');
  return other;
}

const openVersion = (page: Page, version: number, extraStore = '') => page.evaluate(([v, extra]) => new Promise<void>((done, fail) => {
  const request = indexedDB.open('korean-app', v);
  request.onupgradeneeded = () => {
    if (v !== 1) return;
    const db = request.result;
    db.createObjectStore('items', { keyPath: 'id' });
    db.createObjectStore('cards', { keyPath: 'phraseId' });
    for (const name of ['reviews', 'lessons', 'talks', 'fixes', 'asks']) {
      db.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
    }
    db.createObjectStore('settings', { keyPath: 'key' });
    db.createObjectStore('checkState', { keyPath: 'id' });
    if (extra) db.createObjectStore(extra, { keyPath: 'uid' });
  };
  request.onsuccess = () => { (window as unknown as { held: IDBDatabase }).held = request.result; done(); };
  request.onerror = () => fail(request.error);
}), [version, extraStore] as const);

test('asks to close an older tab, then opens', async ({ page }) => {
  const old = await otherTab(page);
  await openVersion(old, 1);
  await page.goto('/');
  await expect(page.getByText('Close the other tabs of this app to finish updating.')).toBeVisible();
  await old.close();
  await expect(page.getByText('When will you usually do a lesson?')).toBeVisible();
});

test('a failed upgrade stops the app, and still lets the data be exported', async ({ page }) => {
  const old = await otherTab(page);
  await openVersion(old, 1, 'progress'); // the store in the way makes the upgrade fail
  await old.close();
  await page.goto('/');
  await expect(page.getByText("The app couldn't update its storage, so it stopped.")).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data' }).click();
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(file.schemaVersion).toBe(1);
  expect(file.stores).toHaveProperty('cards');
});

test('steps aside for a newer version, and says so', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('When will you usually do a lesson?')).toBeVisible();
  await openVersion(await otherTab(page), 3);
  await expect(page.getByText('A newer version of the app is open in another tab.')).toBeVisible();
});

test('no screen breaks on imported ids this version does not have', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Yesterday, so the unknown card is due, and the talk and question are waiting.
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(12, 0, 0, 0);
  const at = yesterday.toISOString();
  const day = [yesterday.getFullYear(), yesterday.getMonth() + 1, yesterday.getDate()]
    .map((n) => String(n).padStart(2, '0')).join('-');
  const file = {
    schemaVersion: 2,
    stores: {
      cards: [{
        phraseId: 'u09-i01', stage: 'understand', mode: 'tiles', tileStreak: 0, confirmed: false, introducedAt: at,
        fsrs: { due: at, stability: 1, difficulty: 1, scheduled_days: 1, reps: 1, lapses: 0, state: 2, last_review: at },
      }],
      items: [{ id: 'u09-i02', hidden: true }],
      asks: [{ uid: 'a', at, phraseId: 'u09-i01', answer: '가', status: 'open' }],
      talks: [{ uid: 't', day, phraseId: 'u09-i01', used: null }],
      progress: [{
        uid: 'u09-l1', unit: 9, lesson: 1, step: 'done', startedDay: day, completedDay: day, updatedAt: at,
        reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {},
      }],
      rewards: [{ uid: 'lesson:u09-l1', at, day, kind: 'earned', cents: 300 }],
      checkState: [{ id: 'check', seed: 1, order: ['u09-i01'], ratings: {}, spot: null, spotResults: {}, finished: true }],
    },
  };
  await page.goto('/?content=none');
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('input[type=file]').setInputFiles(
    { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.getByRole('button', { name: 'Add to this app' }).click();
  await expect(page.getByText('Imported. Nothing was removed.').first()).toBeVisible();
  await page.reload();
  const home = () => page.getByRole('button', { name: 'Home' }).click();
  const heading = (name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await heading('Korean App');
  await page.getByRole('button', { name: 'Fix list' }).click();
  await heading('Fix list');
  await home();
  await page.getByRole('button', { name: 'Settings' }).click();
  await heading('Settings');
  await home();
  await page.getByRole('button', { name: 'Short review (5 min)' }).click();
  await heading('Korean App');
  await page.getByRole('button', { name: "Start today's review" }).click();
  await heading("Today's line");
  expect(errors).toEqual([]);
});
