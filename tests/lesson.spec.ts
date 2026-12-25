/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { UNITS } from '../src/content';
import { createCard } from '../src/schedule';
import { btn, h1, h2, screen, voice, rows, put, partA, resume, phraseOfCue, spell, copy, finish, count, progress, type Row } from './lesson-helpers';

test('lesson 1 with the skip-ahead check, resumed at every step, then lesson 2', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await voice(page, false);
  await partA(page, '/?today=2027-01-04&content=fixture', new Date(2027, 0, 4));

  await expect(page.getByText('Unit 1: Introductions · Lesson 1 of 5')).toBeVisible();
  await expect(btn(page, "Start today's review")).toBeHidden();
  await expect(btn(page, 'Starting check')).toBeHidden();
  await screen(page, '01-home');
  await btn(page, "Start today's lesson").click();

  // The check: cue only, no Korean.
  await expect(h1(page, 'Quick check')).toBeFocused();
  await expect(page.locator('.cue')).toHaveText('cue for u01-i01');
  await expect(page.locator('.ko')).toHaveCount(0);
  await screen(page, '02-check');
  await btn(page, 'I can say it').click();
  await expect(page.locator('.cue')).toHaveText('cue for u01-i02');
  await resume(page);
  await expect(page.locator('.cue')).toHaveText('cue for u01-i02');
  for (const id of ['i02', 'i03', 'i04', 'i05', 'i06', 'i07', 'i08', 'i09', 'i10', 'i11', 'i12', 'i13', 'i14', 'i15', 'i16', 'i17']) {
    await expect(page.locator('.cue')).toContainText('cue for u01-');
    const cue = await page.locator('.cue').innerText();
    await btn(page, cue === 'cue for u01-i04' ? 'I can say it' : 'Not yet').click();
    await expect(page.getByText(cue, { exact: true }), id).toBeHidden();
  }

  // Review: an answer on screen survives a reload, and is saved once.
  await expect(h1(page, 'Review')).toBeVisible();
  const confirmed = (await rows(page, 'cards')).filter((c) => c.confirm).map((c) => c.phraseId);
  expect(confirmed).toEqual(['u01-i01', 'u01-i04']);
  const first = await phraseOfCue(page);
  await screen(page, '03-review');
  await resume(page);
  await expect(page.locator('.cue')).toHaveText(first.cue);
  await spell(page, first.korean);
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await screen(page, '04-review-answer');
  expect(await count(page, 'reviews')).toBe(0);
  await resume(page);
  await expect(h2(page, 'Matched')).toBeVisible();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  expect(await count(page, 'reviews')).toBe(1);
  await resume(page);
  await expect(page.locator('.cue')).not.toHaveText(first.cue);
  await btn(page, "I don't know").click();
  await expect(h2(page, "Here's the answer")).toBeVisible(); // saved before it is shown
  await resume(page);
  await expect(h2(page, "Here's the answer")).toBeVisible();
  await btn(page, 'Next').click();

  // New: one page for each explanation, the basic first in Unit 1, then a word, its example, another word, and a phrase.
  await expect(h1(page, 'New')).toBeVisible();
  expect(await count(page, 'reviews')).toBe(2);
  expect((await progress(page, 'u01-l1')).newIds).toEqual(['u01-i02', 'u01-i03', 'u01-i05']);
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await expect(h2(page, 'Word order')).toBeVisible();
  await expect(h2(page, 'Topic and subject')).toBeHidden();
  await expect(page.locator('.intro')).toHaveCount(0);
  await screen(page, '05a-new-basic-page');
  await btn(page, 'Next').click();
  await expect(h2(page, 'Topic and subject')).toBeVisible();
  await resume(page);
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await screen(page, '05b-new-pattern-page');
  await btn(page, 'Next').click();
  await expect(page.getByText('Item 1 of 3')).toBeVisible();
  await resume(page);
  await expect(page.getByText('Item 1 of 3')).toBeVisible();
  await expect(btn(page, "I don't know")).toBeHidden();
  await screen(page, '05c-new-word');

  // The Korean is hidden once building starts, and can be shown again.
  const word = page.locator('.intro p.ko');
  await expect(word).toBeVisible();
  await expect(btn(page, 'Show it again')).toBeHidden();
  await spell(page, '물');
  await expect(word).toBeHidden();
  await screen(page, '05d-new-word-hidden');
  await btn(page, 'Show it again').click();
  await expect(word).toBeVisible();
  await btn(page, 'Clear').click();
  await copy(page);
  await expect(word).toBeHidden();
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible(); // saved before it is shown
  await resume(page);
  await expect(h2(page, 'Matched')).toBeVisible();
  await screen(page, '06-new-answer');
  await btn(page, 'Next').click();
  await expect(page.getByText(/^Now in a phrase/)).toBeVisible();
  expect(await count(page, 'reviews')).toBe(3);
  await resume(page);
  await expect(page.getByText(/^Now in a phrase/)).toBeVisible();
  await screen(page, '07-new-example');
  await copy(page);
  await btn(page, 'Check').click();
  await expect(btn(page, 'Mine may be right')).toBeHidden();
  await btn(page, 'Next').click();
  await expect(page.getByText('Item 2 of 3')).toBeVisible();
  expect(await count(page, 'reviews')).toBe(3); // the example is practice

  // Two syllables join with no space between them.
  await copy(page);
  await btn(page, 'Check').click();
  await expect(h2(page, 'Matched')).toBeVisible();
  await expect(page.getByText('Correct spacing')).toBeHidden();
  await expect(page.locator('.card p.ko').last()).toHaveText('학생');
  await btn(page, 'Next').click();
  await copy(page);
  await btn(page, 'Check').click();
  await btn(page, 'Next').click();

  await expect(page.getByText('Item 3 of 3')).toBeVisible();
  await spell(page, '만나서 정말 반가워.', true);
  await btn(page, 'Check').click();
  await expect(h2(page, 'Not matched')).toBeVisible();
  await btn(page, 'Mine may be right').click();

  // Read and listen: the sound rule, hidden English, and two questions with no count.
  await expect(h1(page, 'Read')).toBeVisible();
  expect(await count(page, 'asks')).toBe(1);
  expect(await count(page, 'reviews')).toBe(4);
  await expect(h2(page, 'Sound rule: Linking')).toBeVisible();
  await expect(h2(page, 'Test reading 1')).toBeHidden();
  await screen(page, '08a-sound-rule');
  await resume(page);
  await btn(page, 'Next').click();
  await expect(h2(page, 'Test reading 1')).toBeVisible();
  await expect(h2(page, 'Sound rule: Linking')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(0); // no Korean voice
  await expect(page.getByText("I'm at home.")).toBeHidden();
  await btn(page, 'Show English').click();
  await expect(page.getByText("I'm at home.")).toBeVisible();
  await btn(page, 'Hide English').click();
  await expect(page.getByText("I'm at home.")).toBeHidden();
  await btn(page, 'Nobody').click();
  const wrong = btn(page, '✗ Nobody (your pick, not right)');
  await expect(wrong).toBeDisabled();
  await expect(btn(page, '✓ The speaker (right answer)')).toBeVisible();
  await expect(page.getByText('Not quite. The right answer has a ✓.')).toBeVisible();
  await resume(page);
  await expect(wrong).toBeDisabled();
  await expect(btn(page, 'Today')).toBeEnabled();
  await btn(page, 'Today').click();
  await expect(btn(page, '✓ Today (your pick, right)')).toBeVisible();
  await screen(page, '08-read');
  await btn(page, 'Next').click();

  // Take it with you, and the way to the Fix list and back.
  await expect(h1(page, 'Take it with you')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await expect(btn(page, 'Done')).toBeDisabled();
  await screen(page, '09-take');
  await btn(page, 'Add something she fixed').click();
  await expect(h1(page, 'Fix list')).toBeVisible();
  await screen(page, '10-fixes-from-lesson');
  await page.getByLabel('What you meant').fill('Test fix.');
  await page.getByLabel('What she said').fill('우산 챙겼어?');
  await btn(page, 'Save').click();
  await expect(page.getByText('Saved. It comes up for review tomorrow.').first()).toBeVisible();
  await btn(page, "Back to today's lesson").click();
  await resume(page);
  await expect(h1(page, 'Take it with you')).toBeVisible();
  expect(await count(page, 'rewards')).toBe(0);
  await page.getByRole('radio').first().check();
  await btn(page, 'Done').click();

  await expect(page.getByText('Lesson done. $3 added to your coffee fund.').first()).toBeVisible();
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  await expect(btn(page, "Start today's lesson")).toBeHidden();
  await screen(page, '11-home-done');
  await page.reload();
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  expect(await count(page, 'rewards')).toBe(1);
  expect(await count(page, 'talks')).toBe(1);
  expect((await rows(page, 'lessons')).map((l) => l.day)).toEqual(['2027-01-04']);

  // Lesson 2, the next day, with the internet off and a Korean voice.
  await voice(page, true);
  await page.goto('/?today=2027-01-05&content=fixture');
  await expect(page.getByText('Unit 1: Introductions · Lesson 2 of 5')).toBeVisible();
  await expect(h2(page, 'Did you use it?')).toBeVisible();
  await screen(page, '12-home-lesson-2');
  await context.setOffline(true);
  await btn(page, "Start today's lesson").click();

  // Typed confirm cards: Enter during composition does nothing, and spacing is corrected, not marked wrong.
  await expect(h1(page, 'Review')).toBeVisible();
  let typed = 0;
  for (let i = 0; i < 20 && await h1(page, 'Review').isVisible(); i++) {
    const input = page.getByLabel('Type it in Korean');
    if (await input.isVisible()) {
      const phrase = await phraseOfCue(page);
      await input.fill(phrase.korean.replace(/ /g, ''));
      await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
      await input.dispatchEvent('keydown', { key: 'Enter', keyCode: 229 });
      await page.waitForTimeout(150);
      await expect(input).toBeVisible();
      if (!typed++) await screen(page, '13-review-typing');
      await input.press('Enter');
      await expect(h2(page, 'Matched')).toBeVisible();
      if (phrase.korean.includes(' ')) await expect(page.getByText('Correct spacing')).toBeVisible();
    } else await btn(page, "I don't know").click();
    await btn(page, 'Next').click();
    await page.waitForTimeout(100);
  }
  expect(typed).toBeGreaterThanOrEqual(2);

  await expect(h1(page, 'New')).toBeVisible();
  await expect(h2(page, 'Topic and subject')).toBeHidden();
  await btn(page, 'Show the pattern').click();
  await expect(h2(page, 'Topic and subject')).toBeVisible();
  await screen(page, '14-new-show-pattern');
  await btn(page, 'Hide the pattern').click();
  const said = () => page.evaluate(() => [...(window as unknown as { spoken: string[] }).spoken]);
  const sofar = await said(); // the answers so far were read out
  const shown = (await page.locator('.intro p.ko').textContent())!;
  await btn(page, 'Play').click();
  expect(await said()).toEqual([...sofar, shown]);
  const picks: string[] = (await progress(page, 'u01-l2')).newIds;
  expect(picks).toEqual(['u01-i06', 'u01-i07', 'u01-i12', 'u01-i13']);
  await copy(page);
  await btn(page, 'Check').click();
  await btn(page, 'This sounds off').click();
  await expect(page.getByText('Item 2 of 4')).toBeVisible();
  expect((await rows(page, 'items')).filter((i) => i.hidden).map((i) => i.id)).toEqual(['u01-i06']);

  // Stop counts as showing up, and pays nothing.
  await btn(page, 'Stop').click();
  await expect(btn(page, 'Continue lesson')).toBeVisible();
  await expect(page.locator('[aria-current="date"]')).toContainText('Done');
  expect(await count(page, 'rewards')).toBe(1);
  await btn(page, 'Continue lesson').click();
  await expect(page.getByText('Item 2 of 4')).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await copy(page);
    await btn(page, 'Check').click();
    await btn(page, 'Next').click();
  }
  await expect(h1(page, 'Read and listen')).toBeVisible();
  await expect(h2(page, 'Sound rule: Linking')).toBeHidden();
  await expect(page.locator('section p.ko')).toHaveCount(0); // heard first
  await btn(page, 'Read along').click();
  await btn(page, 'Read alone').click();
  await page.getByRole('button', { name: 'Play' }).first().click();
  expect(await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.at(-1))).toBe('오늘 뭐 해?');
  await screen(page, '15-read-with-play');
  await btn(page, 'Next').click();
  await btn(page, 'Skip today').click();
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  expect(await count(page, 'rewards')).toBe(2);
  expect(await count(page, 'talks')).toBe(1);
  expect(errors).toEqual([]);
});

