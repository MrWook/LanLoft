import { expect, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { widgetByTitle } from '../support/vuetify'
import { visual } from './env'
import { dialogOnly, waitForOpenAnimation } from './overlay'

// The menu of a player's chip on the playing page, as the admin sees it: the machine of jonas is linked to orga in
// apps/backend/tests/visual/seedExampleData.ts, so it offers the picker with orga and the button to clear the link.
// A menu is no dialog, so it has a spec of its own. Only the menu is compared, so a change of the page behind it
// shows up in pages.spec.ts alone.
const linkedGame = 'Warcraft 3: The Frozen Throne'
const linkedChip = 'Orga Olli'

test.beforeEach(async ({ page }) => {
  // the frontend server runs with the same time, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
})

test('the menu of a linked player looks as before', async ({ page }) => {
  await page.goto('/gaming/playing')
  await waitForHydration(page)
  // the menu loads the users it offers once it opens
  const candidates = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
      '/api/gaming/playing/link-candidates',
  )
  await widgetByTitle(page, linkedGame)
    .getByText(linkedChip, { exact: true })
    .click()
  const menu = page
    .locator('.v-overlay__content')
    .filter({ has: page.getByTestId('playing-player-menu') })
  await expect(menu).toBeVisible()
  await waitForOpenAnimation(menu)
  await candidates
  await expect(menu.getByTestId('playing-link-clear')).toBeVisible()

  await expect(menu).toHaveScreenshot('menu-playing-player.png', dialogOnly)
})
