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
import {
  activateSeatingPlan,
  activeSeatingPlanId,
  createSeatingPlan,
  type LayoutElement,
  seatButton,
} from '../../support/seating'
import { typeOption } from '../../support/vuetify'

interface NamedEntry {
  id: number
  name: string
}

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.seating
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
    await attendee.getByRole('button', { name: labels.sitHere }).click()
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
    await page.getByRole('button', { name: labels.clear }).click()
    await expect(seatButton(page, '1')).toHaveAttribute(
      'aria-label',
      seatFree('1'),
    )
  })

  test('an attendee of a group without self check-in only looks', async ({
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
    ).toHaveCount(0)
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
})