test('a lesson across midnight marks both days, and completes once', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(2027, 0, 4, 23, 58) });
  await partA(page, '/?content=fixture', new Date(2027, 0, 4));
  await btn(page, "Start today's lesson").click();
  await btn(page, 'Not yet').click();
  await expect(page.locator('.cue')).toHaveText('cue for u01-i02');
  await page.clock.setSystemTime(new Date(2027, 0, 5, 0, 1));
  await btn(page, 'Not yet').click();
  await expect(page.locator('.cue')).toHaveText('cue for u01-i03');
  await finish(page);
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  expect((await rows(page, 'lessons')).map((l) => l.day).sort()).toEqual(['2027-01-04', '2027-01-05']);
  expect(await rows(page, 'rewards')).toMatchObject([{ uid: 'lesson:u01-l1', day: '2027-01-05', cents: 300 }]);
  expect(await progress(page, 'u01-l1')).toMatchObject({ startedDay: '2027-01-04', completedDay: '2027-01-05' });
  expect(errors).toEqual([]);
});

test('Review after midnight uses the new day, and stopping alone does not count one', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 4, 23, 58) });
  await partA(page, '/?content=fixture', new Date(2027, 0, 4));
  await btn(page, 'Short review (5 min)').click();
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  await page.clock.setSystemTime(new Date(2027, 0, 5, 0, 1));
  await btn(page, 'Stop').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
  expect((await rows(page, 'lessons')).map((l) => l.day)).toEqual(['2027-01-04']);

  await page.clock.setSystemTime(new Date(2027, 0, 5, 23, 59));
  await page.reload();
  await btn(page, 'Short review (5 min)').click();
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeVisible();
  await page.clock.setSystemTime(new Date(2027, 0, 6, 0, 1));
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(h1(page, 'Korean App')).toBeVisible();
  expect((await rows(page, 'lessons')).map((l) => l.day)).toEqual(['2027-01-04', '2027-01-05', '2027-01-06']);
});

