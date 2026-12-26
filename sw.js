const version = "odatbek-v1.0.0";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "app.js",
          "style.css",
          "garden.js",
          "leaf.svg",
          "app.webmanifest",
        ]),
      )
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("odatbek-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
self.onfetch = (e) => {
  if (
    e.request.method === "GET" &&
    !new URL(e.request.url).pathname.includes("/api/")
  )
    e.respondWith(
      caches
        .open(version)
        .then(async (c) => (await c.match(e.request)) || fetch(e.request)),
    );
};
