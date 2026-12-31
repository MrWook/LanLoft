// Loaded by the generated service worker through importScripts, so this is a classic script without imports.
// The shape of the payload is set by WebPushSender of the backend.
self.addEventListener('push', (event) => {
  // A push without JSON (e.g. plain text from the dev tools) still has to show a notification, or the browser shows a generic one.
  let payload = {}
  let text
  if (event.data) {
    try {
      const parsed = event.data.json()
      if (parsed && typeof parsed === 'object') {
        payload = parsed
      } else if (typeof parsed === 'string') {
        text = parsed
      }
    } catch {
      text = event.data.text()
    }
  }
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        // A tab of the app the attendee is looking at shows the notification in its announcement strip, so a system
        // notification on top would say it twice. Chrome lets a push without one pass while such a tab is focused.
        const isWatched = clients.some(
          (client) =>
            client.focused &&
            client.visibilityState === 'visible' &&
            // eslint-disable-next-line compat/compat
            new URL(client.url).origin === self.location.origin,
        )
        if (isWatched) {
          return undefined
        }
        return self.registration.showNotification(payload.title || 'LanLoft', {
          body: payload.body || text,
          icon: '/android-chrome-192x192.png?v=3',
          data: { url: payload.url || '/' },
        })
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
        // Reuse a tab of the app instead of piling up new ones. The origin is compared exactly, a prefix would match lookalike hosts.
        const client = clients.find(
          // eslint-disable-next-line compat/compat
          (candidate) => new URL(candidate.url).origin === self.location.origin,
        )
        if (!client) {
          return self.clients.openWindow(url)
        }
        // Only focusing keeps the page the attendee is on, a navigation would reload it. Focusing rejects for clients
        // this worker may not control, and the click must still end in a visible window.
        return client.focus().catch(() => self.clients.openWindow(url))
      }),
  )
})