test('a real Unit 1 lesson, from Home to the coffee fund', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await partA(page, '/?today=2027-01-04', new Date(2027, 0, 4));
  await expect(page.getByText(`Unit 1: ${UNITS[0]!.theme} · Lesson 1 of 5`)).toBeVisible();
  await btn(page, "Start today's lesson").click();
  await expect(h1(page, 'Quick check')).toBeVisible();
  await screen(page, '16-unit1-check');
  for (let i = 0; i < 40 && await h1(page, 'Quick check').isVisible(); i++) {
    await btn(page, 'Not yet').click();
    await page.waitForTimeout(100);
  }
  while (await h1(page, 'Review').isVisible()) {
    const unknown = btn(page, "I don't know");
    await (await unknown.isVisible() ? unknown : btn(page, 'Next')).click();
    await page.waitForTimeout(100);
  }
  await expect(h1(page, 'New')).toBeVisible();
  await btn(page, 'Next').click();
  await btn(page, 'Next').click();
  await expect(page.getByText('Item 1 of 5')).toBeVisible();
  await screen(page, '17-unit1-new');
  await finish(page);
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  const cards = (await rows(page, 'cards')).filter((c) => c.phraseId.startsWith('u01-'));
  expect(cards.map((c) => c.phraseId)).toEqual(
    UNITS[0]!.items.filter((i) => i.lesson === 1).map((i) => i.id).slice(0, 5));
  expect(await count(page, 'rewards')).toBe(1);
  expect(errors).toEqual([]);
});

