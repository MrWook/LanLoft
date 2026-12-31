import { expect, test } from '@playwright/test'
import { apiUrl, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'

interface AnnouncementEntry {
  id: number
  message: string
}

interface AnnouncementList {
  announcements: AnnouncementEntry[]
}

// The strip of an announcement covers the top of every open page for 10 seconds, so these tests post one at a time
test.describe.configure({ mode: 'serial' })

let message: string

test.beforeEach(() => {
  message = uniqueName('announcement')
})

test.afterEach(async ({ request }) => {
  // the list is no plain array, so this can't use removeLeftovers
  const response = await request.get(apiUrl('/general/announcements'))
  expect(response.status()).toBe(200)
  const { announcements } = (await response.json()) as AnnouncementList

  for (const announcement of announcements.filter((entry) =>
    entry.message.startsWith(message),
  )) {
    await request.delete(apiUrl(`/general/announcements/${announcement.id}`))
  }
})

test('an announcement pops up for everyone and is listed on the home page', async ({
  page,
  browser,
}) => {
  const attendeeContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const attendee = await attendeeContext.newPage()
  await attendee.goto('/general/faq')
  await waitForHydration(attendee)
  await waitForLiveUpdates(attendee)

  await page.goto('/')
  await waitForHydration(page)
  await waitForLiveUpdates(page)
  const section = page.getByTestId('home-announcements')

  await section.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.announcements.dialog.message).fill(message)
  await dialog.getByRole('button', { name: de.form.submit }).click()

  const strip = attendee.getByTestId('announcement-strip')
  await expect(strip).toContainText(message)
  await expect(strip).toContainText(de.pages.announcements.strip.label)
  const entry = section
    .getByTestId('announcement-entry')
    .filter({ hasText: message })
  await expect(entry).toBeVisible()

  await entry.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  // a deleted announcement leaves the strip right away, long before its 10 seconds are over
  await expect(strip).toBeHidden({ timeout: 5_000 })
  await expect(entry).toBeHidden()
  await attendeeContext.close()
})

test('the strip closes with its close button', async ({ page, request }) => {
  await page.goto('/general/faq')
  await waitForHydration(page)
  await waitForLiveUpdates(page)

  const response = await request.post(apiUrl('/general/announcements'), {
    data: { message },
  })
  expect(response.status()).toBe(200)

  const strip = page.getByTestId('announcement-strip')
  await expect(strip).toContainText(message)

  await page.getByTestId('announcement-strip-close').click()

  await expect(strip).toBeHidden()
})
