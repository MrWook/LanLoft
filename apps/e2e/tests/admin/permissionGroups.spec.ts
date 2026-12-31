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
import { createAttendee, loginAsAttendee } from '../../support/attendee'
import { PREDEFINED_PERMISSION_GROUP_NAMES } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { de as vuetifyDe } from 'vuetify/locale'
import { selectOption } from '../../support/vuetify'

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

// matched by the name only, the description below it and the other columns hold more text
const groupRow = (page: Page, name: string) =>
  page.getByRole('row').filter({
    has: page.getByTestId('permission-group-name').getByText(name, {
      exact: true,
    }),
  })

// the cell shows the granted permissions out of the grantable ones, e.g. "1 / 152"
const expectPermissionCount = async (
  page: Page,
  name: string,
  count: number,
) => {
  await expect(groupRow(page, name).getByRole('cell').nth(2)).toHaveText(
    new RegExp(`^${count} / \\d+$`),
  )
}

// The predefined groups and the groups of the tests running alongside may push a group past the first page. Their
// count changes while the page loads, so the page itself tells: once the row or the footer, which a table shows only
// past its first page, is there, all rows are shown unless the row is.
const showGroup = async (page: Page, name: string) => {
  const row = groupRow(page, name)
  const pageSize = page
    .getByRole('main')
    .getByRole('combobox', { name: vuetifyDe.dataFooter.itemsPerPageText })
  await expect(row.or(pageSize).first()).toBeVisible()
  const isRowVisible = await row.isVisible()
  if (!isRowVisible) {
    await selectOption(
      page.getByRole('main'),
      vuetifyDe.dataFooter.itemsPerPageText,
      vuetifyDe.dataFooter.itemsPerPageAll,
    )
  }
}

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
  // the areas start folded, so the timetable's permissions are shown first
  await dialog
    .getByTestId('permission-area-gamingTimetable')
    .getByTestId('area-permissions-toggle')
    .click()
  await dialog.getByLabel(labels.permissions.timetableCreate).check()
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  await showGroup(page, groupName)
  await expectPermissionCount(page, groupName, 1)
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
  // both lists are sorted by name. The group holds those of the attendees already, so the area adds only the others
  const { grantablePermissions, permissionGroups: groups } =
    await listPermissionGroups()
  const attendeeRouteNames =
    groups.find((group) => group.name === 'user')?.routeNames ?? []
  const timetablePermissions = grantablePermissions
    .filter((permission) => permission.area === 'gamingTimetable')
    .map((permission) => permission.name)
    .filter((name) => !attendeeRouteNames.includes(name))
  await page.goto('/admin/permissionGroups')
  await waitForHydration(page)
  await showGroup(page, groupName)

  await expectPermissionCount(page, groupName, 0)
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
  await expectPermissionCount(page, groupName, timetablePermissions.length)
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

  // listing the groups opens the page from the system menu, but doesn't allow changing them
  const sidebar = attendee.getByTestId('layout-sidebar')
  await sidebar.getByText(de.menu.system.title, { exact: true }).click()
  await sidebar
    .getByText(de.menu.system.permissionGroups, { exact: true })
    .click()
  await expect(attendee).toHaveURL('/admin/permissionGroups')
  await showGroup(attendee, groupName)
  await expect(groupRow(attendee, groupName)).toBeVisible()
  await expect(attendee.getByTestId('dialog-open-add')).toHaveCount(0)
  await expect(attendee.getByTestId('button-edit')).toHaveCount(0)
  await expect(attendee.getByTestId('button-delete')).toHaveCount(0)
  await expect(
    sidebar.getByText(de.menu.system.users, { exact: true }),
  ).toBeHidden()
  await context.close()

  // the users of a group need another one before it can be removed
  await page.goto('/admin/permissionGroups')
  await waitForHydration(page)
  await showGroup(page, groupName)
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

  await showGroup(page, 'user')
  const row = groupRow(page, 'user')
  await expect(row.getByTestId('button-delete')).toBeHidden()
  await row.getByTestId('button-edit').click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(labels.dialog.name)).toHaveValue('user')
  await expect(dialog.getByLabel(labels.dialog.name)).toBeDisabled()
  await expect(dialog.getByText(labels.dialog.predefinedName)).toBeVisible()
  await expect(dialog.getByLabel(labels.permissions.pollVote)).toBeChecked()
  // it holds them itself, so they are not inherited
  await expect(dialog.getByLabel(labels.permissions.pollVote)).toBeEnabled()
  await expect(dialog.getByText(labels.dialog.fromAttendees)).toBeHidden()
})

test('the predefined groups are listed and keep their names', async ({
  page,
}) => {
  // an empty staff group may be removed, the users of a group need another one first
  await createAttendee(adminRequest, username, 'tournaments')
  await page.goto('/admin/permissionGroups')
  await waitForHydration(page)

  for (const name of PREDEFINED_PERMISSION_GROUP_NAMES) {
    await showGroup(page, name)
    await expect(groupRow(page, name)).toContainText(
      labels.predefined[name as keyof typeof labels.predefined],
    )
  }
  await showGroup(page, 'tournaments')
  const row = groupRow(page, 'tournaments')
  await expect(row.getByTestId('button-delete')).toBeHidden()
  await row.getByTestId('button-edit').click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(labels.dialog.name)).toHaveValue('tournaments')
  await expect(dialog.getByLabel(labels.dialog.name)).toBeDisabled()
  await expect(dialog.getByText(labels.dialog.predefinedName)).toBeVisible()
  // the group holds the attendee permissions through the attendee group
  await expect(dialog.getByText(labels.dialog.fromAttendees)).toBeVisible()
  await expect(dialog.getByLabel(labels.permissions.pollVote)).toBeChecked()
  await expect(dialog.getByLabel(labels.permissions.pollVote)).toBeDisabled()
  await expect(
    dialog.getByLabel(labels.permissions.tournamentCreate),
  ).toBeChecked()
  await expect(
    dialog.getByLabel(labels.permissions.tournamentCreate),
  ).toBeEnabled()
})