test('someone partway through Unit 3 keeps everything, and gets the new Unit 1 and 2 basics next', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await partA(page, '/?today=2027-06-01', new Date(2027, 5, 1));
  const at = new Date(2027, 4, 1, 12);
  const isNew = (id: string) => Number(id.slice(5)) >= 17;
  const past = (unit: number, lesson: number) => unit < 3 || (unit === 3 && lesson < 3);
  const old = UNITS.flatMap((u) => u.items.filter((i) => !isNew(i.id) && past(u.number, i.lesson))).map((i) => i.id);
  expect(old).toHaveLength(40);
  const cards = old.map((id) => {
    const made = createCard(id, at, 'understand', 'keyboard');
    return { ...made, introducedAt: at, fsrs: { ...made.fsrs, due: new Date(2028, 0, 1) } };
  });
  const finished = [1, 2, 3].flatMap((u) => [1, 2, 3, 4, 5].filter((l) => past(u, l)).map((l) => ({
    uid: `u0${u}-l${l}`, unit: u, lesson: l, step: 'done', startedDay: '2027-05-01', completedDay: '2027-05-01', updatedAt: at,
    reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {},
  })));
  await put(page, {
    cards, progress: finished,
    reviews: old.map((id, i) => ({ id: i + 1, uid: `old-review-${i}`, phraseId: id, at, correct: true, mode: 'keyboard', answer: 'x' })),
    rewards: finished.map((p) => ({ uid: `lesson:${p.uid}`, at, day: '2027-05-01', kind: 'earned', cents: 300 })),
  });
  await page.reload();
  const before = { cards: await rows(page, 'cards'), reviews: await rows(page, 'reviews'), rewards: await rows(page, 'rewards') };
  await expect(page.getByText(`Unit 3: ${UNITS[2]!.theme} · Lesson 3 of 5`)).toBeVisible();
  await btn(page, "Start today's lesson").click();
  await expect(h1(page, 'Review')).toBeVisible();
  await finish(page);
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();

  const basics = ['u01-i17', 'u01-i18', 'u01-i19', 'u01-i20', 'u02-i17'];
  expect((await progress(page, 'u03-l3')).newIds).toEqual(basics);
  const after = { cards: await rows(page, 'cards'), reviews: await rows(page, 'reviews'), rewards: await rows(page, 'rewards') };
  const ofUnits = (list: Row[]) => list.filter((c) => old.includes(c.phraseId));
  expect(ofUnits(after.cards)).toEqual(ofUnits(before.cards));
  expect(ofUnits(after.cards)).toHaveLength(40);
  expect(after.cards.map((c) => c.phraseId)).toEqual(expect.arrayContaining([...before.cards.map((c) => c.phraseId), ...basics]));
  expect(after.cards).toHaveLength(before.cards.length + 5);
  expect(after.reviews.slice(0, before.reviews.length)).toEqual(before.reviews);
  expect(before.rewards).toHaveLength(12);
  expect(after.rewards.filter((r) => r.uid !== 'lesson:u03-l3')).toEqual(before.rewards);
  expect(after.rewards).toHaveLength(13);
  expect(errors).toEqual([]);
});

