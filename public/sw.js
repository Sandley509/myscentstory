/*
 * Service worker for staff order alerts.
 *
 * It exists only to receive push messages and open the order when one is
 * tapped — it does not cache anything or change how the store loads.
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'MyScentStory', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'MyScentStory';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icon.png',
      badge: '/icon.png',
      tag: data.tag || 'mss',
      renotify: true,
      // Stays on screen until tapped: a new order is worth noticing.
      requireInteraction: true,
      data: { url: data.url || '/admin/orders' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/admin/orders', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      // Reuse an admin tab if one is already open, rather than piling up tabs.
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
