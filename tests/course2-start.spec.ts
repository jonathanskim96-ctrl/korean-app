/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { CURRICULUM } from '../src/course2/content';
import { btn, h1, h2, noClips, type Row } from './lesson-helpers';
import { newStepCard } from '../src/course2/steps';

// The start screen and Home of the new course, in every state. Made-up progress only, in the test database.
const DB = 'korean-app-test';
const TODAY = '2027-01-06';
const FIXTURE = `/?course=fixture&today=${TODAY}`;
const REAL = `/?course=new&today=${TODAY}`;
const shots = process.env.SHOTS;

/** A Korean voice that "says" what it is asked to, or no voice at all. */
const voice = async (page: Page, korean = true) => {
  await noClips(page);
  await page.addInitScript((has) => {
    const spoken: string[] = [];
    const voices = has ? [{ lang: 'ko-KR', localService: true, name: 'test' }] : [];
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices, addEventListener: () => {}, cancel: () => {},
        speak: (u: { text: string; onstart?: () => void; onend?: () => void }) => {
          spoken.push(u.text);
          setTimeout(() => u.onstart?.(), 10);
          setTimeout(() => u.onend?.(), 150);
        },
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.assign(window, { spoken });
  }, korean);
};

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

const courseRow = async (page: Page) => (await rows(page, 'settings')).find((r) => r.key === 'course')?.value;

/** At 360 and 320 px: no sideways scroll, nothing to tap under 48 px, and at most one main button. */
async function fits(page: Page, name: string): Promise<void> {
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 740 });
    const size = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      short: [...document.querySelectorAll<HTMLElement>('button')]
        .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 48).map((b) => b.textContent),
      main: [...document.querySelectorAll<HTMLElement>('button.primary')].filter((b) => b.offsetParent).length,
    }));
    expect(size.scroll, `${name} overflows at ${width}`).toBeLessThanOrEqual(width);
    expect(size.short, `${name} has a short button`).toEqual([]);
    expect(size.main, `${name} has more than one main button`).toBeLessThanOrEqual(1);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
  }
}

const result = (lessonId: string, outcome: string, day = '2027-01-04') =>
  ({ id: `${lessonId}:${outcome}:${day}`, lessonId, day, outcome, right: [], missed: [], sets: [] });

/** One sitting's progress row. */
const sitting = (n: number, lessonId: string, more: { results?: object[]; k?: object; row?: object } = {}) => ({
  uid: `u3001-l${n}`, unit: 3001, lesson: n, step: 'take', startedDay: '2027-01-04', completedDay: '2027-01-04',
  updatedAt: new Date(),
  ...more.row,
  k: {
    lessonId, type: 'lesson', queue: [], done: [], answers: [], setAside: [], results: more.results ?? [], ...more.k,
  },
});

const passed = (lessons: readonly string[]) => ({
  progress: [sitting(1, lessons[0]!, { results: lessons.map((id) => result(id, 'passed')) })],
});

const started = { settings: [{ key: 'course', value: { started: '2027-01-04' } }] };

/** Open the app, save what the state needs, and draw Home again. */
async function open(page: Page, url: string, stores: Record<string, object[]>, korean = true): Promise<void> {
  await voice(page, korean);
  await page.goto(url);
  await expect(btn(page, 'Get started')).toBeVisible();
  await put(page, stores);
  await page.reload();
  await expect(h1(page, 'Korean App')).toBeVisible();
}

const MACHINE = 'Recorded audio in this app is made by a computer voice (Supertonic), not a person.';
const main = (page: Page) => page.locator('button.primary');

