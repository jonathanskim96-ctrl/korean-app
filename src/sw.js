// The service worker. The build copies this to dist/sw.js and fills in the version and each file's SHA-256.
const SCOPE = self.registration.scope;
const PREFIX = `korean-app|${SCOPE}|`;
const CACHE = `${PREFIX}__VERSION__`;
const HASHES = new Map(Object.entries(__FILES__).map(([file, hash]) => [new URL(file, SCOPE).href, hash]));
const FILES = [...HASHES.keys()];
const PAGE = new URL('index.html', SCOPE).href;
// Audio clips are too many to download up front, so each is kept the first time it plays. Their names change
// with their sound, so what is kept never goes stale, and it stays when the app updates.
const CLIPS = `korean-app-clips|${SCOPE}`;
const CLIP = new RegExp('/audio/[\\w-]+\\.mp3$');
const PAGE_TIMEOUT_MS = 3000;
const PING_TIMEOUT_MS = 4000;

const sha256 = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
  .map((byte) => byte.toString(16).padStart(2, '0')).join('');

// All files or nothing: if one fails or isn't the file this build made (a deploy still in progress),
// this worker is dropped and the old one stays. The browser tries again on a later visit.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const copies = await Promise.all(FILES.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      // Read the body now, so a waiting body can't hold up the other downloads.
      const bytes = await response.arrayBuffer();
      if ((await sha256(bytes)) !== HASHES.get(url)) throw new Error(`${url}: not the file from this build`);
      return new Response(bytes, { headers: response.headers });
    }));
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map((url, i) => cache.put(url, copies[i])));
    await self.skipWaiting();
  })());
});

// A window of this app, and not of anything else at the same address.
const isApp = (address) => {
  const url = new URL(address);
  const path = url.origin + url.pathname;
  return path === SCOPE || path === PAGE;
};

const answers = (client) => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  const timer = setTimeout(() => done(false), PING_TIMEOUT_MS);
  port1.onmessage = () => {
    clearTimeout(timer);
    done(true);
  };
  client.postMessage({ type: 'kapp-ping' }, [port2]);
});

// The ids of the windows that hold this lock (see tabs.ts). None where there are no Web Locks.
const LOCK = 'kapp-window|';
async function lockHolders() {
  try {
    const { held } = await self.navigator.locks.query();
    return new Set(held.filter(({ name }) => name.startsWith(LOCK)).map(({ name }) => name.slice(LOCK.length)));
  } catch {
    return new Set();
  }
}

// The app's windows that run an older version, which could overwrite newer records (see merge.ts). A window
// of this version or later holds its lock, even while frozen or busy. One that holds none has to answer.
async function oldWindows(except) {
  const windows = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .filter((client) => client.id !== except && isApp(client.url));
  const held = await lockHolders();
  const current = await Promise.all(windows.map((client) => held.has(client.id) || answers(client)));
  return windows.filter((client, i) => !current[i]);
}

// Only this app's own older file caches are removed. Saved progress is not in a cache.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
    // Old windows are reloaded, once for each new version, and this version's are left alone. Reloading an
    // old window once at the update that brought this in is accepted, with the new course on or off, even
    // though something half typed there is lost. Never await the reload: a window can't load until this
    // activation is over, so it would never finish.
    for (const client of await oldWindows()) client.navigate(client.url).catch(() => {});
  })());
});

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (!port) return;
  // A window asks for its own id, to name its lock.
  if (event.data?.type === 'kapp-hello') port.postMessage(event.source.id);
  else if (event.data?.type === 'kapp-windows') {
    event.waitUntil(oldWindows(event.source?.id).then((old) => port.postMessage(old.length)));
  }
});

const cached = (url) => caches.match(url, { cacheName: CACHE, ignoreVary: true });

// Network first. The cached page is never replaced here, so the offline copy is always one whole version.
async function page(request) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PAGE_TIMEOUT_MS);
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: abort.signal });
    if (response.ok || response.type === 'opaqueredirect') return response;
    return (await cached(PAGE)) ?? response;
  } catch (error) {
    const copy = await cached(PAGE);
    if (copy) return copy;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// The whole clip is fetched even if the player asks for a part, because only a whole one can be kept.
async function clip(url) {
  const cache = await caches.open(CLIPS);
  const copy = await cache.match(url);
  if (copy) return copy;
  const response = await fetch(url);
  // A full disk mustn't stop the sound.
  if (response.ok) await cache.put(url, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.origin + url.pathname;
  if (request.mode === 'navigate' && (path === SCOPE || path === PAGE)) event.respondWith(page(request));
  else if (path.startsWith(SCOPE) && CLIP.test(path)) event.respondWith(clip(path));
  else if (path !== PAGE && FILES.includes(request.url)) {
    event.respondWith(cached(request.url).then((copy) => copy ?? fetch(request)));
  }
});
