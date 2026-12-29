import { expect, test, type Page } from '@playwright/test';
import { btn, h1, h2, rows, screen, voice } from './lesson-helpers';

// The made-up decks (flashcards-fixture.ts) over the made-up units, so nothing here depends on the real words.
const URL = '/?content=fixture&decks=fixture';
/** Korean and English of each made-up colors card. */
const COLORS: Record<string, string> = { '빨강': 'red (test)', '파랑': 'blue (test)', '물': 'water (test)' };

async function open(page: Page): Promise<void> {
  await page.goto(URL);
  await btn(page, 'Skip').click();
  await btn(page, 'Flashcards').click();
  await expect(h1(page, 'Flashcards')).toBeFocused();
}
const deck = async (page: Page, name: string) => {
  await page.getByRole('button', { name: new RegExp(`^${name} \\(`) }).click();
  await expect(h1(page, name)).toBeFocused();
};
const face = (page: Page) => page.locator('.flash');
/** The side that asks. Waiting for it skips the answer still on screen while it saves. */
const front = (page: Page) => page.locator('.flash.asks');
const english = (page: Page) => page.getByLabel('Type it in English');
const hangul = (page: Page) => page.getByLabel('Type it in Korean');
const marks = async (page: Page) =>
  ((await rows(page, 'settings')).find((r) => r.key === 'flashcards')?.value ?? {}) as Record<string, { got: boolean; at: number }>;
const snapshot = async (page: Page) => Object.fromEntries(await Promise.all(
  ['cards', 'reviews', 'lessons', 'talks', 'progress', 'rewards', 'checkState', 'fixes', 'asks', 'items', 'settings']
    .map(async (s) => [s, await rows(page, s)] as const)));

/** Answer the card rightly, with "(test)" left out. Returns the Korean it was. */
async function got(page: Page): Promise<string> {
  const ko = await front(page).innerText();
  await english(page).fill(COLORS[ko]!.replace(' (test)', ''));
  await btn(page, 'Check').click();
  await expect(face(page)).toContainText('Right');
  await expect(btn(page, 'Count mine as right')).toHaveCount(0);
  await btn(page, 'Next').click();
  return ko;
}

test('a round typed each way, with a miss, saves only the first answer and touches nothing else', async ({ page }) => {
  await voice(page, false);
  await open(page);
  await screen(page, 'flash-decks');
  await expect(btn(page, 'Test colors (3 words)')).toBeVisible();
  await expect(btn(page, 'Test verbs (1 word)')).toBeVisible();
  const before = await snapshot(page);

  await deck(page, 'Test colors');
  await expect(page.getByRole('radio', { name: 'Korean to English' })).toBeChecked();
  await screen(page, 'flash-setup');
  await btn(page, 'Start').click();

  // The front: Korean only, with the focus where the answer goes. Nothing happens until something is typed.
  await expect(english(page)).toBeFocused();
  const first = await front(page).innerText();
  await expect(face(page)).not.toContainText('(test)');
  await btn(page, 'Check').click();
  await expect(english(page)).toBeVisible();
  await expect(btn(page, 'Next')).toHaveCount(0);
  await screen(page, 'flash-front');
  await english(page).fill('something else');
  await page.keyboard.press('Enter');
  await expect(face(page)).toBeFocused();
  await expect(face(page)).toContainText('Not quite');
  await expect(face(page)).toContainText('You typed: something else');
  await expect(face(page)).toContainText(COLORS[first]!);
  await expect(page.locator('[aria-live]')).toContainText(`Not quite. ${COLORS[first]!}`);
  await expect(h1(page, 'Test colors')).toBeVisible();
  await screen(page, 'flash-back');
  await page.waitForTimeout(350); // Enter goes on only once the answer has been up for a moment
  await page.keyboard.press('Enter');

  // The other two, then the missed one again.
  await expect(english(page)).toBeFocused();
  const seen = [await got(page), await got(page)];
  expect([first, ...seen].sort()).toEqual(Object.keys(COLORS).sort());
  expect(await got(page)).toBe(first);
  await expect(page.getByText('Round done.')).toBeVisible();
  await expect(h1(page, 'Test colors')).toBeFocused();
  await screen(page, 'flash-done');
  const ke = await marks(page);
  expect(Object.keys(ke).sort()).toEqual(['fc-colors-001:ke', 'fc-colors-002:ke', 'u01-i02:ke']);
  expect(Object.values(ke).filter((m) => !m.got)).toHaveLength(1);

  // English to Korean is tracked on its own.
  await btn(page, 'All decks').click();
  await deck(page, 'Test colors');
  await page.getByRole('radio', { name: 'English to Korean' }).check();
  await btn(page, 'Start').click();
  for (let i = 0; i < 3; i++) {
    const cue = await front(page).innerText();
    const korean = Object.keys(COLORS).find((k) => COLORS[k] === cue)!;
    await expect(hangul(page)).toBeFocused();
    await hangul(page).fill(korean);
    await btn(page, 'Check').click();
    await expect(face(page)).toContainText('Right');
    await expect(face(page).locator('.ko')).toHaveText(korean);
    await btn(page, 'Next').click();
  }
  await expect(page.getByText('Round done.')).toBeVisible();
  const both = await marks(page);
  expect(Object.keys(both)).toHaveLength(6);
  expect(Object.entries(both).filter(([key, m]) => key.endsWith(':ek') && m.got)).toHaveLength(3);

  const after = await snapshot(page);
  for (const [store, list] of Object.entries(after)) {
    expect(list.filter((r) => r.key !== 'flashcards'), store).toEqual(before[store]);
  }
  await page.reload();
  expect(Object.keys(await marks(page))).toHaveLength(6);
});

