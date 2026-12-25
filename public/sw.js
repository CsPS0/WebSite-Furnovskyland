// The old site (May to November 2026) left a service worker in its visitors' browsers. It answers "/" with a saved
// redirect, which browsers refuse, so the start page fails with ERR_FAILED. Browsers look for a new version at this
// address: this one takes over, clears the old cache and removes itself. Keep the file, people may come back much later.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith("furnovskyland-cache"));
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.registration.unregister();
    })(),
  );
});
