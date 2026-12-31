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
import { createAttendee, loginAsAttendee } from '../../support/attendee'
import de, { labelPattern } from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  activateSeatingPlan,
  activeSeatingPlanId,
  createSeatingPlan,
  type LayoutElement,
  seatButton,
} from '../../support/seating'
import { showAllRows, typeOption } from '../../support/vuetify'

interface NamedEntry {
  id: number
  name: string
}

interface UserEntry {
  id: number
  username: string
}

interface SeatingPayload {
  plan: {
    elements: { seats: { id: number; label: string; occupant: unknown }[] }[]
  } | null
}

const labels = de.pages.seating
const adminLabels = de.pages.seatingAdmin
const editorLabels = de.pages.seatingEditor
const seatFree = (label: string) => labels.seatFree.replace('{label}', label)
const seatTaken = (label: string, name: string) =>
  labels.seatTaken.replace('{label}', label).replace('{name}', name)

// one table with the chairs 1 and 2 on top and 3 and 4 below
const layout: LayoutElement[] = [
  {
    kind: 'table',
    label: '',
    x: 500,
    y: 500,
    widthCm: 180,
    depthCm: 80,
    seats: [
      { side: 'top', position: 0, label: '1' },
      { side: 'top', position: 1, label: '2' },
      { side: 'bottom', position: 0, label: '3' },
      { side: 'bottom', position: 1, label: '4' },
    ],
  },
]

// The occupant of a seat of the active plan by its label, null when it is free
const occupantOf = async (request: APIRequestContext, label: string) => {
  const response = await request.get(apiUrl('/general/seating'))
  expect(response.status()).toBe(200)
  const { plan } = (await response.json()) as SeatingPayload
  const seat = plan?.elements
    .flatMap((element) => element.seats)
    .find((entry) => entry.label === label)
  return { seatId: seat?.id, occupant: seat?.occupant ?? null }
}

const openSeatingPage = async (page: Page) => {
  await page.goto('/general/seating')
  await waitForHydration(page)
}

