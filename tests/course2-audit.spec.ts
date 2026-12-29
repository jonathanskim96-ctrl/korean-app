/// <reference types="node" />
// The Stage 1 audit in a browser: a real production build with the new course on, on a phone-sized touch screen,
// with a made-up Korean voice and Playwright's clock. All progress is made up, and nothing leaves this computer.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { build, type Plugin } from 'vite';
import { CURRICULUM } from '../src/course2/content';
import type { Exercise } from '../src/course2/driver-types';
import { parseStep, screenFor, seedOf } from '../src/course2/session';
import { createCard } from '../src/schedule';
import { LAYOUT } from '../src/letters/keyboard';
import { keysOf } from '../src/letters/tiles';
import { btn, h1, type Row } from './lesson-helpers';

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
test.describe.configure({ timeout: 600_000 });

const source = (file: string) => readFileSync(join(process.cwd(), 'src', file), 'utf8');
/** The release this build copies the data for. Read from the source, as it changes with the switch. */
const SAFETY_BUILD = Number(/export const SAFETY_BUILD = (\d+);/.exec(source('backup.ts'))![1]);
/** The release that is live now, with the old course. */
const LIVE_BUILD = 2;

// ---- the builds ----

/**
 * 'new' is what the switch publishes: VITE_COURSE not set (the Playwright config sets it to 'old' for the other
 * specs, so it is removed here), and nothing else changed. 'old' stands for the live app,
 * with the old course and its safety build. Until the switch is made, flag.ts doesn't read VITE_COURSE, so the
 * one line is changed here; once it does, 'new' is built from the source as it is. 'stage1' stands for the
 * release before this one: 'new', with only the Stage 1 parts of the course.
 */
function variant(name: keyof typeof builds): Plugin {
  const change = (code: string, from: RegExp, to: string) => {
    if (!from.test(code)) throw new Error(`course2-audit.spec: ${from} no longer matches`);
    return code.replace(from, to);
  };
  return {
    name: `audit-${name}`,
    enforce: 'pre',
    transform(code, id) {
      const file = id.replaceAll('\\', '/').split('/src/')[1];
      if (file === 'course2/content/index.ts' && name === 'stage1') {
        return change(code, /joinParts\(PARTS\)/, 'joinParts(PARTS.slice(0, 2))');
      }
      if (file === 'course2/flag.ts') {
        if (name !== 'old' && code.includes('VITE_COURSE')) return;
        return change(code, /NEW_COURSE: boolean = [^;]+;/, `NEW_COURSE: boolean = ${name !== 'old'};`);
      }
      if (file === 'backup.ts' && name === 'old') {
        return change(code, /SAFETY_BUILD = \d+;/, `SAFETY_BUILD = ${LIVE_BUILD};`);
      }
    },
  };
}

/**
 * As if no audio had been made, so that only the device's voice counts. It is done to the build, before the
 * worker's list of files is written, because the worker refuses a manifest that isn't the build's own.
 */
const silent = (outDir: string): Plugin => ({
  name: 'no-clips',
  writeBundle: { order: 'pre', sequential: true, handler: () => writeFileSync(join(outDir, 'audio/manifest.json'), '{"version":1,"clips":{}}') },
});

const builds = { old: '', new: '', stage1: '' };
let temp = '';

