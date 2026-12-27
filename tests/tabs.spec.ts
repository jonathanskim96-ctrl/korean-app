/// <reference types="node" />
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { build, type Plugin } from 'vite';
import { gradeStep, newStepCard } from '../src/course2/steps';
import { AuthError, type Session } from '../src/sync/adapter';
import { CLOSE_OTHERS, REOPEN } from '../src/tabs';
import { fakeServer } from './fake-adapter';
import { rawChrome, type Tab } from './raw-chrome';
import { btn, h1, put, rows } from './lesson-helpers';

// Old windows beside a new version. Built apps at ONE address, so they share a worker and storage. All made up.
const HOST = 'https://example.invalid';
const PREFIX = '/repo-name/';

/**
 * 'old' stands for the live version: it doesn't answer pings (its `kapp-` names are changed), and it merges
 * as the released app does. 'off' is this version, 'on' has the new course on, and 'later' is an update.
 */
type Name = 'old' | 'off' | 'on' | 'later';
const builds = {} as Record<Name, string>;
let temp = '';

function variant(name: Name): Plugin {
  const change = (code: string, from: RegExp, to: string) => {
    const out = code.replace(from, to);
    if (out === code) throw new Error(`tabs.spec: ${from} no longer matches`);
    return out;
  };
  return {
    name: `tabs-${name}`,
    enforce: 'pre',
    transform(code, id) {
      const file = id.replaceAll('\\', '/').split('/src/')[1];
      if (file === 'main.ts') return `${code}\ndocument.documentElement.dataset.build = '${name}';`;
      if (file === 'course2/flag.ts') {
        return code.replace(/NEW_COURSE: boolean = [^;]+;/, `NEW_COURSE: boolean = ${name === 'on'};`);
      }
      if (name !== 'old') return;
      if (file === 'tabs.ts') return change(code, /kapp-/g, 'oldx-');
      if (file === 'merge.ts') {
        return `${change(code, /export function planMerge/, 'function unused_planMerge')}
export { planMerge } from '../tests/course2-old/merge';\nvoid unused_planMerge;`;
      }
    },
  };
}

test.beforeAll(async () => {
  test.setTimeout(180_000);
  temp = await mkdtemp(join(tmpdir(), 'korean-app-tabs-'));
  const nodeEnv = process.env.NODE_ENV;
  // An earlier spec's dev server leaves 'development' here, and such a build registers no worker.
  process.env.NODE_ENV = 'production';
  process.env.VITE_SUPABASE_URL = HOST;
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_test';
  for (const name of ['old', 'off', 'on', 'later'] as const) {
    builds[name] = join(temp, name);
    await build({ logLevel: 'error', plugins: [variant(name)], build: { outDir: builds[name], emptyOutDir: true } });
  }
  const worker = join(builds.old, 'sw.js');
  writeFileSync(worker, readFileSync(worker, 'utf8').replaceAll('kapp-', 'oldx-'));
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  if (nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = nodeEnv;
});

test.afterAll(async () => { await rm(temp, { recursive: true, force: true }); });

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};

/** One address. `dir` is what is deployed, and `sw` serves another build's worker beside it. */
async function serve() {
  // `broken` is a file that is missing from the deploy.
  const site = { dir: builds.old, sw: '', broken: '', url: '', origin: '', close: async () => {} };
  const server: Server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname;
    const send = (type: string, body: string | Buffer, status = 200) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'max-age=600' });
      res.end(body);
    };
    // Pages of other sites at the same address. They answer nothing.
    if (path === `${PREFIX}other.html` || path === '/elsewhere/') return send(TYPES['.html']!, '<title>Other</title>');
    const name = path.startsWith(PREFIX) ? path.slice(PREFIX.length) || 'index.html' : '';
    if (site.broken && name === site.broken) return send('text/plain', 'not found', 404);
    // An earlier build's files stay reachable, so a window left on it can still load them.
    for (const dir of name === 'sw.js' ? [site.sw || site.dir] : [site.dir, ...Object.values(builds)]) {
      try {
        return send(TYPES[extname(name)] ?? 'application/octet-stream', readFileSync(join(dir, name)));
      } catch { /* the next one */ }
    }
    send('text/plain', 'not found', 404);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  site.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  site.url = `${site.origin}${PREFIX}`;
  site.close = () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()); });
  return site;
}
type Site = Awaited<ReturnType<typeof serve>>;

