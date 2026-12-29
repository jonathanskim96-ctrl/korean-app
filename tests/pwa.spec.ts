/// <reference types="node" />
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { build, type Plugin } from 'vite';
import type { Manifest } from '../src/course2/audio/manifest';
import { createCard } from '../src/schedule';

// The built app, in temporary folders, on its own small servers. All data is made up.
let temp = '';
let buildA = '';
let buildB = '';
/** Like A, but with sync configured against an address that can't exist. */
let buildSync = '';
/** Like the live app before this update: an empty list of clips, kept by its worker under the plain address. */
let buildLive = '';
let buildNew = '';
const HOST = 'https://example.invalid';

/** Build B differs from A in the page title and in the script. */
const markB: Plugin = {
  name: 'mark-build-b',
  transformIndexHtml: (html) => html.replace('<title>Korean App</title>', '<title>Korean App B</title>'),
  transform(code, id) {
    if (id.replaceAll('\\', '/').endsWith('/src/main.ts')) return `${code}\ndocument.documentElement.dataset.build = 'B';`;
  },
};

const liveLike = (outDir: string): Plugin[] => [{
  name: 'live-like',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replaceAll('\\', '/').endsWith('/src/course2/audio/manifest.ts')) return;
    return code.replace(/manifest\.json\?v=\$\{[^}]*\}/, 'manifest.json');
  },
  writeBundle: { order: 'pre', sequential: true, handler: () => writeFileSync(join(outDir, 'audio/manifest.json'), '{"version":1,"clips":{}}') },
}, {
  // After the worker's list of files is written, so it lists only what the live app's did.
  name: 'live-like-worker',
  writeBundle: {
    order: 'post',
    sequential: true,
    handler() {
      const file = join(outDir, 'sw.js');
      writeFileSync(file, readFileSync(file, 'utf8').replace(/,"audio\/manifest\.json\?v=[^"]*":"[0-9a-f]*"/, ''));
    },
  },
}];

test.beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'korean-app-pwa-'));
  buildA = join(temp, 'a');
  buildB = join(temp, 'b');
  buildSync = join(temp, 'sync');
  buildLive = join(temp, 'live');
  buildNew = join(temp, 'new');
  // build() sets NODE_ENV, which would turn a later dev server in this process into a production one.
  const nodeEnv = process.env.NODE_ENV;
  // The settings are given here, so a .env.local file can't change what is tested.
  for (const [outDir, plugins, url, key] of [
    [buildA, [], '', ''], [buildB, [markB], '', ''], [buildSync, [], HOST, 'sb_publishable_test'],
  ] as const) {
    process.env.VITE_SUPABASE_URL = url;
    process.env.VITE_SUPABASE_ANON_KEY = key;
    await build({ logLevel: 'error', plugins: [...plugins], build: { outDir, emptyOutDir: true } });
  }
  const course = process.env.VITE_COURSE;
  delete process.env.VITE_COURSE;
  process.env.VITE_SUPABASE_URL = process.env.VITE_SUPABASE_ANON_KEY = '';
  process.env.NODE_ENV = 'production';
  await build({ logLevel: 'error', plugins: liveLike(buildLive), build: { outDir: buildLive, emptyOutDir: true } });
  await build({ logLevel: 'error', build: { outDir: buildNew, emptyOutDir: true } });
  if (course !== undefined) process.env.VITE_COURSE = course;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  if (nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = nodeEnv;
});

test.afterAll(async () => { await rm(temp, { recursive: true, force: true }); });

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