// The active plan is one for the whole environment, so these run one after the other with a plan of their own, and
// the plan that was active before is active again at the end (with every seat free, as activating does)
test.describe.serial('seating plan', () => {
  let previousPlanId: number | null
  let base: string
  let planId: number
  let adminRequest: APIRequestContext
  let contexts: BrowserContext[]

  test.beforeAll(async () => {
    const request = await newAdminRequest()
    previousPlanId = await activeSeatingPlanId(request)
    await request.dispose()
  })

  test.afterAll(async () => {
    if (previousPlanId !== null) {
      const request = await newAdminRequest()
      await activateSeatingPlan(request, previousPlanId)
      await request.dispose()
    }
  })

  test.beforeEach(async () => {
    base = uniqueName('seating')
    adminRequest = await newAdminRequest()
    contexts = []
    planId = await createSeatingPlan(adminRequest, base, layout)
    await activateSeatingPlan(adminRequest, planId)
  })

  test.afterEach(async () => {
    await Promise.allSettled(contexts.map((context) => context.close()))
    await removeLeftovers<NamedEntry>(
      adminRequest,
      '/admin/seating',
      (plan) => plan.name.startsWith(base),
      (plan) => `/admin/seating/${plan.id}`,
    )
    // the users before their group, a group with users can't be removed
    await removeLeftovers<UserEntry>(
      adminRequest,
      '/admin/users',
      (user) => user.username.startsWith(base),
      (user) => `/admin/users/${user.id}`,
    )
    await removeLeftovers<NamedEntry>(
      adminRequest,
      '/admin/permission-groups',
      (group) => group.name.startsWith(base),
      (group) => `/admin/permission-groups/${group.id}`,
      (body) => (body as { permissionGroups: NamedEntry[] }).permissionGroups,
    )
    await adminRequest.dispose()
  })

  test('an attendee sits down, moves and leaves, and the plan of others follows', async ({
    browser,
    page,
  }) => {
    const username = `${base}-anna`
    const { context, attendee } = await loginAsAttendee(
      browser,
      adminRequest,
      '/general/seating',
      username,
    )
    contexts.push(context)
    await openSeatingPage(page)
    await waitForLiveUpdates(page)

    await seatButton(attendee, '1').click()
    await attendee.getByRole('button', { name: labels.sitHere }).click()
    await expect(seatButton(page, '1')).toHaveAttribute(
      'aria-label',
      seatTaken('1', username),
    )

    await seatButton(attendee, '2').click()
    await attendee.getByRole('button', { name: labels.moveHere }).click()
    await expect(seatButton(page, '2')).toHaveAttribute(
      'aria-label',
      seatTaken('2', username),
    )
    await expect(seatButton(page, '1')).toHaveAttribute(
      'aria-label',
      seatFree('1'),
    )

    await seatButton(attendee, '2').click()
    await attendee.getByRole('button', { name: labels.leave }).click()
    await expect(seatButton(page, '2')).toHaveAttribute(
      'aria-label',
      seatFree('2'),
    )
  })

  test('the desk seats an attendee and frees the seat again', async ({
    browser,
    page,
  }) => {
    const username = `${base}-bob`
    const { context } = await loginAsAttendee(
      browser,
      adminRequest,
      '/general/seating',
      username,
    )
    contexts.push(context)
    await openSeatingPage(page)

    await seatButton(page, '1').click()
    await typeOption(
      page.getByRole('combobox', { name: labels.attendee }),
      username,
    )
    await page.getByRole('button', { name: labels.assign }).click()
    await expect(seatButton(page, '1')).toHaveAttribute(
      'aria-label',
      seatTaken('1', username),
    )

    await seatButton(page, '1').click()
    await page.getByRole('button', { name: labels.clear, exact: true }).click()
    // clearing asks first, naming who is taken off
    await expect(page.getByTestId('seat-clear-confirm')).toContainText(username)
    await page
      .getByRole('button', { name: labels.clearConfirm.confirm, exact: true })
      .click()
    await expect(seatButton(page, '1')).toHaveAttribute(
      'aria-label',
      seatFree('1'),
    )
  })

  // every group holds the permissions of the attendee group, self check-in included
  test('an attendee of a group without own permissions checks in through the attendee permissions', async ({
    browser,
  }) => {
    const groupName = `${base}-group`
    const response = await adminRequest.post(
      apiUrl('/admin/permission-groups'),
      { data: { name: groupName, routeNames: [] } },
    )
    expect(response.status()).toBe(200)
    const { context, attendee } = await loginAsAttendee(
      browser,
      adminRequest,
      '/general/seating',
      `${base}-carl`,
      groupName,
    )
    contexts.push(context)

    await seatButton(attendee, '3').click()

    await expect(
      attendee.getByText(labels.free.replace('{label}', '3')),
    ).toBeVisible()
    await expect(
      attendee.getByRole('button', { name: labels.sitHere }),
    ).toBeVisible()
  })

  test('the editor adds a table with chairs that the plan shows', async ({
    page,
  }) => {
    await page.goto(`/admin/seating/${planId}`)
    await waitForHydration(page)
    const tools = page.getByTestId('seating-editor-tools')
    const properties = page.getByTestId('seating-editor-properties')

    await tools.getByLabel(editorLabels.tools.tableWidth).fill('140')
    await tools.getByLabel(editorLabels.tools.tableDepth).fill('70')
    await tools
      .getByRole('button', { name: editorLabels.tools.addTable })
      .click()
    await properties.getByLabel(editorLabels.properties.sides.right).fill('2')
    await page.getByRole('button', { name: de.form.save }).click()
    await expect(page.getByTestId('toast')).toContainText(
      de.server.API_PUT_SUCCEED,
    )

    await openSeatingPage(page)
    for (const label of ['5', '6']) {
      await expect(seatButton(page, label)).toHaveAttribute(
        'aria-label',
        seatFree(label),
      )
    }
  })

  test('the admin adds a plan in the dialog, frees every seat, activates the plan and deletes the old one', async ({
    page,
  }) => {
    // someone sits on the active plan of this test
    const username = `${base}-dora`
    await createAttendee(adminRequest, username)
    const usersResponse = await adminRequest.get(apiUrl('/admin/users'))
    const users = (await usersResponse.json()) as UserEntry[]
    const userId = users.find((user) => user.username === username)?.id
    const { seatId } = await occupantOf(adminRequest, '1')
    const assigned = await adminRequest.put(
      apiUrl(`/general/seating/seats/${seatId}/occupant`),
      { data: { userId } },
    )
    expect(assigned.status()).toBe(200)
    expect((await occupantOf(adminRequest, '1')).occupant).not.toBeNull()

    const newName = `${base}-new`
    await page.goto('/admin/seating')
    await waitForHydration(page)
    const planRow = async (name: string) => {
      const response = await adminRequest.get(apiUrl('/admin/seating'))
      const plans = (await response.json()) as NamedEntry[]
      await showAllRows(page.getByRole('main'), plans.length)
      return page
        .getByRole('row')
        .filter({ has: page.getByRole('cell', { name, exact: true }) })
    }

    // the button and the dialog name how many seats are taken, which the other tests of the plan change as well
    await page
      .getByRole('button', { name: labelPattern(adminLabels.clearAll) })
      .click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(
      labelPattern(adminLabels.clearDialog.text),
    )
    await dialog
      .getByRole('button', { name: adminLabels.clearDialog.confirm })
      .click()
    await expect(page.getByTestId('toast')).toContainText(
      adminLabels.messages.clear.success,
    )
    await expect
      .poll(async () => (await occupantOf(adminRequest, '1')).occupant)
      .toBeNull()

    await page.getByTestId('dialog-open-add').click()
    await dialog
      .getByLabel(adminLabels.dialog.name, { exact: true })
      .fill(newName)
    await dialog
      .getByLabel(adminLabels.dialog.width, { exact: true })
      .fill('12')
    await dialog
      .getByLabel(adminLabels.dialog.depth, { exact: true })
      .fill('19.6')
    await dialog.getByRole('button', { name: de.form.submit }).click()
    await expect(dialog).toBeHidden()
    // The cells: name, hall, seats, status, actions
    const newRow = await planRow(newName)
    await expect(newRow.getByRole('cell').nth(1)).toHaveText('12,0 × 19,6 m')
    await expect(newRow.getByRole('cell').nth(2)).toHaveText('0')
    await expect(newRow.getByTestId('seating-plan-active')).toHaveCount(0)

    await newRow.getByRole('button', { name: adminLabels.activate }).click()
    await expect(dialog).toContainText(
      adminLabels.activateDialog.text.replace('{name}', newName),
    )
    await dialog
      .getByRole('button', { name: adminLabels.activateDialog.confirm })
      .click()
    await expect(page.getByTestId('toast')).toContainText(
      adminLabels.messages.activate.success,
    )
    await expect(newRow.getByTestId('seating-plan-active')).toBeVisible()
    const oldRow = await planRow(base)
    await expect(oldRow.getByTestId('seating-plan-active')).toHaveCount(0)

    await oldRow.getByTestId('button-delete').click()
    await expect(dialog).toContainText(base)
    await dialog.getByRole('button', { name: de.form.delete }).click()
    await expect(page.getByTestId('toast')).toContainText(
      de.server.API_DELETE_SUCCEED,
    )
    await expect(oldRow).toHaveCount(0)
  })
})
