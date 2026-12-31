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
  // Each push gets a tag of its own, so closing it below can't close an earlier notification the attendee hasn't read
  const tag = `push-${Date.now()}-${Math.random()}`
  event.waitUntil(
    self.registration
      .showNotification(payload.title || 'LanLoft', {
        body: payload.body || text,
        icon: '/android-chrome-192x192.png?v=3',
        data: { url: payload.url || '/' },
        tag,
      })
      .then(() =>
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }),
      )
      .then((clients) => {
        // A tab of the app the attendee is looking at shows the notification in its announcement strip, so the system
        // notification would say it twice. It is still shown first and only then closed: Safari and Firefox expect every
        // push to show a notification and may revoke the subscription or use up a quota otherwise, and only Chrome lets
        // a push without one pass while a tab of the origin is focused. A notification that was shown counts in all of
        // them, however briefly.
        const isWatched = clients.some(
          (client) =>
            client.focused &&
            client.visibilityState === 'visible' &&
            // eslint-disable-next-line compat/compat
            new URL(client.url).origin === self.location.origin,
        )
        if (!isWatched) {
          return undefined
        }
        return self.registration
          .getNotifications({ tag })
          .then((notifications) => {
            notifications.forEach((notification) => notification.close())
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
        // A navigation of the client would reload the app, so the tab is asked to route to the page itself
        // (plugins/pushNavigation.client.ts). Focusing rejects for clients this worker may not control, and the
        // click must still end in a visible window.
        return client
          .focus()
          .then((focused) => {
            focused.postMessage({ type: 'push-navigate', url })
          })
          .catch(() => self.clients.openWindow(url))
      }),
  )
})
