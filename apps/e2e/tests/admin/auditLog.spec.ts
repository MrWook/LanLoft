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
import { env } from '../../support/env'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { selectOption, typeOption } from '../../support/vuetify'

interface UserEntry {
  id: number
  username: string
}

interface BoardPostEntry {
  id: number
  title: string
}

const labels = de.pages.auditLog
const pagePath = '/admin/audit-log'

let base: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]

test.beforeEach(async () => {
  base = uniqueName('audit')
  adminRequest = await newAdminRequest()
  contexts = []
})

test.afterEach(async () => {
  await Promise.allSettled(contexts.map((context) => context.close()))
  // deleting a user deletes their board posts as well, the posts of the admin are none
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => user.username.startsWith(base),
    (user) => `/admin/users/${user.id}`,
  ).finally(() => adminRequest.dispose())
})

// The log of a shared environment fills with the rows of other tests, so a row is looked for under the target filter
// and not among the newest rows of everyone. The audit row is written after the answer has gone out, so the page is
// reloaded until the row shows up.
const expectRow = async (page: Page, targetId: number, text: string[]) => {
  await page
    .getByTestId('audit-log-target-id')
    .locator('input')
    .fill(String(targetId))
  const row = page.getByRole('row')
  let match = row
  for (const part of text) {
    match = match.filter({ hasText: part })
  }
  await expect(async () => {
    await page.getByTestId('audit-log-reload').click()
    await expect(match).toHaveCount(1, { timeout: 2000 })
  }).toPass()
  return match
}

const createUser = async (username: string) => {
  const typesResponse = await adminRequest.get(apiUrl('/types'))
  const { permissionGroups } = (await typesResponse.json()) as {
    permissionGroups: { id: number; name: string }[]
  }
  const userGroup = permissionGroups.find((group) => group.name === 'user')
  const response = await adminRequest.post(apiUrl('/admin/users'), {
    data: {
      username,
      password: 'E2e-Password-1234!',
      permissionGroupId: userGroup?.id,
      status: 'active',
      mustChangePassword: false,
    },
  })
  expect(response.status()).toBe(200)
  return ((await response.json()) as { id: number }).id
}

test("shows an admin's write in the audit log", async ({ page }) => {
  const username = `${base}-created`
  const id = await createUser(username)

  await page.goto(pagePath)
  await waitForHydration(page)

  const row = await expectRow(page, id, [
    env.adminUsername,
    de.pages.permissionGroups.permissions.usersCreate,
  ])
  // the summary names the new user and keeps the password out of the log
  await expect(row).toContainText(username)
  await expect(row).not.toContainText('E2e-Password-1234!')
  await expect(row.getByTestId('audit-log-attendee-chip')).toHaveCount(0)
})

test("shows an attendee's action only after switching the scope to attendee or all", async ({
  browser,
  page,
}) => {
  const login = await loginAsAttendee(
    browser,
    adminRequest,
    '/general/board',
    `${base}-attendee`,
  )
  contexts.push(login.context)
  const title = `${base}-keys`
  const postResponse = await login.context.request.post(
    apiUrl('/general/board'),
    { data: { kind: 'lost', title, body: 'A bunch of keys' } },
  )
  expect(postResponse.status()).toBe(200)
  const { id } = (await postResponse.json()) as BoardPostEntry

  await page.goto(pagePath)
  await waitForHydration(page)

  const parts = [
    login.username,
    de.pages.permissionGroups.permissions.boardCreate,
  ]
  // the default scope is the staff, so wait for the row in the other scope first and look back afterwards
  await selectOption(
    page.getByTestId('audit-log-scope'),
    labels.filter.scope,
    labels.scope.attendee,
  )
  const row = await expectRow(page, id, parts)
  await expect(row.getByTestId('audit-log-attendee-chip')).toHaveText(
    labels.attendeeChip,
  )

  await selectOption(
    page.getByTestId('audit-log-scope'),
    labels.filter.scope,
    labels.scope.all,
  )
  await expectRow(page, id, parts)

  await selectOption(
    page.getByTestId('audit-log-scope'),
    labels.filter.scope,
    labels.scope.staff,
  )
  await page.getByTestId('audit-log-reload').click()
  // the admin's own row of creating the attendee is a staff row that names them, so the attendee's action is looked for
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: de.pages.permissionGroups.permissions.boardCreate })
      .filter({ hasText: login.username }),
  ).toHaveCount(0)
})

test('filters the audit log by username', async ({ browser, page }) => {
  const created = await createUser(`${base}-created`)
  const login = await loginAsAttendee(
    browser,
    adminRequest,
    '/general/board',
    `${base}-attendee`,
  )
  contexts.push(login.context)
  const postResponse = await login.context.request.post(
    apiUrl('/general/board'),
    { data: { kind: 'lost', title: `${base}-keys`, body: 'A bunch of keys' } },
  )
  expect(postResponse.status()).toBe(200)
  const { id } = (await postResponse.json()) as BoardPostEntry

  await page.goto(pagePath)
  await waitForHydration(page)
  await selectOption(
    page.getByTestId('audit-log-scope'),
    labels.filter.scope,
    labels.scope.all,
  )
  await expectRow(page, created, [env.adminUsername])
  await expectRow(page, id, [login.username])
  // without the target filter the log holds the rows of both again, which the username filter has to tell apart
  await page.getByTestId('audit-log-target-id').locator('input').fill('')

  await typeOption(
    page.getByRole('combobox', { name: labels.filter.username }),
    login.username,
  )

  // the admin's rows are gone and every row left belongs to the attendee
  await expect(
    page.getByRole('row').filter({ hasText: String(created) }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('row').filter({ hasText: login.username }),
  ).not.toHaveCount(0)
  await expect(
    page.getByRole('row').filter({ hasText: env.adminUsername }),
  ).toHaveCount(0)
})
