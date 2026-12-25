/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { UNITS } from '../src/content';
import { unitPhrases } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { btn, copy, h1, h2, partA, put, rows, screen, shots, voice } from './lesson-helpers';

/** The 38 basics (ids from i17) and the ordered lists that came with them, with the real course on a phone. */

const URL = '/?today=2027-06-01';
const at = new Date(2027, 4, 1, 12);
const row = (unit: number, lesson: number, more: object) => ({
  uid: `u${String(unit).padStart(2, '0')}-l${lesson}`, unit, lesson, startedDay: '2027-05-01', updatedAt: at,
  reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...more,
});
const done = { step: 'done', completedDay: '2027-05-01' };
/** Every lesson before this one, finished, and this one as given. */
async function openAt(page: Page, unit: number, lesson: number, more: object): Promise<void> {
  const before = UNITS.flatMap((u) => [1, 2, 3, 4, 5].map((l) => [u.number, l] as const))
    .filter(([u, l]) => u < unit || (u === unit && l < lesson));
  await put(page, { progress: [...before.map(([u, l]) => row(u, l, done)), row(unit, lesson, more)] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
}

/** Korean that a screen reader would be given as English, and Korean words split over two lines. */
const problems = (page: Page) => page.evaluate(() => {
  const view = document.querySelector('section')!;
  const walk = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
  const unmarked: string[] = [];
  const split: string[] = [];
  while (walk.nextNode()) {
    const node = walk.currentNode as Text;
    if (!/\p{Script=Hangul}/u.test(node.data) || !node.parentElement!.offsetParent) continue;
    if (!node.parentElement!.closest('[lang]')?.matches('[lang="ko"]')) unmarked.push(node.data);
    for (const word of node.data.matchAll(/\p{Script=Hangul}+/gu)) {
      const range = document.createRange();
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) split.push(word[0]);
    }
  }
  return { unmarked, split, over: document.documentElement.scrollWidth - innerWidth };
});
const FINE = { unmarked: [], split: [], over: 0 };

test('the lists of numbers, days, and months are marked as Korean, and keep each word whole', async ({ page }) => {
  await voice(page, true); // Play buttons take room too
  await partA(page, URL, new Date(2027, 5, 1));
  for (const unit of UNITS) {
    for (let seen = 0; seen < (unit.basic ? 2 : 1); seen++) {
      await openAt(page, unit.number, 1, { step: 'new', newIds: [], introPages: seen });
      await expect(page.getByText(`Page ${seen + 1} of`)).toBeVisible();
      for (const width of [320, 360]) {
        await page.setViewportSize({ width, height: 740 });
        if (shots) await page.screenshot({ path: `${shots}/basics-list-${unit.id}-${seen + 1}-${width}.png`, fullPage: true });
        expect(await problems(page), `${unit.id} page ${seen + 1} at ${width}`).toEqual(FINE);
      }
    }
  }
});

test('every new basic and its example is marked, fits, and can be heard a word at a time', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await voice(page, true);
  await partA(page, URL, new Date(2027, 5, 1));
  const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  /** Tap each word of the Korean on screen, and compare what was said. */
  const tapAll = async (korean: string, name: string) => {
    const words = page.locator('section .card').first().getByRole('group', { name: korean, exact: true }).locator('button.word');
    const parts = korean.split(' ');
    await expect(words, name).toHaveText(parts);
    const before = (await spoken()).length;
    for (const word of await words.all()) await word.click();
    expect((await spoken()).slice(before), name).toEqual(parts.map((p) => p.replace(/[\p{P}\p{S}]/gu, '')));
  };
  const added = UNITS.flatMap((unit) => unit.items.filter((i) => Number(i.id.slice(5)) >= 17).map((item) => ({ unit, item })));
  expect(added).toHaveLength(38);
  for (const { unit, item } of added) {
    for (const example of item.kind === 'word' ? [undefined, item.example] : [undefined]) {
      const korean = example?.korean ?? item.korean;
      const name = `${item.id}${example ? ' example' : ''}`;
      await page.setViewportSize({ width: 320, height: 740 });
      await openAt(page, unit.number, item.lesson,
        { step: 'new', newIds: [item.id], introPages: 2, ...(example ? { exampleFor: item.id } : {}) });
      await expect(page.locator('.cue'), name).toHaveText(example?.english ?? item.cue);
      expect(await problems(page), name).toEqual(FINE);
      await page.setViewportSize({ width: 360, height: 740 });
      expect(await problems(page), name).toEqual(FINE);
      await tapAll(korean, name);
      await copy(page);
      await btn(page, 'Check').click();
      await expect(h2(page, 'Matched'), name).toBeVisible();
      await tapAll(korean, `${name}, answered`);
      expect(await problems(page), `${name}, answered`).toEqual(FINE);
    }
  }
  expect(errors).toEqual([]);
});

test('the quick check asks about all 20 items of a full unit, new ones too, and the map counts all 298', async ({ page }) => {
  await partA(page, URL, new Date(2027, 5, 1));
  const unit = UNITS[0]!;
  await btn(page, "Start today's lesson").click();
  await expect(h1(page, 'Quick check')).toBeVisible();
  const cues: string[] = [];
  while (await h1(page, 'Quick check').isVisible()) {
    const cue = page.locator('.cue');
    cues.push(await cue.innerText());
    await btn(page, cues.length === 5 ? 'I can say it' : 'Not yet').click();
    if (cues.length < unit.items.length) await expect(cue).not.toHaveText(cues.at(-1)!);
    else await expect(h1(page, 'Quick check')).toHaveCount(0);
  }
  expect(cues).toEqual(unit.items.map((i) => i.cue));
  // The fifth is new, and is one to confirm by typing.
  const made = (await rows(page, 'cards')).filter((c) => c.phraseId.startsWith('u'));
  expect(made).toMatchObject([{ phraseId: 'u01-i17', confirm: true, mode: 'keyboard' }]);

  await put(page, { settings: [{ key: 'firstUse', value: '2027-01-01' }] });
  await page.goto(URL);
  await btn(page, 'Level map').click();
  await expect(page.getByText('Levels are estimates.')).toBeVisible();
  const cards = await rows(page, 'cards');
  const stage = new Map(cards.map((c) => [c.phraseId, c.stage as string]));
  for (const level of [1, 2]) {
    const stages = [...PHRASES, ...unitPhrases(UNITS)].filter((p) => p.level === level).map((p) => stage.get(p.id) ?? 'new');
    const n = (name: string) => stages.filter((s) => s === name).length;
    await expect(page.locator('.card', { has: h2(page, `Level ${level}`) }).locator('li')).toHaveText(
      [`New${n('new')}`, `Understand${n('understand')}`, `Recall${n('recall')}`, `Used${n('used')}`]);
  }
  const total = (await page.locator('li span:last-child').allInnerTexts()).reduce((sum, text) => sum + Number(text), 0);
  expect(total).toBe(298);
  await screen(page);
});
