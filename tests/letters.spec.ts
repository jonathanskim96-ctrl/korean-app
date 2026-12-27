import { expect, test, type Page } from '@playwright/test';
import { btn, h1, h2, shots, voice } from './lesson-helpers';

// Overrides use the database korean-app-test, and have no sync.
const URL = '/?course=fixture&practice=1';

async function open(page: Page, url = URL): Promise<void> {
  await voice(page, false); // no Korean voice, whatever this computer has
  await page.goto(url);
  const skip = btn(page, 'Skip');
  const practice = btn(page, 'Letter practice');
  await expect(skip.or(practice)).toBeVisible();
  if (await skip.isVisible()) await skip.click();
  await practice.click();
  await expect(h1(page, 'Letter practice')).toBeVisible();
}

/** Every database and its rows, and local storage. */
const stored = (page: Page) => page.evaluate(async () => {
  const databases: Record<string, string> = {};
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open(name!);
      open.onsuccess = () => done(open.result);
    });
    const rows = await Promise.all([...db.objectStoreNames].map((store) => new Promise<unknown>((done) => {
      const get = db.transaction(store).objectStore(store).getAll();
      get.onsuccess = () => done([store, get.result]);
    })));
    databases[name!] = JSON.stringify([db.version, rows]);
    db.close();
  }
  return { databases, local: { ...localStorage } };
});

const KEYS: Record<string, string> = { 아: 'ㅇㅏ', 이: 'ㅇㅣ', 오: 'ㅇㅗ', 우: 'ㅇㅜ' };
const key = (page: Page, name: string) => page.getByRole('group', { name: 'Korean keyboard' })
  .getByRole('button', { name, exact: true });
const typed = (page: Page) => page.locator('.kb-text');
const asked = (page: Page) => page.locator('.target').first().locator('.ko').innerText();

/** No sideways scroll, nothing under 48 px tall, and no key off the screen. */
async function fits(page: Page, width: number): Promise<void> {
  const problems = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    bad: [...document.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent).filter((b) => {
      const r = b.getBoundingClientRect();
      return r.height < 48 || r.left < 0 || r.right > innerWidth || b.scrollWidth > b.clientWidth + 1;
    }).map((b) => b.textContent),
  }));
  expect(problems, `at ${width}`).toEqual({ over: 0, bad: [] });
}

test('the keyboard fits a phone, shows only taught letters, and practice saves nothing', async ({ page }) => {
  await open(page);
  const before = await stored(page);
  expect(Object.keys(before.databases)).toContain('korean-app-test');
  expect(Object.keys(before.databases)).not.toContain('korean-app');

  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await fits(page, width);
  }
  await page.setViewportSize({ width: 360, height: 740 });
  const top = page.locator('.kb-row').first().locator('button');
  await expect(top).toHaveCount(10);
  expect(new Set(await top.evaluateAll((all) => all.map((b) => b.getBoundingClientRect().top))).size).toBe(1);
  if (shots) await page.screenshot({ path: `${shots}/letters-keyboard.png`, fullPage: true });

  // Only ㅇ ㅏ ㅣ ㅗ ㅜ are taught.
  await expect(page.locator('.kb-row button.ko:enabled')).toHaveText(['ㅇ', 'ㅗ', 'ㅏ', 'ㅣ', 'ㅜ']);
  await expect(page.locator('.kb-row button.ko:disabled')).toHaveCount(21);
  await expect(btn(page, 'Shift')).toBeDisabled();

  // With no voice, the syllable is shown to copy.
  const first = await asked(page);
  for (const letter of KEYS[first]!) await key(page, letter).click();
  await expect(typed(page)).toHaveText(first);
  await btn(page, 'Erase').click();
  await expect(typed(page)).toHaveText('ㅇ');
  await key(page, KEYS[first]![1]!).click();
  await btn(page, 'Check').click();
  await expect(h2(page, "That's it")).toBeVisible();
  await btn(page, 'Next').click();
  expect(await asked(page)).not.toBe(first);

  // Tiles, with a wrong answer.
  await btn(page, 'Letter tiles').click();
  await expect(btn(page, 'Letter tiles')).toHaveAttribute('aria-pressed', 'true');
  await fits(page, 360);
  const second = await asked(page);
  const tiles = page.getByRole('group', { name: 'Letter tiles' }).getByRole('button');
  expect(await tiles.count()).toBeGreaterThan(2);
  await tiles.filter({ hasText: KEYS[second]![1]! }).click();
  await btn(page, 'Check').click();
  await expect(h2(page, 'Not quite')).toBeVisible();
  await expect(page.getByText('Copy this syllable')).toBeHidden(); // the answer is shown once
  if (shots) await page.screenshot({ path: `${shots}/letters-wrong.png`, fullPage: true });
  await btn(page, 'Next').click();
  const third = await asked(page);
  for (const letter of KEYS[third]!) await tiles.filter({ hasText: letter }).click();
  await expect(page.locator('.built-text')).toHaveText(third);
  if (shots) await page.screenshot({ path: `${shots}/letters-tiles.png`, fullPage: true });
  await btn(page, 'Check').click();
  await expect(h2(page, "That's it")).toBeVisible();

  await btn(page, 'Home').click();
  await expect(btn(page, 'Letter practice')).toBeVisible();
  expect(await stored(page)).toEqual(before);
});

