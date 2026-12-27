/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { newStepCard } from '../src/course2/steps';
import { btn, h1, h2, voice, type Row } from './lesson-helpers';

// "Where you are" and "Today's line" in the new course. Made-up progress only, in the test database.
const DB = 'korean-app-test';
const URL = '/?course=fixture&today=2027-01-06';
const shots = process.env.SHOTS;

const put = (page: Page, stores: Record<string, object[]>) => page.evaluate(([db, data]) =>
  new Promise<void>((done) => {
    const open = indexedDB.open(db);
    open.onsuccess = () => {
      const tx = open.result.transaction(Object.keys(data), 'readwrite');
      for (const [store, list] of Object.entries(data)) for (const row of list) tx.objectStore(store).put(row);
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }), [DB, stores] as const);

const rows = (page: Page, store: string) => page.evaluate(([db, name]) => new Promise<Row[]>((done) => {
  const open = indexedDB.open(db);
  open.onsuccess = () => {
    const get = open.result.transaction(name).objectStore(name).getAll();
    get.onsuccess = () => { done(get.result); open.result.close(); };
  };
}), [DB, store] as const);

async function fits(page: Page, name: string): Promise<void> {
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 740 });
    const size = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      short: [...document.querySelectorAll<HTMLElement>('button, .choice')]
        .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 48).map((b) => b.textContent),
    }));
    expect(size.scroll, `${name} overflows at ${width}`).toBeLessThanOrEqual(width);
    expect(size.short, `${name} has a short button`).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
  }
}

const result = (id: string, lessonId: string, outcome: string, day: string, sets: string[] = []) =>
  ({ id, lessonId, day, outcome, right: [], missed: [], sets });
const progress = (results: object[]) => [{
  uid: 'u3001-l1', unit: 3001, lesson: 1, step: 'take', startedDay: '2027-01-04', completedDay: '2027-01-04',
  updatedAt: new Date(),
  k: { lessonId: 's1-01', type: 'lesson', queue: [], done: [], answers: [], setAside: [], results },
}];
const settings = [{ key: 'course', value: { started: '2027-01-04' } }];
const card = (id: string, step: number) => ({ ...newStepCard(id, new Date(2027, 0, 4)), introducedAt: new Date(2027, 0, 4), step });

async function open(page: Page, stores: Record<string, object[]>, korean = true): Promise<void> {
  await voice(page, korean);
  await page.goto(URL);
  await expect(btn(page, 'Get started')).toBeVisible();
  await put(page, { settings, ...stores });
  await page.reload();
  await expect(btn(page, 'Where you are')).toBeVisible();
}

const inCard = (page: Page, heading: string) => page.locator('.card', { has: h2(page, heading) });

test('where you are, on the first day', async ({ page }) => {
  await open(page, {});
  await btn(page, 'Where you are').click();
  await expect(h1(page, 'Where you are')).toBeFocused();
  await expect(inCard(page, 'Stage 1 of 4')).toContainText('Next: lesson 1');
  await expect(inCard(page, 'Stage 1 of 4')).toContainText('First letters');
  await expect(inCard(page, 'Letters')).toContainText('Learned: 0');
  await expect(inCard(page, 'Words')).toContainText('Learned: 0');
  await expect(inCard(page, 'Sounds that keep coming back')).toContainText('None so far.');
  await expect(inCard(page, 'Hidden items')).toContainText('Nothing is hidden.');
  await expect(h2(page, 'Final sounds')).toHaveCount(0);
  await fits(page, 'where-first-day');
});