/** Serves one build under a prefix, with HTTP caching like GitHub Pages. */
async function serve(prefix: string) {
  const site = {
    dir: buildA,
    mode: 'up' as 'up' | 'down' | 'hang' | 'error',
    fail: '',
    /** Files that are served with other bytes than the build has, as a half-finished deploy would. */
    swap: new Map<string, Buffer>(),
    seen: [] as string[],
    url: '',
    close: async () => {},
  };
  const server: Server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname;
    site.seen.push(`${req.method} ${path}`);
    if (site.mode === 'down') return void req.socket.destroy();
    if (site.mode === 'hang') return;
    if (site.mode === 'error' || (site.fail && path.endsWith(site.fail))) return void res.writeHead(500).end('broken');
    const name = path.startsWith(prefix) ? path.slice(prefix.length) || 'index.html' : '';
    try {
      const body = site.swap.get(name) ?? readFileSync(join(site.dir, name));
      res.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  site.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${prefix}`;
  site.close = () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()); });
  return site;
}
type Site = Awaited<ReturnType<typeof serve>>;

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function offline(context: BrowserContext, site: Site, off = true): Promise<void> {
  site.mode = off ? 'down' : 'up';
  await context.setOffline(off);
}

/** Open the app, wait for the worker, and save a made-up card that is due. */
async function install(page: Page, site: Site): Promise<void> {
  await page.goto(site.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
    }
  });
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Starting check')).toBeVisible();
  const yesterday = new Date(Date.now() - 86_400_000);
  const card = createCard('p001', yesterday, 'understand');
  await page.evaluate(async (row) => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open('korean-app');
      open.onsuccess = () => done(open.result);
    });
    const tx = db.transaction(['cards', 'checkState'], 'readwrite');
    tx.objectStore('cards').put(row);
    tx.objectStore('checkState').put({ id: 'check', seed: 1, order: [], ratings: {}, spot: [], spotResults: {}, finished: true });
    await new Promise((done) => { tx.oncomplete = done; });
    db.close();
  }, { ...card, introducedAt: yesterday });
  await page.reload();
  await expect(btn(page, "Start today's lesson")).toBeVisible();
}

const saved = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((done) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => done(open.result);
  });
  const rows = (store: string) => new Promise<unknown[]>((done) => {
    const get = db.transaction(store).objectStore(store).getAll();
    get.onsuccess = () => done(get.result);
  });
  const result = JSON.stringify([await rows('cards'), await rows('reviews'), await rows('checkState')]);
  db.close();
  return { version: db.version, result };
});

async function reviewOne(page: Page): Promise<void> {
  await btn(page, 'Short review (5 min)').click();
  await btn(page, "I don't know").click();
  await btn(page, 'Next').click();
  await expect(btn(page, "I don't know")).toBeHidden();
}

const appCaches = (page: Page) => page.evaluate(async () => {
  const scope = (await navigator.serviceWorker.ready).scope;
  return (await caches.keys()).filter((name) => name.startsWith(`korean-app|${scope}|`));
});

/** No worker is installing or waiting. */
const settled = (page: Page) => page.waitForFunction(async () => {
  const r = await navigator.serviceWorker.getRegistration();
  return !!r?.active && r.active.state === 'activated' && !r.installing && !r.waiting;
});

for (const prefix of ['/', '/repo-name/']) {
  test(`installable and works offline at ${prefix}`, async ({ page, context }) => {
    const site = await serve(prefix);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, site);

    const manifest = await page.evaluate(async () => {
      const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
      const json = await (await fetch(link)).json();
      const icons = await Promise.all((json.icons as { src: string; sizes: string; purpose: string }[]).map(async (icon) => {
        const image = new Image();
        image.src = new URL(icon.src, link).href;
        await image.decode();
        const size = image.naturalWidth;
        const canvas = new OffscreenCanvas(size, image.naturalHeight).getContext('2d')!;
        canvas.drawImage(image, 0, 0);
        const data = canvas.getImageData(0, 0, size, size).data;
        // How far the white letter reaches from the middle, as a share of the width.
        let reach = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i]! > 128 && data[i + 3]! > 0) {
            reach = Math.max(reach, Math.hypot((i / 4) % size - size / 2, Math.floor(i / 4 / size) - size / 2) / size);
          }
        }
        return { purpose: icon.purpose, sizes: icon.sizes, actual: `${size}x${image.naturalHeight}`, corner: data[3], reach };
      }));
      return {
        display: json.display, id: json.id,
        start: new URL(json.start_url, link).href, scope: new URL(json.scope, link).href,
        worker: (await navigator.serviceWorker.ready).scope, icons,
      };
    });
    expect(manifest).toMatchObject({ display: 'standalone', start: site.url, scope: site.url, worker: site.url });
    expect(manifest.id).toBeUndefined();
    expect(manifest.icons.map((i) => `${i.purpose} ${i.sizes}`)).toEqual(['any 192x192', 'any 512x512', 'maskable 512x512']);
    for (const icon of manifest.icons) {
      expect(icon.actual).toBe(icon.sizes);
      expect(icon.reach).toBeGreaterThan(0.2);
    }
    const maskable = manifest.icons[2]!;
    expect(maskable.corner).toBe(255);
    expect(maskable.reach).toBeLessThan(0.4);
    expect(manifest.icons[0]!.corner).toBe(0);
    expect(readFileSync(join(buildA, 'index.html'), 'utf8')).not.toMatch(/(src|href)="\//);

    // Only the built files are cached: not other requests, other sites, or anything sent.
    const other = await serve('/');
    await page.evaluate(async (elsewhere) => {
      await fetch(elsewhere, { mode: 'no-cors' });
      await fetch('not-a-built-file');
      await fetch('manifest.webmanifest', { method: 'POST', body: 'x' });
    }, other.url);
    expect(site.seen).toContain(`POST ${prefix}manifest.webmanifest`);
    const cachedUrls = await page.evaluate(async () => {
      const names = await caches.keys();
      return (await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))).flat();
    });
    expect(cachedUrls.length).toBeGreaterThanOrEqual(7);
    for (const url of cachedUrls) expect(url.startsWith(site.url)).toBe(true);
    expect(cachedUrls.join()).not.toMatch(/not-a-built-file|sw\.js/);
    await other.close();

    await offline(context, site);
    await page.reload();
    await expect(btn(page, "Start today's lesson")).toBeVisible();
    expect(await page.locator('link[rel="manifest"]').count()).toBe(1);
    await btn(page, 'Level map').click();
    await expect(page.getByRole('heading', { name: 'Level map' })).toBeVisible();
    await btn(page, 'Home').click();
    const before = await saved(page);
    await reviewOne(page);
    expect((await saved(page)).result).not.toBe(before.result);
    // A lesson starts with the internet off too.
    await page.reload();
    await btn(page, "Start today's lesson").click();
    await expect(page.getByRole('heading', { name: 'Quick check' })).toBeVisible();
    await btn(page, 'Not yet').click();
    await page.goto(`${site.url}index.html?from=home-screen`);
    await expect(page.getByRole('heading', { name: 'Korean App', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
    await site.close();
  });
}

test('an audio clip is kept once it has played, through an update, and never fetched up front', async ({ page, context }) => {
  const site = await serve('/');
  const [text, [clip]] = Object.entries((JSON.parse(readFileSync(join(buildA, 'audio/manifest.json'), 'utf8')) as Manifest).clips)[0]!;
  expect(text).toMatch(/^[가-힣]/);
  const path = `/audio/${clip!.file}`;
  await install(page, site);
  expect(site.seen.filter((line) => line.endsWith('.mp3'))).toEqual([]);

  const play = () => page.evaluate((src) => new Promise<string>((done) => {
    const audio = new Audio(src);
    audio.muted = true;
    audio.onended = () => done('ended');
    audio.onerror = () => done('error');
    audio.play().catch((e: Error) => done(e.message));
  }), path);
  expect(await play()).toBe('ended');
  expect(site.seen).toContain(`GET ${path}`);

  site.dir = buildB;
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.build)).toBe('B');
  await settled(page);
  await offline(context, site);
  await page.reload();
  expect(await play()).toBe('ended');
  await site.close();
});

test('the season summary opens offline in the built app', async ({ page, context }) => {
  const site = await serve('/');
  await install(page, site);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open('korean-app');
      open.onsuccess = () => done(open.result);
    });
    const tx = db.transaction(['progress', 'reviews', 'talks'], 'readwrite');
    const row = (unit: number, lesson: number, more: object) => ({
      uid: `u${String(unit).padStart(2, '0')}-l${lesson}`, unit, lesson, startedDay: '2000-01-01', updatedAt: new Date(),
      reviewSecondsUsed: 0, reviewOver: false, newDone: [], quizDone: [], quizSecondsUsed: 0, picks: {}, ...more,
    });
    for (let unit = 1; unit <= 10; unit++) {
      for (let lesson = 1; lesson <= 5; lesson++) {
        tx.objectStore('progress').put(row(unit, lesson, { step: 'done', completedDay: '2000-01-01' }));
      }
    }
    tx.objectStore('progress').put(row(201, 5, { step: 'take' }));
    tx.objectStore('reviews').put({ uid: 'r', phraseId: 'p001', at: new Date(), correct: true, mode: 'keyboard', answer: '' });
    await new Promise((done) => { tx.oncomplete = done; });
    db.close();
  });
  await offline(context, site);
  await page.reload();
  await btn(page, 'Season summary').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Season 1 summary' })).toBeVisible();
  await expect(page.getByText('Moved to Recall: 1 word or phrase', { exact: true })).toBeVisible();
  await expect(page.getByText('Moved to Used: 0 words and phrases', { exact: true })).toBeVisible();
  await site.close();
});

test('an update shows after one online reload, then works offline, and keeps progress', async ({ page, context }) => {
  const site = await serve('/repo-name/');
  await install(page, site);
  await reviewOne(page);
  const progress = await saved(page);
  const [cacheA] = await appCaches(page);
  // Caches that are not this app's own stay, including another copy of the app at a different address.
  const others = ['unrelated', `korean-app|${new URL('/', site.url).href}|old`];
  await page.evaluate(async (names) => { for (const name of names) await caches.open(name); }, others);

  site.dir = buildB;
  await page.reload();
  await expect(page).toHaveTitle('Korean App B');
  await expect(page.locator('html')).toHaveAttribute('data-build', 'B');
  await expect.poll(async () => {
    const names = await appCaches(page);
    return names.length === 1 && names[0] !== cacheA;
  }).toBe(true);
  await settled(page);
  expect(await page.evaluate(() => caches.keys())).toEqual(expect.arrayContaining(others));

  await offline(context, site);
  await page.reload();
  await expect(page).toHaveTitle('Korean App B');
  await expect(page.locator('html')).toHaveAttribute('data-build', 'B');
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
  expect(await saved(page)).toEqual(progress);
  await site.close();
});

test('a failed update leaves the old version working offline', async ({ page, context }) => {
  const site = await serve('/');
  await install(page, site);
  const before = await appCaches(page);
  const progress = await saved(page);

  site.dir = buildB;
  site.fail = 'icon-512.png';
  site.seen.length = 0;
  await page.reload();
  await expect(page).toHaveTitle('Korean App B'); // online, the page is still the newest one
  await expect.poll(() => site.seen).toContain('GET /icons/icon-512.png');
  await settled(page);
  expect(await appCaches(page)).toEqual(before);

  await offline(context, site);
  await page.reload();
  await expect(page).toHaveTitle('Korean App');
  await expect(btn(page, "Start today's lesson")).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-build', 'B');
  expect(await saved(page)).toEqual(progress);
  await site.close();
});

const scriptOfB = () => `assets/${readdirSync(join(buildB, 'assets')).find((f) => f.endsWith('.js'))!}`;
const halfDeploys = [
  { name: 'the old page beside the new files', file: () => 'index.html', bytes: () => readFileSync(join(buildA, 'index.html')) },
  { name: 'a cut-off script', file: scriptOfB, bytes: () => readFileSync(join(buildB, scriptOfB())).subarray(0, 500) },
];

for (const half of halfDeploys) {
  test(`${half.name} is not installed, and the finished deploy is picked up later`, async ({ page, context }) => {
    const site = await serve('/');
    await install(page, site);
    const before = await appCaches(page);
    const progress = await saved(page);
    const http = await context.newCDPSession(page);

    site.dir = buildB;
    site.swap.set(half.file(), half.bytes());
    site.seen.length = 0;
    await page.reload();
    await expect.poll(() => site.seen).toContain('GET /index.html'); // only the installing worker asks for this
    await settled(page);
    expect(await appCaches(page)).toEqual(before);

    await http.send('Network.clearBrowserCache');
    await offline(context, site);
    await page.reload();
    await expect(page).toHaveTitle('Korean App');
    await expect(btn(page, "Start today's lesson")).toBeVisible();
    expect(await saved(page)).toEqual(progress);

    // The deploy finishes. sw.js has not changed, and the next load must try it again.
    await offline(context, site, false);
    site.swap.clear();
    await http.send('Network.clearBrowserCache');
    await page.reload();
    await expect(page).toHaveTitle('Korean App B');
    await expect.poll(async () => {
      const names = await appCaches(page);
      return names.length === 1 && names[0] !== before[0];
    }).toBe(true);
    await settled(page);

    await http.send('Network.clearBrowserCache');
    await offline(context, site);
    await page.reload();
    await expect(page).toHaveTitle('Korean App B');
    await expect(page.locator('html')).toHaveAttribute('data-build', 'B');
    await expect(btn(page, "Start today's lesson")).toBeVisible();
    expect(await saved(page)).toEqual(progress);
    await site.close();
  });
}

test('a slow or broken server falls back to the saved page', async ({ page }) => {
  const site = await serve('/');
  await install(page, site);
  for (const mode of ['error', 'hang'] as const) {
    site.mode = mode;
    const started = Date.now();
    await page.reload();
    await expect(btn(page, "Start today's lesson")).toBeVisible();
    if (mode === 'hang') {
      expect(Date.now() - started).toBeGreaterThanOrEqual(2900);
      expect(Date.now() - started).toBeLessThan(10_000);
    }
  }
  await site.close();
});

test('the worker never caches or answers sign-in or sync requests', async ({ page, context }) => {
  const site = await serve('/');
  site.dir = buildSync;
  const asked: string[] = [];
  const fromWorker: string[] = [];
  page.on('response', (r) => { if (r.url().startsWith(HOST) && r.fromServiceWorker()) fromWorker.push(r.url()); });
  await context.route(`${HOST}/**`, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'OPTIONS') asked.push(`${request.method()} ${url.pathname}`);
    const body = url.pathname === '/auth/v1/token'
      ? { access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u', email: 'learner@example.invalid' } }
      : request.method() === 'GET' ? []
      : request.method() === 'PATCH' ? [{ seq: 2 }]
      : (request.postDataJSON() as { key: string }[]).map(({ key }, i) => ({ key, seq: i + 1 }));
    return route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(body),
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH' },
    });
  });
  await install(page, site);
  const get = () => page.evaluate(async (url) => {
    try { return await (await fetch(url)).text(); } catch { return 'failed'; }
  }, `${HOST}/rest/v1/cards?select=key`);

  await btn(page, 'Sign in').click();
  await page.getByLabel('Email').fill('learner@example.invalid');
  await page.getByLabel('Password').fill('right');
  await btn(page, 'Sign in').click();
  await expect.poll(() => asked).toContain('POST /rest/v1/settings');
  expect(asked).toContain('POST /auth/v1/token');
  expect(await get()).toBe('[]');

  // Offline, a request that was answered before fails, so nothing kept a copy. The app still opens.
  await offline(context, site);
  await context.unroute(`${HOST}/**`);
  expect(await get()).toBe('failed');
  await page.reload();
  await expect(btn(page, "Start today's lesson")).toBeVisible();
  await reviewOne(page);
  expect(await get()).toBe('failed');
  const cachedUrls = await page.evaluate(async () => {
    const names = await caches.keys();
    return (await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))).flat();
  });
  expect(cachedUrls.length).toBeGreaterThanOrEqual(7);
  for (const url of cachedUrls) expect(url.startsWith(site.url)).toBe(true);
  expect(fromWorker).toEqual([]);
  await site.close();
});

test('the dev server registers no worker', async ({ page }) => {
  await page.goto('/');
  await expect(btn(page, 'Skip')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});

test('flashcards work in airplane mode, and the marks survive a reload', async ({ page, context }) => {
  const site = await serve('/app/');
  await install(page, site);
  await offline(context, site);
  await page.reload();
  await btn(page, 'Flashcards').click();
  // Whichever deck comes first, so nothing here depends on the words.
  await page.getByRole('button', { name: /\(\d+ words?\)$/ }).first().click();
  await btn(page, 'Start').click();
  const done = page.getByText('Round done.');
  for (let i = 0; i < 25 && !await done.isVisible(); i++) {
    await page.getByLabel('Type it in English').fill('something');
    await btn(page, 'Check').click();
    await btn(page, 'Count mine as right').click();
    // The next card's front, or the end. The answered card stays while its mark saves.
    await expect(page.locator('.flash.asks').or(done)).toBeVisible();
  }
  await expect(done).toBeVisible();
  const marks = () => page.evaluate(() => new Promise<number>((found) => {
    const open = indexedDB.open('korean-app');
    open.onsuccess = () => {
      const get = open.result.transaction('settings').objectStore('settings').get('flashcards');
      get.onsuccess = () => { found(Object.keys(get.result.value).length); open.result.close(); };
    };
  }));
  const saved = await marks();
  expect(saved).toBeGreaterThan(0);
  await page.reload();
  await expect(btn(page, 'Flashcards')).toBeVisible();
  expect(await marks()).toBe(saved);
  await site.close();
});

test("the first open after an update doesn't get the old, empty list of clips", async ({ page, context }) => {
  const site = await serve('/korean-app/');
  const clips = (json: unknown) => Object.keys((json as Manifest).clips).length;
  const list = () => page.waitForResponse((r) => new URL(r.url()).pathname === '/korean-app/audio/manifest.json');

  // The new course is what plays clips.
  site.dir = buildLive;
  await page.goto(site.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
    }
  });
  const script = readdirSync(join(buildLive, 'assets')).find((f) => f.endsWith('.js'))!;
  for (const file of ['sw.js', `assets/${script}`]) {
    expect(readFileSync(join(buildLive, file), 'utf8')).not.toContain('manifest.json?v=');
  }
  expect(clips(JSON.parse(readFileSync(join(buildLive, 'audio/manifest.json'), 'utf8')))).toBe(0);
  const before = await appCaches(page);

  // The new worker can't install yet, so the old one is still in control when the new page asks.
  site.dir = buildNew;
  site.fail = 'icon-512.png';
  site.seen.length = 0; // the old worker's install asked for the icon too
  const first = list();
  await page.reload();
  expect(clips(await (await first).json())).toBeGreaterThan(0);
  // The failed install has happened, and is over.
  await expect.poll(() => site.seen).toContain('GET /korean-app/icons/icon-512.png');
  await settled(page);
  expect(await appCaches(page)).toEqual(before);

  site.fail = '';
  await page.reload();
  await expect.poll(async () => {
    const names = await appCaches(page);
    return names.length === 1 && names[0] !== before[0];
  }).toBe(true);
  await settled(page);
  await offline(context, site);
  const kept = list();
  await page.reload();
  const response = await kept;
  expect(response.fromServiceWorker()).toBe(true);
  expect(clips(await response.json())).toBeGreaterThan(0);
  await site.close();
});