test('an answer marked wrong can be counted as right, and "I don\'t know" can not', async ({ page }) => {
  await open(page);
  await deck(page, 'Test verbs');
  await btn(page, 'Start').click();
  await btn(page, "I don't know").click();
  await expect(face(page)).toContainText('The answer');
  await expect(face(page)).not.toContainText('You typed');
  await expect(btn(page, 'Count mine as right')).toHaveCount(0);
  await btn(page, 'Next').click();
  // It comes back until it is got, and only the first answer is saved.
  await english(page).fill('dine');
  await btn(page, 'Check').click();
  await btn(page, 'Count mine as right').click();
  await expect(page.getByText('Round done.')).toBeVisible();
  expect((await marks(page))['fc-verbs-001:ke']!.got).toBe(false);
  await btn(page, 'Another round').click();
  await english(page).fill('dine');
  await btn(page, 'Check').click();
  await btn(page, 'Count mine as right').click();
  await expect(page.getByText('Round done.')).toBeVisible();
  expect((await marks(page))['fc-verbs-001:ke']!.got).toBe(true);
});

test('the answer shows the polite form and the note, and Stop leaves the round', async ({ page }) => {
  await open(page);
  await deck(page, 'Test verbs');
  await btn(page, 'Start').click();
  await expect(page.getByText('Polite:')).toHaveCount(0);
  await btn(page, "I don't know").click();
  await expect(face(page)).toContainText('Polite: 먹어요');
  await expect(face(page).locator('[lang="ko"]')).toHaveText(['먹다', '먹어요']);
  await btn(page, 'Stop').click();
  await expect(h1(page, 'Flashcards')).toBeFocused();
  expect(await marks(page)).toEqual({});
});

test('"This sounds off" hides a word from flashcards, and Settings shows it again', async ({ page }) => {
  await open(page);
  await deck(page, 'Test colors');
  await btn(page, 'Start').click();
  const word = await front(page).innerText();
  await btn(page, 'This sounds off').click();
  await expect(page.getByRole('paragraph').filter({ hasText: 'Hidden. You can show it again' })).toBeVisible();
  const rest = [await got(page), await got(page)];
  expect(rest).not.toContain(word);
  await expect(page.getByText('Round done.')).toBeVisible();
  const [item] = await rows(page, 'items');
  expect(item).toMatchObject({ hidden: true });
  expect(item!.id).toMatch(/^fc:/);
  await btn(page, 'All decks').click();
  await expect(btn(page, 'Test colors (2 words)')).toBeVisible();

  await btn(page, 'Home').click();
  await btn(page, 'Settings').click();
  await expect(h2(page, 'Hidden')).toBeVisible();
  await expect(page.getByText(`Flashcards: ${COLORS[word]}`)).toBeVisible();
  await screen(page, 'flash-hidden');
  await btn(page, 'Show again').click();
  await expect(page.getByRole('paragraph').filter({ hasText: 'That word will show again.' })).toBeVisible();
  await expect(btn(page, 'Show again')).toHaveCount(0);
  await btn(page, 'Home').click();
  await btn(page, 'Flashcards').click();
  await expect(btn(page, 'Test colors (3 words)')).toBeVisible();
});

test('a deck with every word hidden can not be started', async ({ page }) => {
  await open(page);
  await deck(page, 'Test verbs');
  await btn(page, 'Start').click();
  await btn(page, 'This sounds off').click();
  await expect(page.getByText('Round done.')).toBeVisible();
  await btn(page, 'Another round').click();
  await expect(page.getByText('Every word here is hidden.')).toBeVisible();
  await expect(btn(page, 'Start')).toHaveCount(0);
});

for (const korean of [true, false]) {
  test(`Play is ${korean ? 'shown only with Korean on screen' : 'left out without a Korean voice'}`, async ({ page }) => {
    await voice(page, korean);
    await open(page);
    const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
    const play = btn(page, 'Play');
    for (const direction of ['Korean to English', 'English to Korean']) {
      await deck(page, 'Test verbs');
      await page.getByRole('radio', { name: direction }).check();
      await btn(page, 'Start').click();
      await expect(play).toBeVisible({ visible: korean && direction === 'Korean to English' });
      await btn(page, "I don't know").click();
      await expect(play).toBeVisible({ visible: korean });
      expect(await spoken()).toEqual([]); // nothing plays on its own
      await btn(page, 'Stop').click();
    }
    if (korean) {
      await deck(page, 'Test verbs');
      // The direction chosen last is still selected.
      await expect(page.getByRole('radio', { name: 'English to Korean' })).toBeChecked();
      await page.getByRole('radio', { name: 'Korean to English' }).check();
      await btn(page, 'Start').click();
      await play.click();
      expect(await spoken()).toEqual(['먹다']);
    }
  });
}
