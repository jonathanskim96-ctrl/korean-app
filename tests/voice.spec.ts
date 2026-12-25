/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { btn, h1, h2, screen, voice, rows, put, partA, resume, phraseOfCue, spell, progress } from './lesson-helpers';

/** Hearing answers and words, listening before reading, the note to share, and the startup messages. */

const spoken = (page: Page) => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
const stops = (page: Page) => page.evaluate(() => (window as unknown as { stops: number[] }).stops.length);
const bare = (word: string) => word.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
const words = (page: Page) => page.locator('button.word');

/** Lesson `lesson` of the made-up unit, opened at a given point. */
async function openAt(page: Page, lesson: 1 | 2, more: object): Promise<void> {
  const row = (l: number, fields: object) => ({
    uid: `u01-l${l}`, unit: 1, lesson: l, startedDay: '2027-01-04', updatedAt: new Date(2027, 0, 4, 12),
    reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...fields,
  });
  await put(page, {
    progress: [...(lesson === 2 ? [row(1, { step: 'done', completedDay: '2027-01-03' })] : []), row(lesson, more)],
  });
  await page.reload();
  await btn(page, 'Continue lesson').click();
}

const start = (page: Page) => partA(page, '/?today=2027-01-04&content=fixture', new Date(2027, 0, 4));

test('an answer is read once, only after answering, and each word can be tapped', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await voice(page, true);
  await start(page);
  await btn(page, 'Short review (5 min)').click();
  await expect(page.locator('.cue')).toBeVisible();
  const phrase = await phraseOfCue(page);
  expect(await spoken(page)).toEqual([]); // nothing before the answer
  await expect(words(page)).toHaveCount(0);

  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  await expect.poll(() => spoken(page)).toEqual([phrase.korean]);

  const listed = page.locator('section .card p.ko').first();
  expect(await listed.textContent()).toBe(phrase.korean);
  expect((await listed.innerText()).trim()).toBe(phrase.korean);
  expect(await listed.evaluate((p) => {
    getSelection()!.selectAllChildren(p);
    return getSelection()!.toString();
  })).toBe(phrase.korean); // copying gives the sentence
  const parts = phrase.korean.split(' ');
  await expect(listed.locator('button.word')).toHaveText(parts);
  await listed.locator('button.word').last().click();
  expect((await spoken(page)).at(-1)).toBe(bare(parts.at(-1)!));
  expect(bare(parts.at(-1)!)).not.toMatch(/[.?!]/);
  await screen(page, 'voice-answer');

  const before = await stops(page);
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  expect(await stops(page)).toBeGreaterThan(before); // leaving the answer stops the speech
  expect(await spoken(page)).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('a saved answer is not read again when the lesson is opened again', async ({ page }) => {
  await voice(page, true);
  await start(page);
  await openAt(page, 1, { step: 'new', newIds: ['u01-i02'], introPages: 2 });
  await expect(page.getByText('Item 1 of 1')).toBeVisible();
  // The new item's card has its words to tap, and nothing is read on its own.
  const korean = (await page.locator('.intro p.ko').textContent())!;
  expect(await spoken(page)).toEqual([]);
  await page.locator('.intro button.word').first().click();
  expect(await spoken(page)).toEqual([bare(korean.split(' ')[0]!)]);
  await expect(page.getByRole('group', { name: /tiles$/ }).locator('button.word')).toHaveCount(0);
  await spell(page, korean);
  await expect(page.locator('.intro button.word').first()).toBeHidden();
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await expect.poll(() => spoken(page)).toHaveLength(2);
  expect((await spoken(page))[1]).toBe(korean);

  await resume(page);
  await expect(h2(page, 'Matched')).toBeVisible();
  await page.waitForTimeout(200);
  expect(await spoken(page)).toEqual([]);
  await btn(page, 'Play').click();
  expect(await spoken(page)).toEqual([korean]);
});

test('speech stops on Stop and when the page is hidden', async ({ page }) => {
  await voice(page, true);
  await start(page);
  await btn(page, 'Short review (5 min)').click();
  await btn(page, "I don't know").click();
  await expect.poll(() => spoken(page)).toHaveLength(1);
  let before = await stops(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await stops(page)).toBe(before + 1);
  before += 1;
  await btn(page, 'Stop').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
  expect(await stops(page)).toBeGreaterThan(before);
});

test('a voice that loads late still adds Play and the words, and one that is not Korean adds nothing', async ({ page }) => {
  await page.addInitScript(() => {
    const voices: object[] = [];
    const listeners: (() => void)[] = [];
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices, cancel: () => {}, speak: () => {},
        addEventListener: (_type: string, listener: () => void) => { listeners.push(listener); },
      },
    });
    Object.assign(window, {
      load: (lang: string) => {
        voices.push({ lang, localService: true, name: lang });
        for (const listener of listeners) listener();
      },
      listeners,
    });
  });
  await start(page);
  await btn(page, 'Short review (5 min)').click();
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  const load = (lang: string) => page.evaluate((l) => (window as unknown as { load: (l: string) => void }).load(l), lang);
  await load('en-US'); // a first change with no Korean voice must not give up
  await expect(btn(page, 'Play')).toHaveCount(0);
  await expect(words(page)).toHaveCount(0);
  await load('ko-KR');
  await expect(btn(page, 'Play')).toBeVisible();
  await expect(words(page).first()).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { listeners: unknown[] }).listeners.length)).toBe(1);
});

