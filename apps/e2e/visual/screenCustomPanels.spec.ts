import { expect, type Page, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { visual } from './env'
import { routeServerTime } from './serverTime'

interface ScreenSettings {
  config: { screenPanels: string[] }
}

interface StateWindow {
  useNuxtApp?: () => { payload: { state: Record<string, unknown> } }
}

// Like screenQr.spec.ts, the shot sets the panels in the shared state after the hydration instead of changing the
// party's settings through the API, which the parallel tests of the suite share.
const showOnScreen = async (
  page: Page,
  screenPanels: string[],
): Promise<void> => {
  await page.evaluate((next) => {
    const state = (globalThis as unknown as StateWindow).useNuxtApp?.().payload
      .state
    const settings = state?.$ssettings as ScreenSettings | undefined
    if (!settings) {
      throw new Error('no $ssettings state')
    }
    settings.config.screenPanels = next
  }, screenPanels)
}

test.beforeEach(async ({ page, isMobile }) => {
  // the screen's clock is in the shot, so it shows the time the frontend server runs with, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
  // it runs on a TV, so the desktop shot is a 1080p one
  if (!isMobile) {
    await page.setViewportSize({ width: 1920, height: 1080 })
  }
  const { synced } = await routeServerTime(page)
  await page.goto('/screen')
  await waitForHydration(page)
  await synced
})

// the seed's panels: 1 is text only, 2 an image only, 3 both
test('a text panel looks as before', async ({ page }) => {
  await showOnScreen(page, ['custom:1'])
  await expect(page.getByTestId('screen-custom-panel-text')).toBeVisible()

  await expect(page).toHaveScreenshot(['pages', 'screenCustomText.png'])
})

test('an image panel looks as before', async ({ page }) => {
  await showOnScreen(page, ['custom:2'])
  const image = page.getByTestId('screen-custom-panel-image')
  await expect(image).toBeVisible()
  await expect(image).toHaveJSProperty('complete', true)

  await expect(page).toHaveScreenshot(['pages', 'screenCustomImage.png'])
})

test('a panel with an image and a text looks as before', async ({ page }) => {
  await showOnScreen(page, ['custom:3'])
  const image = page.getByTestId('screen-custom-panel-image')
  await expect(image).toBeVisible()
  await expect(image).toHaveJSProperty('complete', true)
  await expect(page.getByTestId('screen-custom-panel-text')).toBeVisible()

  await expect(page).toHaveScreenshot(['pages', 'screenCustomMixed.png'])
})