test('nothing is written until Start, which saves the day once', async ({ page }) => {
  await voice(page);
  await page.goto(FIXTURE);
  await expect(main(page)).toHaveText('Get started');
  await expect(btn(page, 'Where you are')).toHaveCount(0);
  await expect(btn(page, 'Short review (5 min)')).toHaveCount(0);
  await fits(page, 'home-not-started');

  await btn(page, 'Get started').click();
  await expect(h1(page, 'Start the new course')).toBeFocused();
  await expect(page.getByText('Your old progress is kept, but not shown.')).toBeVisible();
  await expect(page.getByText(/No fluent speaker has checked it/)).toBeVisible();
  await expect(page.getByText(MACHINE, { exact: true })).toBeVisible(); // before anything is played
  await expect(page.getByText('Before you start, close this app everywhere else on this device.')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('A Korean voice was found. Play it to make sure you can hear it.');
  await btn(page, 'Play a test word').click();
  await expect(page.getByRole('status')).toHaveText('You should have heard the word above.');
  await expect(page.locator('.card [lang="ko"]')).toHaveText('아이');
  await expect(page.getByText("You don't need to read it yet, only hear it.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).toEqual(['아이']);
  await fits(page, 'start');
  expect(await courseRow(page)).toBeUndefined();
  expect(await rows(page, 'progress')).toEqual([]);

  await btn(page, 'Start the new course').dblclick();
  await expect(main(page)).toHaveText("Start today's lesson");
  await expect(page.locator('p.notice', { hasText: 'The new course has started.' })).toBeVisible();
  await expect(page.getByText(MACHINE, { exact: true })).toBeVisible();
  expect(await courseRow(page)).toEqual({ started: TODAY });
});

test('with no Korean voice, the start screen says so and what to do', async ({ page }) => {
  await voice(page, false);
  await page.goto(FIXTURE);
  await btn(page, 'Get started').click();
  await expect(page.getByRole('status')).toContainText("No Korean voice was found, so you couldn't pass lessons yet.");
  await expect(page.locator('p.soft', { hasText: 'text-to-speech' }).filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Play a test word')).toBeHidden();
  await fits(page, 'start-no-voice');
  expect(await courseRow(page)).toBeUndefined();
});

test('Start waits while another window is open, or the update is not finished', async ({ page }) => {
  await voice(page);
  await page.goto(FIXTURE);
  const answer = (others: string) => page.evaluate(async (value) => {
    const path = '/src/screens/k/start.ts';
    const { oldWindows } = await import(/* @vite-ignore */ path);
    oldWindows.check = async () => value;
    oldWindows.waitMs = 0; // the real wait is tested in tabs.spec.ts
  }, others);
  await btn(page, 'Get started').click();

  await answer('open');
  await btn(page, 'Start the new course').click();
  await expect(page.locator('p.notice:visible').last()).toContainText('Close every other copy of this app');
  await expect(main(page)).toHaveText('Try again');
  await fits(page, 'start-blocked');
  expect(await courseRow(page)).toBeUndefined();

  await answer('not-ready');
  await btn(page, 'Try again').click();
  await expect(page.locator('p.notice:visible').last()).toContainText('The update is not finished.');
  expect(await courseRow(page)).toBeUndefined();

  await answer('clear');
  await btn(page, 'Try again').click();
  await expect(main(page)).toHaveText("Start today's lesson");
  expect(await courseRow(page)).toEqual({ started: TODAY });
});

for (const others of ['open', 'not-ready']) {
  test(`Start can be continued anyway when the check says ${others}`, async ({ page }) => {
    await voice(page);
    await page.goto(FIXTURE);
    await btn(page, 'Get started').click();
    await expect(btn(page, 'Continue anyway')).toBeHidden();
    await page.evaluate(async (value) => {
      const path = '/src/screens/k/start.ts';
      const { oldWindows } = await import(/* @vite-ignore */ path);
      oldWindows.check = async () => value;
      oldWindows.waitMs = 1500;
    }, others);
    await btn(page, 'Start the new course').click();
    await expect(page.locator('p.notice:visible').last()).toHaveText('Finishing the update…');
    await expect(btn(page, 'Continue anyway')).toBeHidden(); // only after the wait
    await expect(btn(page, 'Continue anyway')).toBeVisible();
    await expect(page.locator('p.notice:visible').last()).toContainText('you can continue');
    await fits(page, `start-anyway-${others}`);
    expect(await courseRow(page)).toBeUndefined();
    await btn(page, 'Continue anyway').click();
    await expect(main(page)).toHaveText("Start today's lesson");
    expect(await courseRow(page)).toEqual({ started: TODAY });
  });
}

test('a start that already came from elsewhere keeps its date', async ({ page }) => {
  await voice(page);
  await page.goto(FIXTURE);
  await btn(page, 'Get started').click();
  await put(page, started);
  await btn(page, 'Start the new course').click();
  await expect(main(page)).toHaveText("Start today's lesson");
  expect(await courseRow(page)).toEqual({ started: '2027-01-04' });
});

test('the next lesson is the main button', async ({ page }) => {
  await open(page, FIXTURE, started);
  await expect(main(page)).toHaveText("Start today's lesson");
  await expect(page.getByText('Stage 1, lesson 1')).toBeVisible();
  await expect(btn(page, 'Short review (5 min)')).toHaveCount(0); // nothing learned yet
  for (const name of ['Where you are', 'Coffee fund', 'Flashcards', 'Fix list', 'Settings']) {
    await expect(btn(page, name)).toBeVisible();
  }
  await expect(btn(page, "Today's line")).toHaveCount(0);
  await expect(btn(page, 'Letter practice')).toHaveCount(0);
  await expect(page.getByText('Skip days left: 2')).toBeVisible();
  await expect(page.getByText(/^Sync:/)).toHaveCount(0);
  await fits(page, 'home-lesson');
  await btn(page, "Start today's lesson").click();
  await expect(h1(page, 'Korean App')).toHaveCount(0);
});

const NOTE = /No Korean voice was found on this device\./;
/** The note on the page, not its announcement. */
const note = (page: Page) => page.locator('section p.notice', { hasText: NOTE });

/** Does a day's sitting through the driver, as the lesson screen would, with no voice. */
async function sitWithoutVoice(page: Page): Promise<void> {
  const outcome = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { createDriver } = await load('/src/course2/driver.ts');
    const { openAppDb } = await load('/src/db.ts');
    const { CURRICULUM: curriculum } = await load('/src/course2/content/index.ts');
    const { NO_AUDIO } = await load('/src/ui.ts');
    const driver = createDriver({
      db: await openAppDb('korean-app-test'), curriculum, audio: NO_AUDIO, name: 'korean-app-test',
      now: () => new Date(2027, 0, 6, 12),
    });
    const sitting = await driver.begin();
    for (let i = 0; i < 300; i++) {
      const screen = sitting.current();
      if (screen.type === 'done') return screen.outcome;
      if (screen.type !== 'exercise') await sitting.next();
      else if (sitting.canSetAside()) await sitting.setAside();
      else {
        await sitting.answer(screen.exercise.answer);
        await sitting.next();
      }
    }
    return 'unfinished';
  });
  expect(outcome).toBe('waiting');
}

/** Home with no voice, with the page's timers held until the test moves them. */
async function heldHome(page: Page, url: string): Promise<void> {
  await page.clock.install({ time: new Date(2027, 0, 6, 12) });
  await page.goto(url);
  await expect(btn(page, 'Get started')).toBeVisible();
  await put(page, started);
  await page.clock.pauseAt(new Date(2027, 0, 6, 13));
}

test('Home is drawn at once, and the note comes later without moving anything he is using', async ({ page }) => {
  await voice(page, false);
  await heldHome(page, FIXTURE);
  await page.reload();
  // No timer has run, so nothing here waited for a voice.
  await expect(main(page)).toHaveText("Start today's lesson");
  await btn(page, 'Settings').focus();
  const where = await main(page).boundingBox();
  await page.clock.runFor(2000);
  await expect(note(page)).toHaveCount(0);
  await page.clock.runFor(1000);
  await expect(note(page)).toBeVisible();
  await expect(btn(page, 'Settings')).toBeFocused();
  // The lesson button changes where it stands.
  expect(await btn(page, 'Open the lesson anyway').boundingBox()).toEqual(where);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('the note waits while a finger is down, and taps pause as things move', async ({ page }) => {
  await voice(page, false);
  await heldHome(page, FIXTURE);
  await page.reload();
  await expect(main(page)).toBeVisible();
  const title = (await h1(page, 'Korean App').boundingBox())!;
  await page.mouse.move(title.x + 5, title.y + 5);
  await page.mouse.down();
  await page.clock.runFor(3000);
  await expect(note(page)).toHaveCount(0);
  await page.mouse.up();
  await page.clock.runFor(10);
  await expect(note(page)).toBeVisible();
  await expect(page.locator('#app section')).toHaveCSS('pointer-events', 'none');
  await page.clock.runFor(400);
  await expect(page.locator('#app section')).toHaveCSS('pointer-events', 'auto');
});

test('a focused lesson button stays where it is when the note comes', async ({ page }) => {
  await voice(page, false);
  await open(page, REAL, started, false);
  await sitWithoutVoice(page);
  await page.clock.install({ time: new Date(2027, 0, 7, 12) });
  await page.goto('/?course=new&today=2027-01-07');
  await expect(main(page)).toHaveText("Start today's lesson");
  await main(page).focus();
  await expect(note(page)).toBeVisible();
  await expect(main(page)).toHaveText("Start today's lesson");
  await expect(main(page)).toBeFocused();
});

/** Counts what is still listening or watching on the page, apart from the app's own. */
const countListeners = (page: Page) => page.addInitScript(() => {
  const names = ['pointerdown', 'pointerup', 'pointercancel', 'visibilitychange'];
  const live = new Map<string, Set<unknown>>(names.map((n) => [n, new Set()]));
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  document.addEventListener = ((name: string, fn: EventListener, how?: boolean) => {
    live.get(name)?.add(fn);
    add(name, fn, how);
  }) as typeof document.addEventListener;
  document.removeEventListener = ((name: string, fn: EventListener, how?: boolean) => {
    live.get(name)?.delete(fn);
    remove(name, fn, how);
  }) as typeof document.removeEventListener;
  let watching = 0;
  const Real = window.MutationObserver;
  window.MutationObserver = class extends Real {
    on = false;
    observe(target: Node, options?: MutationObserverInit) {
      if (!this.on) watching++;
      this.on = true;
      super.observe(target, options);
    }
    disconnect() {
      if (this.on) watching--;
      this.on = false;
      super.disconnect();
    }
  };
  Object.assign(window, {
    listening: () => ({ ...Object.fromEntries(names.map((n) => [n, live.get(n)!.size])), watching }),
  });
});
const listening = (page: Page) => page.evaluate(() => (window as unknown as { listening: () => object }).listening());
/** main.ts listens for one visibilitychange, for as long as the app is open. */
const NONE = { pointerdown: 0, pointerup: 0, pointercancel: 0, visibilitychange: 1, watching: 0 };
const ONE = { pointerdown: 1, pointerup: 1, pointercancel: 1, visibilitychange: 2, watching: 1 };

test('leaving Home early stops everything it started', async ({ page }) => {
  await voice(page, false);
  await countListeners(page);
  await heldHome(page, FIXTURE);
  await page.reload();
  await expect(main(page)).toBeVisible();
  expect(await listening(page)).toEqual(ONE);
  await page.clock.runFor(1000);
  await btn(page, 'Settings').click();
  await expect(h1(page, 'Settings')).toBeVisible();
  await expect.poll(() => listening(page)).toEqual(NONE);
  await page.clock.runFor(5000);
  await expect(page.locator('#app')).not.toContainText('No Korean voice was found'); // nor announced
});

test('going back and forth leaves no listeners behind', async ({ page }) => {
  await voice(page, false);
  await countListeners(page);
  await heldHome(page, FIXTURE);
  await page.reload();
  for (let i = 0; i < 5; i++) {
    await btn(page, 'Settings').click();
    await expect(h1(page, 'Settings')).toBeVisible();
    await expect.poll(() => listening(page)).toEqual(NONE);
    await btn(page, 'Home').click();
    await expect(main(page)).toBeVisible();
    await expect.poll(() => listening(page)).toEqual(ONE);
  }
  // And once the note is there.
  await page.clock.runFor(3000);
  await expect(note(page)).toBeVisible();
  await page.clock.runFor(400);
  await btn(page, 'Settings').click();
  await expect(h1(page, 'Settings')).toBeVisible();
  await expect.poll(() => listening(page)).toEqual(NONE);
});

test('with no voice, Home says so, and does not offer a lesson that would end at once', async ({ page }) => {
  await open(page, REAL, started, false);
  // The first day still has things to type and build.
  await expect(note(page)).toContainText('Lessons wait until it has one');
  // It is still a way in, but no longer offered as the thing to do.
  await expect(btn(page, "Start today's lesson")).toHaveCount(0);
  await expect(main(page)).toHaveCount(0);
  await fits(page, 'home-no-voice-first-day');
  await btn(page, 'Open the lesson anyway').click();
  await expect(h1(page, 'Korean App')).toHaveCount(0);

  await sitWithoutVoice(page);

  await page.goto('/?course=new&today=2027-01-07');
  await expect(note(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /lesson|the check/ })).toHaveCount(0);
  await expect(btn(page, 'Flashcards')).toBeVisible();
  await fits(page, 'home-no-voice-waiting');
});

/** A voice list the test can fill later, as a phone that loads or installs one does. */
const lateVoice = async (page: Page) => {
  await noClips(page);
  await page.addInitScript(() => {
    const voices: object[] = [];
    const listeners: (() => void)[] = [];
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices, cancel: () => {}, speak: () => {},
        addEventListener: (_: string, listener: () => void) => { listeners.push(listener); },
      },
    });
    Object.assign(window, {
      addVoice: (announce: boolean) => {
        voices.push({ lang: 'ko-KR', localService: true, name: 'late' });
        if (announce) for (const listener of listeners) listener();
      },
    });
  });
};