/** A lesson of the made-up unit, opened at a given point. */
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

const hiddenIds = async (page: Page) => (await rows(page, 'items')).filter((i) => i.hidden).map((i) => i.id).sort();
const HIDDEN = 'Hidden. You can show it again in Settings.';
const hiddenCard = (page: Page) => page.locator('section .card', { hasText: HIDDEN });

test('This sounds off hides a whole reading, and Settings shows it again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await voice(page, true);
  await partA(page, '/?today=2027-01-04&content=fixture', new Date(2027, 0, 4));
  await openAt(page, 1, { step: 'read', ruleSeen: true });

  await btn(page, 'Skip to reading').click();
  await btn(page, 'Show English').click();
  await btn(page, 'Nobody').click();
  await expect(page.getByText('Not quite. The right answer has a ✓.')).toBeVisible();
  await expect(btn(page, 'This sounds off')).toHaveCount(1); // one for the whole block
  await screen(page, '18-reading-sounds-off');
  const before = await progress(page, 'u01-l1');
  await btn(page, 'This sounds off').click();

  const gone = async () => {
    await expect(h2(page, 'Test reading 1')).toBeVisible();
    await expect(hiddenCard(page)).toBeVisible();
    await expect(page.locator('section .ko')).toHaveCount(0);
    await expect(h2(page, 'Two questions')).toHaveCount(0);
    for (const name of ['Show English', 'Hide English', 'Play', 'This sounds off', 'Today']) {
      await expect(btn(page, name)).toHaveCount(0);
    }
  };
  await gone();
  await expect(hiddenCard(page)).toBeFocused();
  await expect(page.locator('[aria-live]')).toHaveText(HIDDEN);
  expect(await hiddenIds(page)).toEqual(['text:u01-read-1']);
  expect(await progress(page, 'u01-l1')).toEqual(before); // the lesson itself is untouched
  await screen(page, '19-reading-hidden');
  await resume(page);
  await gone();
  await btn(page, 'Next').click();
  await expect(h1(page, 'Take it with you')).toBeVisible();

  await btn(page, 'Stop').click();
  await btn(page, 'Settings').click();
  await expect(page.getByText('Unit 1 · Lesson 1 reading: Test reading 1')).toBeVisible();
  await screen(page, '20-settings-hidden-text');
  await btn(page, 'Show again').click();
  await expect(page.getByText('That text will show again.').first()).toBeVisible();
  await expect(btn(page, 'Show again')).toHaveCount(0);
  await expect(page.getByText('None.', { exact: true })).toBeVisible();
  expect(await hiddenIds(page)).toEqual([]);

  await btn(page, 'Home').click();
  await openAt(page, 1, { step: 'read', ruleSeen: true });
  await btn(page, 'Skip to reading').click();
  await expect(btn(page, 'Show English')).toBeVisible();
  await expect(h2(page, 'Two questions')).toBeVisible();
  expect(errors).toEqual([]);
});

