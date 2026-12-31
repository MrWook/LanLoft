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
import { attendeePassword, loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import { required } from '../../support/required'

interface UserEntry {
  id: number
  username: string
}

interface TypeList {
  permissionGroups: { id: number; name: string }[]
}

let usernames: string[]
let adminRequest: APIRequestContext

const createUser = async (status: 'registered' | 'active') => {
  const username = uniqueName('check-in')
  usernames.push(username)
  const typesResponse = await adminRequest.get(apiUrl('/types'))
  const { permissionGroups } = (await typesResponse.json()) as TypeList
  const userGroup = required(
    permissionGroups.find((group) => group.name === 'user'),
    'the user group',
  )

  const response = await adminRequest.post(apiUrl('/admin/users'), {
    data: {
      username,
      password: attendeePassword,
      permissionGroupId: userGroup.id,
      status,
      mustChangePassword: false,
    },
  })
  expect(response.status()).toBe(200)
  return username
}

// The messages are plurals in the pipe syntax of vue-i18n, "one | many".
const plural = (message: string, count: number) =>
  message
    .split('|')
    [count === 1 ? 0 : 1].trim()
    .replace('{count}', String(count))

const userRow = (page: Page, username: string) =>
  page.getByRole('row').filter({ hasText: username })

const statusCell = (page: Page, username: string, status: string) =>
  userRow(page, username).getByRole('cell', { name: status, exact: true })

test.beforeEach(async () => {
  usernames = []
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => usernames.includes(user.username),
    (user) => `/admin/users/${user.id}`,
  )
  await adminRequest.dispose()
})

test.describe('the sign-ups on the users page', () => {
  test('admin approves a sign-up with its button', async ({ page }) => {
    const username = await createUser('registered')
    await page.goto('/admin/users')
    await waitForHydration(page)

    await userRow(page, username).getByTestId('button-approve').click()

    await expect(page.getByTestId('toast')).toContainText(
      plural(de.pages.users.approveMessage.approved, 1),
    )
    await expect(
      statusCell(page, username, de.pages.users.status.active),
    ).toBeVisible()
    await expect(
      userRow(page, username).getByTestId('button-approve'),
    ).toHaveCount(0)
  })

  test('admin approves the selected sign-ups at once', async ({ page }) => {
    const first = await createUser('registered')
    const second = await createUser('registered')
    await page.goto('/admin/users')
    await waitForHydration(page)

    for (const username of [first, second]) {
      await userRow(page, username).getByRole('checkbox').check()
    }
    await page.getByTestId('users-approve-selected').click()

    await expect(page.getByTestId('toast')).toContainText(
      plural(de.pages.users.approveMessage.approved, 2),
    )
    for (const username of [first, second]) {
      await expect(
        statusCell(page, username, de.pages.users.status.active),
      ).toBeVisible()
    }
    await expect(page.getByTestId('users-approve-selected')).toBeDisabled()
  })

  test('admin rejects a sign-up, which deletes the account', async ({
    page,
  }) => {
    const username = await createUser('registered')
    await page.goto('/admin/users')
    await waitForHydration(page)

    await userRow(page, username).getByTestId('button-reject').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: de.pages.users.reject })
      .click()

    await expect(page.getByTestId('toast')).toContainText(
      plural(de.pages.users.rejectMessage.rejected, 1),
    )
    await expect(userRow(page, username)).toBeHidden()
  })
})

