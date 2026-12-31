// Loaded by the generated service worker through importScripts, so this is a classic script without imports.
// The shape of the payload is set by WebPushSender of the backend.
self.addEventListener('push', (event) => {
  // A push without data (e.g. sent from the dev tools) still has to show a notification, or the browser shows a generic one.
  const payload = event.data ? event.data.json() : {}
  event.waitUntil(
    self.registration.showNotification(payload.title || 'LanLoft', {
      body: payload.body,
      icon: '/android-chrome-192x192.png?v=3',
      data: { url: payload.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // A service worker always has URL, the browserslist of the app only targets pages.
  // eslint-disable-next-line compat/compat
  const url = new URL(
    (event.notification.data && event.notification.data.url) || '/',
    self.location.origin,
  ).href

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        // Reuse a tab of the app instead of piling up new ones.
        const client = clients.find((candidate) =>
          candidate.url.startsWith(self.location.origin),
        )
        if (!client) {
          return self.clients.openWindow(url)
        }
        return client.navigate(url).then(() => client.focus())
      }),
  )
})