for (const [how, announce] of [['loads late', true], ['is found on coming back', false]] as const) {
  test(`the no-voice note goes when a voice ${how}`, async ({ page }) => {
    await lateVoice(page);
    await page.goto(FIXTURE);
    await expect(btn(page, 'Get started')).toBeVisible();
    await put(page, started);
    await page.reload();
    await expect(note(page)).toBeVisible();
    await page.evaluate((say) => {
      (window as unknown as { addVoice: (a: boolean) => void }).addVoice(say);
      if (!say) document.dispatchEvent(new Event('visibilitychange'));
    }, announce);
    await expect(note(page)).toHaveCount(0);
    await expect(main(page)).toHaveText("Start today's lesson");
  });
}

test('a slow voice never shows the note', async ({ page }) => {
  await lateVoice(page);
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.textContent?.includes('No Korean voice was found')) Object.assign(window, { flashed: true });
    }).observe(document, { childList: true, subtree: true });
    setTimeout(() => (window as unknown as { addVoice: (a: boolean) => void }).addVoice(true), 1800);
  });
  await page.goto(FIXTURE);
  await expect(btn(page, 'Get started')).toBeVisible();
  await put(page, started);
  await page.reload();
  await expect(main(page)).toHaveText("Start today's lesson");
  expect(await page.evaluate(() => (window as unknown as { flashed?: boolean }).flashed)).toBeUndefined();
});

