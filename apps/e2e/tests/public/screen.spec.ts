import { expect, test } from '@playwright/test'
import { SCREEN_ROUTES } from '@repo/shared/src/api/screenRoutes'
import { apiUrl } from '../../support/api'
import { waitForHydration } from '../../support/nuxt'

// The display in the hall shows the big screen without anyone logged in, see pages/screen.vue
test('the big screen shows without a login', async ({ page }) => {
  await page.goto('/screen')
  await waitForHydration(page)

  await expect(page.getByTestId('screen-layout')).toBeVisible()
  await expect(page.getByTestId('screen-clock-time')).toBeVisible()
  await expect(page).toHaveURL(/\/screen$/)
})

for (const url of SCREEN_ROUTES) {
  test(`the big screen may call GET ${url} without a login`, async ({
    request,
  }) => {
    const response = await request.get(apiUrl(url))

    expect(response.status()).toBe(200)
  })
}
