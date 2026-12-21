// Remove only this retired preview worker. Do not touch other caches or scopes.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil(self.registration.unregister()))
