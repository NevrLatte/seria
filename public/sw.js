/* SERIA – service worker.
 * Zasady:
 *  - odpowiedzi API (/api/*) NIGDY nie trafiają do pamięci podręcznej (dane użytkownika żyją w IndexedDB per konto),
 *  - statyczne zasoby Next (/_next/static, ikony, czcionki) – cache-first, wersjonowane,
 *  - strony (HTML) – network-first; HTML nie zawiera danych użytkownika (sesja sprawdzana po stronie klienta),
 *  - offline: strona z pamięci lub /offline; żądania RSC kończą się błędem, a Next przechodzi wtedy na pełną nawigację.
 */
const VERSION = "seria-v1";
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const APP_ROUTES = [
  "/pulpit",
  "/trening",
  "/trening/podsumowanie",
  "/cwiczenia",
  "/cwiczenia/zaproponuj",
  "/gotowe-plany",
  "/moje-plany",
  "/moje-plany/nowy",
  "/historia",
  "/postepy",
  "/ustawienia",
  "/logowanie",
  "/offline",
];
const STATIC_EXTRA = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/favicon-32.png", "/icons/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const s = await caches.open(STATIC);
      await s.addAll(STATIC_EXTRA).catch(() => undefined);
      await warm(["/offline", "/logowanie"]);
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("seria-") && !k.startsWith(VERSION)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const t = event.data && event.data.type;
  if (t === "warm") event.waitUntil(warm(APP_ROUTES));
  if (t === "skip-waiting") self.skipWaiting();
});

/** Pobiera strony aplikacji i ich skrypty/style, aby działały offline także przy pierwszym wejściu na dany ekran. */
async function warm(routes) {
  const pages = await caches.open(PAGES);
  const stat = await caches.open(STATIC);
  const assets = new Set();
  await Promise.all(
    routes.map(async (r) => {
      try {
        const res = await fetch(r, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok || res.redirected || !isHtml(res)) return;
        const html = await res.clone().text();
        await pages.put(r, res);
        for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0]);
      } catch {
        /* offline podczas rozgrzewania – spróbujemy następnym razem */
      }
    }),
  );
  await Promise.all(
    [...assets].map(async (a) => {
      if (await stat.match(a)) return;
      try {
        const res = await fetch(a);
        if (res.ok) await stat.put(a, res);
      } catch {
        /* ignoruj */
      }
    }),
  );
}

function isHtml(res) {
  return (res.headers.get("content-type") || "").includes("text/html");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // dane – zawsze sieć

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2?|ttf)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  const isRsc = req.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRsc) {
    event.respondWith(fetch(req).catch(() => Response.error()));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(navigate(req, url));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function navigate(req, url) {
  const pages = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    // zapisujemy tylko poprawne strony aplikacji (bez przekierowań, np. z „/”)
    if (res.ok && !res.redirected && isHtml(res) && url.pathname !== "/") pages.put(url.pathname, res.clone());
    return res;
  } catch {
    const exact = await pages.match(url.pathname);
    if (exact) return exact;
    if (url.pathname === "/") return Response.redirect("/pulpit", 302);
    const ex = /^\/cwiczenia\/([^/]+)$/.exec(url.pathname);
    if (ex && ex[1] !== "zaproponuj") return Response.redirect(`/cwiczenia?c=${encodeURIComponent(ex[1])}`, 302);
    const off = await pages.match("/offline");
    return off || new Response("<h1>Brak połączenia</h1>", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}
