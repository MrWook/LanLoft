import { expect, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { visual } from './env'

// The strip of a new announcement, at the top of every page. It only shows an announcement posted after the page
// loaded, at most 10 minutes ago by the server's clock, which never holds for the seeded ones: the clock of the
// backend is the real one. So the browser gets the seeded list plus one announcement posted at the server time
// of that list, i.e. while the page loaded. Only the strip is compared, so a change of the page behind it shows
// up in pages.spec.ts alone.
const posted = new Date(visual.fixedTime).toISOString()
const announcement = {
  id: 1000,
  message: 'The pizza is here! Pick it up at the orga table.',
  createdAt: posted,
}

test.beforeEach(async ({ page }) => {
  // The frontend server runs with the same time, see fixedClock.mts. The fixed clock also stops the
  // countdown of the strip, so it stays on screen with a full countdown line.
  await page.clock.setFixedTime(visual.fixedTime)
})

test('the announcement strip looks as before', async ({ page }) => {
  await page.route(
    `${visual.apiUrl}/api/general/announcements`,
    async (route) => {
      // the real response, for the seeded list and the CORS headers
      const response = await route.fetch()
      const list = (await response.json()) as { announcements: unknown[] }
      await route.fulfill({
        response,
        json: {
          serverTime: posted,
          announcements: [announcement, ...list.announcements],
        },
      })
    },
  )
  await page.goto('/general/rules')
  await waitForHydration(page)

  const strip = page.getByTestId('announcement-strip')
  await expect(strip).toContainText(announcement.message)

  await expect(strip).toHaveScreenshot('announcement-strip.png')
})
