// The first web version of this alarm clock kept itself in the browser and always showed that saved copy.
// This file replaces its service worker at the same address: it clears the copy, removes itself and reloads the page.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('wake-shell')) await caches.delete(key);
  await self.clients.claim();
  await self.registration.unregister();
  for (const page of await self.clients.matchAll({ type: 'window' })) await page.navigate(page.url);
})()));
