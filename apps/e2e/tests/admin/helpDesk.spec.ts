import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  test,
} from '@playwright/test'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  uniqueName,
} from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import { env } from '../../support/env'
import {
  createHelpDeskTicket,
  helpDeskPath,
  helpDeskTicket,
} from '../../support/helpDesk'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import { selectOption } from '../../support/vuetify'

interface UserEntry {
  id: number
  username: string
}

interface NamedEntry {
  id: number
  name: string
}

const labels = de.pages.helpDesk
const pagePath = helpDeskPath

// The tests run in parallel in one environment, so each one only removes what carries its own name: the attendees start
// with it and the texts of their tickets contain it. Deleting an attendee deletes their tickets as well.
let base: string
let text: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]

test.beforeEach(async () => {
  base = uniqueName('help-desk')
  text = `${base}-text`
  adminRequest = await newAdminRequest()
  contexts = []
})

test.afterEach(async () => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // the users before their group, a group with users can't be removed
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => user.username.startsWith(base),
    (user) => `/admin/users/${user.id}`,
  )
    .then(() =>
      removeLeftovers<NamedEntry>(
        adminRequest,
        '/admin/permission-groups',
        (group) => group.name.startsWith(base),
        (group) => `/admin/permission-groups/${group.id}`,
        (body) => (body as { permissionGroups: NamedEntry[] }).permissionGroups,
      ),
    )
    .finally(() => adminRequest.dispose())
})

// An attendee on the help desk page, which takes changes by the live update from now on
const loginAttendee = async (
  browser: Parameters<typeof loginAsAttendee>[0],
  suffix: string,
  groupName?: string,
) => {
  const login = await loginAsAttendee(
    browser,
    adminRequest,
    pagePath,
    `${base}-${suffix}`,
    groupName,
  )
  contexts.push(login.context)
  await waitForLiveUpdates(login.attendee)
  return login
}

test('an attendee asks for help and the orga claims and closes the request', async ({
  browser,
  page,
}) => {
  const { attendee } = await loginAttendee(browser, 'a')
  await page.goto(pagePath)
  await waitForHydration(page)
  await waitForLiveUpdates(page)

  await selectOption(
    attendee.getByTestId('help-desk-form'),
    labels.form.category,
    labels.categories.network,
  )
  await attendee.getByLabel(labels.form.text).fill(text)
  await attendee.getByTestId('help-desk-submit').click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.create.success,
  )

  const own = helpDeskTicket(attendee.getByTestId('help-desk-mine'), text)
  await expect(own).toBeVisible()
  await expect(own.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.open,
  )
  await expect(own.getByTestId('widget-header-text')).toHaveText(
    labels.categories.network,
  )
  // the form is empty again
  await expect(attendee.getByLabel(labels.form.text)).toHaveValue('')

  // the admin's page has been open since before the request, so it comes in live
  const queued = helpDeskTicket(page.getByTestId('help-desk-queue'), text)
  await expect(queued).toBeVisible()
  await expect(queued.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.open,
  )
  await queued.getByTestId('help-desk-claim').click()
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.claim.success,
  )
  await expect(queued.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.claimed,
  )
  await expect(queued.getByTestId('help-desk-claim')).toHaveCount(0)

  // the asker sees who takes care of it, live
  await expect(own.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.claimed,
  )
  await expect(own.getByTestId('help-desk-claimer')).toHaveText(
    labels.claimedBy.replace('{name}', env.adminUsername),
  )

  // the duty's close opens a dialog with a field for the answer, not the plain confirm of the asker's withdrawal
  await queued.getByTestId('help-desk-close').click()
  const closeDialog = page.getByRole('dialog')
  await expect(closeDialog.getByText(labels.closeDialog.text)).toBeVisible()
  const answer = `${base}-answer`
  await closeDialog.getByLabel(labels.closeDialog.answer).fill(answer)
  await closeDialog
    .getByRole('button', { name: labels.close, exact: true })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.close.success,
  )
  // the queue only holds requests that are not closed
  await expect(queued).toHaveCount(0)
  await expect(own.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.closed,
  )
  // the asker reads the answer on their closed request
  await expect(own.getByTestId('help-desk-answer')).toContainText(answer)
  // a closed request has no button left
  await expect(own.getByTestId('help-desk-close')).toHaveCount(0)
})