/** A window that counts how often it loads. */
async function open(context: BrowserContext, url: string) {
  const page = await context.newPage();
  const seen = { loads: 0, errors: [] as string[] };
  page.on('load', () => { seen.loads++; });
  page.on('pageerror', (e) => seen.errors.push(e.message));
  await page.goto(url);
  return { page, seen };
}

const on = (page: Page) => expect(page.locator('html'));
/** A message on the screen, not the copy of it that is only announced. */
const said = (page: Page, text: string) => page.locator('p:not(.sr-only)', { hasText: text });
const controlled = (page: Page) => page.evaluate(async () => {
  const done = (async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((next) => navigator.serviceWorker.addEventListener('controllerchange', next, { once: true }));
    }
    return '';
  })();
  const stuck = new Promise<string>((tell) => setTimeout(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    tell(`no worker: installing ${r?.installing?.state}, waiting ${r?.waiting?.state}, active ${r?.active?.state}, `
      + `caches ${await caches.keys()}`);
  }, 30_000));
  return Promise.race([done, stuck]);
}).then((problem) => expect(problem).toBe(''));
const tall = async (...buttons: Locator[]) => {
  for (const b of buttons) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);
};
const skip = async (page: Page) => {
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Settings')).toBeVisible();
};

/** The name of the worker's file cache, which changes when a new worker has installed. */
const cacheNames = (page: Page) => page.evaluate(async () => (await caches.keys()).join());

/** Waits for a new worker to take over, then past the time it gives windows to answer. */
async function updated(page: Page, before: string): Promise<void> {
  await expect.poll(async () => {
    const now = await cacheNames(page);
    return now !== before && !now.includes(',');
  }).toBe(true);
  await page.waitForFunction(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return r?.active?.state === 'activated' && !r.installing && !r.waiting;
  }, undefined, { timeout: 15_000 });
  await page.waitForTimeout(2000);
}

test('an old window is reloaded exactly once, and nothing else is', async ({ context }) => {
  const site = await serve();
  const old = await open(context, site.url);
  await controlled(old.page);
  await skip(old.page);
  await on(old.page).toHaveAttribute('data-build', 'old');
  const others = [await open(context, `${site.url}other.html`), await open(context, `${site.origin}/elsewhere/`)];
  old.seen.loads = 0;

  site.dir = builds.off;
  const fresh = await open(context, site.url);
  await on(old.page).toHaveAttribute('data-build', 'off', { timeout: 20_000 });
  await old.page.waitForTimeout(6000);
  expect(old.seen.loads).toBe(1);
  expect(fresh.seen.loads).toBe(1);
  for (const other of others) expect(other.seen.loads).toBe(1);
  await expect(btn(old.page, 'Settings')).toBeVisible();
  expect([...old.seen.errors, ...fresh.seen.errors]).toEqual([]);
  await site.close();
});

test('a later update leaves a new window, and what is typed in it, alone', async ({ context }) => {
  const site = await serve();
  site.dir = builds.off;
  const first = await open(context, site.url);
  await controlled(first.page);
  await skip(first.page);
  await btn(first.page, 'Fix list').click();
  const field = first.page.getByLabel('What you meant');
  await field.fill('Half typed');
  const before = await cacheNames(first.page);
  first.seen.loads = 0;

  site.dir = builds.later;
  const second = await open(context, site.url);
  await on(second.page).toHaveAttribute('data-build', 'later');
  await updated(second.page, before);
  expect(first.seen.loads).toBe(0);
  await expect(field).toHaveValue('Half typed');
  await on(first.page).toHaveAttribute('data-build', 'off');
  await site.close();
});

test('a first install reloads nothing', async ({ context }) => {
  const site = await serve();
  site.dir = builds.on;
  const first = await open(context, site.url);
  await controlled(first.page);
  await expect(btn(first.page, 'Settings')).toBeVisible();
  await first.page.waitForTimeout(6000);
  expect(first.seen).toEqual({ loads: 1, errors: [] });
  await site.close();
});

