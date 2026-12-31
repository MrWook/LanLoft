import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  uniqueName,
} from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'

interface DutyShiftEntry {
  id: number
  title: string
}

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.duty
const pagePath = '/general/duty'

// The tests run in parallel in one environment, so each one only removes what carries its own name: the attendee and
// the titles of the shifts start with it
let base: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]

test.beforeEach(async () => {
  base = uniqueName('duty')
  adminRequest = await newAdminRequest()
  contexts = []
})

test.afterEach(async () => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  await removeLeftovers<DutyShiftEntry>(
    adminRequest,
    pagePath,
    (shift) => shift.title.startsWith(base),
    (shift) => `${pagePath}/${shift.id}`,
    (body) => (body as { shifts: DutyShiftEntry[] }).shifts,
  ).finally(() =>
    removeLeftovers<UserEntry>(
      adminRequest,
      '/admin/users',
      (user) => user.username.startsWith(base),
      (user) => `/admin/users/${user.id}`,
    ).finally(() => adminRequest.dispose()),
  )
})

const shiftByTitle = (page: Page, title: string) =>
  page.getByTestId('duty-shift').filter({ hasText: title })

test('an admin plans, changes and removes a shift', async ({ page }) => {
  const title = `${base}-entrance`
  await page.goto(pagePath)
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(labels.dialog.title, { exact: true }).fill(title)
  // far ahead, so the shift is no running one
  await dialog
    .getByLabel(labels.dialog.start, { exact: true })
    .fill('2099-06-01T10:00')
  await dialog
    .getByLabel(labels.dialog.end, { exact: true })
    .fill('2099-06-01T12:00')
  await dialog.getByRole('button', { name: de.form.submit }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  await expect(dialog).toHaveCount(0)

  const shift = shiftByTitle(page, title)
  await expect(shift).toContainText('10:00 – 12:00')
  await expect(shift).toContainText(labels.open)
  await expect(shift.getByTestId('duty-running-chip')).toHaveCount(0)

  await shift.getByTestId('button-edit').click()
  await expect(dialog).toContainText(labels.dialog.editHeader)
  await dialog
    .getByLabel(labels.dialog.end, { exact: true })
    .fill('2099-06-01T13:00')
  await dialog
    .getByLabel(labels.dialog.note, { exact: true })
    .fill('Bring the wristbands')
  await dialog.getByRole('button', { name: de.form.edit }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await expect(shift).toContainText('10:00 – 13:00')
  await expect(shift).toContainText('Bring the wristbands')

  await shift.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(shift).toHaveCount(0)
})

test('an attendee sees the shift they run live and may not change it', async ({
  browser,
}) => {
  const login = await loginAsAttendee(
    browser,
    adminRequest,
    pagePath,
    `${base}-a`,
  )
  contexts.push(login.context)
  const { attendee, username } = login
  await waitForLiveUpdates(attendee)

  const usersResponse = await adminRequest.get(apiUrl('/admin/users'))
  expect(usersResponse.status()).toBe(200)
  const user = ((await usersResponse.json()) as UserEntry[]).find(
    (entry) => entry.username === username,
  )
  const title = `${base}-bar`
  const hour = 60 * 60 * 1000
  const now = Date.now()
  const response = await adminRequest.post(apiUrl(pagePath), {
    data: {
      title,
      userId: user?.id ?? null,
      start: new Date(now - hour).toISOString(),
      end: new Date(now + hour).toISOString(),
      note: '',
    },
  })
  expect(response.status()).toBe(200)

  // the page has been open since before the shift was planned
  const shift = shiftByTitle(attendee, title)
  await expect(shift).toContainText(username)
  await expect(shift.getByTestId('duty-running-chip')).toHaveText(
    labels.running,
  )
  await expect(attendee.getByTestId('dialog-open-add')).toHaveCount(0)
  await expect(shift.getByTestId('button-edit')).toHaveCount(0)
  await expect(shift.getByTestId('button-delete')).toHaveCount(0)
})
