/**
 * Keeps TaleLeaf itself on the device, so that it opens without the internet. Books, notes and guides are kept
 * by the app, and never pass through here.
 */
const FILES = "taleleaf-files";
const PAGES = "taleleaf-pages";
/** Pages kept for each address, and files that no longer belong to any version still open. */
const MOST_FILES = 400;
/** How long to wait for a page before showing the one kept from last time, in milliseconds. */
const PATIENCE = 4000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/samples/") ||
    url.pathname === "/icon.svg"
  ) {
    event.respondWith(file(request));
  } else if (request.mode === "navigate") {
    event.respondWith(page(request, url));
  }
});

/** These never change under the same name, apart from the sample, which is only a book. */
async function file(request) {
  const kept = await caches.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(FILES);
    await cache.put(request, response.clone());
    const all = await cache.keys();
    // The oldest go first.
    await Promise.all(all.slice(0, Math.max(0, all.length - MOST_FILES)).map((old) => cache.delete(old)));
  }
  return response;
}

/** The latest version when there's a connection, or else the one from last time. */
async function page(request, url) {
  const cache = await caches.open(PAGES);
  const key = url.origin + url.pathname;
  const fresh = fetch(request).then(async (response) => {
    if (response.ok && !response.redirected) await cache.put(key, response.clone());
    return response;
  });
  const kept = await cache.match(key);
  if (!kept) return fresh;
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE, kept));
  return Promise.race([fresh.catch(() => kept), late]);
}
