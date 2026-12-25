/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { createCard, createFixCard } from '../src/schedule';
import { all, btn, h1, h2, put, rows, screen, shots } from './lesson-helpers';

/** Made-up data only. */

const at = (day: string) => `/?today=${day}&content=fixture`;
const then = new Date(2027, 0, 1, 12);
const level = (page: Page, name: string) => page.locator('.card', { has: h2(page, name) });
const lines = (page: Page, name: string) => level(page, name).locator('li');
const shot = async (page: Page, name: string) => {
  if (!shots) return;
  await page.screenshot({ path: `${shots}/map-${name}.png`, fullPage: true });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: `${shots}/map-${name}-dark.png`, fullPage: true });
  await page.emulateMedia({ colorScheme: 'light' });
};

test('the level map opens after 10 unpaused weeks, and counts each visible item once', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(at('2027-01-01'));
  await btn(page, 'Skip').click();
  await btn(page, 'Level map').click();
  await expect(h1(page, 'Level map')).toBeFocused();
  const closed = page.getByText('Your level map opens after your first 10 weeks. Until then, showing up is the goal.');
  await expect(closed).toBeVisible();
  await expect(page.locator('li, .card')).toHaveCount(0);
  await screen(page);
  await shot(page, 'closed');

  const fix = {
    id: 'fix-made-up', group: 0, pattern: 'Fix list', korean: '테스트', cue: 'test', style: 'C', level: 1,
    source: 'Fix list', status: 'unchecked', accepted: [], wrongStyle: [],
  };
  const ones = all.filter((p) => p.level === 1);
  await put(page, {
    items: [{ id: fix.id, phrase: fix }, { id: ones[3]!.id, hidden: true, hiddenAt: 1 }],
    cards: [
      createCard(ones[0]!.id, then, 'understand'), createCard(ones[1]!.id, then, 'recall'),
      createCard(ones[2]!.id, then, 'used'), createCard(ones[3]!.id, then, 'used'),
      createFixCard(fix.id, then), createCard('from-a-newer-build', then, 'used'),
    ],
    // One week paused, so the map opens a week later: March 19 and not March 12.
    settings: [{ key: 'pauses', value: [{ id: 'a', start: '2027-01-05', end: '2027-01-12', updatedAt: 1 }] }],
  });
  const before = await Promise.all(['cards', 'settings', 'items'].map((s) => rows(page, s)));

  await page.goto(at('2027-03-18'));
  await btn(page, 'Level map').click();
  await expect(closed).toBeVisible();

  await page.goto(at('2027-03-19'));
  await expect(btn(page, 'Level map')).toBeVisible(); // the fixture course has loaded
  await context.setOffline(true);
  await btn(page, 'Level map').click();
  await expect(page.getByText('Levels are estimates.')).toBeVisible();
  await expect(closed).toHaveCount(0);
  await expect(page.locator('h2')).toHaveText(
    ['Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5', 'Level 6', 'From her fixes']);
  await expect(lines(page, 'Level 1')).toHaveText([`New${ones.length - 4}`, 'Understand1', 'Recall1', 'Used1']);
  await expect(lines(page, 'From her fixes')).toHaveText(['New0', 'Understand1', 'Recall0', 'Used0']);
  let total = 0;
  for (let n = 1; n <= 6; n++) {
    const card = level(page, `Level ${n}`);
    if (all.some((p) => p.level === n)) {
      for (const text of await card.locator('li span:last-child').allInnerTexts()) total += Number(text);
    } else await expect(card).toContainText('Nothing in the app yet.');
  }
  expect(total).toBe(all.length - 1);
  await expect(page.locator('body')).not.toContainText(/%|score|streak/i);
  await screen(page);
  await shot(page, 'open');
  await btn(page, 'Home').click();
  await expect(btn(page, 'Level map')).toBeVisible();
  expect(await Promise.all(['cards', 'settings', 'items'].map((s) => rows(page, s)))).toEqual(before);
  expect(errors).toEqual([]);
});

test('a level with everything hidden says so, and Home lists its buttons in order', async ({ page }) => {
  await page.goto(at('2027-01-01'));
  await btn(page, 'Skip').click();
  const fix = {
    id: 'fix-made-up', group: 0, pattern: 'Fix list', korean: '테스트', cue: 'test', style: 'C', level: 1,
    source: 'Fix list', status: 'unchecked', accepted: [], wrongStyle: [],
  };
  const top = Math.max(...all.map((p) => p.level));
  await put(page, {
    items: [{ id: fix.id, phrase: fix, hidden: true, hiddenAt: 1 },
      ...all.filter((p) => p.level === top).map((p) => ({ id: p.id, hidden: true, hiddenAt: 1 }))],
    rewards: [{ uid: 'lesson:u01-l1', at: then, day: '2027-01-01', kind: 'earned', cents: 300 }],
  });
  await page.goto(at('2027-03-19'));
  await expect(btn(page, 'Level map')).toBeVisible();
  const names = await page.locator('section > button').allInnerTexts();
  expect(names.filter((n) => ['Coffee fund', 'Fix list', 'Level map', 'Settings'].includes(n)))
    .toEqual(['Coffee fund', 'Fix list', 'Level map', 'Settings']);
  await btn(page, 'Level map').click();
  const hidden = 'Everything here is hidden. You can show it again in Settings.';
  for (const name of [`Level ${top}`, 'From her fixes']) {
    await expect(level(page, name).locator('p')).toHaveText(hidden);
    await expect(lines(page, name)).toHaveCount(0);
  }
  for (let n = 1; n <= 6; n++) {
    if (!all.some((p) => p.level === n)) await expect(level(page, `Level ${n}`).locator('p')).toHaveText('Nothing in the app yet.');
  }
  expect(all.some((p) => p.level === 6), 'a level with no items is still checked').toBe(false);
  await screen(page);
});