test('with no voice there is nothing to tap, and readings open as before', async ({ page }) => {
  await voice(page, false);
  await start(page);
  await btn(page, 'Short review (5 min)').click();
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible();
  await expect(words(page)).toHaveCount(0);
  await expect(btn(page, 'Play')).toHaveCount(0);
  await page.goto('/?today=2027-01-04&content=fixture');
  await openAt(page, 1, { step: 'read', ruleSeen: true });
  await expect(btn(page, 'Show English')).toBeVisible();
  await expect(h2(page, 'Two questions')).toBeVisible();
  await expect(h2(page, 'Test reading 1')).not.toHaveAttribute('tabindex'); // the page as it was before
  await expect(page.getByRole('group', { name: '오늘 뭐 해?' })).toHaveCount(0);
  for (const name of ['Play all', 'Read along', 'Skip to reading']) await expect(btn(page, name)).toHaveCount(0);
  await expect(words(page)).toHaveCount(0);
  expect(await spoken(page)).toEqual([]);
});

test('a reading is heard, then read along, then read alone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await voice(page, true);
  await start(page);
  await openAt(page, 1, { step: 'read', ruleSeen: true });

  const korean = page.locator('section p.ko');
  await expect(page.getByText('Listen first. The words come next.')).toBeVisible();
  await expect(korean).toHaveCount(0);
  await expect(h2(page, 'Two questions')).toHaveCount(0);
  await expect(btn(page, 'Show English')).toHaveCount(0);
  await expect(btn(page, 'This sounds off')).toHaveCount(1);
  expect(await spoken(page)).toEqual([]); // nothing on its own
  await screen(page, 'voice-listen');
  await btn(page, 'Play all').click();
  const lines = await spoken(page);
  expect(lines).toEqual(['오늘 뭐 해?', '집에 있어.']);

  let before = await stops(page);
  await btn(page, 'Read along').click();
  expect(await stops(page)).toBe(before + 1);
  await expect(h2(page, 'Test reading 1')).toBeFocused();
  await expect(korean).toHaveText(lines);
  await expect(h2(page, 'Two questions')).toHaveCount(0);
  await screen(page, 'voice-along');
  await btn(page, 'Play all').click();
  expect(await spoken(page)).toEqual([...lines, ...lines]);

  before = await stops(page);
  await btn(page, 'Read alone').click();
  expect(await stops(page)).toBe(before + 1);
  await expect(btn(page, 'Show English')).toBeVisible();
  await expect(h2(page, 'Two questions')).toBeVisible();
  await expect(btn(page, 'Play all')).toHaveCount(0);

  // Once a question is answered, it opens at the reading.
  await btn(page, 'Nobody').click();
  await expect(page.getByText('Not quite. The right answer has a ✓.')).toBeVisible();
  expect((await progress(page, 'u01-l1')).picks).toEqual({ 0: 1 });
  await resume(page);
  await expect(btn(page, 'Show English')).toBeVisible();
  await expect(btn(page, 'Skip to reading')).toHaveCount(0);

  await openAt(page, 1, { step: 'read', ruleSeen: true, picks: {} });
  await btn(page, 'Skip to reading').click();
  await expect(korean).toHaveCount(2);
  await expect(h2(page, 'Two questions')).toBeVisible();

  await openAt(page, 1, { step: 'read', ruleSeen: true, picks: {} });
  await btn(page, 'Play all').click();
  before = await stops(page);
  await btn(page, 'Stop').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
  expect(await stops(page)).toBeGreaterThan(before);
  expect((await rows(page, 'items')).filter((i) => i.hidden)).toEqual([]);

  // This sounds off works while listening, and stops the audio.
  await openAt(page, 1, { step: 'read', ruleSeen: true, picks: {} });
  await btn(page, 'Play all').click();
  before = await stops(page);
  await btn(page, 'This sounds off').click();
  await expect(page.getByText('Hidden. You can show it again in Settings.').first()).toBeVisible();
  expect(await stops(page)).toBeGreaterThan(before);
  await expect(btn(page, 'Play all')).toHaveCount(0);
  await expect(korean).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Next waits for reading alone, and hiding a reading while listening is no dead end', async ({ page }) => {
  await voice(page, true);
  await start(page);
  const next = btn(page, 'Next');
  const listening = async () => {
    await openAt(page, 1, { step: 'read', ruleSeen: true, picks: {} });
    await expect(page.getByText('Listen first. The words come next.')).toBeVisible();
    await expect(h1(page, 'Read and listen')).toBeVisible();
    await expect(next).toHaveCount(0);
  };
  await listening();
  await btn(page, 'Read along').click();
  await expect(btn(page, 'Read alone')).toBeVisible();
  await expect(next).toHaveCount(0);
  await btn(page, 'Read alone').click();
  await expect(next).toBeVisible();

  await listening();
  await btn(page, 'Skip to reading').click();
  await expect(next).toBeVisible();

  await listening();
  await btn(page, 'This sounds off').click();
  await expect(next).toBeVisible();
  await resume(page);
  await expect(page.getByText('Hidden. You can show it again in Settings.').first()).toBeVisible();
  await next.click();
  await expect(h1(page, 'Take it with you')).toBeVisible();
});