test('a computer keyboard types taught letters only, and Enter checks and goes on', async ({ page }) => {
  await open(page);
  // ㄱ, ㅂ, and ㅃ aren't taught, by either the physical key or the letter.
  for (const press of ['KeyR', 'KeyQ', 'Shift+KeyQ']) await page.keyboard.press(press);
  await expect(typed(page)).toHaveText('');
  for (const press of ['KeyD', 'KeyK', 'KeyL']) await page.keyboard.press(press);
  await expect(typed(page)).toHaveText('아ㅣ');
  await page.keyboard.press('Backspace');
  await expect(typed(page)).toHaveText('아');
  // A clicked key doesn't take the focus, so Enter means Check.
  await key(page, 'ㅇ').click();
  await page.keyboard.press('Enter');
  await expect(h2(page, 'Not quite').or(h2(page, "That's it"))).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(typed(page)).toHaveText('');
});

test('the written lessons give practice their letters and syllables', async ({ page }) => {
  await open(page, '/?practice=1');
  await expect(page.getByText('There are no letters to practice yet.')).toHaveCount(0);
  const syllable = await asked(page);
  expect(syllable).toMatch(/^[가-힣]+$/);
  // Type it with the computer's keys, from the same keys the tiles would use.
  const keys = await page.evaluate(async (text) => {
    const tiles = '/src/letters/tiles.ts';
    return (await import(/* @vite-ignore */ tiles)).keysOf(text) as string[];
  }, syllable);
  for (const letter of keys) await key(page, letter).click();
  await btn(page, 'Check').click();
  await expect(h2(page, "That's it")).toBeVisible();
});

test('a course with no lessons says so', async ({ page }) => {
  await page.goto('/?practice=1');
  await page.evaluate(async () => {
    const path = '/src/screens/k/practice.ts';
    const { kPracticeScreen } = await import(/* @vite-ignore */ path);
    const root = document.createElement('section');
    await kPracticeScreen({ course: { items: [], lessons: [], checks: [] }, go: () => {} }, root);
    document.querySelector('#app')!.replaceChildren(root);
  });
  await expect(page.getByText('There are no letters to practice yet.')).toBeVisible();
  await expect(btn(page, 'Home')).toBeVisible();
});

