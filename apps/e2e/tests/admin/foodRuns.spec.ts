import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { ListFoodRunsPayload } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { apiUrl, removeLeftovers, runAll, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import { balanceAccounts, euros, payOut, topUp } from '../../support/orders'

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.foodRuns
const pagePath = '/general/food-runs'
const runPath = (id: number) => `${pagePath}/${id}`

// The menu of every run of this file. The attendee takes one of each, so their share is 12,50 €.
const pizza = { name: 'Pizza Margherita', price: 950 }
const fries = { name: 'Pommes', price: 300 }
const share = pizza.price + fries.price
const startingBalance = 2000

// The tests run in parallel with the others in one environment, so each one only touches what carries its own name:
// the host, the attendee and the title of the run start with it. The host is an attendee of its own rather than the
// admin, since sending a run credits the host with the shares of the others, which would change the admin's balance
// that other tests read.
let base: string
let contexts: BrowserContext[]

test.beforeEach(() => {
  base = uniqueName('food-runs')
  contexts = []
})

test.afterEach(async ({ request }) => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // A run cannot be deleted, so one a failed test left open or sent is canceled, which refunds the attendee and takes
  // the credit back from the host. Then what is left on the balances is paid out, without which the users can't be
  // deleted, and the users go also when a step before failed.
  await runAll(
    () => cancelLeftoverRuns(request),
    async () => {
      for (const account of await balanceAccounts(request)) {
        if (account.username.startsWith(base) && account.balance > 0) {
          await payOut(request, account.userId)
        }
      }
    },
    () =>
      removeLeftovers<UserEntry>(
        request,
        '/admin/users',
        (user) => user.username.startsWith(base),
        (user) => `/admin/users/${user.id}`,
      ),
  )
})

const cancelLeftoverRuns = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl(pagePath))
  expect(response.status()).toBe(200)
  const runs = (await response.json()) as ListFoodRunsPayload
  for (const run of runs) {
    if (
      run.title.startsWith(base) &&
      (run.status === FoodRunStatus.OPEN ||
        run.status === FoodRunStatus.ORDERED)
    ) {
      await request.put(apiUrl(`${runPath(run.id)}/status`), {
        data: { status: FoodRunStatus.CANCELED },
      })
    }
  }
}

const balanceOf = async (request: APIRequestContext, username: string) => {
  const account = (await balanceAccounts(request)).find(
    (entry) => entry.username === username,
  )
  if (!account) {
    throw new Error(`There is no user "${username}"`)
  }
  return account
}

// An attendee of their own on the page, which takes changes by the live update from now on
const login = async (
  browser: Browser,
  request: APIRequestContext,
  path: string,
  role: 'host' | 'attendee',
) => {
  const session = await loginAsAttendee(
    browser,
    request,
    path,
    `${base}-${role}`,
  )
  contexts.push(session.context)
  await waitForLiveUpdates(session.attendee)
  return session
}

const changeStatus = async (page: Page, testId: string, status: string) => {
  await page.getByTestId(testId).click()
  // sending charges the balances, so it asks first
  if (testId === 'food-run-send') {
    const confirm = page.getByRole('dialog')
    await expect(confirm.getByTestId('dialog-confirm-text')).toHaveText(
      labels.detail.sendWarning,
    )
    await confirm
      .getByRole('button', { name: labels.detail.send, exact: true })
      .click()
  }
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.status.success,
  )
  await expect(page.getByTestId('food-run-status')).toHaveText(status)
}

const personRow = (page: Page, username: string) =>
  page.getByTestId('food-run-person').filter({
    has: page
      .getByTestId('food-run-person-name')
      .getByText(username, { exact: true }),
  })

// A run of the host with the menu of this file, through the host's request, for a test about what comes after
const createRun = async (host: Page) => {
  const createResponse = await host.request.post(apiUrl(pagePath), {
    data: {
      title: `${base}-run`,
      description: '',
      deadline: '2099-06-01T17:00:00.000Z',
      menu: [pizza, fries],
    },
  })
  expect(createResponse.status()).toBe(200)
  const { id: runId } = (await createResponse.json()) as { id: number }
  const runResponse = await host.request.get(apiUrl(runPath(runId)))
  expect(runResponse.status()).toBe(200)
  const { menu } = (await runResponse.json()) as GetFoodRunResponse
  return { runId, menu }
}

// One of each dish through the attendee's request, the note on the first
const saveLines = async (
  attendee: Page,
  runId: number,
  menu: GetFoodRunResponse['menu'],
  payment: FoodRunPayment,
  note = '',
) => {
  const response = await attendee.request.put(
    apiUrl(`${runPath(runId)}/lines`),
    {
      data: {
        payment,
        lines: menu.map((item, index) => ({
          menuItemId: item.id,
          quantity: 1,
          note: index === 0 ? note : '',
        })),
      },
    },
  )
  expect(response.status()).toBe(200)
}

