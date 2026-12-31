import { type APIRequestContext, expect, test } from '@playwright/test'
import { newAdminRequest, removeLeftovers, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'

interface UserEntry {
  id: number
  username: string
}

let username: string
let adminRequest: APIRequestContext

test.beforeEach(async () => {
  username = uniqueName('attendee')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => user.username === username,
    (user) => `/admin/users/${user.id}`,
  )
  await adminRequest.dispose()
})

test('a profile an attendee saves shows on the attendee list of the others', async ({
  browser,
  page,
}) => {
  const nickname = uniqueName('nick')
  const { context, attendee } = await loginAsAttendee(
    browser,
    adminRequest,
    '/profile',
    username,
  )
  // The admin keeps the list open while the attendee edits, so the change can only arrive by the live update.
  await page.goto('/general/attendees')
  await waitForHydration(page)
  await waitForLiveUpdates(page)
  await page
    .getByRole('textbox', { name: de.pages.attendees.search })
    .fill(username)
  const card = page.getByTestId('attendee-card')
  await expect(card).toHaveCount(1)
  await expect(card.getByTestId('attendee-name')).toHaveText(username)

  // The profile page has a second save button, the one of the password form.
  const profileCard = attendee.getByTestId('profile-card')
  await profileCard.getByLabel(de.pages.profile.fields.nickname).fill(nickname)
  await profileCard
    .getByLabel(de.pages.profile.fields.discord)
    .fill(`  ${nickname}#1  `)
  await profileCard.getByRole('button', { name: de.form.save }).click()
  await expect(attendee.getByTestId('toast')).toContainText(
    de.pages.profile.fields.success,
  )

  // The search still finds the attendee by the username, which the card now shows below the nickname.
  await expect(card.getByTestId('attendee-name')).toHaveText(nickname)
  await expect(card.getByTestId('attendee-username')).toHaveText(username)
  // The backend stores the handle trimmed.
  await expect(card.getByTestId('attendee-handle')).toContainText(
    `${nickname}#1`,
  )
  await context.close()
})