test('the orga hands a claimed request back and the attendee sees it open again', async ({
  browser,
  page,
}) => {
  const { attendee, context } = await loginAttendee(browser, 'a')
  await createHelpDeskTicket(context.request, {
    category: HelpDeskCategory.NETWORK,
    text,
  })
  await page.goto(pagePath)
  await waitForHydration(page)
  await waitForLiveUpdates(page)

  const queued = helpDeskTicket(page.getByTestId('help-desk-queue'), text)
  await queued.getByTestId('help-desk-claim').click()
  await expect(queued.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.claimed,
  )
  const own = helpDeskTicket(attendee.getByTestId('help-desk-mine'), text)
  await expect(own.getByTestId('help-desk-claimer')).toBeVisible()

  await queued.getByTestId('help-desk-release').click()
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.release.success,
  )
  await expect(queued.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.open,
  )
  await expect(queued.getByTestId('help-desk-release')).toHaveCount(0)
  await expect(queued.getByTestId('help-desk-claim')).toBeVisible()

  // the asker sees it open again, without a claimer
  await expect(own.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.open,
  )
  await expect(own.getByTestId('help-desk-claimer')).toHaveCount(0)
})

test('an attendee withdraws their open request', async ({ browser, page }) => {
  const { attendee, context } = await loginAttendee(browser, 'a')
  await createHelpDeskTicket(context.request, {
    category: HelpDeskCategory.OTHER,
    text,
  })

  const own = helpDeskTicket(attendee.getByTestId('help-desk-mine'), text)
  await expect(own.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.open,
  )
  // an attendee only follows their own requests, the queue is the orga's
  await expect(attendee.getByTestId('help-desk-queue')).toHaveCount(0)
  await expect(own.getByTestId('help-desk-claim')).toHaveCount(0)

  await own.getByTestId('help-desk-close').click()
  const confirm = attendee.getByRole('dialog')
  await expect(confirm.getByTestId('dialog-confirm-text')).toHaveText(
    labels.closeDialog.text,
  )
  await confirm.getByRole('button', { name: labels.close, exact: true }).click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.close.success,
  )
  await expect(own.getByTestId('help-desk-status')).toHaveText(
    labels.statuses.closed,
  )

  await page.goto(pagePath)
  await waitForHydration(page)
  await expect(
    helpDeskTicket(page.getByTestId('help-desk-queue'), text),
  ).toHaveCount(0)
})

test('an attendee cannot ask a fourth time while three requests are open', async ({
  browser,
}) => {
  const { attendee, context } = await loginAttendee(browser, 'a')
  for (const index of [1, 2, 3]) {
    await createHelpDeskTicket(context.request, {
      category: HelpDeskCategory.HARDWARE,
      text: `${text}-${index}`,
    })
  }
  await expect(
    helpDeskTicket(attendee.getByTestId('help-desk-mine'), text),
  ).toHaveCount(3)

  // the form starts without a category, so the request would stop at its rule before reaching the backend
  await selectOption(
    attendee.getByTestId('help-desk-form'),
    labels.form.category,
    labels.categories.hardware,
  )
  await attendee.getByLabel(labels.form.text).fill(`${text}-4`)
  await attendee.getByTestId('help-desk-submit').click()
  await expect(attendee.getByTestId('toast')).toContainText(
    de.fetch.errors.helpDeskTooManyOpen,
  )
  await expect(
    helpDeskTicket(attendee.getByTestId('help-desk-mine'), text),
  ).toHaveCount(3)
})

// Every predefined group with the queue holds the claim as well, so a group of its own sees the queue without handling
// it. Every group holds the attendee's helpDeskClose, with which the backend lets it close only its own tickets.
test('a viewer of the queue who does not handle tickets closes only their own', async ({
  browser,
}) => {
  const groupName = `${base}-queue`
  const response = await adminRequest.post(apiUrl('/admin/permission-groups'), {
    data: { name: groupName, routeNames: ['helpDeskQueue'] },
  })
  expect(response.status()).toBe(200)
  const other = await loginAttendee(browser, 'a')
  await createHelpDeskTicket(other.context.request, {
    category: HelpDeskCategory.NETWORK,
    text: `${text}-other`,
  })
  const { attendee: viewer, context } = await loginAttendee(
    browser,
    'viewer',
    groupName,
  )
  await createHelpDeskTicket(context.request, {
    category: HelpDeskCategory.OTHER,
    text: `${text}-own`,
  })

  const queue = viewer.getByTestId('help-desk-queue')
  const own = helpDeskTicket(queue, `${text}-own`)
  const others = helpDeskTicket(queue, `${text}-other`)
  await expect(own).toBeVisible()
  await expect(others).toBeVisible()
  await expect(own.getByTestId('help-desk-close')).toBeVisible()
  await expect(others.getByTestId('help-desk-close')).toHaveCount(0)
  await expect(queue.getByTestId('help-desk-claim')).toHaveCount(0)
})