test('two new windows, and pages of other sites, block nothing', async ({ context }) => {
  const site = await serve();
  site.dir = builds.on;
  const first = await open(context, site.url);
  await controlled(first.page);
  await expect(btn(first.page, 'Settings')).toBeVisible();
  await open(context, `${site.url}other.html`);
  await open(context, `${site.origin}/elsewhere/`);
  const second = await open(context, `${site.url}index.html?from=home-screen`);
  await expect(btn(second.page, 'Settings')).toBeVisible({ timeout: 3000 });
  // A quick check says nothing about the update.
  await first.page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.textContent?.includes('Finishing the update')) Object.assign(window, { flashed: true });
    }).observe(document, { childList: true, subtree: true });
  });
  await first.page.reload();
  await expect(btn(first.page, 'Settings')).toBeVisible({ timeout: 3000 });
  await expect(said(first.page, CLOSE_OTHERS)).toHaveCount(0);
  expect(await first.page.evaluate(() => (window as unknown as { flashed?: boolean }).flashed)).toBeUndefined();
  await site.close();
});

test('an old window that stays blocks the new course until it is closed', async ({ context }) => {
  const site = await serve();
  site.dir = builds.on;
  const first = await open(context, site.url);
  await controlled(first.page);
  await expect(btn(first.page, 'Settings')).toBeVisible();
  // Opened after this worker took over, with old code, so the worker never reloads it.
  site.dir = builds.old;
  site.sw = builds.on;
  const stale = await open(context, site.url);
  await on(stale.page).toHaveAttribute('data-build', 'old');
  site.dir = builds.on;

  await first.page.reload();
  await expect(first.page.getByText('Finishing the update…')).toBeVisible();
  await expect(btn(first.page, 'Continue anyway')).toHaveCount(0); // only after the wait
  await expect(said(first.page, CLOSE_OTHERS)).toBeVisible({ timeout: 45_000 });
  await expect(btn(first.page, 'Settings')).toHaveCount(0);
  const again = btn(first.page, 'Try again');
  await tall(again, btn(first.page, 'Continue anyway'));
  expect(await first.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(stale.seen.loads).toBe(1);

  await stale.page.close();
  await again.click();
  await expect(btn(first.page, 'Settings')).toBeVisible({ timeout: 15_000 });
  await site.close();
});

test('the new course waits while the old worker is still in charge', async ({ context }) => {
  const site = await serve();
  const first = await open(context, site.url);
  await controlled(first.page);
  await skip(first.page);
  // The new page arrives, but its worker doesn't.
  site.dir = builds.on;
  site.sw = builds.old;
  await first.page.reload();
  await on(first.page).toHaveAttribute('data-build', 'on');
  await expect(said(first.page, REOPEN)).toBeVisible({ timeout: 45_000 });
  await expect(btn(first.page, 'Settings')).toHaveCount(0);

  // Opening it again picks up the worker.
  site.sw = '';
  await first.page.reload();
  await expect(btn(first.page, 'Settings')).toBeVisible({ timeout: 45_000 });
  await site.close();
});

test('a failed install is repaired by Try again', async ({ context }) => {
  const site = await serve();
  const first = await open(context, site.url);
  await controlled(first.page);
  await skip(first.page);
  site.dir = builds.on;
  site.broken = 'icons/icon-512.png';
  await first.page.reload();
  await expect(said(first.page, REOPEN)).toBeVisible({ timeout: 45_000 });
  await tall(btn(first.page, 'Try again'), btn(first.page, 'Continue anyway'));

  site.broken = '';
  first.seen.loads = 0;
  await btn(first.page, 'Try again').click();
  await expect(btn(first.page, 'Settings')).toBeVisible({ timeout: 45_000 });
  expect(first.seen.loads).toBe(0);
  await site.close();
});

const faults = {
  'the worker cannot register': () => {
    navigator.serviceWorker.register = () => Promise.reject(new Error('refused'));
  },
  'asking for the worker throws': () => {
    Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => { throw new Error('broken'); } });
  },
};
for (const [name, fault] of Object.entries(faults)) {
  test(`he can always get in when ${name}`, async ({ context }) => {
    await context.addInitScript(fault);
    const site = await serve();
    site.dir = builds.on;
    const first = await open(context, site.url);
    const anyway = btn(first.page, 'Continue anyway');
    await expect(said(first.page, REOPEN)).toBeVisible({ timeout: 45_000 });
    await tall(btn(first.page, 'Try again'), anyway);
    await anyway.click();
    await expect(btn(first.page, 'Settings')).toBeVisible();
    // The choice is not remembered.
    await first.page.reload();
    await expect(first.page.getByText('Finishing the update…')).toBeVisible();
    expect(first.seen.errors).toEqual([]);
    await site.close();
  });
}