// The host marks the attendee's cash share as paid on the page of the run
const markPaid = async (host: Page, username: string) => {
  const payment = personRow(host, username).getByTestId(
    'food-run-person-payment',
  )
  await expect(payment).toHaveText(labels.summary.payment.cashOpen)
  await personRow(host, username).getByTestId('food-run-mark-paid').click()
  await expect(host.getByTestId('toast')).toContainText(
    labels.messages.paid.success,
  )
  await expect(payment).toHaveText(labels.summary.payment.cashPaid)
}

test('an attendee joins a run the host sends and delivers', async ({
  browser,
  request,
}) => {
  const title = `${base}-run`
  const { attendee: host } = await login(browser, request, pagePath, 'host')

  await host.getByTestId('dialog-open-add').click()
  const dialog = host.getByRole('dialog')
  await dialog.getByLabel(labels.dialog.title, { exact: true }).fill(title)
  // far ahead, so the run takes orders whenever the test runs
  await dialog
    .getByLabel(labels.dialog.deadline, { exact: true })
    .fill('2099-06-01T19:00')
  const rows = dialog.getByTestId('food-run-menu-row')
  // the create dialog starts without a dish, since participants may fill the menu
  for (const [index, item] of [pizza, fries].entries()) {
    await dialog.getByTestId('food-run-menu-add').click()
    await rows
      .nth(index)
      .getByLabel(labels.dialog.itemName, { exact: true })
      .fill(item.name)
    await rows
      .nth(index)
      .getByLabel(labels.dialog.itemPrice, { exact: true })
      // as a German keyboard types it, e.g. 9,50
      .fill((item.price / 100).toFixed(2).replace('.', ','))
  }
  await dialog.getByRole('button', { name: de.form.submit }).click()
  await expect(host.getByTestId('toast')).toContainText(
    labels.messages.create.success,
  )
  await expect(dialog).toHaveCount(0)

  await host.getByTestId('food-run-link').filter({ hasText: title }).click()
  await host.waitForURL(/\/general\/food-runs\/\d+$/)
  await expect(host.getByTestId('food-run-status')).toHaveText(
    labels.statuses.open,
  )
  const runId = Number(new URL(host.url()).pathname.split('/').pop())
  await waitForHydration(host)
  await waitForLiveUpdates(host)

  const { attendee, username } = await login(
    browser,
    request,
    runPath(runId),
    'attendee',
  )
  const { userId } = await balanceOf(request, username)
  await topUp(request, userId, startingBalance)
  await attendee.reload()
  await waitForHydration(attendee)
  await waitForLiveUpdates(attendee)
  await expect(attendee.getByTestId('food-run-own-balance')).toHaveText(
    euros(startingBalance),
  )

  for (const item of [pizza, fries]) {
    await attendee
      .getByTestId('food-run-join-row')
      .filter({ hasText: item.name })
      .getByTestId('food-run-quantity-more')
      .click()
  }
  // paying by balance is preselected
  await expect(
    attendee.getByLabel(labels.join.payment.balance, { exact: true }),
  ).toBeChecked()
  await expect(attendee.getByTestId('food-run-join-total')).toHaveText(
    euros(share),
  )
  await attendee.getByTestId('food-run-join-save').click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.lines.success,
  )

  // the host sees the order live and sends the run, which books the share
  await expect(personRow(host, username)).toContainText(euros(share))
  await changeStatus(host, 'food-run-send', labels.statuses.ordered)
  await expect(
    personRow(host, username).getByTestId('food-run-person-payment'),
  ).toHaveText(labels.summary.payment.charged)
  expect((await balanceOf(request, username)).balance).toBe(
    startingBalance - share,
  )
  // the attendee's page follows the send live
  await expect(attendee.getByTestId('food-run-status')).toHaveText(
    labels.statuses.ordered,
  )

  await changeStatus(host, 'food-run-deliver', labels.statuses.delivered)

  await attendee.goto(`${runPath(runId)}/print`)
  await waitForHydration(attendee)
  await expect(attendee.getByTestId('food-run-print-title')).toHaveText(title)
  const person = personRow(attendee, username)
  await expect(person.getByTestId('food-run-person-share')).toHaveText(
    euros(share),
  )
  await expect(person.getByTestId('food-run-person-line')).toHaveText([
    `1 × ${pizza.name}`,
    `1 × ${fries.name}`,
  ])
  await expect(person.getByTestId('food-run-person-payment')).toHaveText(
    labels.summary.payment.charged,
  )
})