test('letter practice shows only with its switch', async ({ page }) => {
  await open(page, `${FIXTURE}&practice=1`, started);
  await expect(btn(page, 'Letter practice')).toBeVisible();
});

test('an unfinished sitting is continued', async ({ page }) => {
  await open(page, FIXTURE, {
    ...started,
    progress: [sitting(1, 's1-01', {
      row: { startedDay: '2027-01-05', completedDay: undefined, step: 'new' },
      k: { answers: [{ key: 'a', ok: true, typed: '아' }] },
    })],
  });
  await expect(main(page)).toHaveText('Continue lesson');
});

test('after a failed lesson comes practice', async ({ page }) => {
  await open(page, FIXTURE, { ...started, progress: [sitting(1, 's1-01', { results: [result('s1-01', 'failed')] })] });
  await expect(main(page)).toHaveText("Start today's practice");
  await expect(page.getByText('Nothing new today. You take the check again, and then go over what you missed.'))
    .toBeVisible();
  await fits(page, 'home-practice');
});

test('a check is started, and after a miss, retaken', async ({ page }) => {
  await open(page, FIXTURE, { ...started, ...passed(['s1-01']) });
  await expect(main(page)).toHaveText('Start the check');
  await put(page, { progress: [sitting(2, 's1-02', { results: [result('s1-02', 'failed', '2027-01-05')] })] });
  await page.reload();
  await expect(main(page)).toHaveText('Retake the check');
  await fits(page, 'home-retake');
});