test('Shift shows the double letters, and every quick tap counts', async ({ page }) => {
  await page.goto('/?practice=1');
  await page.evaluate(async () => {
    const path = '/src/letters/keyboard.ts';
    const { letterKeyboard } = await import(/* @vite-ignore */ path);
    const keyboard = letterKeyboard({ taught: new Set(['ㅇ', 'ㄱ', 'ㄲ', 'ㅏ']), onSubmit: () => {} });
    document.querySelector('#app')!.replaceChildren(keyboard.node);
  });
  await expect(key(page, 'Shift')).toHaveAttribute('aria-pressed', 'false');
  await key(page, 'Shift').click();
  await expect(key(page, 'Shift')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.kb-row button.ko:enabled')).toHaveText(['ㄲ', 'ㅇ', 'ㅏ']);
  await key(page, 'ㄲ').click();
  await expect(key(page, 'Shift')).toHaveAttribute('aria-pressed', 'false'); // one letter only
  await key(page, 'ㅏ').click();
  await expect(typed(page)).toHaveText('까');
  await key(page, 'ㅇ').dblclick();
  await expect(typed(page)).toHaveText('깡ㅇ'); // both taps of the pair arrived
  await expect(key(page, 'ㄱ')).toHaveCSS('touch-action', 'none');
  await expect(key(page, 'ㄱ')).toHaveCSS('user-select', 'none');
  await page.keyboard.press('Shift+KeyR');
  await expect(typed(page)).toHaveText('깡ㅇㄲ');
});

/** Practice with a made-up course, and a made-up player that says it has a voice. */
async function withSound(page: Page): Promise<void> {
  await page.goto('/?practice=1');
  await page.evaluate(async () => {
    const path = '/src/screens/k/practice.ts';
    const fixture = '/tests/course2-fixture.ts';
    const { kPracticeScreen } = await import(/* @vite-ignore */ path);
    const { FIXTURE_CURRICULUM } = await import(/* @vite-ignore */ fixture);
    const played: string[] = [];
    Object.assign(window, { played, silence: false, hold: false, release: () => {} });
    // A made-up player, and only what the screen uses of the app.
    const app = {
      course: FIXTURE_CURRICULUM, now: () => new Date(2027, 0, 1), announce: () => {}, go: () => {},
      voice: { whenAvailable: () => {} },
      audio: {
        source: () => 'device',
        play: async (text: string) => {
          const w = window as unknown as { silence: boolean; hold: boolean; release: () => void };
          if (w.hold) return new Promise((done) => { w.release = () => done('unavailable'); });
          if (w.silence) return 'unavailable';
          played.push(text);
          return 'device';
        },
      },
    };
    const root = document.createElement('section');
    await kPracticeScreen(app, root);
    document.querySelector('#app')!.replaceChildren(root);
  });
}

test('with sound, the syllable is heard and not shown, and playing it saves nothing', async ({ page }) => {
  await withSound(page);
  const played = () => page.evaluate(() => (window as unknown as { played: string[] }).played);
  await expect(page.getByText('Phone voice. Not checked by a fluent speaker.')).toBeVisible();
  await expect(page.locator('.target .ko')).toHaveCount(0);
  await btn(page, 'Play').click();
  const [first] = await played();
  for (const letter of KEYS[first!]!) await key(page, letter).click();
  await btn(page, 'Check').click();
  await expect(h2(page, "That's it")).toBeVisible();
  await btn(page, 'Next').click();
  await expect.poll(async () => (await played()).length).toBe(2); // the next one plays by itself
  await expect(page.locator('.target .ko')).toHaveCount(0);
  await btn(page, 'Show it').click();
  await expect(page.locator('.target .ko')).toHaveText((await played())[1]!);
  await page.evaluate(() => { Object.assign(window, { silence: true }); });
  await btn(page, 'Play').click();
  await expect(page.getByText('Audio not available. Copy this syllable.')).toBeVisible();
});

test('sound that was stopped is not broken sound, and Play shows that it is trying', async ({ page }) => {
  await withSound(page);
  const hold = () => page.evaluate(() => { Object.assign(window, { hold: true }); });
  const release = () => page.evaluate(() => (window as unknown as { release: () => void }).release());
  const hide = (hidden: boolean) => page.evaluate((to) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (to ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  const stillListening = async () => {
    await expect(page.getByText('Listen, then build what you hear.')).toBeVisible();
    await expect(page.locator('.target .ko')).toHaveCount(0);
  };
  await hold();
  // The page is hidden while it tries, and comes back before the answer.
  await btn(page, 'Play').click();
  await expect(btn(page, 'Playing…')).toHaveAttribute('aria-busy', 'true');
  await hide(true);
  await hide(false);
  await release();
  await expect(btn(page, 'Play')).toBeVisible();
  await stillListening();
  // Home stops it too.
  await btn(page, 'Play').click();
  await btn(page, 'Home').click(); // the made-up go() stays here
  await release();
  await stillListening();
  // An earlier Play, stopped by a later one, says nothing. (The real Home would have taken this screen away.)
  await btn(page, 'Playing…').click();
  const first = await page.evaluateHandle(() => (window as unknown as { release: () => void }).release);
  await btn(page, 'Playing…').click();
  await first.evaluate((done) => done());
  await stillListening();
  // The newest one failing is real.
  await release();
  await expect(page.getByText('Audio not available. Copy this syllable.')).toBeVisible();
});

test('the focus stays useful: Enter after Play checks, and tiles keep it', async ({ page }) => {
  await withSound(page);
  // Reached with Tab, so it has the focus, and typing takes it away.
  await btn(page, 'Play').focus();
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyK');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(h2(page, "That's it").or(h2(page, 'Not quite'))).toBeVisible();
  await expect(page.locator('.target').last().locator('.ko').last()).toHaveText('아', { useInnerText: true });
  await btn(page, 'Next').click();
  // Clicked, so the focus never goes to it.
  await btn(page, 'Play').click();
  await expect(btn(page, 'Play')).not.toBeFocused();
  await btn(page, 'Show it').focus();
  await page.keyboard.press('Enter');
  await expect(btn(page, 'Play')).toBeFocused();

  await btn(page, 'Letter tiles').click();
  const tiles = page.getByRole('group', { name: 'Letter tiles' }).getByRole('button');
  await tiles.first().focus();
  await page.keyboard.press('Enter');
  await expect(tiles.nth(1)).toBeFocused();
  await expect(page.locator('.built-text')).not.toHaveText('');
  await page.keyboard.press('Backspace');
  await expect(page.locator('.built-text')).toHaveText('');
});

test('a second tap just after Next types nothing', async ({ page }) => {
  await open(page);
  const first = await asked(page);
  for (const letter of KEYS[first]!) await key(page, letter).click();
  await btn(page, 'Check').click();
  await btn(page, 'Next').click();
  const box = (await key(page, 'ㅇ').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(typed(page)).toHaveText('');
  await key(page, 'ㅇ').click(); // waits until it takes taps again
  await expect(typed(page)).toHaveText('ㅇ');
});

test('Check is in view on a 360 x 640 screen, heard or copied', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const inView = async () => {
    const box = (await btn(page, 'Check').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(640);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await fits(page, 360);
  };
  await open(page);
  await inView();
  if (shots) await page.screenshot({ path: `${shots}/letters-short-copy.png` });
  await withSound(page);
  await inView();
  if (shots) await page.screenshot({ path: `${shots}/letters-short-listen.png` });
});

test.describe('with two thumbs', () => {
  test.use({ hasTouch: true });

  /**
   * Real touches, through the browser's own input pipeline. A start or move lists the fingers that are down, and
   * an end lists the ones that lift (all of them, if it lists none).
   */
  async function fingers(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    const at = async (target: ReturnType<typeof key>, id: number) => {
      const box = (await target.boundingBox())!;
      return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', touchPoints: { id: number; x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    return { at, send };
  }

  test('overlapping touches type both letters, in the order the fingers went down', async ({ page }) => {
    await open(page);
    const { at, send } = await fingers(page);
    const a = await at(key(page, 'ㅇ'), 1);
    const b = await at(key(page, 'ㅏ'), 2);
    for (const liftedFirst of [a, b]) {
      await send('touchStart', [a]);
      await send('touchStart', [a, b]);
      await send('touchEnd', [liftedFirst]);
      await send('touchEnd', []);
      await expect(typed(page)).toHaveText('아');
      await btn(page, 'Erase').tap();
      await btn(page, 'Erase').tap();
      await expect(typed(page)).toHaveText('');
    }
    // One at a time, each tap counts once.
    await key(page, 'ㅇ').tap();
    await key(page, 'ㅇ').tap();
    await expect(typed(page)).toHaveText('ㅇㅇ');
  });

  test('a finger that slides off, or is cancelled, types nothing', async ({ page }) => {
    await open(page);
    const { at, send } = await fingers(page);
    const a = await at(key(page, 'ㅇ'), 1);
    await send('touchStart', [a]);
    await send('touchMove', [{ ...a, y: a.y + 120 }]);
    await send('touchEnd', []);
    await send('touchStart', [a]);
    await send('touchCancel', []);
    await expect(typed(page)).toHaveText('');
    await key(page, 'ㅏ').tap(); // nothing is left waiting
    await expect(typed(page)).toHaveText('ㅏ');
  });

  test('a resting finger holds nothing up: letters, Erase, and Check still work', async ({ page }) => {
    await open(page);
    const { at, send } = await fingers(page);
    const rest = await at(key(page, 'ㅗ'), 1);
    const tapWhileResting = async (name: string, id: number) => {
      const other = await at(key(page, name), id);
      await send('touchStart', [rest, other]);
      await send('touchEnd', [other]);
    };
    await send('touchStart', [rest]);
    await page.waitForTimeout(700);
    await tapWhileResting('ㅇ', 2);
    await tapWhileResting('ㅏ', 3);
    await expect(typed(page)).toHaveText('아'); // the resting finger is still down
    await tapWhileResting('Erase', 4);
    await expect(typed(page)).toHaveText('ㅇ');
    await tapWhileResting('Check', 5);
    await expect(h2(page, 'Not quite')).toBeVisible();
    await send('touchEnd', []);
    // The resting finger never typed.
    await expect(page.locator('.target').last().locator('.ko').last()).toHaveText('ㅇ');
  });

  test('a Shift held a long time still doubles the next letter, and only that one', async ({ page }) => {
    await page.goto('/?practice=1');
    await page.evaluate(async () => {
      const path = '/src/letters/keyboard.ts';
      const { letterKeyboard } = await import(/* @vite-ignore */ path);
      const keyboard = letterKeyboard({ taught: new Set(['ㄱ', 'ㄲ']), onSubmit: () => {} });
      document.querySelector('#app')!.replaceChildren(keyboard.node);
    });
    const { at, send } = await fingers(page);
    const shift = await at(key(page, 'Shift'), 1);
    const letter = await at(key(page, 'ㄱ'), 2);
    await send('touchStart', [shift]);
    await page.waitForTimeout(800);
    await send('touchStart', [shift, letter]);
    await send('touchEnd', [letter]);
    await send('touchEnd', []);
    await expect(typed(page)).toHaveText('ㄲ');
    await expect(key(page, 'Shift')).toHaveAttribute('aria-pressed', 'false');
    await key(page, 'ㄱ').tap();
    await expect(typed(page)).toHaveText('ㄲㄱ');
  });

  test('a lift that never arrives blocks nothing', async ({ page }) => {
    await open(page);
    await key(page, 'ㅗ').evaluate((node) => node.dispatchEvent(new PointerEvent('pointerdown',
      { pointerType: 'touch', pointerId: 999, button: 0, bubbles: true })));
    await page.waitForTimeout(700);
    await key(page, 'ㅇ').tap();
    await key(page, 'ㅏ').tap();
    await expect(typed(page)).toHaveText('아');
  });

  test('a tap just off a key, or in a gap, reaches the nearest key and never a neighbor', async ({ page }) => {
    await open(page);
    const { send } = await fingers(page);
    const box = async (name: string) => (await key(page, name).boundingBox())!;
    const [a, i, o] = [await box('ㅏ'), await box('ㅣ'), await box('ㅇ')];
    const y = a.y + a.height / 2;
    const gap = i.x - (a.x + a.width);
    expect(gap).toBeGreaterThan(1);
    const touch = async (from: { x: number; y: number }, to?: { x: number; y: number }) => {
      await send('touchStart', [{ id: 1, ...from }]);
      if (to) await send('touchMove', [{ id: 1, ...to }]);
      await send('touchEnd', []);
    };
    const clear = async (expected: string) => {
      await expect(typed(page)).toHaveText(expected);
      for (let n = 0; n < expected.length; n++) await btn(page, 'Erase').tap();
      await expect(typed(page)).toHaveText('');
    };
    // In the gap, on each side of its middle.
    await touch({ x: a.x + a.width + 0.5, y });
    await clear('ㅏ');
    await touch({ x: i.x - 0.5, y });
    await clear('ㅣ');
    // Between two rows, just under a key.
    await touch({ x: o.x + o.width / 2, y: o.y + o.height + 1 });
    await clear('ㅇ');
    // From just inside an edge, drifting into the gap.
    await touch({ x: a.x + a.width - 1, y }, { x: a.x + a.width + 1, y });
    await clear('ㅏ');
    // Onto the neighbor, however slightly, types neither.
    await touch({ x: a.x + a.width - 1, y }, { x: i.x + 1, y });
    // Far from every key: the empty end of the middle row.
    const first = (await page.locator('.kb-middle button').first().boundingBox())!;
    await touch({ x: first.x - 10, y });
    await key(page, 'ㅇ').tap();
    await expect(typed(page)).toHaveText('ㅇ');
  });

  test('tiles take overlapping touches, and a tap on Check does not reach what appears', async ({ page }) => {
    await open(page);
    await btn(page, 'Letter tiles').tap();
    const syllable = await asked(page);
    const { at, send } = await fingers(page);
    const tiles = page.getByRole('group', { name: 'Letter tiles' }).getByRole('button');
    const a = await at(tiles.filter({ hasText: KEYS[syllable]![0]! }), 1);
    const b = await at(tiles.filter({ hasText: KEYS[syllable]![1]! }), 2);
    await send('touchStart', [a]);
    await send('touchStart', [a, b]);
    await send('touchEnd', [b]);
    await send('touchEnd', []);
    await expect(page.locator('.built-text')).toHaveText(syllable);
    await btn(page, 'Check').tap();
    await expect(h2(page, "That's it")).toBeVisible();
    await page.waitForTimeout(400);
    await expect(h2(page, "That's it")).toBeVisible(); // no late click pressed Next
  });
});
