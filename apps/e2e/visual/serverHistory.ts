import { type Page } from '@playwright/test'
import { visual } from './env'

// The day before the fixed clock as a backend at that clock would answer it from the status events of
// seedExampleData.ts: server 1 up all day, server 2 down for a while in the night, server 3 gone since 12:30.
const histories: Record<string, unknown> = {
  1: { onlineBefore: true, events: [] },
  2: {
    onlineBefore: true,
    events: [
      { online: false, at: '2019-11-22T02:00:00.000Z' },
      { online: true, at: '2019-11-22T04:30:00.000Z' },
    ],
  },
  3: {
    onlineBefore: true,
    events: [{ online: false, at: '2019-11-22T11:30:00.000Z' }],
  },
}

// The strips of the game servers load in the browser once the page is hydrated. The backend runs on the real clock,
// by which the seeded events are years old, so the browser gets the history as of the fixed clock instead.
export const routeServerHistory = async (page: Page) => {
  await page.route(
    (url) =>
      url.origin === new URL(visual.apiUrl).origin &&
      /^\/api\/gaming\/game-server\/\d+\/history$/.test(url.pathname),
    async (route) => {
      // the real response, for the CORS headers
      const response = await route.fetch()
      const id =
        /\/(\d+)\/history$/.exec(
          new URL(route.request().url()).pathname,
        )?.[1] ?? ''
      await route.fulfill({
        response,
        json: histories[id] ?? ((await response.json()) as unknown),
      })
    },
  )
}