test("once today's lesson is done, review is the main button", async ({ page }) => {
  await open(page, FIXTURE, {
    ...started,
    progress: [sitting(1, 's1-01', { results: [result('s1-01', 'passed', TODAY)], row: { completedDay: TODAY } })],
  });
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();
  await expect(main(page)).toHaveText('Start review');
  await expect(btn(page, 'Short review (5 min)')).toBeVisible();
  await fits(page, 'home-done-today');
});

test("what today's check missed can be opened again from Home", async ({ page }) => {
  const done = (typed: string) => ({
    ...started,
    progress: [sitting(1, 's1-01', {
      results: [result('s1-01', 'passed', TODAY)], row: { completedDay: TODAY },
      k: { answers: [{ key: 'syl:아', ok: false, typed }] },
    })],
  });
  const card = (id: string) => ({
    ...newStepCard(id, new Date(2027, 0, 1, 12)), introducedAt: new Date(2027, 0, 1, 12), step: 4, mode: 'keyboard',
  });
  // 오 (kw-1-004) can still be reviewed; 아 (the letter kl-02) was just missed.
  await open(page, REAL, { ...done('오'), cards: [card('kl-02'), card('kw-1-004')] });
  await expect(main(page)).toHaveText('Start review');
  await expect(main(page)).not.toHaveText('See what you missed');
  await fits(page, 'home-done-missed');
  await btn(page, 'See what you missed').click();
  await expect(h1(page, "Today's lesson is done")).toBeVisible();
  await expect(page.locator('.k-misses > li')).toContainText(['아']);
  await expect(btn(page, 'Review')).toBeVisible(); // 오 is still there to review

  // With nothing left but what was missed, no review is offered.
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('korean-app-test');
    open.onsuccess = () => {
      const tx = open.result.transaction('cards', 'readwrite');
      tx.objectStore('cards').delete('kw-1-004');
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }));
  await page.reload();
  await expect(btn(page, 'See what you missed')).toBeVisible();
  await expect(btn(page, 'Start review')).toHaveCount(0);
  // The finished screen matches Home.
  await btn(page, 'See what you missed').click();
  await expect(h1(page, "Today's lesson is done")).toBeVisible();
  await expect(btn(page, 'Home')).toBeVisible();
  await expect(btn(page, 'Review')).toHaveCount(0);
});