test('tappable words keep normal Korean spacing, and the sentence can be read whole', async ({ page }) => {
  await voice(page, true);
  await start(page);
  await openAt(page, 1, { step: 'read', ruleSeen: true });
  await btn(page, 'Read along').click();
  const line = page.getByRole('group', { name: '오늘 뭐 해?', exact: true });
  await expect(line).toBeVisible();
  expect(await line.textContent()).toBe('오늘 뭐 해?');
  const layout = await line.evaluate((p) => {
    const plain = (text: string) => {
      const span = document.createElement('span');
      span.style.whiteSpace = 'pre';
      span.textContent = text;
      p.append(span);
      const { width } = span.getBoundingClientRect();
      span.remove();
      return width;
    };
    const boxes = [...p.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
    return {
      short: boxes[1]!.width - plain('뭐'),
      gaps: boxes.slice(1).map((box, i) => box.left - boxes[i]!.right - plain(' ')),
      heights: boxes.map((box) => box.height),
    };
  });
  // A one-syllable word is as wide as its text, and words sit one ordinary space apart.
  expect(Math.abs(layout.short)).toBeLessThan(1);
  expect(layout.gaps).toHaveLength(2);
  for (const gap of layout.gaps) expect(Math.abs(gap)).toBeLessThan(1);
  for (const height of layout.heights) expect(height).toBeGreaterThanOrEqual(48);
});

test('words can be tapped on Home and in the Fix list, and a line choice stays plain', async ({ page }) => {
  await voice(page, true);
  await start(page);
  const at = new Date(2027, 0, 3, 12);
  await put(page, {
    talks: [{ uid: 't', day: '2027-01-03', phraseId: 'p001', used: null }],
    asks: [{ uid: 'a', at, phraseId: 'p001', answer: '나도 좋아!', status: 'open' }],
    fixes: [{ uid: 'f', at, meant: 'made up', said: '', better: '같이 가.', type: 'pronunciation', style: 'C' }],
  });
  await page.reload();
  const card = page.locator('.card', { has: h2(page, 'Did you use it?') });
  await card.locator('button.word').first().click();
  expect(await spoken(page)).toHaveLength(1);
  await screen(page, 'voice-home');

  await btn(page, 'Fix list').click();
  await page.locator('button.word', { hasText: '좋아!' }).click();
  await page.locator('button.word', { hasText: '가.' }).click();
  expect((await spoken(page)).slice(-2)).toEqual(['좋아', '가']);
  await screen(page, 'voice-fixes');

  await page.goto('/?today=2027-01-04&content=fixture');
  await btn(page, 'Short review (5 min)').click();
  for (let i = 0; i < 2; i++) {
    await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
    await page.waitForTimeout(100);
  }
  await openAt(page, 1, { step: 'take' });
  await expect(h1(page, 'Take it with you')).toBeVisible();
  await expect(page.getByRole('radio').first()).toBeVisible();
  await expect(words(page)).toHaveCount(0);
});

test('the note to share matches the saved text, word for word, and works offline', async ({ page, context }) => {
  const plan = readFileSync('tests/data/share-note.md', 'utf8').replace(/\r\n/g, '\n');
  const quoted = plan.split('### A note to share with her\n\n')[1]!.split('\n\n---')[0]!;
  const expected = quoted.replace(/^> (\d\. )?/gm, '').replace(/\*\*/g, '').replace(/\s+/g, '');
  await page.goto('/?content=none');
  await btn(page, 'Skip').click();
  await btn(page, 'Fix list').click();
  await context.setOffline(true);
  const toggle = btn(page, 'A note to share with her');
  const note = page.locator('#share-note');
  await expect(note).toBeHidden();
  await toggle.click();
  await expect(note).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect((await note.textContent())!.replace(/\s+/g, '')).toBe(expected);
  await expect(note.getByRole('listitem')).toHaveCount(3);
  await expect(note.locator('[lang="ko"]')).toHaveText('다시?');
  await screen(page, 'voice-note');
  await toggle.click();
  await expect(note).toBeHidden();
  expect(await rows(page, 'asks')).toEqual([]);
});

test('a slow start says it is opening, then what to try', async ({ page }) => {
  // Another tab of made-up, empty data holds the storage, with a delete waiting that our open queues behind.
  const other = await page.context().newPage();
  await other.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '<p>blank</p>' }));
  await other.goto('/blank');
  await other.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('korean-app', 1);
    open.onsuccess = () => {
      indexedDB.deleteDatabase('korean-app');
      done();
    };
  }));
  await page.goto('/');
  const hint = 'If this stays, close other tabs of this app.';
  await expect(page.getByText('Opening…')).toBeVisible();
  await expect(page.getByText(hint)).toHaveCount(0);
  await expect(page.locator('#app > div > div').getByText(hint)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[aria-live]')).toHaveText(hint);
  await other.close();
  await expect(page.getByText('When will you usually do a lesson?')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.locator('[aria-live]')).toHaveText(''); // the advice doesn't linger for screen readers
});
