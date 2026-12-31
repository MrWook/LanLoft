export const PUSH_NAVIGATE_MESSAGE = 'push-navigate'

// A click on a push notification focuses an open tab of the app, and the service worker (public/push-sw.js) then asks
// it to open the page the notification is about. Routing here keeps the app loaded, a navigation of the worker would
// reload it. A notification without a page of its own points at the home page and leaves the tab where it is.
export default defineNuxtPlugin(() => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return
  }

  // eslint-disable-next-line compat/compat
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data as { type?: unknown; url?: unknown } | null
    if (data?.type !== PUSH_NAVIGATE_MESSAGE || typeof data.url !== 'string') {
      return
    }
    // The worker sends an absolute URL, only one of this origin may be routed to. Only the browsers with a service
    // worker get here, and all of them have URL.
    // eslint-disable-next-line compat/compat
    const target = new URL(data.url, window.location.origin)
    if (target.origin !== window.location.origin || target.pathname === '/') {
      return
    }
    void navigateTo(target.pathname + target.search + target.hash)
  })
})
