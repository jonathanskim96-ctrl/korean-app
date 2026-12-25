/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { PHRASES } from '../src/data/phrases';

const shots = process.env.SHOTS;
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function screen(page: Page, name: string): Promise<void> {
  const size = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    short: [...document.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 48).length,
  }));
  expect(size.scroll, `${name} overflows`).toBeLessThanOrEqual(360);
  expect(size.short, `${name} has a short button`).toBe(0);
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
}

const phraseOnCard = async (page: Page) => {
  const cue = await page.locator('.cue').innerText();
  return PHRASES.find((p) => p.cue === cue)!;
};

test('starting check, review, line, fix, next day, and export', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?today=2027-01-04&content=none');
  await screen(page, '01-moment');
  await btn(page, 'Skip').click();
  await btn(page, 'Starting check').click();
  await screen(page, '02-check-intro');
  await btn(page, 'Start').click();

  for (let i = 1; i <= 60; i++) {
    await expect(page.getByText(`${i} of 60`, { exact: true })).toBeVisible();
    if (i <= 2) await btn(page, 'I can say it').click();
    else {
      await btn(page, 'Not sure').click();
      if (i === 3) await screen(page, '03-check-rate');
      await btn(page, 'I get what it means').click();
    }
    if (i === 10) {
      await expect(page.getByText('11 of 60', { exact: true })).toBeVisible();
      await page.reload();
      await btn(page, 'Continue starting check').click();
    }
  }

  // Spot checks: Enter during composition must not submit.
  await expect(page.getByText(/^Spot check 1 of/)).toBeVisible();
  await screen(page, '04-spot');
  const input = page.getByLabel('Your answer');
  await input.fill('안녕');
  await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await input.dispatchEvent('keydown', { key: 'Enter', keyCode: 229 });
  await page.waitForTimeout(200);
  await expect(page.getByText(/^Spot check 1 of/)).toBeVisible();
  await input.press('Enter');
  await expect(page.getByText(/^Spot check 1 of/)).toBeHidden();
  while (await page.getByText(/^Spot check/).isVisible()) {
    await btn(page, "I can't").click();
    await page.waitForTimeout(150);
  }
  await expect(page.getByText('Done. Your phrases are sorted.')).toBeVisible();
  await screen(page, '05-result');
  await btn(page, 'Go to Home').click();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await screen(page, '06-home');
  if (shots) {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.screenshot({ path: `${shots}/06-home-dark.png` });
    await page.emulateMedia({ colorScheme: 'light' });
  }

  // A matched answer with tiles, then a not-matched one.
  await btn(page, "Start today's review").click();
  await screen(page, '07-review');
  const first = await phraseOnCard(page);
  for (const word of first.korean.split(' ')) {
    await page.getByRole('group', { name: 'Word tiles' })
      .locator('button:not(:disabled)').getByText(word.replace(/[\p{P}\p{S}]/gu, ''), { exact: true }).first().click();
  }
  await btn(page, 'Check').click();
  await expect(heading(page, 'Matched')).toBeVisible();
  await btn(page, 'Next').click();
  // Closing the tab mid-review: the day already counts.
  await expect(btn(page, "I don't know")).toBeVisible();
  await page.reload();
  await expect(page.locator('[aria-current="date"]')).toContainText('Done');
  await btn(page, "Start today's review").click();
  await page.getByRole('group', { name: 'Word tiles' }).locator('button').first().click();
  await btn(page, 'Check').click();
  await expect(heading(page, 'Not matched')).toBeVisible();
  await screen(page, '08-answer');
  await btn(page, 'Mine may be right').click();
  await btn(page, "I don't know").click();
  await btn(page, 'This sounds off').click();
  await btn(page, 'Stop').click();
  const hiddenStamps = () => page.evaluate(() => new Promise<[boolean, number | undefined][]>((done) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => {
      const all = open.result.transaction('items').objectStore('items').getAll();
      all.onsuccess = () => {
        done(all.result.filter((i) => i.hidden !== undefined).map((i) => [i.hidden, i.hiddenAt]));
        open.result.close();
      };
    };
  }));
  const [[wasHidden, hiddenAt]] = await hiddenStamps() as [[boolean, number]];
  expect(wasHidden).toBe(true);
  expect(hiddenAt).toBeGreaterThan(0);
  await btn(page, 'Settings').click();
  await btn(page, 'Show again').click();
  await expect(page.getByText('That phrase will show again.').first()).toBeVisible();
  const [[stillHidden, shownAt]] = await hiddenStamps() as [[boolean, number]];
  expect(stillHidden).toBe(false);
  expect(shownAt).toBeGreaterThan(hiddenAt);
  await btn(page, 'Home').click();

  await btn(page, 'Fix list').click();
  await btn(page, 'She says OK').click();
  await expect(page.getByText('That answer is now accepted.').first()).toBeVisible();
  await btn(page, 'Save').click();
  await expect(page.getByText('Fill in what you meant and what she said.')).toBeVisible();
  await page.getByLabel('What you meant').fill('To her: "Test fix."');
  await page.getByLabel('What she said').fill('우산 챙겼어?');
  await screen(page, '09-fixes');
  await btn(page, 'Save').click();
  await expect(page.getByText('Saved. It comes up for review tomorrow.').first()).toBeVisible();
  await btn(page, 'Home').click();

  // A whole review with the internet off, ending on Today's line.
  await context.setOffline(true);
  await btn(page, "Start today's review").click();
  const line = heading(page, "Today's line");
  for (let i = 0; i < 200; i++) {
    await expect(line.or(btn(page, "I don't know"))).toBeVisible();
    if (await line.isVisible()) break;
    await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
  }
  await expect(line).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await expect(btn(page, 'Done')).toBeDisabled();
  await page.getByRole('radio').first().check();
  await screen(page, '10-line');
  await btn(page, 'Done').click();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await context.setOffline(false);

  // Same day: the line just saved is not asked about yet.
  await page.reload();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(heading(page, 'Did you use it?')).toBeHidden();

  // Next day.
  await page.goto('/?today=2027-01-05&content=none');
  await expect(heading(page, 'Did you use it?')).toBeVisible();
  await screen(page, '11-home-next-day');
  await btn(page, 'Yes').click();
  await expect(heading(page, 'Did you use it?')).toBeHidden();
  await btn(page, "Start today's review").click();
  const fix = page.getByText('To her: "Test fix."', { exact: true });
  for (let i = 0; i < 200; i++) {
    await expect(btn(page, "I don't know")).toBeVisible();
    if (await fix.isVisible()) break;
    await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
  }
  await expect(fix).toBeVisible();
  await btn(page, 'Stop').click();

  await btn(page, 'Settings').click();
  await screen(page, '12-settings');
  const waiting = page.waitForEvent('download');
  await btn(page, 'Export my data').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('korean-app-export-2027-01-05.json');
  const chunks: Uint8Array[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Uint8Array);
  const data = JSON.parse(await new Blob(chunks as BlobPart[]).text());
  expect(data.exportedAt).toBeTruthy();
  expect(data.stores.fixes[0].better).toBe('우산 챙겼어?');
  expect(data.stores.talks[0].used).toBe(true);
  expect(errors).toEqual([]);
});

