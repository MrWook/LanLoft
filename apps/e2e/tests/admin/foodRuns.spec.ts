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
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { apiUrl, removeLeftovers, runAll, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import { balanceAccounts, euros, payOut, topUp } from '../../support/orders'
import { required } from '../../support/required'
import { showAllRows } from '../../support/vuetify'

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.foodRuns
const pagePath = '/general/food-runs'
const runPath = (id: number) => `${pagePath}/${id}`
const restaurantsPath = `${pagePath}/restaurants`

// The menu of every run of this file. The attendee takes one of each, so their share is 12,50 €.
const pizza = { name: 'Pizza Margherita', price: 950 }
const fries = { name: 'Pommes', price: 300 }
const share = pizza.price + fries.price
const startingBalance = 2000

// The tests run in parallel with the others in one environment, so each one only touches what carries its own name:
// the host, the attendees, the title of the run and the restaurants start with it. The host is an attendee of its own rather than the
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
  // the credit back from the host. Then what is left on the balances is paid out, and a host the cancel left below 0
  // is topped up, without which the users can't be deleted, and the users go also when a step before failed. The
  // restaurants belong to no party, so they go as well.
  await runAll(
    () => cancelLeftoverRuns(request),
    async () => {
      for (const account of await balanceAccounts(request)) {
        if (!account.username.startsWith(base)) {
          continue
        }
        if (account.balance > 0) {
          await payOut(request, account.userId)
        } else if (account.balance < 0) {
          await topUp(request, account.userId, -account.balance)
        }
      }
    },
    () =>
      removeLeftovers<Restaurant>(
        request,
        restaurantsPath,
        (restaurant) => restaurant.name.startsWith(base),
        (restaurant) => `/admin/restaurants/${restaurant.id}`,
      ),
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
  role: 'host' | 'attendee' | 'payer',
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

test('a paid cash share keeps its dishes and payment until the host clears the mark', async ({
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

  // The attendee's page says why the dishes and the payment are locked, and the server refuses a change of either
  // and leaving, since the mark is the only record of the cash the host took.
  const pizzaRow = attendee
    .getByTestId('food-run-join-row')
    .filter({ hasText: pizza.name })
  await expect(attendee.getByTestId('food-run-join-share-paid')).toHaveText(
    labels.join.sharePaid,
  )
  await expect(pizzaRow.getByTestId('food-run-quantity-more')).toBeDisabled()
  await expect(pizzaRow.getByTestId('food-run-quantity-less')).toBeDisabled()
  await expect(
    attendee.getByLabel(labels.join.payment.balance, { exact: true }),
  ).toBeDisabled()
  for (const body of [
    {
      payment: FoodRunPayment.CASH,
      lines: menu.map((item) => ({
        menuItemId: item.id,
        quantity: 2,
        note: '',
      })),
    },
    {
      payment: FoodRunPayment.BALANCE,
      lines: menu.map((item) => ({
        menuItemId: item.id,
        quantity: 1,
        note: '',
      })),
    },
    { payment: FoodRunPayment.CASH, lines: [] },
  ]) {
    const response = await attendee.request.put(
      apiUrl(`${runPath(runId)}/lines`),
      { data: body },
    )
    expect(response.status()).toBe(409)
    expect(((await response.json()) as { code: string }).code).toBe(
      'foodRunSharePaid',
    )
  }
  await expect(person.getByTestId('food-run-person-share')).toHaveText(
    euros(share),
  )
  await expect(payment).toHaveText(labels.summary.payment.cashPaid)

  // Once the host cleared the mark, the attendee leaves the run on the page.
  await person.getByTestId('food-run-mark-paid').click()
  await expect(payment).toHaveText(labels.summary.payment.cashOpen)
  await expect(attendee.getByTestId('food-run-join-share-paid')).toBeHidden()
  for (const row of await attendee.getByTestId('food-run-join-row').all()) {
    await row.getByTestId('food-run-quantity-less').click()
    await expect(row.getByTestId('food-run-quantity')).toHaveText('0')
  }
  await attendee.getByTestId('food-run-join-save').click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.lines.success,
  )
  await expect(person).toHaveCount(0)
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

test('a balance payer whose balance does not cover the share pays cash once the run is sent', async ({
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
  // one cent short of the share
  const shortBalance = share - 1
  const { userId } = await balanceOf(request, username)
  await topUp(request, userId, shortBalance)
  await saveLines(attendee, runId, menu, FoodRunPayment.BALANCE)

  await host.goto(runPath(runId))
  await waitForHydration(host)
  await waitForLiveUpdates(host)
  const payment = personRow(host, username).getByTestId(
    'food-run-person-payment',
  )
  await expect(payment).toHaveText(labels.summary.payment.balance)

  await changeStatus(host, 'food-run-send', labels.statuses.ordered)
  // the send books nothing for the attendee, who now owes the share in cash, and credits the host nothing
  await expect(payment).toHaveText(labels.summary.payment.cashOpen)
  expect((await balanceOf(request, username)).balance).toBe(shortBalance)
  expect((await balanceOf(request, `${base}-host`)).balance).toBe(0)
  // the host takes the cash and marks it like any cash share
  await markPaid(host, username)
})

test('canceling a sent run tells the host whom to hand the cash back and what to top up', async ({
  browser,
  request,
}) => {
  const hostName = `${base}-host`
  const { attendee: host } = await login(browser, request, pagePath, 'host')
  const { runId, menu } = await createRun(host)
  const { attendee, username } = await login(
    browser,
    request,
    runPath(runId),
    'attendee',
  )
  await saveLines(attendee, runId, menu, FoodRunPayment.CASH)
  const { attendee: payer, username: payerName } = await login(
    browser,
    request,
    runPath(runId),
    'payer',
  )
  const { userId: payerId } = await balanceOf(request, payerName)
  await topUp(request, payerId, startingBalance)
  await saveLines(payer, runId, menu, FoodRunPayment.BALANCE)

  await host.goto(runPath(runId))
  await waitForHydration(host)
  await waitForLiveUpdates(host)
  await markPaid(host, username)
  await changeStatus(host, 'food-run-send', labels.statuses.ordered)
  // the send credits the host with the share of the balance payer, which the host takes out at the counter
  const { userId: hostId, balance: credit } = await balanceOf(request, hostName)
  expect(credit).toBe(share)
  await payOut(request, hostId)

  await host.getByTestId('food-run-cancel').click()
  await host
    .getByRole('dialog')
    .getByRole('button', { name: labels.detail.cancel })
    .click()
  await expect(host.getByTestId('food-run-status')).toHaveText(
    labels.statuses.canceled,
  )

  // the cash went to the host by hand, so the cancel booked nothing for it, and taking the credit back left the host
  // below 0
  const settlement = host.getByTestId('food-run-settlement')
  await expect(
    settlement.getByTestId('food-run-settlement-hand-back'),
  ).toHaveText(labels.settlement.handBackOwn)
  const shares = settlement.getByTestId('food-run-settlement-share')
  await expect(shares).toHaveCount(1)
  await expect(shares).toContainText(username)
  await expect(shares).toContainText(euros(share))
  await expect(settlement.getByTestId('food-run-settlement-top-up')).toHaveText(
    labels.settlement.topUpOwn.replace('{amount}', euros(share)),
  )
  await expect(
    personRow(host, username).getByTestId('food-run-person-payment'),
  ).toHaveText(labels.summary.payment.cashHandBack)
  expect((await balanceOf(request, payerName)).balance).toBe(startingBalance)
  expect((await balanceOf(request, username)).balance).toBe(0)
  expect((await balanceOf(request, hostName)).balance).toBe(-share)

  // the box stays until the host closes it
  await settlement.getByRole('button').click()
  await expect(settlement).toHaveCount(0)
})

test('the host saves a run as a restaurant and its new dishes back into it', async ({
  browser,
  request,
}) => {
  const restaurantName = `${base}-restaurant`
  const phone = '0123 456789'
  const { attendee: host } = await login(browser, request, pagePath, 'host')
  const { runId, menu } = await createRun(host)
  await host.goto(runPath(runId))
  await waitForHydration(host)

  await host.getByTestId('food-run-restaurant-save').click()
  const dialog = host.getByRole('dialog')
  const restaurantLabels = de.pages.restaurants
  await dialog
    .getByLabel(restaurantLabels.name, { exact: true })
    .fill(restaurantName)
  await dialog.getByLabel(restaurantLabels.phone, { exact: true }).fill(phone)
  await dialog.getByRole('button', { name: de.form.submit }).click()
  await expect(host.getByTestId('toast')).toContainText(
    restaurantLabels.messages.save.success,
  )
  await expect(dialog).toHaveCount(0)
  await expect(host.getByTestId('food-run-restaurant')).toContainText(
    restaurantName,
  )
  await expect(host.getByTestId('food-run-restaurant-phone')).toHaveText(phone)

  // a participant adds a dish and the host changes a price, both go back into the restaurant
  const { attendee } = await login(browser, request, runPath(runId), 'attendee')
  const salad = { name: 'Salat', price: 650 }
  const added = await attendee.request.post(apiUrl(`${runPath(runId)}/menu`), {
    data: salad,
  })
  expect(added.status()).toBe(200)
  const pizzaId = required(
    menu.find((item) => item.name === pizza.name)?.id,
    'the id of the pizza',
  )
  const newPrice = pizza.price + 100
  const changed = await host.request.put(
    apiUrl(`${runPath(runId)}/menu/${String(pizzaId)}`),
    { data: { name: pizza.name, price: newPrice } },
  )
  expect(changed.status()).toBe(200)

  await host.reload()
  await waitForHydration(host)
  await host.getByTestId('food-run-restaurant-save-back').click()
  await expect(dialog.getByTestId('restaurant-save-back-added')).toHaveText(
    salad.name,
  )
  await expect(dialog.getByTestId('restaurant-save-back-changed')).toHaveText(
    `${pizza.name}: ${euros(pizza.price)} → ${euros(newPrice)}`,
  )
  await expect(dialog.getByTestId('restaurant-save-back-removed')).toHaveCount(
    0,
  )
  await dialog
    .getByRole('button', { name: restaurantLabels.saveBackDialog.confirm })
    .click()
  await expect(host.getByTestId('toast')).toContainText(
    restaurantLabels.messages.saveBack.success,
  )

  const listResponse = await request.get(apiUrl(restaurantsPath))
  expect(listResponse.status()).toBe(200)
  const restaurants = (await listResponse.json()) as Restaurant[]
  const restaurant = restaurants.find((entry) => entry.name === restaurantName)
  expect(restaurant?.phone).toBe(phone)
  expect(restaurant?.menu.map(({ name, price }) => ({ name, price }))).toEqual(
    expect.arrayContaining([
      { name: pizza.name, price: newPrice },
      fries,
      salad,
    ]),
  )
  expect(restaurant?.menu).toHaveLength(3)
  // the run stays linked, so the next change goes back into the same restaurant
  await expect(host.getByTestId('food-run-restaurant-save-back')).toBeVisible()
})

// The admin page is a menu entry of its own (42), which the seed and the restaurants migration add switched on. An
// environment may still lack it: the migration inserts it with INSERT IGNORE, so a database whose id 42 holds another
// entry never gets it, and switching it on here would change the menu of every test running meanwhile.
const isRestaurantsPageOn = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl('/admin/settings'))
  expect(response.status()).toBe(200)
  const { menu } = (await response.json()) as { menu: string[] }
  return menu.includes('restaurants')
}

test('the admin removes a restaurant on its page, the run saved as it keeps its dishes', async ({
  browser,
  page,
  request,
}) => {
  test.skip(
    !(await isRestaurantsPageOn(request)),
    'the menu of this environment has no active restaurants entry',
  )
  const restaurantName = `${base}-restaurant`
  const { attendee: host } = await login(browser, request, pagePath, 'host')
  const { runId } = await createRun(host)
  const saved = await host.request.post(
    apiUrl(`${runPath(runId)}/restaurant`),
    { data: { name: restaurantName, phone: null } },
  )
  expect(saved.status()).toBe(200)
  const listResponse = await request.get(apiUrl(restaurantsPath))
  expect(listResponse.status()).toBe(200)
  const restaurants = (await listResponse.json()) as Restaurant[]

  await page.goto('/admin/restaurants')
  await waitForHydration(page)
  await showAllRows(page.getByRole('main'), restaurants.length)
  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: restaurantName, exact: true }),
  })
  // The cells: name, phone, dishes, last saved, actions
  await expect(row.getByRole('cell').nth(2)).toHaveText('2')
  await row.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    de.pages.restaurants.messages.remove.success,
  )
  await expect(row).toHaveCount(0)

  // the run keeps its dishes and loses the link
  const runResponse = await request.get(apiUrl(runPath(runId)))
  expect(runResponse.status()).toBe(200)
  const run = (await runResponse.json()) as GetFoodRunResponse
  expect(run.restaurant).toBeNull()
  expect(run.menu).toHaveLength(2)
})
