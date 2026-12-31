import { expect, type Page, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { visual } from './env'
import { routeServerTime } from './serverTime'

interface ScreenSettings {
  config: { screenPanels: string[]; screenQrCorner: boolean }
}

interface StateWindow {
  useNuxtApp?: () => { payload: { state: Record<string, unknown> } }
}

// The screen reads the settings of the shared state, so the shot sets them there after the hydration instead of
// changing the party's settings through the API, which the parallel tests of the suite share.
const showOnScreen = async (
  page: Page,
  config: ScreenSettings['config'],
): Promise<void> => {
  await page.evaluate((next) => {
    const state = (globalThis as unknown as StateWindow).useNuxtApp?.().payload
      .state
    const settings = state?.$ssettings as ScreenSettings | undefined
    if (!settings) {
      throw new Error('no $ssettings state')
    }
    settings.config.screenPanels = next.screenPanels
    settings.config.screenQrCorner = next.screenQrCorner
  }, config)
}

test.beforeEach(async ({ page, isMobile }) => {
  // the screen's clock and the now/next panel are in the shot, so they follow the time the frontend server runs
  // with, see fixedClock.mts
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

test('the QR code panel looks as before', async ({ page }) => {
  await showOnScreen(page, { screenPanels: ['qrCode'], screenQrCorner: false })
  await expect(page.getByTestId('screen-qr-code')).toBeVisible()

  await expect(page).toHaveScreenshot(['pages', 'screenQrPanel.png'])
})

test('the corner on the now/next panel looks as before', async ({ page }) => {
  await showOnScreen(page, { screenPanels: ['nowNext'], screenQrCorner: true })
  await expect(page.getByTestId('screen-qr-corner')).toBeVisible()
  await expect(page.getByTestId('screen-now').first()).toBeVisible()

  await expect(page).toHaveScreenshot(['pages', 'screenQrCorner.png'])
})