const courseRow = async (page: Page) => (await rows(page, 'settings')).find((r) => r.key === 'course');

test('Start waits for an old window, and can be continued anyway', async ({ context }) => {
  const site = await serve();
  site.dir = builds.on;
  const first = await open(context, site.url);
  await controlled(first.page);
  await btn(first.page, 'Get started').click();
  site.dir = builds.old;
  site.sw = builds.on;
  const stale = await open(context, site.url);
  await on(stale.page).toHaveAttribute('data-build', 'old');

  await btn(first.page, 'Start the new course').click();
  await expect(said(first.page, 'Finishing the update…')).toBeVisible({ timeout: 10_000 });
  await expect(said(first.page, CLOSE_OTHERS)).toBeVisible({ timeout: 45_000 });
  const anyway = btn(first.page, 'Continue anyway');
  await tall(btn(first.page, 'Try again'), anyway);
  expect(await courseRow(first.page)).toBeUndefined();
  await anyway.click();
  await expect(btn(first.page, "Start today's lesson")).toBeVisible();
  expect(await courseRow(first.page)).toBeDefined();
  await site.close();
});

/** Notes the longest time the page's timers stood still, which shows that it was frozen. */
const watchTimers = (tab: Tab) => tab.run(() => {
  let last = Date.now();
  Object.assign(window, { gap: 0 });
  setInterval(() => {
    const w = window as unknown as { gap: number };
    w.gap = Math.max(w.gap, Date.now() - last);
    last = Date.now();
  }, 100);
});
const longestGap = (tab: Tab) => tab.run(() => (window as unknown as { gap: number }).gap);
const hasButton = (tab: Tab, name: string) => () => tab.run((text) =>
  [...document.querySelectorAll('button')].some((b) => b.textContent === text), name);
const tap = async (tab: Tab, name: string) => {
  await expect.poll(hasButton(tab, name), { timeout: 20_000 }).toBe(true);
  await tab.run((text) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!.click(), name);
};
/** The window has its lock, so it can be frozen. */
const locked = (tab: Tab) => expect.poll(() => tab.run(async () =>
  (await navigator.locks.query()).held!.filter((l) => l.name!.startsWith('kapp-window|')).length)).toBeGreaterThan(0);
/** Puts another tab in front, then freezes this one. Only a hidden tab freezes. */
async function freeze(chrome: Awaited<ReturnType<typeof rawChrome>>, tab: Tab): Promise<void> {
  await watchTimers(tab);
  await (await chrome.tab('about:blank')).front();
  await expect.poll(() => tab.run(() => document.visibilityState)).toBe('hidden');
  await tab.freeze(true);
}

test('a frozen window of this version does not block opening', async () => {
  const chrome = await rawChrome();
  const site = await serve();
  site.dir = builds.on;
  try {
    const first = await chrome.tab(site.url);
    await expect.poll(hasButton(first, 'Settings'), { timeout: 20_000 }).toBe(true);
    await locked(first);
    await freeze(chrome, first);
    const second = await chrome.tab(site.url);
    await second.front();
    await expect.poll(hasButton(second, 'Settings'), { timeout: 15_000 }).toBe(true);
    // A hidden window's timers run about once a second anyway, so only a much longer gap shows it was frozen.
    await new Promise((done) => setTimeout(done, 3000));
    await first.freeze(false);
    await expect.poll(() => longestGap(first)).toBeGreaterThan(2500);
  } finally {
    await chrome.close();
    await site.close();
  }
});

