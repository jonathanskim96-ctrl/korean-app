/// <reference types="node" />
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { build, createServer as createVite } from 'vite';
import { createCard, createFixCard } from '../src/schedule';

// The switches, in a production build and a dev server that both have sync set up, against an address that
// can't exist.
const HOST = 'https://example.invalid';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const OVERRIDES = '?course=fixture&practice=1';
let temp = '';
const servers: Server[] = [];
let built = '';
let dev = '';
let closeVite = async () => {};

async function listen(server: Server): Promise<string> {
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

test.beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'korean-app-switch-'));
  const nodeEnv = process.env.NODE_ENV;
  process.env.VITE_SUPABASE_URL = HOST;
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_test';
  const restore = () => {
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  };
  // The build comes first: starting a dev server sets NODE_ENV, which would turn it into a dev build.
  process.env.NODE_ENV = 'production';
  // Built as it is published, with no VITE_COURSE. The dev server below keeps the old course.
  const course = process.env.VITE_COURSE;
  delete process.env.VITE_COURSE;
  await build({ logLevel: 'error', build: { outDir: temp, emptyOutDir: true } });
  process.env.VITE_COURSE = course;
  restore();
  // Middleware mode, so no port of the app's own configuration is used.
  const vite = await createVite({ logLevel: 'error', server: { middlewareMode: true, hmr: false } });
  closeVite = () => vite.close();
  dev = await listen(createServer(vite.middlewares));
  restore();
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  built = await listen(createServer((req, res) => {
    const name = new URL(req.url!, 'http://x').pathname.slice(1) || 'index.html';
    try {
      const body = readFileSync(join(temp, name));
      res.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  }));
});

