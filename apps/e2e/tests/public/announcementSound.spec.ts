import { expect, test } from '@playwright/test'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { chimesOf, countTones } from '../../support/sound'

test('the announcement sound plays once when switched on and stays on after a reload', async ({
  context,
  page,
}) => {
  await countTones(context)
  const hydrationWarnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('Hydration')) {
      hydrationWarnings.push(message.text())
    }
  })
  await page.goto('/')
  await waitForHydration(page)
  const soundSwitch = page.getByRole('button', {
    name: de.pages.announcements.sound,
  })
  await expect(soundSwitch).toHaveAttribute('aria-pressed', 'false')

  await soundSwitch.click()

  await expect(soundSwitch).toHaveAttribute('aria-pressed', 'true')
  expect(await chimesOf(page)).toBe(1)

  await page.reload()
  await waitForHydration(page)

  await expect(soundSwitch).toHaveAttribute('aria-pressed', 'true')
  // the server can't know the switch, the browser reads it only once the page is hydrated
  expect(hydrationWarnings).toEqual([])
  expect(await chimesOf(page)).toBe(0)
})