test.beforeAll(async () => {
  test.setTimeout(180_000);
  temp = await mkdtemp(join(tmpdir(), 'korean-app-audit-'));
  const names = ['NODE_ENV', 'VITE_COURSE', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'] as const;
  const before = names.map((name) => [name, process.env[name]] as const);
  // An earlier spec's dev server can leave 'development' here, and such a build registers no worker.
  process.env.NODE_ENV = 'production';
  // Empty values win over .env files, so sync is off.
  process.env.VITE_SUPABASE_URL = '';
  process.env.VITE_SUPABASE_ANON_KEY = '';
  try {
    for (const name of ['old', 'new', 'stage1'] as const) {
      if (name === 'old') process.env.VITE_COURSE = 'old';
      else delete process.env.VITE_COURSE;
      builds[name] = join(temp, name);
      await build({ logLevel: 'error', plugins: [variant(name), silent(builds[name])], build: { outDir: builds[name], emptyOutDir: true } });
    }
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test.afterAll(async () => { await rm(temp, { recursive: true, force: true }); });

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};

/** One address. `dir` is what is deployed, and `down` drops every request, as with no network. */
async function serve() {
  const site = { dir: builds.old, down: false, url: '', close: async () => {} };
  const server: Server = createServer((req, res) => {
    if (site.down) return void req.socket.destroy();
    const name = new URL(req.url!, 'http://x').pathname.slice(1) || 'index.html';
    try {
      const body = readFileSync(join(site.dir, name));
      res.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  site.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  site.close = () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()); });
  return site;
}
type Site = Awaited<ReturnType<typeof serve>>;

// ---- the page ----

const errors: string[] = [];
const outside: string[] = [];

/** A Korean voice that says nothing, a clock at nine on January 4, and nothing allowed off this computer. */
async function prepare(context: BrowserContext, page: Page): Promise<void> {
  errors.length = 0;
  outside.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await context.route((url) => url.hostname !== '127.0.0.1', (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
  await context.addInitScript(() => {
    const voices = [{ lang: 'ko-KR', localService: true, name: 'test', voiceURI: 'test' }];
    type U = { onstart?: () => void; onend?: () => void };
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices, addEventListener: () => {}, cancel: () => {}, resume: () => {},
        speak: (u: U) => {
          setTimeout(() => u.onstart?.(), 1);
          setTimeout(() => u.onend?.(), 40);
        },
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
  });
  await page.clock.install({ time: new Date(2027, 0, 4, 9) });
}

const rows = (page: Page, store: string, database = 'korean-app') => page.evaluate(([db, name]) =>
  new Promise<Row[]>((done) => {
    const open = indexedDB.open(db);
    open.onsuccess = () => {
      const get = open.result.transaction(name).objectStore(name).getAll();
      get.onsuccess = () => { done(get.result); open.result.close(); };
    };
  }), [database, store] as const);

const put = (page: Page, stores: Record<string, object[]>) => page.evaluate((data) => new Promise<void>((done) => {
  const open = indexedDB.open('korean-app');
  open.onsuccess = () => {
    const tx = open.result.transaction(Object.keys(data), 'readwrite');
    for (const [store, list] of Object.entries(data)) for (const row of list) tx.objectStore(store).put(row);
    tx.oncomplete = () => { open.result.close(); done(); };
  };
}), stores);

/** Every store's rows as text. Dates are written out, so the page and its safety copy can be compared. */
const snapshot = (page: Page) => page.evaluate(() => new Promise<Record<string, string[]>>((done) => {
  const open = indexedDB.open('korean-app');
  open.onsuccess = () => {
    const db = open.result;
    const names = [...db.objectStoreNames];
    const tx = db.transaction(names);
    const out: Record<string, string[]> = {};
    for (const name of names) {
      const get = tx.objectStore(name).getAll();
      get.onsuccess = () => { out[name] = get.result.map((r) => JSON.stringify(r)).sort(); };
    }
    tx.oncomplete = () => { db.close(); done(out); };
  };
}));

const safetyCopies = (page: Page) => page.evaluate(() => new Promise<{ build?: number; stores: Record<string, string[]> }[]>((done) => {
  const open = indexedDB.open('korean-app-backup');
  open.onsuccess = () => {
    const get = open.result.transaction('copies').objectStore('copies').getAll();
    get.onsuccess = () => {
      open.result.close();
      done(get.result.map((copy) => ({
        build: copy.build,
        stores: Object.fromEntries(Object.entries(copy.stores as Record<string, object[]>)
          .map(([name, list]) => [name, list.map((r) => JSON.stringify(r)).sort()])),
      })));
    };
  };
}));

/** No sideways scroll, and nothing to tap under 48 px. */
async function fits(page: Page, name: string): Promise<void> {
  const problems = await page.evaluate(() => ({
    over: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    short: [...document.querySelectorAll<HTMLElement>('button')]
      .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 47.9).map((b) => b.textContent),
  }));
  expect(problems, name).toEqual({ over: 0, short: [] });
}

/**
 * The live app with progress in it: opened, filled, and opened again, so it has made its safety copy and left
 * its marker. One more card is then added, which that copy doesn't have. Then the new build is deployed.
 */
async function liveProgressThenUpdate(site: Site, page: Page): Promise<Record<string, string[]>> {
  await page.goto(site.url);
  await btn(page, 'Skip').tap();
  await expect(btn(page, 'Starting check')).toBeVisible();
  const before = new Date(2026, 11, 20, 12);
  const card = (id: string) => {
    const made = createCard(id, before, 'understand');
    return { ...made, introducedAt: before, fsrs: { ...made.fsrs, due: new Date(2027, 5, 1) } };
  };
  await put(page, {
    checkState: [{ id: 'check', seed: 1, order: [], ratings: {}, spot: [], spotResults: {}, finished: true }],
    cards: [card('p001'), card('p002')],
    reviews: [{ uid: 'made-up-1', phraseId: 'p001', at: before, correct: true, mode: 'tiles', answer: 'made up' }],
    rewards: [{ uid: 'lesson:u1-l1', at: before, day: '2026-12-20', kind: 'earned', cents: 300 }],
    lessons: [{ day: '2026-12-20', kind: 'full', minutes: 20 }],
    items: [{ id: 'p003', hidden: true, hiddenAt: 1 }],
  });
  await page.reload();
  await expect(btn(page, 'Settings')).toBeVisible();
  expect((await safetyCopies(page)).map((c) => c.build)).toEqual([LIVE_BUILD]);
  expect(await page.evaluate(() => localStorage.getItem('safety-build:korean-app-backup'))).toBe(String(LIVE_BUILD));
  await put(page, { cards: [card('p004')] });
  const data = await snapshot(page);

  // The update, as a fresh install of the new build: the old worker and its files are removed.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (const worker of await navigator.serviceWorker.getRegistrations()) await worker.unregister();
    for (const key of await caches.keys()) await caches.delete(key);
  });
  await page.goto('about:blank');
  site.dir = builds.new;
  return data;
}

// ---- playing ----

const courseSettings = async (page: Page) => (await rows(page, 'settings')).filter((r) => r.key === 'course');

/** The screen the saved sitting is on, worked out the way the app does. */
async function current(page: Page) {
  const all = (await rows(page, 'progress')).filter((r) => r.k);
  const row = all.sort((a, b) => a.unit - b.unit || a.lesson - b.lesson).at(-1);
  if (!row) return undefined;
  const done = new Set(row.k.done);
  const id = (row.k.queue as string[]).find((step) => !done.has(step));
  if (!id) return undefined;
  return { id, screen: screenFor({ curriculum: CURRICULUM }, seedOf(`${row.uid}|${row.startedDay}`), id) };
}

async function redraws(page: Page, action: () => Promise<unknown>): Promise<void> {
  const heading = (await page.locator('h1').elementHandle())!;
  await action();
  await expect.poll(() => heading.evaluate((h) => h.isConnected), { intervals: [20, 40, 80] }).toBe(false);
}

async function type(page: Page, text: string): Promise<void> {
  const keys = page.getByRole('group', { name: 'Korean keyboard' });
  const plain = new Set(LAYOUT.flat().map(([, letter]) => letter));
  for (const [i, word] of text.split(' ').entries()) {
    if (i) await keys.getByRole('button', { name: 'Space', exact: true }).tap();
    for (const letter of keysOf(word)) {
      if (!plain.has(letter)) await keys.getByRole('button', { name: 'Shift', exact: true }).tap();
      await keys.getByRole('button', { name: letter, exact: true }).tap();
    }
  }
}

/**
 * A learner reads each screen. Without this, taps on the same spot come fast enough to count as a double tap,
 * and ui.ts ignores the second one on purpose.
 */
const pause = (page: Page) => page.waitForTimeout(550);

async function answer(page: Page, exercise: Exercise, right: boolean): Promise<void> {
  await pause(page);
  await redraws(page, async () => {
    if (!right) return btn(page, "I don't know").tap();
    if (exercise.choices) {
      return page.getByRole('group', { name: 'Choices' }).getByRole('button', { name: exercise.answer, exact: true }).tap();
    }
    if (exercise.tiles) {
      const bank = page.getByRole('group', { name: /^(Word|Letter) tiles$/ });
      const parts = exercise.kind === 'buildWords' ? exercise.answer.replace(/\p{P}/gu, '').split(' ') : keysOf(exercise.answer);
      for (const part of parts) await bank.locator('button:enabled').getByText(part, { exact: true }).first().tap();
      return btn(page, 'Check').tap();
    }
    await type(page, exercise.answer);
    return btn(page, 'Check').tap();
  });
}

/** Go through the sitting from where it is, for at most `screens` screens. Returns how many were gone through. */
async function walk(page: Page, { right = (_: Exercise): boolean => true, screens = 300 } = {}): Promise<number> {
  for (let i = 0; i < screens; i++) {
    const now = await current(page);
    if (!now) return i;
    const { screen, id } = now;
    // The saved step is ahead of the page for a moment, so wait for the page to take a tap.
    await expect(page.locator('h1')).toBeVisible();
    if (i % 8 === 0) await fits(page, id);
    if (screen.type === 'exercise') {
      const { exercise } = screen;
      await answer(page, exercise, right(exercise));
      // A check question answered from sound moves on by itself.
      if (parseStep(id).phase === 'check' && (exercise.kind === 'spell' || exercise.kind === 'ear')) continue;
    }
    await pause(page);
    await redraws(page, () => btn(page, screen.type === 'listen' ? 'Done' : 'Next').tap());
  }
  return screens;
}

const openSitting = (page: Page, label: string) => redraws(page, () => btn(page, label).tap());
const lessonCard = (page: Page, n: number) => page.getByRole('heading', { name: `Stage 1, lesson ${n}`, exact: true });

// ---- the tests ----

test('the update copies the old progress before the new course writes anything', async ({ context, page }) => {
  await prepare(context, page);
  const site = await serve();
  const data = await liveProgressThenUpdate(site, page);

  await page.goto(site.url);
  await expect(btn(page, 'Get started')).toBeVisible();
  expect(await courseSettings(page)).toEqual([]);
  const copies = await safetyCopies(page);
  expect(copies.map((c) => c.build), `a new copy at build ${SAFETY_BUILD}`).toEqual([LIVE_BUILD, SAFETY_BUILD]);
  expect(SAFETY_BUILD).toBeGreaterThan(LIVE_BUILD);
  // Everything that was there, unchanged, and no course yet.
  expect(copies.at(-1)!.stores).toEqual(data);

  // Opening again adds none.
  await page.reload();
  await expect(btn(page, 'Get started')).toBeVisible();
  expect(await safetyCopies(page)).toHaveLength(2);
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
  await site.close();
});

test('Start, lesson 1 with no network partway, lesson 2 the next day, a failed check, and its retake', async ({ context, page }) => {
  await prepare(context, page);
  const site = await serve();
  const old = await liveProgressThenUpdate(site, page);

  await page.goto(site.url);
  await expect(btn(page, 'Get started')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await fits(page, 'home');
  await btn(page, 'Get started').tap();
  await fits(page, 'start');
  await btn(page, 'Play a test word').tap();
  // Start is tapped only once the voice test has had its say.
  await expect(page.getByRole('status').filter({ hasText: /You should have heard|didn't play/ })).toBeVisible();
  await btn(page, 'Start the new course').tap();
  await expect(btn(page, "Start today's lesson")).toBeVisible();
  expect(await courseSettings(page)).toHaveLength(1);

  // Lesson 1, losing the network partway.
  await openSitting(page, "Start today's lesson");
  expect(await walk(page, { screens: 15 })).toBe(15);
  await context.setOffline(true);
  site.down = true;
  const place = await page.locator('.k-top p').textContent();
  await page.reload();
  await btn(page, 'Continue lesson').tap();
  await expect(page.locator('.k-top p')).toHaveText(place!);
  await walk(page, { screens: 10 });
  // A reload on the feedback keeps the answer, and goes on.
  await page.reload();
  await btn(page, 'Continue lesson').tap();
  await walk(page);
  await expect(h1(page, 'Ready')).toBeVisible();
  await expect(page.locator('section')).toContainText('You passed Stage 1, lesson 1');
  await expect(page.locator('section')).toContainText('$3 added to your coffee fund.');
  await fits(page, 'end of lesson 1');
  const answered = await rows(page, 'reviews');
  expect(new Set(answered.map((r) => r.uid)).size).toBe(answered.length);

  // The next day, still with no network: lesson 2, whose check is failed.
  await page.clock.setSystemTime(new Date(2027, 0, 5, 9));
  await page.reload();
  await expect(lessonCard(page, 2)).toBeVisible();
  await openSitting(page, "Start today's lesson");
  await walk(page, { right: (e) => e.graded !== 'check' });
  await expect(h1(page, 'Not yet, these come back')).toBeVisible();
  await fits(page, 'failed check');

  // The day after: the check again, and it passes. The network is back.
  await context.setOffline(false);
  site.down = false;
  await page.clock.setSystemTime(new Date(2027, 0, 6, 9));
  await page.reload();
  await expect(lessonCard(page, 2)).toBeVisible();
  await openSitting(page, "Start today's practice");
  await expect(page.locator('.k-top')).toContainText('Lesson 2 · Check · 1 of ');
  await walk(page);
  await expect(page.locator('section')).toContainText('You passed Stage 1, lesson 2');
  await btn(page, 'Home').tap();
  await expect(page.getByText("Today's lesson is done.")).toBeVisible();

  const outcomes = (await rows(page, 'progress')).flatMap((r) => r.k?.results ?? [])
    .sort((a, b) => a.day.localeCompare(b.day)).map((r) => [r.lessonId, r.outcome]);
  expect(outcomes).toEqual([['s1-01', 'passed'], ['s1-02', 'failed'], ['s1-02', 'passed']]);
  expect((await rows(page, 'rewards')).map((r) => r.cents)).toEqual([300, 300, 300, 300]); // one is the old one

  // Old progress: every row that was there is there still, exactly as it was.
  const now = await snapshot(page);
  for (const [store, list] of Object.entries(old)) {
    expect(list.filter((row) => !now[store]!.includes(row)), `old ${store} changed or gone`).toEqual([]);
  }
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
  await site.close();
});

// The next release, over an installed Stage 1 app that is left open.
for (const [who, passed, before, after] of [
  ['partway through Stage 1', 10, 'Stage 1, lesson 11', 'Stage 1, lesson 11'],
  ['finished with Stage 1', 21, 'Stage 1 is done', 'Stage 2, lesson 1'],
] as const) {
  test(`updated in place, someone ${who} goes on, and an open tab keeps what is typed`, async ({ context, page }) => {
    await prepare(context, page);
    const site = await serve();
    site.dir = builds.stage1;
    await page.goto(site.url);
    await expect(btn(page, 'Get started')).toBeVisible();
    const ids = CURRICULUM.lessons.slice(0, passed).map((l) => l.id);
    const at = new Date(2027, 0, 3, 12);
    await put(page, {
      settings: [{ key: 'course', value: { started: '2027-01-01' } }],
      progress: [{
        uid: 'u3001-l1', unit: 3001, lesson: 1, step: 'take', startedDay: '2027-01-03', completedDay: '2027-01-03',
        updatedAt: at, k: {
          lessonId: ids[0], type: 'lesson', queue: [], done: [], answers: [], setAside: [],
          results: ids.map((lessonId) => (
            { id: `${lessonId}:passed`, lessonId, day: '2027-01-03', outcome: 'passed', right: [], missed: [], sets: [] })),
        },
      }],
      cards: [{ ...createCard('kw-1-001', at, 'understand'), introducedAt: at }],
      reviews: [{ uid: 'made-up-1', phraseId: 'kw-1-001', at, correct: true, mode: 'tiles', answer: 'made up' }],
      rewards: [{ uid: 'made-up-2', at, day: '2027-01-03', kind: 'earned', cents: 300 }],
    });
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await expect(page.getByRole('heading', { name: before, exact: true })).toBeVisible();
    await btn(page, 'Fix list').tap();
    const field = page.getByLabel('What you meant');
    await field.fill('Half typed');
    const data = await snapshot(page);
    const cacheNames = () => page.evaluate(async () => (await caches.keys()).join());
    const installed = await cacheNames();
    let loads = 0;
    page.on('load', () => { loads++; });

    site.dir = builds.new;
    const fresh = await context.newPage();
    fresh.on('pageerror', (e) => errors.push(e.message));
    await fresh.goto(site.url);
    await expect.poll(async () => {
      const now = await cacheNames();
      return now !== installed && !now.includes(',');
    }, { timeout: 30_000 }).toBe(true);
    // Past the time the new worker gives a window to answer.
    await fresh.waitForTimeout(6000);
    expect(loads).toBe(0);
    await expect(field).toHaveValue('Half typed');

    await fresh.reload();
    await expect(fresh.getByRole('heading', { name: after, exact: true })).toBeVisible();
    // Opening the new version changes no record.
    expect(await snapshot(fresh)).toEqual(data);
    await redraws(fresh, () => btn(fresh, "Start today's lesson").tap());
    const lessonNow = (await rows(fresh, 'progress')).map((r) => r.k.lessonId);
    expect(lessonNow).toContain(passed === 21 ? 's2-01' : 's1-11');
    const now = await snapshot(fresh);
    for (const [store, list] of Object.entries(data)) {
      expect(list.filter((row) => !now[store]!.includes(row)), `${store} changed or gone`).toEqual([]);
    }
    expect(loads).toBe(0);
    await expect(field).toHaveValue('Half typed');
    expect(errors).toEqual([]);
    expect(outside).toEqual([]);
    await site.close();
  });
}
