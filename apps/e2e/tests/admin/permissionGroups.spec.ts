import {
  type APIRequestContext,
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
import { waitForHydration } from '../../support/nuxt'

interface PermissionGroupEntry {
  id: number
  name: string
  routeNames: string[]
  userCount: number
}

interface PermissionGroupList {
  permissionGroups: PermissionGroupEntry[]
  grantablePermissions: { name: string; area: string }[]
}

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.permissionGroups
let groupName: string
let username: string
let adminRequest: APIRequestContext

const listPermissionGroups = async () => {
  const response = await adminRequest.get(apiUrl('/admin/permission-groups'))
  expect(response.status()).toBe(200)
  return (await response.json()) as PermissionGroupList
}

const createGroup = async (routeNames: string[]) => {
  const response = await adminRequest.post(apiUrl('/admin/permission-groups'), {
    data: { name: groupName, routeNames },
  })
  expect(response.status()).toBe(200)
}

// matched by the name column only, the other columns hold numbers
const groupRow = (page: Page, name: string) =>
  page.getByRole('row').filter({
    has: page.locator('td:first-child', { hasText: new RegExp(`^${name}$`) }),
  })

const permissionCountOf = (page: Page, name: string) =>
  groupRow(page, name).getByRole('cell').nth(2)

test.beforeEach(async () => {
  groupName = uniqueName('group')
  username = uniqueName('member')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  // a group with users can't be removed, so its users go first
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => user.username === username,
    (user) => `/admin/users/${user.id}`,
  )
  await removeLeftovers<PermissionGroupEntry>(
    adminRequest,
    '/admin/permission-groups',
    (group) => group.name === groupName,
    (group) => `/admin/permission-groups/${group.id}`,
    (body) => (body as PermissionGroupList).permissionGroups,
  )
  await adminRequest.dispose()
})

test('admin adds a permission group and deletes it again', async ({ page }) => {
  await page.goto('/admin/permissionGroups')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(labels.dialog.name).fill(groupName)
  await dialog.getByLabel(labels.permissions.timetableCreate).check()
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  await expect(permissionCountOf(page, groupName)).toHaveText('1')
  const { permissionGroups } = await listPermissionGroups()
  expect(
    permissionGroups.find((group) => group.name === groupName)?.routeNames,
  ).toEqual(['timetableCreate'])

  await groupRow(page, groupName).getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(groupRow(page, groupName)).toBeHidden()
})

test('admin grants a group every permission of an area at once', async ({
  page,
}) => {
  await createGroup([])
  // both lists are sorted by name
  const { grantablePermissions } = await listPermissionGroups()
  const timetablePermissions = grantablePermissions
    .filter((permission) => permission.area === 'gamingTimetable')
    .map((permission) => permission.name)
  await page.goto('/admin/permissionGroups')
  await waitForHydration(page)

  await expect(permissionCountOf(page, groupName)).toHaveText('0')
  await groupRow(page, groupName).getByTestId('button-edit').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(labels.dialog.name)).toHaveValue(groupName)
  await dialog
    .getByLabel(
      labels.dialog.allOfArea.replace('{area}', labels.areas.gamingTimetable),
    )
    .check()
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await expect(permissionCountOf(page, groupName)).toHaveText(
    String(timetablePermissions.length),
  )
  const { permissionGroups } = await listPermissionGroups()
  expect(
    permissionGroups.find((group) => group.name === groupName)?.routeNames,
  ).toEqual(timetablePermissions)
})

test('a member of a group may do what its permissions allow, and no more', async ({
  browser,
  page,
}) => {
  await createGroup(['permissionGroupsList', 'timetableCreate'])
  const { context, attendee } = await loginAsAttendee(
    browser,
    adminRequest,
    '/gaming/timetable',
    username,
    groupName,
  )

  await expect(attendee.getByTestId('dialog-open-add')).toBeVisible()

  // listing the groups opens the page from the admin menu, but doesn't allow changing them
  const sidebar = attendee.getByTestId('layout-sidebar')
  await sidebar.getByText(de.menu.admin.title, { exact: true }).click()
  await sidebar
    .getByText(de.menu.admin.permissionGroups, { exact: true })
    .click()
  await expect(attendee).toHaveURL('/admin/permissionGroups')
  await expect(groupRow(attendee, groupName)).toBeVisible()
  await expect(attendee.getByTestId('dialog-open-add')).toHaveCount(0)
  await expect(attendee.getByTestId('button-edit')).toHaveCount(0)
  await expect(attendee.getByTestId('button-delete')).toHaveCount(0)
  await expect(
    sidebar.getByText(de.menu.admin.users, { exact: true }),
  ).toBeHidden()
  await context.close()

  // the users of a group need another one before it can be removed
  await page.goto('/admin/permissionGroups')
  await waitForHydration(page)
  await expect(groupRow(page, groupName).getByRole('cell').nth(1)).toHaveText(
    '1',
  )
  await expect(
    groupRow(page, groupName).getByTestId('button-edit'),
  ).toBeVisible()
  await expect(
    groupRow(page, groupName).getByTestId('button-delete'),
  ).toBeHidden()
})

test('the group of the attendees keeps its name and stays', async ({
  page,
}) => {
  await page.goto('/admin/permissionGroups')
  await waitForHydration(page)

  const row = groupRow(page, 'user')
  await expect(row.getByTestId('button-delete')).toBeHidden()
  await row.getByTestId('button-edit').click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(labels.dialog.name)).toHaveValue('user')
  await expect(dialog.getByLabel(labels.dialog.name)).toBeDisabled()
  await expect(dialog.getByText(labels.dialog.attendeeName)).toBeVisible()
  await expect(dialog.getByLabel(labels.permissions.pollVote)).toBeChecked()
})
