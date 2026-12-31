// Loaded by the generated service worker through importScripts, so this is a classic script without imports.
// The shape of the payload is set by WebPushSender of the backend.
// The types come from tsconfig.serviceWorker.json; a script without TypeScript can only state them in JSDoc casts.
/** @typedef {{ title?: string, body?: string, url?: string }} PushPayload */

// The WebWorker lib types `self` as the scope of any worker, this script only runs in the service worker
const pushWorker = /** @type {ServiceWorkerGlobalScope} */ (
  /** @type {unknown} */ (self)
)

pushWorker.addEventListener('push', (event) => {
  // A push without JSON (e.g. plain text from the dev tools) still has to show a notification, or the browser shows a generic one.
  /** @type {PushPayload} */
  let payload = {}
  let text
  if (event.data) {
    try {
      const parsed = /** @type {unknown} */ (event.data.json())
      if (parsed && typeof parsed === 'object') {
        payload = /** @type {PushPayload} */ (parsed)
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
    pushWorker.registration
      .showNotification(payload.title || 'LanLoft', {
        body: payload.body || text,
        icon: '/android-chrome-192x192.png?v=3',
        data: { url: payload.url || '/' },
        tag,
      })
      .then(() =>
        pushWorker.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        }),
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
            new URL(client.url).origin === pushWorker.location.origin,
        )
        if (!isWatched) {
          return undefined
        }
        return pushWorker.registration
          .getNotifications({ tag })
          .then((notifications) => {
            notifications.forEach((notification) => notification.close())
          })
      }),
  )
})

pushWorker.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // A service worker always has URL, the browserslist of the app only targets pages.
  /** @type {unknown} */
  const notificationData = event.notification.data
  const data = /** @type {{ url?: string } | null} */ (notificationData)
  const url = new URL(data?.url || '/', pushWorker.location.origin).href

  event.waitUntil(
    pushWorker.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        // Reuse a tab of the app instead of piling up new ones. The origin is compared exactly, a prefix would match lookalike hosts.
        const client = clients.find(
          (candidate) =>
            new URL(candidate.url).origin === pushWorker.location.origin,
        )
        if (!client) {
          return pushWorker.clients.openWindow(url)
        }
        // A navigation of the client would reload the app, so the tab is asked to route to the page itself
        // (plugins/pushNavigation.client.ts). Focusing rejects for clients this worker may not control, and the
        // click must still end in a visible window.
        return client
          .focus()
          .then((focused) => {
            focused.postMessage({ type: 'push-navigate', url })
          })
          .catch(() => pushWorker.clients.openWindow(url))
      }),
  )
})
