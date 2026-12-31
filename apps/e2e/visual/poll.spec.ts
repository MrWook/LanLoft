import { expect, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { visual } from './env'
import { openPollPage } from './pollPage'

// The poll page, opened with the list a backend at the fixed clock would send (see pollPage.ts), so it can't be
// one of the pages of pages.spec.ts, which the server renders
test.beforeEach(async ({ page }) => {
  // the frontend server runs with the same time, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
})

test('the poll page looks as before', async ({ page }) => {
  await page.goto('/')
  await waitForHydration(page)

  await openPollPage(page)

  await expect(page).toHaveScreenshot(['pages', 'poll.png'], { fullPage: true })
})
