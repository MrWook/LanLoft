import { type Page } from '@playwright/test'
import { visual } from './env'

const isAnnouncementList = (url: URL): boolean =>
  url.origin === new URL(visual.apiUrl).origin &&
  url.pathname === '/api/general/announcements'

// The big screen and the stream overlays count with the server's time, which they take from the public announcement
// list (useServerClock). The backend runs on the real clock, so the browser gets the list with the fixed time instead.
// The first render on the server can't be routed, but the live updates load the list once more in the browser after
// the socket's first open; `synced` resolves with that answer, after which the page shows the fixed time. A test
// awaits it, or the waiter fails the test once it ended.
export const routeServerTime = async (
  page: Page,
): Promise<{ synced: Promise<unknown> }> => {
  await page.route(isAnnouncementList, async (route) => {
    // the real response, for the seeded list and the CORS headers
    const response = await route.fetch()
    const list = (await response.json()) as Record<string, unknown>
    await route.fulfill({
      response,
      json: { ...list, serverTime: new Date(visual.fixedTime).toISOString() },
    })
  })
  const synced = page.waitForResponse((response) =>
    isAnnouncementList(new URL(response.url())),
  )
  return { synced }
}
