// The service worker. The build copies this to dist/sw.js and fills in the version and each file's SHA-256.
const SCOPE = self.registration.scope;
const PREFIX = `korean-app|${SCOPE}|`;
const CACHE = `${PREFIX}__VERSION__`;
const HASHES = new Map(Object.entries(__FILES__).map(([file, hash]) => [new URL(file, SCOPE).href, hash]));
const FILES = [...HASHES.keys()];
const PAGE = new URL('index.html', SCOPE).href;
const PAGE_TIMEOUT_MS = 3000;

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

// Only this app's own older file caches are removed. Saved progress is not in a cache.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.origin + url.pathname;
  if (request.mode === 'navigate' && (path === SCOPE || path === PAGE)) event.respondWith(page(request));
  else if (path !== PAGE && FILES.includes(request.url)) {
    event.respondWith(cached(request.url).then((copy) => copy ?? fetch(request)));
  }
});
