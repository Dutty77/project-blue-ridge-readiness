/* Project Blue Ridge Readiness service worker: offline app shell, household pages and their assets.
   Data (lists, progress, additions...) lives in IndexedDB on the page side; see lib/offline. */
const VERSION = "v14";
const SHELL = `drp-shell-${VERSION}`;
const PAGES = "drp-pages-v1";
const STATIC = "drp-static-v1";
const SHELL_URLS = ["/", "/install", "/offline.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/favicon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => Promise.all(SHELL_URLS.map((u) => cache.add(u).catch(() => undefined)))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("drp-shell-") && k !== SHELL || k.startsWith("blue-ridge-readiness-")).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/_next/image") || url.pathname.startsWith("/icons/") ||
  url.pathname.startsWith("/art/") || url.pathname.startsWith("/photos/") || /\.(?:png|jpg|jpeg|webp|svg|woff2?|ico)$/.test(url.pathname);
const isRsc = (req, url) => req.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
const pageKey = (url) => new Request(url.origin + url.pathname);

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const fresh = await fetch(req);
  if (fresh.ok && fresh.type === "basic") cache.put(req, fresh.clone()).catch(() => undefined);
  return fresh;
}

async function cachedPage(url) {
  const pages = await caches.open(PAGES);
  const hit = (await pages.match(pageKey(url))) || (await caches.match(pageKey(url)));
  if (hit) return hit;
  return null;
}

async function offlineFallback(url) {
  const res = await caches.match("/offline.html");
  if (!res) return new Response("<h1>Offline</h1><p>Open this page once while online so it is saved for offline use.</p>", { headers: { "content-type": "text/html" } });
  const html = (await res.text()).replace("__PATH__", url.pathname.replace(/[<>"]/g, ""));
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

async function navigate(event, url) {
  const pages = await caches.open(PAGES);
  try {
    const fresh = await Promise.race([
      fetch(event.request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), 6000)),
    ]);
    if (fresh.ok && fresh.type === "basic" && (fresh.headers.get("content-type") || "").includes("text/html")) {
      pages.put(pageKey(url), fresh.clone()).catch(() => undefined);
    }
    return fresh;
  } catch {
    return (await cachedPage(url)) || offlineFallback(url);
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // page code caches API data in IndexedDB
  if (isRsc(req, url)) {
    // client-side navigation payloads: let them fail offline so Next falls back to a full page load from the cache
    event.respondWith(fetch(req).catch(() => Response.error()));
    return;
  }
  if (isStatic(url)) {
    event.respondWith(cacheFirst(req).catch(async () => (await caches.match(req)) || Response.error()));
    return;
  }
  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(navigate(event, url));
    return;
  }
  event.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === "basic") caches.open(SHELL).then((c) => c.put(req, res.clone())).catch(() => undefined);
      return res;
    }).catch(async () => (await caches.match(req)) || Response.error()),
  );
});

/* Save a list of pages (and the scripts and styles they load) for offline use. */
async function warm(urls, client) {
  const pages = await caches.open(PAGES);
  const stat = await caches.open(STATIC);
  let ok = 0;
  const failed = [];
  const assets = new Set();
  for (const path of urls) {
    try {
      const res = await fetch(path, { credentials: "same-origin" });
      if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) { failed.push(path); continue; }
      const html = await res.clone().text();
      await pages.put(pageKey(new URL(path, self.location.origin)), res);
      // scripts, styles and fonts named in the page, including the escaped lists inside the page data
      for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)) assets.add(m[0]);
      ok += 1;
      if (client) client.postMessage({ type: "warm-progress", done: ok + failed.length, total: urls.length });
    } catch {
      failed.push(path);
    }
  }
  for (const a of assets) {
    const req = new Request(a);
    if (await stat.match(req)) continue;
    try {
      const res = await fetch(req);
      if (res.ok) await stat.put(req, res);
    } catch { /* offline again */ }
  }
  // list thumbnails: every picture is a few KB, so keep them all for offline use
  let thumbs = 0;
  try {
    const idx = await fetch("/thumbs/index.json", { credentials: "same-origin" });
    if (idx.ok) {
      const files = await idx.json();
      for (const f of files) {
        const req = new Request(`/thumbs/${f}`);
        if (await stat.match(req)) { thumbs += 1; continue; }
        try {
          const res = await fetch(req);
          if (res.ok) { await stat.put(req, res); thumbs += 1; }
        } catch { /* offline again */ }
      }
    }
  } catch { /* no thumbnail list yet */ }
  return { ok, failed, assets: assets.size, thumbs };
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "warm" && Array.isArray(data.urls)) {
    event.waitUntil(
      warm(data.urls.filter((u) => typeof u === "string" && u.startsWith("/")), event.source).then((result) => {
        if (event.source) event.source.postMessage({ type: "warm-done", ...result });
      }),
    );
  }
  if (data.type === "cached-pages") {
    event.waitUntil(
      caches.open(PAGES).then((c) => c.keys()).then((keys) => {
        if (event.source) event.source.postMessage({ type: "cached-pages", paths: keys.map((k) => new URL(k.url).pathname) });
      }),
    );
  }
});