test('a later update does not reload a frozen window of this version', async () => {
  const chrome = await rawChrome();
  const site = await serve();
  site.dir = builds.on;
  try {
    const first = await chrome.tab(site.url);
    await tap(first, 'Fix list');
    await expect.poll(() => first.run(() => !!document.querySelector('input'))).toBe(true);
    await first.run(() => {
      const input = document.querySelector('input')!;
      input.value = 'Half typed';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await locked(first);
    await freeze(chrome, first);
    first.loads = 0;

    site.dir = builds.later;
    const second = await chrome.tab(site.url);
    await second.front();
    // The new worker has taken over, and had longer than it gives a window to answer.
    await expect.poll(() => second.run(async () => (await navigator.serviceWorker.ready).active!.state)).toBe('activated');
    await expect.poll(() => second.run(async () => (await caches.keys()).length)).toBe(1);
    await new Promise((done) => setTimeout(done, 9000));

    await first.freeze(false);
    await new Promise((done) => setTimeout(done, 2000));
    expect(first.loads).toBe(0);
    expect(await first.run(() => document.querySelector('input')!.value)).toBe('Half typed');
    expect(await longestGap(first)).toBeGreaterThan(5000);
  } finally {
    await chrome.close();
    await site.close();
  }
});

/** Answers the app's sync requests from a made-up server. */
const serveFrom = (fake: ReturnType<typeof fakeServer>, context: BrowserContext) => context.route(`${HOST}/**`, async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH' };
  const reply = (status: number, body: unknown) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
  if (request.method() === 'OPTIONS') return reply(200, {});
  const session = { accessToken: (request.headers()['authorization'] ?? '').replace('Bearer ', '') } as Session;
  const table = url.pathname.split('/').pop()!;
  const value = (name: string) => Number(url.searchParams.get(name)!.replace(/^(eq|gt)\./, ''));
  try {
    if (url.pathname === '/auth/v1/token') {
      const made = await fake.adapter.signIn('learner@example.invalid', 'right');
      return await reply(200, {
        access_token: made.accessToken, refresh_token: made.refreshToken, expires_in: 3600,
        user: { id: made.account, email: made.email },
      });
    }
    if (request.method() === 'GET') return await reply(200, await fake.adapter.pull(session, table, value('seq'), value('limit')));
    if (request.method() === 'POST') return await reply(201, await fake.adapter.insert(session, table, request.postDataJSON()));
    const key = url.searchParams.get('key')!.replace(/^eq\./, '');
    const seq = await fake.adapter.update(session, table, { key, data: request.postDataJSON().data }, value('seq'));
    return await reply(200, seq === null ? [] : [{ seq }]);
  } catch (error) {
    return reply(error instanceof AuthError ? 401 : 500, {});
  }
});

test('an old tab left open through the update loses nothing of the new course', async ({ context }) => {
  const fake = fakeServer();
  await serveFrom(fake, context);
  const site: Site = await serve();
  const old = await open(context, site.url);
  await controlled(old.page);
  await skip(old.page);
  await btn(old.page, 'Sign in').click();
  await old.page.getByLabel('Email').fill('learner@example.invalid');
  await old.page.getByLabel('Password').fill('right');
  await btn(old.page, 'Sign in').click();
  await expect(h1(old.page, 'Korean App')).toBeVisible();

  site.dir = builds.on;
  const tab = await open(context, site.url);
  await on(old.page).toHaveAttribute('data-build', 'on', { timeout: 20_000 });
  await expect(btn(tab.page, 'Settings')).toBeVisible({ timeout: 20_000 });
  await expect(btn(old.page, 'Settings')).toBeVisible({ timeout: 20_000 });

  const sync = async (page: Page) => {
    const before = fake.pulls;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => fake.pulls).toBeGreaterThan(before);
    await page.waitForTimeout(900);
  };
  const onServer = () => (fake.rows('cards')[0]?.data as { step?: number } | undefined)?.step;
  // A card steps down and is sent, then steps up again the same day without being sent: the case where
  // the old version puts its older copy back.
  const now = Date.now();
  const down = gradeStep({ ...newStepCard('kw-1-001', new Date(now - 2 * 864e5)), step: 4 },
    { ok: false, step: 4, kind: 'spell' }, new Date(now));
  await put(tab.page, { cards: [down] });
  await sync(tab.page);
  await expect.poll(onServer).toBe(3);
  const up = gradeStep(down, { ok: true, step: 3, kind: 'buildWords' }, new Date(now + 1000));
  await put(tab.page, { cards: [up] });
  await sync(old.page);
  expect((await rows(tab.page, 'cards'))[0]).toMatchObject({ step: 4, stepAt: up.stepAt });
  await sync(tab.page);
  await expect.poll(onServer).toBe(4);
  expect([...old.seen.errors, ...tab.seen.errors]).toEqual([]);
  await site.close();
});