test('This sounds off on an explanation or the sound rule leaves the lesson going', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await voice(page, true);
  await partA(page, '/?today=2027-01-04&content=fixture', new Date(2027, 0, 4));

  // Lesson 1's explanation pages: the hidden one keeps its place.
  await openAt(page, 1, { step: 'new', newIds: ['u01-i02'] });
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await screen(page, '21-explanation-sounds-off');
  await btn(page, 'This sounds off').click();
  await expect(h2(page, 'Word order')).toBeVisible();
  await expect(hiddenCard(page)).toBeFocused();
  await expect(page.getByText('The verb comes last.')).toHaveCount(0);
  await screen(page, '22-explanation-hidden');
  await resume(page);
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await expect(hiddenCard(page)).toBeVisible();
  await btn(page, 'Next').click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByText('Test explanation.')).toBeVisible();
  await btn(page, 'Next').click();
  await expect(page.getByText('Item 1 of 1')).toBeVisible();
  expect(await hiddenIds(page)).toEqual(['text:u01-basic']);

  // The sound rule, before the reading, which stays.
  await openAt(page, 1, { step: 'read' });
  await expect(h2(page, 'Sound rule: Linking')).toBeVisible();
  await btn(page, 'This sounds off').click();
  await expect(hiddenCard(page)).toBeFocused();
  await expect(page.locator('section .ko')).toHaveCount(0);
  await screen(page, '23-rule-hidden');
  await resume(page);
  await expect(hiddenCard(page)).toBeVisible();
  await btn(page, 'Next').click();
  await btn(page, 'Skip to reading').click();
  await expect(btn(page, 'Show English')).toBeVisible();
  expect(await hiddenIds(page)).toEqual(['text:u01-basic', 'text:u01-rule']);

  // The pattern under a new item: Next explanation keeps the focus, not This sounds off.
  await openAt(page, 2, { step: 'new', newIds: [] });
  await btn(page, 'Show the pattern').click();
  await expect(h2(page, 'Topic and subject')).toBeVisible();
  await btn(page, 'Next explanation').click();
  await expect(h2(page, 'Word order')).toBeVisible();
  await expect(btn(page, 'Next explanation')).toBeFocused();
  await expect(hiddenCard(page)).toBeVisible(); // hidden on its lesson 1 page
  await btn(page, 'Next explanation').click();
  await expect(btn(page, 'Next explanation')).toBeFocused();
  await btn(page, 'This sounds off').click();
  await expect(hiddenCard(page)).toBeFocused();
  await screen(page, '24-pattern-hidden');
  await btn(page, 'Next explanation').click();
  await btn(page, 'Next explanation').click();
  await expect(h2(page, 'Topic and subject')).toBeVisible();
  await expect(hiddenCard(page)).toBeVisible();
  expect(await hiddenIds(page)).toEqual(['text:u01-basic', 'text:u01-pattern', 'text:u01-rule']);

  await btn(page, 'Stop').click();
  await btn(page, 'Settings').click();
  for (const label of ['Explanation: Word order', 'Explanation: Topic and subject', 'Sound rule: Linking']) {
    await expect(page.getByText(`Unit 1 · ${label}`)).toBeVisible();
  }
  await screen(page);
  expect(errors).toEqual([]);
});

