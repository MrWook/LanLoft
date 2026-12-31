import { type Page, expect, test } from '@playwright/test'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  uniqueName,
} from '../../support/api'
import { attendeePassword, loginAsAttendee } from '../../support/attendee'
import { submitLogin } from '../../support/login'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface UserEntry {
  id: number
  username: string
}

// The dev server's service worker answers a page it saw as a guest (the login page) with that markup, so a reload would
// not show the layout the server rendered for the user
test.use({ serviceWorkers: 'block' })

const base = uniqueName('home-layout')

test.afterEach(async () => {
  const adminRequest = await newAdminRequest()
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => user.username.startsWith(base),
    (user) => `/admin/users/${user.id}`,
  ).finally(() => adminRequest.dispose())
})

// The sections of the home page in the order they are shown, by their test ids without the prefix
const shownSections = async (page: Page) => {
  const testIds = await page
    .locator('.home-sections > section')
    .evaluateAll((sections) =>
      sections.map((section) => section.getAttribute('data-testid') ?? ''),
    )
  return testIds.map((testId) => testId.replace(/^home-/, ''))
}

const waitForLayoutSaved = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.url().includes('/profile/home-layout') &&
      response.request().method() === 'PUT' &&
      response.ok(),
  )

test('a player hides and moves home sections, which follow them across reloads and devices, and resets them', async ({
  browser,
  request,
}) => {
  const { context, attendee, username } = await loginAsAttendee(
    browser,
    request,
    '/',
    `${base}-player`,
  )
  const otherContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  try {
    await attendee.goto('/')
    await waitForHydration(attendee)
    const defaultOrder = await shownSections(attendee)
    expect(defaultOrder).toContain('faq')
    expect(defaultOrder).toContain('tournaments')
    expect(defaultOrder.indexOf('gameSearch')).toBeLessThan(
      defaultOrder.indexOf('tournaments'),
    )

    await attendee.goto('/profile?tab=home')
    await waitForHydration(attendee)
    const card = attendee.getByTestId('profile-home-layout')
    await expect(card).toBeVisible()

    const hidden = waitForLayoutSaved(attendee)
    await card
      .getByTestId('home-section-faq-toggle')
      .getByRole('checkbox')
      .click()
    await hidden
    await expect(
      card.getByTestId('home-section-faq-toggle').getByRole('checkbox'),
    ).not.toBeChecked()

    const moved = waitForLayoutSaved(attendee)
    await card.getByTestId('home-section-tournaments-up').click()
    await moved

    const expectLayoutShown = async (page: Page) => {
      await expect(page.getByTestId('home-title')).toBeAttached()
      await expect(page.getByTestId('home-faq')).toHaveCount(0)
      const order = await shownSections(page)
      expect(order).not.toContain('faq')
      expect(order.indexOf('tournaments')).toBeLessThan(
        order.indexOf('gameSearch'),
      )
      // the fixed sections stay at their ends
      expect(order.at(0)).toBe('announcements')
      expect(order.at(-1)).toBe('sponsors')
    }

    await attendee.goto('/')
    await waitForHydration(attendee)
    await expectLayoutShown(attendee)

    await attendee.reload()
    await waitForHydration(attendee)
    await expectLayoutShown(attendee)

    // a second browser of the same user, whose session never saw the change
    const other = await otherContext.newPage()
    await other.goto('/')
    await waitForHydration(other)
    await submitLogin(other, username, attendeePassword)
    await expect(other.getByTestId('toast')).toContainText(de.login.success)
    await other.goto('/')
    await waitForHydration(other)
    await expectLayoutShown(other)

    await attendee.goto('/profile?tab=home')
    await waitForHydration(attendee)
    const reset = waitForLayoutSaved(attendee)
    await attendee
      .getByTestId('profile-home-layout')
      .getByTestId('home-layout-reset')
      .click()
    await reset

    await attendee.goto('/')
    await waitForHydration(attendee)
    expect(await shownSections(attendee)).toEqual(defaultOrder)
  } finally {
    await otherContext.close()
    await context.close()
  }
})

test('a guest sees the default order of the home page', async ({
  browser,
  request,
}) => {
  const { context, attendee } = await loginAsAttendee(
    browser,
    request,
    '/profile?tab=home',
    `${base}-guest`,
  )
  const guestContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  try {
    await waitForHydration(attendee)
    await attendee.getByTestId('home-section-faq-toggle').waitFor()
    const hidden = waitForLayoutSaved(attendee)
    await attendee
      .getByTestId('home-section-faq-toggle')
      .getByRole('checkbox')
      .click()
    await hidden

    // the layout of a player never reaches a visitor who is not logged in
    const guest = await guestContext.newPage()
    await guest.goto('/')
    await waitForHydration(guest)
    const order = await shownSections(guest)
    expect(order).toContain('faq')
    expect(order.at(0)).toBe('announcements')
    expect(order.at(-1)).toBe('sponsors')
    const layoutResponse = await guest.request.get(
      apiUrl('/profile/home-layout'),
    )
    expect([401, 403]).toContain(layoutResponse.status())
  } finally {
    await guestContext.close()
    await context.close()
  }
})
