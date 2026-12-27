/// <reference types="node" />
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * A Chrome of the test's own, driven over its debugging protocol. Playwright keeps its pages "visible", so
 * they can't be frozen; here a tab behind another one is hidden, as on a phone, and freezing it works.
 */
function chromePath(): string {
  const paths = [
    process.env.PW_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
  ];
  const found = paths.find((path) => path && existsSync(path));
  if (!found) throw new Error('Chrome was not found. Set PW_CHROME to its path.');
  return found;
}

interface Message { id?: number; method?: string; sessionId?: string; result?: any; error?: { message: string } }

export interface Tab {
  loads: number;
  /** Runs a function in the page, as page.evaluate does. Its argument and result must be plain data. */
  run<T>(fn: (arg: string) => T, arg?: string): Promise<Awaited<T>>;
  front(): Promise<unknown>;
  freeze(frozen: boolean): Promise<unknown>;
}

export async function rawChrome() {
  const profile = await mkdtemp(join(tmpdir(), 'korean-app-chrome-'));
  const chrome = spawn(chromePath(), ['--headless=new', '--remote-debugging-port=0', '--no-first-run',
    `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise<string>((done, fail) => {
    let said = '';
    chrome.on('error', fail);
    chrome.stderr.on('data', (data) => {
      said += data;
      const found = /ws:\/\/\S+/.exec(said);
      if (found) done(found[0]);
    });
  });
  const socket = new WebSocket(address);
  await new Promise((done) => { socket.onopen = done; });
  let last = 0;
  const waiting = new Map<number, (message: Message) => void>();
  const tabs = new Map<string, Tab>();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data as string) as Message;
    if (message.id) waiting.get(message.id)?.(message);
    else if (message.method === 'Page.loadEventFired') {
      const tab = tabs.get(message.sessionId!);
      if (tab) tab.loads++;
    }
  };
  const send = (method: string, params: object = {}, sessionId?: string) => new Promise<any>((done, fail) => {
    const id = ++last;
    const timer = setTimeout(() => fail(new Error(`${method}: no reply`)), 10_000);
    waiting.set(id, (message) => {
      clearTimeout(timer);
      waiting.delete(id);
      if (message.error) fail(new Error(message.error.message));
      else done(message.result);
    });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });

  return {
    async tab(url: string): Promise<Tab> {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const inTab = (method: string, params?: object) => send(method, params, sessionId);
      const tab: Tab = {
        loads: 0,
        async run(fn, arg = '') {
          const reply = await inTab('Runtime.evaluate', {
            expression: `(${fn})(${JSON.stringify(arg)})`, awaitPromise: true, returnByValue: true,
          });
          if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description);
          return reply.result.value;
        },
        front: () => inTab('Page.bringToFront'),
        freeze: (frozen) => inTab('Page.setWebLifecycleState', { state: frozen ? 'frozen' : 'active' }),
      };
      tabs.set(sessionId, tab);
      await inTab('Page.enable');
      await inTab('Page.navigate', { url });
      return tab;
    },
    /** Closes only the Chrome started here. */
    async close(): Promise<void> {
      const gone = new Promise((done) => { if (chrome.exitCode !== null) done(0); else chrome.once('exit', done); });
      await send('Browser.close').catch(() => {});
      const timer = setTimeout(() => chrome.kill(), 5000);
      await gone;
      clearTimeout(timer);
      socket.close();
      await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
    },
  };
}
