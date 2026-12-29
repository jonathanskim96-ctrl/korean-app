/// <reference types="node" />
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { unitPhrases } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { createCard } from '../src/schedule';
import { FIXTURE_UNITS } from './unit-fixture';

/** Shared by the browser tests of the course. */
// Phone-sized (360 px, see playwright.config.ts), with made-up data only.
export const shots = process.env.SHOTS;
export const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
export const h2 = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true });
export const all = [...PHRASES, ...unitPhrases(FIXTURE_UNITS)];

/** No sideways scroll, and nothing to tap that is under 48 px. */
export async function screen(page: Page, name?: string): Promise<void> {
  const size = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    short: [...document.querySelectorAll<HTMLElement>('button, .choice')]
      .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 48).map((b) => b.textContent),
  }));
  expect(size.scroll, `${name} overflows`).toBeLessThanOrEqual(360);
  expect(size.short, `${name} has a short button`).toEqual([]);
  if (shots && name) await page.screenshot({ path: `${shots}/lesson-${name}.png`, fullPage: true });
}

/** As if no audio had been made, so that only the device's voice counts. */
export const noClips = (page: Page | BrowserContext) => page.route('**/audio/manifest.json*', (route) =>
  route.fulfill({ contentType: 'application/json', body: '{"version":1,"clips":{}}' }));

/** A Korean voice that only notes what it was asked to say, or no voice at all. There are no clips either. */
export const voice = async (page: Page, korean: boolean) => {
  await noClips(page);
  await page.addInitScript((has) => {
    const spoken: string[] = [];
    const voices = has ? [{ lang: 'ko-KR', localService: true, name: 'test' }] : [];
    const stops: number[] = []; // how much had been said at each stop
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices, addEventListener: () => {}, cancel: () => { stops.push(spoken.length); },
        speak: (u: { text: string }) => { spoken.push(u.text); },
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.assign(window, { spoken, stops });
  }, korean);
};

export interface Row { [key: string]: any }
export const rows = (page: Page, store: string) => page.evaluate((name) => new Promise<Row[]>((done) => {
  const open = indexedDB.open('korean-app');
  open.onsuccess = () => {
    const get = open.result.transaction(name).objectStore(name).getAll();
    get.onsuccess = () => { done(get.result); open.result.close(); };
  };
}), store);

export const put = (page: Page, stores: Record<string, object[]>) => page.evaluate((data) => new Promise<void>((done) => {
  const open = indexedDB.open('korean-app');
  open.onsuccess = () => {
    const tx = open.result.transaction(Object.keys(data), 'readwrite');
    for (const [store, list] of Object.entries(data)) for (const row of list) tx.objectStore(store).put(row);
    tx.oncomplete = () => { open.result.close(); done(); };
  };
}), stores);

export const checkDone = { id: 'check', seed: 1, order: [], ratings: {}, spot: [], spotResults: {}, finished: true };

/** Someone who finished the Phase 1 starting check: two cards due, and three casual ones in review. */
export async function partA(page: Page, url: string, today: Date): Promise<void> {
  await page.goto(url);
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Starting check')).toBeVisible();
  const before = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2, 12);
  const card = (id: string, due: Date) => {
    const made = createCard(id, before, 'understand');
    return { ...made, introducedAt: before, fsrs: { ...made.fsrs, due } };
  };
  const later = new Date(today.getFullYear() + 1, 0, 1);
  const casual = PHRASES.filter((p) => p.style === 'C' && p.group === 1).slice(0, 3);
  await put(page, {
    checkState: [checkDone],
    cards: [card('p001', before), card('p002', before), ...casual.filter((p) => !['p001', 'p002'].includes(p.id))
      .map((p) => card(p.id, later))],
  });
  await page.reload();
}

export const resume = async (page: Page) => {
  await page.reload();
  await btn(page, 'Continue lesson').click();
};

export const phraseOfCue = async (page: Page) => {
  const cue = await page.locator('.cue').innerText();
  return all.find((p) => p.cue === cue)!;
};

/** Tap the tiles that spell `korean`. */
export async function spell(page: Page, korean: string, reverse = false): Promise<void> {
  const bank = page.getByRole('group', { name: /^(Word|Syllable) tiles$/ });
  const syllables = (await bank.getAttribute('aria-label')) === 'Syllable tiles';
  const words = korean.split(' ').map((w) => w.replace(/[\p{P}\p{S}]/gu, '')).filter(Boolean);
  const parts = syllables ? [...words.join('')] : words;
  if (reverse) parts.reverse();
  for (const part of parts) {
    await bank.locator('button:not(:disabled)').getByText(part, { exact: true }).first().click();
  }
}

/** Build the Korean shown on a new item. */
export const copy = async (page: Page) => spell(page, await page.locator('.intro p.ko').innerText());

/** Play whatever is left of a lesson, the plainest way. */
export async function finish(page: Page): Promise<void> {
  for (let i = 0; i < 100; i++) {
    await expect(page.locator('h1')).toBeVisible();
    const step = await page.locator('h1').innerText();
    if (step === 'Korean App') return;
    if (step === 'Quick check') await btn(page, 'Not yet').click();
    else if (step === 'Review' || step === 'Unit quiz') {
      const unknown = btn(page, "I don't know");
      await (await unknown.isVisible() ? unknown : btn(page, 'Next')).click();
    } else if (step === 'New') {
      if (await btn(page, 'Next').isVisible()) await btn(page, 'Next').click();
      else {
        await copy(page);
        await btn(page, 'Check').click();
        await expect(h2(page, 'Matched')).toBeVisible();
      }
    } else if (step === 'Read and listen' || step === 'Read') await btn(page, 'Next').click();
    else {
      const radio = page.getByRole('radio').first();
      if (await radio.isVisible()) await radio.check();
      await btn(page, 'Done').click();
    }
    await page.waitForTimeout(100);
  }
  throw new Error('The lesson did not finish.');
}

export const count = async (page: Page, store: string) => (await rows(page, store)).length;
export const progress = async (page: Page, uid: string) => (await rows(page, 'progress')).find((p) => p.uid === uid)!;

