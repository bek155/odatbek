importScripts("./release.js");
const release = self.ODAT_RELEASES[0][0];
const cacheName = "odatbek-v" + release;
const files = [
  "index.html",
  "app.js",
  "style.css",
  "garden.js",
  "leaf.svg",
  "app.webmanifest",
  "release.js",
  "updates.js",
];
const base = self.registration.scope;
self.oninstall = (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      // Only activate after every cache write succeeds. Reject login pages and mixed releases.
      await Promise.all(
        files.map(async (file) => {
          const req = new Request(new URL(file, base), { cache: "reload" });
          const res = await fetch(req);
          if (
            !res.ok ||
            res.redirected ||
            (!file.endsWith(".html") &&
              res.headers.get("content-type")?.includes("text/html"))
          )
            throw Error(file);
          if (
            file === "release.js" &&
            (await res.clone().text()).match(/"(\d+\.\d+\.\d+)"/)?.[1] !==
              release
          )
            throw Error("Version mismatch");
          await cache.put(req, res);
        }),
      );
      await self.skipWaiting();
    })(),
  );
self.onactivate = (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => /^odatbek-v\d+\.\d+\.\d+$/.test(k) && k !== cacheName)
          .map((k) => caches.delete(k)),
      );
    })(),
  );
self.onmessage = (e) => {
  if (e.data === "VERSION") e.ports[0]?.postMessage(release);
};
self.onfetch = (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== "GET" || !url.href.startsWith(base)) return;
  let file = url.pathname.slice(new URL(base).pathname.length);
  if (!file) file = "index.html";
  if (!files.includes(file)) return;
  event.respondWith(
    caches
      .open(cacheName)
      .then(
        async (cache) =>
          (await cache.match(new URL(file, base).href)) || fetch(request),
      ),
  );
};