test('Home moves to the new day when the tab becomes visible again', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 4, 12) });
  await page.goto('/?content=none');
  await btn(page, 'Skip').click();
  const today = page.locator('[aria-current="date"]');
  await expect(today).toContainText('Monday');
  await page.clock.setSystemTime(new Date(2027, 0, 5, 12));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(today).toContainText('Tuesday');
});

test('import a file with the browser offline, then see the progress', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?today=2027-01-06&content=none');
  await btn(page, 'Skip').click();
  await btn(page, 'Settings').click();
  await context.setOffline(true);
  const pick = async (file: string | { name: string; mimeType: string; buffer: Buffer }) => {
    const chooser = page.waitForEvent('filechooser');
    await btn(page, 'Import a file').click();
    await (await chooser).setFiles(file);
  };
  const stored = () => page.evaluate(() => new Promise<number>((done) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => {
      const count = open.result.transaction('cards').objectStore('cards').count();
      count.onsuccess = () => { done(count.result); open.result.close(); };
    };
  }));

  // It says it is reading, on screen and to a screen reader, before the preview replaces it.
  await page.evaluate(() => {
    const said = ((window as unknown as { said: string[] }).said = [] as string[]);
    new MutationObserver(() => {
      for (const at of ['p.notice', '[aria-live]']) {
        if ([...document.querySelectorAll(at)].some((e) => e.textContent === 'Reading the file…')) said.push(at);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await pick('tests/data/v1-export.json');
  await expect(page.getByText('File from 2027-01-05.')).toBeVisible();
  const said = await page.evaluate(() => (window as unknown as { said: string[] }).said);
  expect(said).toContain('p.notice');
  expect(said).toContain('[aria-live]');
  await expect(page.getByText('Nothing will be removed.')).toBeVisible();
  await screen(page, '13-import-preview');
  await btn(page, 'Cancel').click();
  await expect(btn(page, 'Import a file')).toBeVisible();
  expect(await stored()).toBe(0);

  await pick('tests/data/v1-export.json');
  await btn(page, 'Add to this app').click();
  await expect(page.getByText('Imported. Nothing was removed.').first()).toBeVisible();
  expect(await stored()).toBe(101);

  // The app had a setting before the import, so it was copied first.
  const waiting = page.waitForEvent('download');
  await btn(page, 'Download the last safety copy').click();
  expect((await waiting).suggestedFilename()).toMatch(/^korean-app-export-safety-\d{4}-\d\d-\d\d\.json$/);

  await pick('tests/data/v1-export.json');
  await expect(page.getByText('Nothing in this file is new.')).toBeVisible();
  await screen(page, '14-import-nothing-new');
  await btn(page, 'Close').click();

  await pick({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"schemaVersion": 1') });
  await expect(page.getByText(/isn't a Korean App export/).first()).toBeVisible();
  await screen(page, '15-import-bad');
  expect(await stored()).toBe(101);

  await btn(page, 'Home').click();
  await expect(btn(page, "Start today's review")).toBeVisible();
  await expect(page.getByText('Your moment: After breakfast')).toBeVisible(); // skipped here, so the file's is taken
  await btn(page, 'Fix list').click();
  await expect(page.getByText('만든 답')).toBeVisible();
  await expect(page.getByText('같이')).toBeVisible();
  await btn(page, 'Home').click();
  await btn(page, "Start today's review").click();
  await expect(btn(page, "I don't know")).toBeVisible();
  expect(errors).toEqual([]);
});

test('a damaged safety copy stops the app without writing, and still lets the data be exported', async ({ page }) => {
  await page.goto('/?content=none');
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Settings')).toBeVisible();
  // A version the app can't open.
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('korean-app-backup', 99);
    open.onsuccess = () => { open.result.close(); done(); };
  }));
  await page.reload();
  await expect(page.getByText(/Nothing was changed\./)).toBeVisible();
  await screen(page, '16-stopped');
  const waiting = page.waitForEvent('download');
  await btn(page, 'Export my data').click();
  const download = await waiting;
  const chunks: Uint8Array[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Uint8Array);
  const data = JSON.parse(await new Blob(chunks as BlobPart[]).text());
  expect(data.stores.settings.map((s: { key: string }) => s.key).sort()).toEqual(['firstUse', 'moment']);
});