test.afterAll(async () => {
  await closeVite();
  for (const server of servers) {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
  await rm(temp, { recursive: true, force: true });
});

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const newHome = (page: Page) => btn(page, 'Get started');

/** Everything the page asks of the sync server. */
async function watch(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.context().route(`${HOST}/**`, (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  return asked;
}

test('a production build is the new course, ignores the overrides, and keeps sync', async ({ page }) => {
  const code = readdirSync(join(temp, 'assets')).filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(join(temp, 'assets', f), 'utf8')).join('');
  expect(code).not.toContain('A made-up explanation page.'); // the made-up course isn't in the app
  await page.goto(`${built}${OVERRIDES}`);
  await expect(newHome(page)).toBeVisible();
  await expect(btn(page, 'Starting check')).toHaveCount(0);
  await expect(btn(page, 'Sign in')).toBeVisible();
  await expect(btn(page, 'Letter practice')).toHaveCount(0);
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(names).toContain('korean-app');
  expect(names.filter((n) => n!.startsWith('korean-app-test'))).toEqual([]);
});

test('a dev server with no override has neither switch on', async ({ page }) => {
  await page.goto(dev);
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Starting check')).toBeVisible();
  await expect(btn(page, 'Sign in')).toBeVisible();
  await expect(btn(page, 'Letter practice')).toHaveCount(0);
});

test('an override turns sync off', async ({ page }) => {
  const asked = await watch(page);
  await page.goto(`${dev}?practice=1`);
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Starting check')).toBeVisible();
  await expect(btn(page, 'Sign in')).toHaveCount(0);
  await btn(page, 'Letter practice').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Letter practice' })).toBeVisible();
  await btn(page, 'Home').click();
  await btn(page, 'Settings').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(btn(page, 'Sign in')).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('the new course takes over Home, with buttons big enough to tap', async ({ page }) => {
  const asked = await watch(page);
  await page.goto(`${dev}${OVERRIDES}`);
  await expect(newHome(page)).toBeVisible();
  await expect(btn(page, 'Starting check')).toHaveCount(0);
  await expect(btn(page, 'Sign in')).toHaveCount(0);
  for (const button of await page.getByRole('button').all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  }
  await btn(page, 'Letter practice').click();
  await btn(page, 'Home').click();
  await expect(newHome(page)).toBeVisible();
  expect(asked).toEqual([]);
});

/** Every database whose name starts 'korean-app', with all its rows, and the stored markers. */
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
  return { databases, local: { ...localStorage } as Record<string, string> };
});

/** The entries that aren't the test ones. */
const real = (all: Record<string, string>) =>
  Object.fromEntries(Object.entries(all).filter(([name]) => !name.includes('korean-app-test')));

async function saveMoment(page: Page, moment: string): Promise<void> {
  await page.getByLabel('Your usual moment').fill(moment);
  await btn(page, 'Save').click();
  await expect(page.getByText(`Your moment: ${moment}`)).toBeVisible();
}

for (const override of ['?course=new', '?course=fixture', '?practice=1', '?course=nwe']) {
  test(`a first visit with ${override} makes no real database`, async ({ page }) => {
    await page.goto(`${dev}${override}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Korean App' })).toBeVisible();
    await expect.poll(async () => Object.keys((await stored(page)).databases)).toContain('korean-app-test');
    const after = await stored(page);
    expect(Object.keys(real(after.databases))).toEqual([]);
    expect(Object.keys(real(after.local))).toEqual([]);
  });
}

test('an override writes only to the test database, and a visit without it sees none of that', async ({ page }) => {
  await page.goto(dev);
  await saveMoment(page, 'Real moment');
  await page.reload(); // the safety copy and its marker are made when data is first there
  await expect(page.getByText('Your moment: Real moment')).toBeVisible();
  const before = await stored(page);
  expect(Object.keys(before.databases)).toEqual(expect.arrayContaining(['korean-app', 'korean-app-backup']));

  await page.goto(`${dev}?practice=1`);
  await saveMoment(page, 'Test moment'); // asked again, so the real one wasn't read
  await page.reload();
  await expect(page.getByText('Your moment: Test moment')).toBeVisible();
  await btn(page, 'Flashcards').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
  const during = await stored(page);
  expect(real(during.databases)).toEqual(before.databases);
  expect(real(during.local)).toEqual(before.local);
  expect(during.databases['korean-app-test']).toContain('Test moment');

  await page.goto(dev);
  await expect(page.getByText('Your moment: Real moment')).toBeVisible();
  await expect(page.getByText('Test moment')).toHaveCount(0);
  const after = await stored(page);
  for (const [name, rows] of Object.entries(real(after.databases))) expect(rows, name).not.toContain('Test moment');
});

test('under an override, the stopped screen exports the test data, not the real data', async ({ page }) => {
  await page.goto(dev);
  await saveMoment(page, 'Real moment');
  // A version 1 database with a store in the way, so updating it fails.
  await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '<p>blank</p>' }));
  await page.goto(`${dev}blank`);
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('korean-app-test', 1);
    open.onupgradeneeded = () => {
      for (const [name, keyPath] of [['settings', 'key'], ['progress', 'uid']] as const) {
        open.result.createObjectStore(name, { keyPath });
      }
      open.transaction!.objectStore('settings').put({ key: 'moment', value: 'Test moment' });
    };
    open.onsuccess = () => { open.result.close(); done(); };
  }));
  await page.goto(`${dev}?course=fixture`);
  const download = page.waitForEvent('download');
  await btn(page, 'Export my data').click();
  const file = readFileSync(await (await download).path(), 'utf8');
  expect(file).toContain('Test moment');
  expect(file).not.toContain('Real moment');
});

/** Every row of the app's database, as text, by store. */
const records = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((done) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => done(open.result);
  });
  const out: Record<string, string[]> = {};
  for (const store of [...db.objectStoreNames]) {
    out[store] = await new Promise<string[]>((done) => {
      const get = db.transaction(store).objectStore(store).getAll();
      get.onsuccess = () => done(get.result.map((row) => JSON.stringify(row)));
    });
  }
  db.close();
  return out;
});

test('a device with old progress opens to the new start, and Start leaves every old record', async ({ page }) => {
  // The old course and then the new one, built in turn and published at one address.
  const builds = { old: await mkdtemp(join(tmpdir(), 'korean-app-before-')), new: await mkdtemp(join(tmpdir(), 'korean-app-after-')) };
  const before = { node: process.env.NODE_ENV, course: process.env.VITE_COURSE };
  process.env.NODE_ENV = 'production';
  for (const [course, outDir] of Object.entries(builds)) {
    if (course === 'old') process.env.VITE_COURSE = 'old';
    else delete process.env.VITE_COURSE;
    await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } });
  }
  process.env.VITE_COURSE = before.course;
  if (before.node === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = before.node;

  let dir = builds.old;
  const address = await listen(createServer((req, res) => {
    const name = new URL(req.url!, 'http://x').pathname.slice(1) || 'index.html';
    try {
      const body = readFileSync(join(dir, name));
      res.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(address);
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Starting check')).toBeVisible();
  const then = new Date(Date.now() - 3 * 86_400_000);
  const card = (phraseId: string) => ({ ...createCard(phraseId, then, 'understand'), introducedAt: then });
  const lesson = { unit: 1, startedDay: '2026-12-01', updatedAt: then, reviewSecondsUsed: 0, reviewOver: false,
    newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {} };
  await page.evaluate(async (stores) => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open('korean-app');
      open.onsuccess = () => done(open.result);
    });
    const tx = db.transaction(Object.keys(stores), 'readwrite');
    for (const [store, rows] of Object.entries(stores)) for (const row of rows) tx.objectStore(store).put(row);
    await new Promise((done) => { tx.oncomplete = done; });
    db.close();
  }, {
    cards: [card('p001'), card('p002'), createFixCard('fix-1', then)],
    reviews: [{ uid: 'r', phraseId: 'p001', at: then, correct: true, mode: 'tiles', answer: 'x' }],
    lessons: [{ uid: 'l', day: '2026-12-01', kind: 'full', minutes: 12 }],
    talks: [{ uid: 't', day: '2026-12-01', phraseId: 'p001', used: null }],
    fixes: [{ uid: 'f', at: then, meant: 'A', said: '가', better: '나', type: 'word', style: 'P' }],
    asks: [{ uid: 'a', at: then, phraseId: 'p002', answer: 'y', status: 'open' }],
    items: [{ id: 'p002', hidden: true, hiddenAt: 1 }],
    settings: [{ key: 'moment', value: 'On the bus', updatedAt: 1 }, { key: 'skipDays', value: 2 },
      { key: 'flashcards', value: { 'w:ke': { got: true, at: 5 } }, updatedAt: 5 }],
    checkState: [{ id: 'check', seed: 1, order: [], ratings: {}, spot: [], spotResults: {}, finished: true }],
    progress: [{ ...lesson, uid: 'u01-l1', lesson: 1, step: 'done', completedDay: '2026-12-01' },
      { ...lesson, uid: 'u01-l2', lesson: 2, step: 'review' }],
    rewards: [{ uid: 'lesson:u01-l1', at: then, day: '2026-12-01', kind: 'earned', cents: 300 }],
  });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Korean App' })).toBeVisible();
  const old = await records(page);

  dir = builds.new;
  await page.reload();
  await expect(newHome(page)).toBeVisible({ timeout: 45_000 });
  await expect(btn(page, 'Starting check')).toHaveCount(0);
  await newHome(page).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Start the new course' })).toBeVisible();
  expect((await records(page)).settings!.join()).not.toContain('"course"');
  await btn(page, 'Start the new course').click();
  await expect(btn(page, "Start today's lesson")).toBeVisible({ timeout: 45_000 });

  const after = await records(page);
  for (const [store, rows] of Object.entries(old)) {
    const added = store === 'settings' ? after[store]!.filter((row) => !rows.includes(row)) : [];
    expect(after[store]!.filter((row) => !added.includes(row)), store).toEqual(rows);
    if (store === 'settings') expect(added.map((row) => JSON.parse(row).key)).toEqual(['course']);
  }
  expect(errors).toEqual([]);
  await Promise.all(Object.values(builds).map((path) => rm(path, { recursive: true, force: true })));
});