test('canceling a sent run refunds the attendee', async ({
  browser,
  request,
}) => {
  const { attendee: host } = await login(browser, request, pagePath, 'host')
  // the run and the order come through the requests of the host and the attendee, the test is about the cancel
  const { runId, menu } = await createRun(host)

  const { attendee, username } = await login(
    browser,
    request,
    runPath(runId),
    'attendee',
  )
  const { userId } = await balanceOf(request, username)
  await topUp(request, userId, startingBalance)
  await saveLines(attendee, runId, menu, FoodRunPayment.BALANCE)

  await host.goto(runPath(runId))
  await waitForHydration(host)
  await waitForLiveUpdates(host)
  await changeStatus(host, 'food-run-send', labels.statuses.ordered)
  expect((await balanceOf(request, username)).balance).toBe(
    startingBalance - share,
  )

  await host.getByTestId('food-run-cancel').click()
  await host
    .getByRole('dialog')
    .getByRole('button', { name: labels.detail.cancel })
    .click()
  await expect(host.getByTestId('toast')).toContainText(
    labels.messages.status.success,
  )
  await expect(host.getByTestId('food-run-status')).toHaveText(
    labels.statuses.canceled,
  )
  await expect(
    personRow(host, username).getByTestId('food-run-person-payment'),
  ).toHaveText(labels.summary.payment.refunded)
  expect((await balanceOf(request, username)).balance).toBe(startingBalance)
  // the host's credit is taken back with the refund
  expect((await balanceOf(request, `${base}-host`)).balance).toBe(0)
  await expect(attendee.getByTestId('food-run-status')).toHaveText(
    labels.statuses.canceled,
  )
})

test('a paid cash share counts as unpaid again once the attendee orders more', async ({
  browser,
  request,
}) => {
  const { attendee: host } = await login(browser, request, pagePath, 'host')
  const { runId, menu } = await createRun(host)
  const { attendee, username } = await login(
    browser,
    request,
    runPath(runId),
    'attendee',
  )
  await saveLines(attendee, runId, menu, FoodRunPayment.CASH)

  await host.goto(runPath(runId))
  await waitForHydration(host)
  await waitForLiveUpdates(host)
  await markPaid(host, username)
  const person = personRow(host, username)
  const payment = person.getByTestId('food-run-person-payment')

  // a note changes nothing of the share, so the mark stays; the note showing proves the change arrived
  const note = 'ohne Zwiebeln'
  await saveLines(attendee, runId, menu, FoodRunPayment.CASH, note)
  await expect(
    person.getByTestId('food-run-person-line').first(),
  ).toContainText(note)
  await expect(payment).toHaveText(labels.summary.payment.cashPaid)

  // one more pizza makes a share the cash paid does not cover
  await expect(
    attendee.getByLabel(labels.join.payment.cash, { exact: true }),
  ).toBeChecked()
  await attendee
    .getByTestId('food-run-join-row')
    .filter({ hasText: pizza.name })
    .getByTestId('food-run-quantity-more')
    .click()
  await attendee.getByTestId('food-run-join-save').click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.lines.success,
  )

  await expect(person.getByTestId('food-run-person-share')).toHaveText(
    euros(share + pizza.price),
  )
  await expect(payment).toHaveText(labels.summary.payment.cashOpen)
})

test('a new price clears the paid mark and tells whoever ordered the dish', async ({
  browser,
  request,
}) => {
  const title = `${base}-run`
  const { attendee: host } = await login(browser, request, pagePath, 'host')
  const { runId, menu } = await createRun(host)
  const { attendee, username } = await login(
    browser,
    request,
    runPath(runId),
    'attendee',
  )
  await saveLines(attendee, runId, menu, FoodRunPayment.CASH)

  await host.goto(runPath(runId))
  await waitForHydration(host)
  await waitForLiveUpdates(host)
  await markPaid(host, username)

  const newPrice = pizza.price + 150
  await host.getByTestId('food-run-edit').click()
  const dialog = host.getByRole('dialog')
  await dialog
    .getByTestId('food-run-menu-row')
    .first()
    .getByLabel(labels.dialog.itemPrice, { exact: true })
    .fill((newPrice / 100).toFixed(2).replace('.', ','))
  await dialog.getByRole('button', { name: de.form.save }).click()
  await expect(host.getByTestId('toast')).toContainText(
    labels.messages.edit.success,
  )
  await expect(dialog).toHaveCount(0)

  const person = personRow(host, username)
  await expect(person.getByTestId('food-run-person-share')).toHaveText(
    euros(newPrice + fries.price),
  )
  await expect(person.getByTestId('food-run-person-payment')).toHaveText(
    labels.summary.payment.cashOpen,
  )
  // the attendee's page was open before the edit, so the notification shows in its strip; it names the run
  await expect(attendee.getByTestId('announcement-strip')).toContainText(title)
  // the host made the change and is told nothing
  await expect(host.getByTestId('announcement-strip')).toHaveCount(0)
})
