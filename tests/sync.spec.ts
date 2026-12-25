/// <reference types="node" />
import { mkdtempSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { AuthError, type Session } from '../src/sync/adapter';
import { fakeServer } from './fake-adapter';
import { btn as tap, finish, h1, partA, progress, rows } from './lesson-helpers';

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const fits = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const b of await page.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);
};

test('without configuration, nothing about sync shows and nothing leaves the app', async ({ page, baseURL }) => {
  const elsewhere: string[] = [];
  page.on('request', (r) => { if (new URL(r.url()).origin !== new URL(baseURL!).origin) elsewhere.push(r.url()); });
  await page.goto('/');
  await btn(page, 'Skip').click();
  await expect(btn(page, 'Settings')).toBeVisible();
  await expect(btn(page, 'Sign in')).toHaveCount(0);
  await btn(page, 'Fix list').click();
  await expect(page.getByText('This list stays on this computer.')).toBeVisible();
  await btn(page, 'Home').click();
  await btn(page, 'Settings').click();
  await expect(page.getByRole('heading', { name: 'Back up' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sync' })).toHaveCount(0);
  expect(elsewhere).toEqual([]);
});

test.describe('with a made-up server', () => {
  const HOST = 'https://example.invalid';
  let server: ViteDevServer;
  let address: string;

  // A second dev server, given a server address that can't exist. Requests to it are answered here.
  test.beforeAll(async () => {
    const port = await new Promise<number>((done) => {
      const probe = net.createServer().listen(0, 'localhost', () => {
        const { port } = probe.address() as net.AddressInfo;
        probe.close(() => done(port));
      });
    });
    process.env.VITE_SUPABASE_URL = HOST;
    process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_test';
    server = await createServer({ server: { port, strictPort: true }, cacheDir: mkdtempSync(join(tmpdir(), 'sync-vite-')) });
    await server.listen();
    address = `http://localhost:${port}`;
  });
  test.afterAll(async () => {
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.VITE_SUPABASE_ANON_KEY;
    await server.close();
  });

  test('sign in, receive progress, send it, work offline, and sign out', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const hosts = new Set<string>();
    page.on('request', (r) => hosts.add(new URL(r.url()).origin));
    const sent: string[] = [];
    await page.route(`${HOST}/**`, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH' };
      const reply = (status: number, body: unknown) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
      if (request.method() === 'OPTIONS') return reply(200, {});
      if (url.pathname === '/auth/v1/token') {
        const { email, password } = request.postDataJSON();
        return password === 'right'
          ? reply(200, { access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: email, email } })
          : reply(400, {});
      }
      const table = url.pathname.split('/').pop()!;
      if (request.method() === 'POST') {
        sent.push(table);
        return reply(201, (request.postDataJSON() as { key: string }[]).map(({ key }, i) => ({ key, seq: 100 + i })));
      }
      if (request.method() === 'PATCH') {
        sent.push(table);
        return reply(200, [{ seq: 200 }]);
      }
      const theirs = table === 'settings' && url.searchParams.get('seq') === 'gt.0';
      return reply(200, theirs ? [
        { key: 'moment', data: { key: 'moment', value: 'On the bus', updatedAt: 9e12 }, seq: 1 },
        { key: 'later', data: { key: 'later', value: 1 }, seq: 2 }, // from a newer build
      ] : []);
    });

    await page.goto(address);
    await btn(page, 'Skip').click();
    await expect(page.getByText('Sign in to sync your progress between your devices.')).toBeVisible();
    expect(sent).toEqual([]);
    await btn(page, 'Sign in').click();
    await page.getByLabel('Email').fill('learner@example.invalid');
    await page.getByLabel('Password').fill('wrong');
    await fits(page);
    await btn(page, 'Sign in').click();
    await expect(page.getByText("That email and password didn't work.")).toBeVisible();
    await page.getByLabel('Password').fill('right');
    await page.getByLabel('Password').press('Enter');

    // What the server had arrives, and Home redraws with it.
    await expect(page.getByText('Your moment: On the bus')).toBeVisible();
    await expect(btn(page, 'Sign in')).toHaveCount(0);
    await expect.poll(() => sent).toContain('settings');
    await expect(page.getByText('Update the app to finish syncing.')).toBeVisible();

    await btn(page, 'Fix list').click();
    await expect(page.getByText('This list is saved on this device, and also goes to your private Supabase account.')).toBeVisible();
    await page.context().setOffline(true);
    await page.getByLabel('What you meant').fill('A test');
    await page.getByLabel('What she said').fill('우산 챙겼어?');
    await btn(page, 'Save').click();
    await expect(page.getByText('Saved. It comes up for review tomorrow.').first()).toBeVisible();
    expect(sent).not.toContain('fixes');
    await page.context().setOffline(false);
    await btn(page, 'Home').click();
    await expect.poll(() => sent).toContain('fixes');

    await btn(page, 'Settings').click();
    await expect(page.getByText('Signed in as learner@example.invalid')).toBeVisible();
    await fits(page);
    await btn(page, 'Sign out').click();
    await expect(page.getByText('Signed out. Everything stays on this device.').first()).toBeVisible();
    await expect(page.getByLabel('Your usual moment')).toHaveValue('On the bus');

    // Another account is refused, and nothing is sent to it.
    const before = sent.length;
    await btn(page, 'Sign in').click();
    await page.getByLabel('Email').fill('someone@example.invalid');
    await page.getByLabel('Password').fill('right');
    await btn(page, 'Sign in').click();
    await expect(page.getByText('This device already syncs with learner@example.invalid.', { exact: false })).toBeVisible();
    await expect(page.getByText('ask for help before changing anything', { exact: false })).toBeVisible();
    await fits(page);
    expect(sent.length).toBe(before);
    expect([...hosts].sort()).toEqual([HOST, address].sort());
    expect(errors).toEqual([]);
  });

  /** Answers one device's requests from a fake server that other devices share. */
  const serveFrom = (fake: ReturnType<typeof fakeServer>, page: Page) => page.route(`${HOST}/**`, async (route) => {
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
        const made = await fake.adapter.signIn(request.postDataJSON().email, request.postDataJSON().password);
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

  test('a lesson half done on one device continues on another, and changes wait while it is open', async ({ browser }) => {
    test.setTimeout(180_000);
    const fake = fakeServer();
    const url = `${address}/?today=2027-01-04&content=fixture`;
    const errors: string[] = [];
    const device = async () => {
      const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
      page.on('pageerror', (e) => errors.push(e.message));
      await serveFrom(fake, page);
      return page;
    };
    const signIn = async (page: Page) => {
      await tap(page, 'Sign in').click();
      await page.getByLabel('Email').fill('learner@example.invalid');
      await page.getByLabel('Password').fill('right');
      await tap(page, 'Sign in').click();
      await expect(h1(page, 'Korean App')).toBeVisible();
    };
    /** Ask for a sync, and wait until it has read everything. */
    const sync = async (page: Page) => {
      const before = fake.pulls;
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await expect.poll(() => fake.pulls).toBeGreaterThan(before);
      await page.waitForTimeout(700);
    };
    const onServer = () => fake.rows('progress').map((r) => r.data as { step: string; check?: { answers: object } });
    const answered = () => Object.keys(onServer()[0]?.check?.answers ?? {}).length;

    const a = await device();
    await partA(a, url, new Date(2027, 0, 4));
    await signIn(a);
    await tap(a, "Start today's lesson").click();
    await tap(a, 'Not yet').click();
    await expect(a.locator('.cue')).toHaveText('cue for u01-i02');
    await tap(a, 'Stop').click();
    await expect.poll(answered).toBe(1);

    const b = await device();
    await b.goto(url);
    await tap(b, 'Skip').click();
    await signIn(b);
    await expect(tap(b, 'Continue lesson')).toBeVisible();
    await tap(b, 'Continue lesson').click();
    await expect(b.locator('.cue')).toHaveText('cue for u01-i02');

    // The other device goes further while this lesson is open.
    await tap(a, 'Continue lesson').click();
    for (const next of ['i03', 'i04', 'i05']) {
      await tap(a, 'Not yet').click();
      await expect(a.locator('.cue')).toHaveText(`cue for u01-${next}`);
    }
    await tap(a, 'Stop').click();
    await expect.poll(answered).toBe(4);
    await sync(b);
    expect(Object.keys((await progress(b, 'u01-l1')).check.answers)).toHaveLength(1);
    await expect(b.locator('.cue')).toHaveText('cue for u01-i02');
    // They arrive on Home, and the lesson carries on from there with no complaint.
    await tap(b, 'Stop').click();
    await expect.poll(async () => Object.keys((await progress(b, 'u01-l1')).check.answers).length).toBe(4);
    await tap(b, 'Continue lesson').click();
    await expect(b.locator('.cue')).toHaveText('cue for u01-i05');
    await finish(b);
    await expect(b.getByText("Today's lesson is done.")).toBeVisible();
    await expect.poll(() => fake.rows('rewards')).toHaveLength(1);

    // The finished lesson and its money reach the first device.
    await sync(a);
    await expect(a.getByText("Today's lesson is done.")).toBeVisible();
    expect((await progress(a, 'u01-l1')).completedDay).toBe((await progress(b, 'u01-l1')).completedDay);
    expect(await rows(a, 'rewards')).toHaveLength(1);

    // Money spent syncs too, and waits while the other device is entering its own.
    await tap(b, 'Coffee fund').click();
    await b.getByLabel('Amount in dollars').fill('2');
    await tap(a, 'Coffee fund').click();
    await a.getByLabel('Amount in dollars').fill('1');
    await tap(a, 'Add').click();
    await tap(a, 'Yes, record it').click();
    await expect(a.locator('.big')).toHaveText('$2');
    await tap(a, 'Home').click();
    await expect.poll(() => fake.rows('rewards')).toHaveLength(2);
    await sync(b);
    expect(await rows(b, 'rewards')).toHaveLength(1);
    await expect(b.getByLabel('Amount in dollars')).toHaveValue('2');
    await tap(b, 'Home').click();
    await expect.poll(async () => (await rows(b, 'rewards')).length).toBe(2);
    expect(errors).toEqual([]);
  });

  test('a message stays on screen when changes from another device redraw it', async ({ browser }) => {
    const fake = fakeServer();
    const device = async () => {
      const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
      await serveFrom(fake, page);
      await page.goto(address);
      await tap(page, 'Skip').click();
      await tap(page, 'Sign in').click();
      await page.getByLabel('Email').fill('learner@example.invalid');
      await page.getByLabel('Password').fill('right');
      await tap(page, 'Sign in').click();
      await expect(h1(page, 'Korean App')).toBeVisible();
      return page;
    };
    const a = await device();
    const b = await device();
    const saved = a.locator('.notice', { hasText: 'Saved.' });
    await tap(a, 'Settings').click();
    await tap(a, 'Save').click();
    await expect(saved).toHaveCount(1);

    await tap(b, 'Settings').click();
    await b.getByLabel('Your usual moment').fill('On the bus');
    await tap(b, 'Save').click();
    await expect(b.locator('.notice', { hasText: 'Saved.' })).toHaveCount(1);
    await tap(b, 'Home').click();
    await expect.poll(() => fake.rows('settings').map((r) => (r.data as { value: unknown }).value)).toContain('On the bus');

    // Note what is announced from here on: a redraw must not say the message again.
    await a.waitForTimeout(200);
    await a.evaluate(() => {
      const said: string[] = [];
      const status = document.querySelector('[aria-live]')!;
      new MutationObserver(() => { said.push(status.textContent!); }).observe(status, { childList: true });
      Object.assign(window, { said });
    });
    await a.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(a.getByLabel('Your usual moment')).toHaveValue('On the bus');
    await expect(saved).toHaveCount(1);
    await a.waitForTimeout(200);
    expect(await a.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([]);

    // Moving on still clears it.
    await tap(a, 'Home').click();
    await expect(h1(a, 'Korean App')).toBeVisible();
    await tap(a, 'Settings').click();
    await expect(h1(a, 'Settings')).toBeVisible();
    await expect(saved).toHaveCount(0);
  });

  test('a half-typed return date survives a redraw after sync, and a pause from another device arrives', async ({ browser }) => {
    const fake = fakeServer();
    const device = async () => {
      const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
      await serveFrom(fake, page);
      await page.goto(address);
      await tap(page, 'Skip').click();
      await tap(page, 'Sign in').click();
      await page.getByLabel('Email').fill('learner@example.invalid');
      await page.getByLabel('Password').fill('right');
      await tap(page, 'Sign in').click();
      await expect(h1(page, 'Korean App')).toBeVisible();
      return page;
    };
    const a = await device();
    const b = await device();
    await tap(a, 'Settings').click();
    // Only the month so far. A half-typed date has no value and fires no input event.
    const back = a.getByLabel('Back on (optional)');
    await back.focus();
    await back.press('0');
    await back.press('9');
    await back.evaluate((input) => { (input as HTMLElement).dataset.same = 'yes'; });

    await tap(b, 'Settings').click();
    await tap(b, 'Pause from today').click();
    await expect(b.getByText(/^Paused since /)).toBeVisible();
    await tap(b, 'Home').click();
    await expect.poll(() => fake.rows('settings').map((r) => r.key)).toContain('pauses');

    await a.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(async () => (await rows(a, 'settings')).map((r) => r.key)).toContain('pauses');
    await a.waitForTimeout(500);
    await expect(back).toHaveAttribute('data-same', 'yes');
    expect(await back.evaluate((input) => (input as HTMLInputElement).validity.badInput)).toBe(true);
    await tap(a, 'Home').click();
    await expect(a.getByRole('heading', { name: 'Paused' })).toBeVisible();
  });

  test('waits for the storage to open and upgrade, and stops once a newer version takes over', async ({ context }) => {
    const sent: string[] = [];
    await context.route(`${HOST}/**`, (route) => {
      sent.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
      return route.fulfill({
        status: 200, contentType: 'application/json', body: '[]',
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH' },
      });
    });
    // Another tab still has the version 1 storage open, and someone is signed in.
    const other = await context.newPage();
    await other.goto(`${address}/package.json`);
    await other.evaluate(async (host) => {
      const open = (name: string, make: (db: IDBDatabase) => void) => new Promise<IDBDatabase>((done) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => make(request.result);
        request.onsuccess = () => done(request.result);
      });
      const sync = await open('korean-app-sync', (db) => { db.createObjectStore('kv'); });
      const tx = sync.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({
        accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 3_600_000, account: 'u', email: 'learner@example.invalid', host,
      }, 'session');
      await new Promise((done) => { tx.oncomplete = done; });
      sync.close();
      (window as unknown as { held: IDBDatabase }).held = await open('korean-app', (db) => {
        db.createObjectStore('items', { keyPath: 'id' });
        db.createObjectStore('cards', { keyPath: 'phraseId' });
        for (const name of ['reviews', 'lessons', 'talks', 'fixes', 'asks']) db.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
        db.createObjectStore('settings', { keyPath: 'key' });
        db.createObjectStore('checkState', { keyPath: 'id' });
      });
    }, HOST);

    const page = await context.newPage();
    await page.goto(address);
    await expect(page.getByText('Close the other tabs of this app to finish updating.', { exact: false })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(500);
    expect(sent).toEqual([]);

    await other.evaluate(() => (window as unknown as { held: IDBDatabase }).held.close());
    await expect(btn(page, 'Skip')).toBeVisible();
    // The first run ends by sending the settings.
    await expect.poll(() => sent).toContain('POST /rest/v1/settings');
    await page.waitForTimeout(500);

    // A newer version opens in another tab.
    await other.evaluate(() => new Promise<void>((done) => {
      const request = indexedDB.open('korean-app', 99);
      request.onsuccess = () => { request.result.close(); done(); };
    }));
    await expect(page.getByText('A newer version of the app is open in another tab.', { exact: false })).toBeVisible();
    const before = sent.length;
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(500);
    expect(sent.length).toBe(before);
  });
});
