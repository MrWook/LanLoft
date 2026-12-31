import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  test,
} from '@playwright/test'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import { typeOption } from '../../support/vuetify'
import { chimesOf, countTones } from '../../support/sound'

interface AnnouncementEntry {
  id: number
  message: string
}

interface UserEntry {
  id: number
  username: string
}

// The strip of an announcement covers the top of every open page for 10 seconds, so these tests post one at a time
test.describe.configure({ mode: 'serial' })

let message: string
// the prefix of the users a test creates
let usernames: string

test.beforeEach(() => {
  message = uniqueName('announcement')
  usernames = uniqueName('recipient')
})

test.afterEach(async ({ request }) => {
  // the admin list, the public one leaves out the announcements targeted at others
  await removeLeftovers<AnnouncementEntry>(
    request,
    '/admin/announcements',
    (entry) => entry.message.startsWith(message),
    (entry) => `/general/announcements/${entry.id}`,
  )
  await removeLeftovers<UserEntry>(
    request,
    '/admin/users',
    (entry) => entry.username.startsWith(usernames),
    (entry) => `/admin/users/${entry.id}`,
  )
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
  await dialog
    .getByRole('button', {
      name: de.pages.announcements.dialog.sendToEveryoneNow,
    })
    .click()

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

test('only one of the open tabs chimes for a new announcement', async ({
  context,
  request,
}) => {
  // the strip stays silent during the admin's night, which follows the party's default hours (01:00–09:00), so the
  // test switches it off for its own run and puts back what was stored afterwards
  const notifications = apiUrl('/profile/notifications')
  const stored = await request.get(notifications)
  expect(stored.status()).toBe(200)
  const { mutedAreas, quietHours } = (await stored.json()) as {
    mutedAreas: string[]
    quietHours: unknown
  }
  const silenced = await request.put(notifications, {
    data: { mutedAreas: [], quietHours: { mode: 'off' } },
  })
  expect(silenced.status()).toBe(200)
  try {
    await expectOneChime(context, request)
  } finally {
    await request.put(notifications, { data: { mutedAreas, quietHours } })
  }
})

const expectOneChime = async (
  context: BrowserContext,
  request: APIRequestContext,
) => {
  await countTones(context)
  const tabs = [await context.newPage(), await context.newPage()]
  for (const tab of tabs) {
    await tab.goto('/general/faq')
    await waitForHydration(tab)
    await waitForLiveUpdates(tab)
  }
  const [first, second] = tabs
  // switched on in one tab, the other one follows
  await first
    .getByRole('button', { name: de.pages.announcements.sound })
    .click()
  await expect(
    second.getByRole('button', { name: de.pages.announcements.sound }),
  ).toHaveAttribute('aria-pressed', 'true')
  // a browser lets a tab play only once the user clicked in it, so both could chime; the middle of the top bar
  // is empty
  await second
    .getByTestId('layout-header')
    .click({ position: { x: 600, y: 30 } })
  const chimesBefore = (await chimesOf(first)) + (await chimesOf(second))

  const response = await request.post(apiUrl('/general/announcements'), {
    data: { message },
  })
  expect(response.status()).toBe(200)

  for (const tab of tabs) {
    await expect(tab.getByTestId('announcement-strip')).toContainText(message)
  }
  await expect
    .poll(async () => (await chimesOf(first)) + (await chimesOf(second)))
    .toBe(chimesBefore + 1)
  // well past the wait of the tab that lost the claim, a second chime would have played by now
  await first.waitForTimeout(2_000)
  expect((await chimesOf(first)) + (await chimesOf(second))).toBe(
    chimesBefore + 1,
  )
}

test('an announcement for specific users pops up only for them', async ({
  page,
  browser,
  request,
}) => {
  const recipientName = `${usernames}-anna`
  const recipient = await loginAsAttendee(
    browser,
    request,
    '/general/faq',
    recipientName,
  )
  const other = await loginAsAttendee(
    browser,
    request,
    '/general/faq',
    `${usernames}-bert`,
  )
  const visitorContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const visitor = await visitorContext.newPage()
  await visitor.goto('/general/faq')
  await waitForHydration(visitor)
  for (const tab of [recipient.attendee, other.attendee, visitor]) {
    await waitForLiveUpdates(tab)
  }

  await page.goto('/admin/announcements')
  await waitForHydration(page)
  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.announcements.dialog.message).fill(message)
  await typeOption(
    dialog.getByRole('combobox', {
      name: de.pages.announcements.dialog.recipients,
    }),
    recipientName,
  )
  await dialog
    .getByRole('button', { name: de.pages.announcements.dialog.sendNow })
    .click()

  await expect(
    recipient.attendee.getByTestId('announcement-strip'),
  ).toContainText(message)
  await expect(
    page.getByRole('row').filter({ hasText: message }),
  ).toContainText(recipientName)

  // An announcement for everyone afterwards: had the targeted one reached them, it would show first for 10 seconds
  const publicMessage = `${message}-public`
  const response = await request.post(apiUrl('/general/announcements'), {
    data: { message: publicMessage },
  })
  expect(response.status()).toBe(200)
  for (const tab of [other.attendee, visitor]) {
    const strip = tab.getByTestId('announcement-strip')
    await expect(strip).toContainText(publicMessage)
    // the public message starts with the targeted one, only the exact text tells them apart
    await expect(tab.getByText(message, { exact: true })).toHaveCount(0)
  }

  await recipient.context.close()
  await other.context.close()
  await visitorContext.close()
})

test('the admin page lists every announcement and deletes one', async ({
  page,
  request,
}) => {
  // posted before the page loads, so no strip covers it
  const response = await request.post(apiUrl('/general/announcements'), {
    data: { message },
  })
  expect(response.status()).toBe(200)

  await page.goto('/admin/announcements')
  await waitForHydration(page)
  const row = page.getByRole('row').filter({ hasText: message })
  await expect(row).toContainText(de.pages.announcementsAdmin.everyone)

  await row.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(row).toBeHidden()
})
