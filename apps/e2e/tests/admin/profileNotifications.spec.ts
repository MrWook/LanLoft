import { expect, test } from '@playwright/test'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

// The headless shell answers every page that notifications are denied, whatever the context granted, so the spec runs
// in Chromium's new headless mode
test.use({ channel: 'chromium' })

test('the notifications switch of the profile hydrates without a mismatch and stays on after a reload', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['notifications'])
  const hydrationWarnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('Hydration')) {
      hydrationWarnings.push(message.text())
    }
  })
  await page.goto('/profile?tab=notifications')
  await waitForHydration(page)
  const card = page.getByTestId('profile-notifications')
  const notificationSwitch = card.getByRole('checkbox', {
    name: de.pages.profile.notifications.label,
  })
  await expect(notificationSwitch).not.toBeChecked()
  await expect(card).not.toContainText(
    de.pages.profile.notifications.unsupported,
  )

  await notificationSwitch.click()

  await expect(notificationSwitch).toBeChecked()

  await page.reload()
  await waitForHydration(page)

  await expect(notificationSwitch).toBeChecked()
  // the server can't know what the browser offers, the card reads it only once the page is mounted
  expect(hydrationWarnings).toEqual([])

  // Leaves the admin of the shared environment without a push subscription
  await notificationSwitch.click()
  await expect(notificationSwitch).not.toBeChecked()
})