test.describe('the count of the sign-ups', () => {
  // The count is the environment's, which the tests running next to this one change, so the badge is held against
  // what the backend counts at that moment
  const pendingCount = async () => {
    const response = await adminRequest.get(
      apiUrl('/admin/users/pending-count'),
    )
    expect(response.status()).toBe(200)
    return ((await response.json()) as { count: number }).count
  }

  const expectBadgeToFollow = async (page: Page) => {
    const badge = page
      .getByTestId('layout-sidebar')
      .getByTestId('sidebar-pending-badge')
    await expect
      .poll(async () => {
        const count = await pendingCount()
        const isShown = (await badge.count()) > 0
        const shown = await (isShown ? badge.innerText() : '0')
        return shown.trim() === String(count)
      })
      .toBe(true)
  }

  test('the badge of the users entry counts a new sign-up live and drops it once it is approved', async ({
    page,
  }) => {
    await page.goto('/')
    await waitForHydration(page)
    await waitForLiveUpdates(page)
    await expectBadgeToFollow(page)

    const username = await createUser('registered')
    await expect(
      page.getByTestId('layout-sidebar').getByTestId('sidebar-pending-badge'),
    ).toBeVisible()
    await expectBadgeToFollow(page)

    const usersResponse = await adminRequest.get(apiUrl('/admin/users'))
    const users = (await usersResponse.json()) as UserEntry[]
    const userId = users.find((user) => user.username === username)?.id
    const approved = await adminRequest.post(apiUrl('/admin/users/approve'), {
      data: { userIds: [userId] },
    })
    expect(approved.status()).toBe(200)
    await expectBadgeToFollow(page)
  })

  test('the chip of the users page shows only the sign-ups and back all users', async ({
    page,
  }) => {
    const pending = await createUser('registered')
    const active = await createUser('active')
    await page.goto('/admin/users')
    await waitForHydration(page)

    const chip = page.getByTestId('users-pending-chip')
    await expect(chip).toBeVisible()
    await chip.click()
    await expect(userRow(page, pending)).toBeVisible()
    await expect(userRow(page, active)).toBeHidden()
    await expect(
      page
        .getByRole('row')
        .getByRole('cell', { name: de.pages.users.status.active, exact: true }),
    ).toHaveCount(0)

    await chip.click()
    await expect(userRow(page, active)).toBeVisible()
  })
})

test.describe('the entrance desk', () => {
  test('admin opens the desk from the menu, marks an attendee paid and checks them in', async ({
    page,
  }) => {
    const username = await createUser('active')
    await page.goto('/')
    await waitForHydration(page)

    await page
      .getByTestId('layout-sidebar')
      .getByText(de.menu.admin.checkIn, { exact: true })
      .click()
    await expect(page).toHaveURL('/admin/check-in')
    // The search field has the focus, so the desk types the name right away. It gets it once the page is mounted, so
    // keys typed before would go nowhere.
    await expect(
      page.getByTestId('check-in-search').getByRole('textbox'),
    ).toBeFocused()
    await page.keyboard.type(username)
    const card = page.getByTestId('check-in-entry')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText(username)

    const paid = card.getByTestId('check-in-paid').getByRole('checkbox')
    const checkedIn = card
      .getByTestId('check-in-checked-in')
      .getByRole('checkbox')
    await paid.click()
    await expect(paid).toBeChecked()
    await checkedIn.click()
    await expect(checkedIn).toBeChecked()
    // The switches show the saved state, so a tap shows no toast.
    await expect(page.getByTestId('toast')).toHaveCount(0)

    await page.reload()
    await waitForHydration(page)
    await page
      .getByTestId('check-in-search')
      .getByRole('textbox')
      .fill(username)
    await expect(
      card.getByTestId('check-in-paid').getByRole('checkbox'),
    ).toBeChecked()
    await expect(
      card.getByTestId('check-in-checked-in').getByRole('checkbox'),
    ).toBeChecked()
  })

  test('a sign-up waits for its approval at the desk, which makes it an attendee', async ({
    page,
  }) => {
    const username = await createUser('registered')
    await page.goto('/admin/check-in')
    await waitForHydration(page)

    await page
      .getByTestId('check-in-search')
      .getByRole('textbox')
      .fill(username)

    const pending = page
      .getByTestId('check-in-pending')
      .filter({ hasText: username })
    await expect(pending).toBeVisible()
    await expect(page.getByTestId('check-in-entry')).toHaveCount(0)

    await pending.getByTestId('check-in-approve').click()
    await expect(pending).toHaveCount(0)
    await expect(
      page.getByTestId('check-in-entry').filter({ hasText: username }),
    ).toBeVisible()
  })

  test('an attendee without the permission is sent away from the desk', async ({
    browser,
    request,
  }) => {
    const username = uniqueName('check-in')
    usernames.push(username)
    const { context, attendee } = await loginAsAttendee(
      browser,
      request,
      '/',
      username,
    )

    await expect(
      attendee
        .getByTestId('layout-sidebar')
        .getByText(de.menu.admin.checkIn, { exact: true }),
    ).toBeHidden()
    const response = await attendee.goto('/admin/check-in')

    expect(response?.status()).toBe(403)
    await expect(
      attendee.getByRole('heading', { name: de.errorPage.accessDenied.title }),
    ).toBeVisible()
    await context.close()
  })
})