test('the update message is only for a check that takes a while', async ({ page }) => {
  await voice(page);
  await page.goto(FIXTURE);
  await btn(page, 'Get started').click();
  await page.evaluate(async () => {
    const path = '/src/screens/k/start.ts';
    const { oldWindows } = await import(/* @vite-ignore */ path);
    oldWindows.check = () => new Promise((done) => setTimeout(() => done('clear'), 200));
    new MutationObserver(() => {
      if (document.body.textContent?.includes('Finishing the update')) Object.assign(window, { flashed: true });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await btn(page, 'Start the new course').click();
  await expect(main(page)).toHaveText("Start today's lesson");
  expect(await page.evaluate(() => (window as unknown as { flashed?: boolean }).flashed)).toBeUndefined();
});

test('while paused, the main button resumes', async ({ page }) => {
  await open(page, FIXTURE, {
    settings: [...started.settings, { key: 'pauses', value: [{ id: 'p', start: '2027-01-05', updatedAt: 1 }] }],
  });
  await expect(h2(page, 'Paused')).toBeVisible();
  await expect(main(page)).toHaveText('Resume');
  await expect(btn(page, 'Short review (5 min)')).toHaveCount(0);
  await fits(page, 'home-paused');
  await btn(page, 'Resume').click();
  await expect(page.locator('p.notice', { hasText: 'Welcome back.' })).toBeVisible();
  await expect(main(page)).toHaveText("Start today's lesson");
});

test('the note after lesson 5 locks nothing, and goes after lesson 6', async ({ page }) => {
  const note = page.getByText(/You've finished your first five lessons\./);
  await open(page, REAL, { ...started, ...passed(['s1-01', 's1-02', 's1-03', 's1-04']) });
  await expect(main(page)).toHaveText("Start today's lesson");
  await expect(note).toHaveCount(0);
  await put(page, passed(['s1-01', 's1-02', 's1-03', 's1-04', 's1-05']));
  await page.reload();
  await expect(note).toBeVisible();
  await expect(main(page)).toHaveText("Start today's lesson");
  await fits(page, 'home-after-lesson-5');
  await put(page, passed(['s1-01', 's1-02', 's1-03', 's1-04', 's1-05', 's1-06']));
  await page.reload();
  await expect(main(page)).toBeVisible();
  await expect(note).toHaveCount(0);
});

test('after lesson 21, Stage 2 begins by itself', async ({ page }) => {
  const stage1 = CURRICULUM.lessons.filter((l) => l.stage === 1).map((l) => l.id);
  expect(stage1).toHaveLength(21);
  await open(page, REAL, { ...started, ...passed(stage1) });
  await expect(h2(page, 'Stage 2, lesson 1')).toBeVisible();
  await expect(main(page)).toHaveText("Start today's lesson");
});

test('after the last Stage 3 lesson, that stage is done, more will come, and review goes on', async ({ page }) => {
  expect(CURRICULUM.lessons.at(-1)!.stage).toBe(3);
  await open(page, REAL, { ...started, ...passed(CURRICULUM.lessons.map((l) => l.id)) });
  await expect(h2(page, 'Stage 3 is done')).toBeVisible();
  await expect(page.getByText('Stage 4 will come as an update. Review and flashcards keep working.')).toBeVisible();
  await expect(main(page)).toHaveText('Start review');
  await expect(btn(page, 'Flashcards')).toBeVisible();
  await expect(page.getByRole('button', { name: /lesson|the check/ })).toHaveCount(0);
  await fits(page, 'home-out-of-lessons');
  await btn(page, 'Where you are').click();
  await expect(h2(page, 'Stage 3 is done')).toBeVisible();
});

test('a waiting line is asked about, and a late export is mentioned', async ({ page }) => {
  await open(page, FIXTURE, {
    settings: [...started.settings, { key: 'firstUse', value: '2026-11-01' }],
    talks: [{ id: 1, day: '2027-01-05', phraseId: 'kw-1-001', used: null }],
  });
  await expect(h2(page, 'Did you use it?')).toBeVisible();
  await expect(page.getByText('It has been over 30 days since your last export.')).toBeVisible();
  await fits(page, 'home-talk-and-export');
  await btn(page, 'Yes').click();
  await expect(page.locator('p.notice', { hasText: 'Nice. Noted.' })).toBeVisible();
  await expect(page.getByText('Lines you used with her this week: 1')).toBeVisible();
});

// Sync is off under every override, so Home is drawn here with a made-up account.
test('Home shows how sync stands', async ({ page }) => {
  await open(page, FIXTURE, started);
  const draw = (status: object) => page.evaluate(async (account) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { kHomeScreen } = await load('/src/screens/k/home.ts');
    const { openAppDb } = await load('/src/db.ts');
    const { createVoice } = await load('/src/voice.ts');
    const { FIXTURE_CURRICULUM } = await load('/tests/course2-fixture.ts');
    const { NO_AUDIO } = await load('/src/ui.ts');
    const db = await openAppDb('korean-app-test');
    const root = document.createElement('section');
    await kHomeScreen({
      db, units: [], decks: [], now: () => new Date(), voice: createVoice(), course: FIXTURE_CURRICULUM,
      practice: false, audio: NO_AUDIO, sync: { status: async () => account }, go: () => {}, announce: () => {},
      askTalkId: undefined,
    }, root);
    document.querySelector('#app')!.replaceChildren(root);
  }, status);
  const account = {
    email: 'made-up@example.invalid', needsSignIn: false, lastSync: '2027-01-05T12:00:00.000Z', failed: false,
    updateNeeded: false,
  };
  await draw(account);
  await expect(page.getByText(/^Sync: last synced 1\/5\/2027/)).toBeVisible();
  await fits(page, 'home-synced');
  await draw({ ...account, failed: true, updateNeeded: true });
  await expect(page.getByText("Sync: the last sync didn't finish. It will be tried again.")).toBeVisible();
  await expect(page.getByText('Update the app to finish syncing.')).toBeVisible();
  await draw({ ...account, lastSync: null });
  await expect(page.getByText('Sync: not synced yet.')).toBeVisible();
  await draw({ ...account, email: null, needsSignIn: true });
  await expect(btn(page, 'Sign in')).toBeVisible();
  await expect(page.getByText(/^Sync:/)).toHaveCount(0);
  await fits(page, 'home-sign-in-again');
});

// A button that moves as it is tapped can put Start under a finger aimed at Home.
for (const width of [360, 320]) {
  for (const korean of [true, false]) {
    test(`at ${width} px, no button on the start screen moves as the voice test speaks (voice: ${korean})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await voice(page, korean);
      await page.clock.install(); // holds back the "no voice" message until asked for
      await page.goto(FIXTURE);
      await btn(page, 'Get started').click();
      await expect(h1(page, 'Start the new course')).toBeVisible();
      const places = () => page.evaluate(() => [...document.querySelectorAll('#app button')]
        .filter((b) => /^(Start the new course|Home)$/.test(b.textContent!))
        .map((b) => [b.textContent, b.getBoundingClientRect().top + window.scrollY]));
      const before = await places();
      expect(before).toHaveLength(2);
      if (korean) {
        await btn(page, 'Play a test word').click();
        await expect(page.getByRole('status')).toHaveText('You should have heard the word above.');
      } else {
        await page.clock.runFor(2000);
        await expect(page.getByRole('status')).toContainText('No Korean voice was found');
      }
      expect(await places()).toEqual(before);
    });
  }
}