for (const unit of UNITS) test(`${unit.id}: explanations, readings, and new items fit the phone`, async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await voice(page, true); // Play buttons take room too
  await partA(page, '/?today=2027-06-01', new Date(2027, 5, 1));
  const at = new Date(2027, 4, 1, 12);
  const row = (unit: number, lesson: number, more: object) => ({
    uid: `u${String(unit).padStart(2, '0')}-l${lesson}`, unit, lesson, startedDay: '2027-05-01', updatedAt: at,
    reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...more,
  });
  const done = { step: 'done', completedDay: '2027-05-01' };
  // The units before this one are finished.
  await put(page, {
    progress: UNITS.filter((u) => u.number < unit.number)
      .flatMap((u) => [1, 2, 3, 4, 5].map((l) => row(u.number, l, done))),
  });
  for (const lesson of [1, 2, 3, 4] as const) {
    const name = `${unit.id}-l${lesson}`;
    await put(page, { progress: [row(unit.number, lesson, { step: 'read', picks: { 0: 0, 1: 0 } })] });
    await page.reload();
    await btn(page, 'Continue lesson').click();
    await expect(h1(page, 'Read and listen'), name).toBeVisible();
    if (lesson === 1 && unit.soundRule) {
      await screen(page, `rule-${unit.id}`);
      await btn(page, 'Next').click();
    }
    await btn(page, 'Show English').click();
    await screen(page, lesson === 1 ? `read-${unit.id}` : undefined);

    if (lesson === 1) {
      const pages = unit.basic ? 2 : 1;
      for (let seen = 0; seen < pages; seen++) {
        await put(page, { progress: [row(unit.number, lesson, { step: 'new', newIds: [], introPages: seen })] });
        await page.reload();
        await btn(page, 'Continue lesson').click();
        await expect(page.getByText(`Page ${seen + 1} of ${pages}`)).toBeVisible();
        await expect(btn(page, 'Next')).toBeVisible();
        await screen(page, `explain-${unit.id}-${seen + 1}`);
      }
    }

    // Every new item of the lesson.
    for (const item of unit.items.filter((i) => i.lesson === lesson)) {
      await put(page, { progress: [row(unit.number, lesson, { step: 'new', newIds: [item.id], introPages: 2 })] });
      await page.reload();
      await btn(page, 'Continue lesson').click();
      await expect(page.getByText('Item 1 of 1'), item.id).toBeVisible();
      await screen(page);
      // A word's card, tiles, and Check fit without scrolling.
      const bottom = async () => (await btn(page, 'Check').boundingBox())!.y + (await btn(page, 'Check').boundingBox())!.height;
      if (item.kind === 'word') expect(await bottom(), `${item.id} needs scrolling`).toBeLessThanOrEqual(740);
      await copy(page);
      if (item.kind === 'word') expect(await bottom(), `${item.id} needs scrolling when built`).toBeLessThanOrEqual(740);
      await screen(page);
      await btn(page, 'Show the pattern').click();
      await screen(page);
    }
    await put(page, { progress: [row(unit.number, lesson, done)] });
  }
  await put(page, { progress: [row(unit.number, 5, { step: 'read' })] });
  await page.reload();
  await btn(page, 'Continue lesson').click();
  await screen(page); // listening, then reading along, then alone
  await btn(page, 'Read along').click();
  await screen(page);
  await btn(page, 'Read alone').click();
  await btn(page, 'Show English').click();
  await screen(page);
  await put(page, { progress: [row(unit.number, 5, done)] });
  expect(errors).toEqual([]);
});