test('where you are counts what was learned, stubborn sounds, and hidden items', async ({ page }) => {
  await open(page, {
    progress: progress([
      result('a', 's1-01', 'failed', '2027-01-03', ['g', 'eo-o']), result('b', 's1-01', 'failed', '2027-01-04', ['g']),
      result('c', 's1-01', 'passed', '2027-01-05'),
    ]),
    cards: [card('kl-01', 5), card('kl-02', 5), card('kl-03', 3), card('kw-1-001', 5), card('kw-1-002', 2)],
    items: [
      { id: 'kw-1-002', hidden: true }, { id: 'audio:device:abc', hidden: true }, { id: 'p001', hidden: true },
    ],
  });
  await btn(page, 'Where you are').click();
  await expect(inCard(page, 'Letters')).toContainText('Learned: 2');
  await expect(inCard(page, 'Letters')).toContainText('ㅇ ㅏ');
  await expect(inCard(page, 'Letters')).toContainText('Practicing now: 1');
  await expect(inCard(page, 'Words')).toContainText('Learned: 1');
  // The other word in practice is hidden, so it isn't being practiced.
  await expect(inCard(page, 'Words')).toContainText('Practicing now: 0');
  // Held back on two days. ㅓ and ㅗ only once, so they aren't named.
  await expect(inCard(page, 'Sounds that keep coming back')).toContainText('ㄱ, ㅋ, and ㄲ');
  await expect(inCard(page, 'Sounds that keep coming back')).not.toContainText('ㅓ');
  // Only course items count: not flagged audio, and not the old course's.
  await expect(inCard(page, 'Hidden items')).toContainText('Hidden: 1.');
  await expect(page.locator('#app')).not.toContainText('%');
  await fits(page, 'where-later');
  await btn(page, 'Settings').click();
  await expect(h1(page, 'Settings')).toBeVisible();
});

test('where you are, after the last lesson', async ({ page }) => {
  await open(page, {
    progress: progress([result('a', 's1-01', 'passed', '2027-01-04'), result('b', 's1-02', 'sounds', '2027-01-05', ['s'])]),
  });
  await btn(page, 'Where you are').click();
  await expect(inCard(page, 'Stage 1 is done')).toContainText('Stage 2 will come as an update.');
  await expect(inCard(page, 'Sounds that keep coming back')).toContainText('ㅅ and ㅆ');
  await fits(page, 'where-done');
});

/** Mark fixture words as lines, in the page, and draw Home again. */
async function lines(page: Page, ids: Record<string, string>): Promise<void> {
  await page.evaluate(async (styles) => {
    const path = '/tests/course2-fixture.ts';
    const { FIXTURE_CURRICULUM } = await import(/* @vite-ignore */ path);
    for (const item of FIXTURE_CURRICULUM.items) {
      if (styles[item.id]) Object.assign(item, { line: true, politeness: styles[item.id] });
    }
  }, ids);
  await btn(page, 'Where you are').click();
  await btn(page, 'Home').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
}

const passedOne = { progress: progress([result('a', 's1-01', 'passed', '2027-01-04')]) };

test("today's line offers casual lines that can be read and heard", async ({ page }) => {
  await open(page, passedOne);
  await expect(btn(page, "Today's line")).toHaveCount(0); // no item is a line yet
  await lines(page, { 'kw-1-001': 'C', 'kw-1-002': 'P' });
  await btn(page, "Today's line").click();
  await expect(h1(page, "Today's line")).toBeFocused();
  await expect(page.getByRole('radio')).toHaveCount(1); // the polite one is left out
  await expect(page.getByRole('radio')).toHaveAccessibleName('아이 child');
  await expect(page.getByText('The voice is not checked by a fluent speaker.')).toBeVisible();
  await btn(page, 'Play').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).toEqual(['아이']);
  await fits(page, 'line');
  await page.getByRole('radio').check();
  await btn(page, 'Done').click();
  await expect(page.locator('p.notice', { hasText: 'Line saved. Say it to her when it fits.' })).toBeVisible();
  expect((await rows(page, 'talks')).map((t) => t.phraseId)).toEqual(['kw-1-001']);
});

test('a line can be hidden, and then there is none', async ({ page }) => {
  await open(page, passedOne);
  await lines(page, { 'kw-1-001': 'C' });
  await btn(page, "Today's line").click();
  await btn(page, 'This sounds off').click();
  await expect(page.getByText('No casual phrases are ready yet.')).toBeVisible();
  await expect(page.getByText(/The voice is not checked/)).toHaveCount(0);
  await fits(page, 'line-none');
  await btn(page, 'Skip today').click();
  await expect(btn(page, 'Where you are')).toBeVisible();
  await expect(btn(page, "Today's line")).toHaveCount(0);
});

test('no line before its letters are taught', async ({ page }) => {
  await open(page, {});
  await lines(page, { 'kw-1-001': 'C' });
  await expect(btn(page, "Today's line")).toHaveCount(0);
});

test('no line without a voice', async ({ page }) => {
  await open(page, passedOne, false);
  await lines(page, { 'kw-1-001': 'C' });
  await expect(btn(page, "Today's line")).toHaveCount(0);
});
