/**
 * A window still running an older version shares this device's storage, and can overwrite the new course's
 * records for good (see merge.ts). So before course records are written, the worker (sw.js) looks for such
 * windows. A window of this version holds a Web Lock named after its worker client id, which it keeps even
 * while the browser has frozen it or it is busy. Where there are no Web Locks, it has to answer a ping.
 *
 * This is a guard, not a gate: after the wait, the learner can always continue.
 */
export type Others = 'clear' | 'open' | 'not-ready';

export const CLOSE_OTHERS = 'Close every other copy of this app, including other tabs and the Home Screen app. '
  + "Then tap Try again. If you can't find another copy, you can continue, but an old copy could undo your latest progress.";
export const REOPEN = 'The update is not finished. Close this app completely and reopen it. If you see this again, '
  + 'you can continue. First close every other copy of this app, or an old copy could undo your latest progress.';

const ANSWER_MS = 5000;
const WAIT_MS = 30_000;
const LOCK = 'kapp-window|';

/** Registers the worker, or asks again for one that failed to register or install. */
export function askForWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // A failure here only means no offline opening; the app itself still works.
  void (async () => {
    const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    await registration.update();
  })().catch((error: unknown) => console.warn(error));
}

/** Call before the worker is registered, so no ping is missed. */
export function answerPings(): void {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if ((event.data as { type?: unknown } | null)?.type === 'kapp-ping') event.ports[0]?.postMessage({ type: 'kapp-pong' });
  });
  navigator.serviceWorker.startMessages();

  // The worker tells this window its id. An older worker doesn't answer, so ask again when one takes over.
  let held = false;
  const hello = async () => {
    const { active } = await navigator.serviceWorker.ready;
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (event) => {
      port1.close();
      if (held || !navigator.locks) return;
      held = true;
      // Never released: it lasts as long as the window does.
      navigator.locks.request(`${LOCK}${event.data as string}`, { mode: 'shared' }, () => new Promise(() => {}))
        .catch((error: unknown) => console.warn(error));
    };
    active?.postMessage({ type: 'kapp-hello' }, [port2]);
  };
  const ask = () => { hello().catch((error: unknown) => console.warn(error)); };
  navigator.serviceWorker.addEventListener('controllerchange', ask);
  ask();
}

const orNotReady = <T>(work: Promise<T>): Promise<T | 'not-ready'> => new Promise((done) => {
  const timer = setTimeout(() => done('not-ready'), ANSWER_MS);
  work.then(done, () => done('not-ready')).finally(() => clearTimeout(timer));
});

/**
 * 'open' if another window of the app runs old code. 'not-ready' if this version's worker hasn't taken over,
 * as only it answers. Always 'clear' where there is no worker: the dev server, or a browser without them.
 * It never throws, and answers within about ten seconds.
 */
export async function otherWindows(): Promise<Others> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return 'clear';
  try {
    const registration = await orNotReady(navigator.serviceWorker.ready);
    if (registration === 'not-ready' || !registration.active) return 'not-ready';
    const { port1, port2 } = new MessageChannel();
    const silent = new Promise<number>((done) => { port1.onmessage = (event) => done(event.data as number); });
    registration.active.postMessage({ type: 'kapp-windows' }, [port2]);
    const count = await orNotReady(silent);
    port1.close();
    if (count === 'not-ready') return count;
    return count === 0 ? 'clear' : 'open';
  } catch (error) {
    console.warn(error);
    return 'not-ready';
  }
}

/**
 * Checks again and again until 'clear', for up to `waitMs`, and returns the last answer. `waiting` is called
 * once, if the first answer isn't 'clear' and there is time to wait.
 */
export async function waitForOthers(
  { check = otherWindows, waitMs = WAIT_MS, waiting = () => {} } = {},
): Promise<Others> {
  const ask = () => check().catch((): Others => 'not-ready');
  const end = Date.now() + waitMs;
  let others = await ask();
  if (others !== 'clear' && Date.now() < end) waiting();
  while (others !== 'clear' && Date.now() < end) {
    await new Promise((next) => setTimeout(next, 1000));
    others = await ask();
  }
  return others;
}
