import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import {
  OrderLineKind,
  OrderStatus,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  balanceAccounts,
  balanceOf,
  cardUid,
  catalogItem,
  createOrderItem,
  createPaymentMethod,
  euros,
  linkCard,
  offerCard,
  orderCard,
  ordersAdminPath,
  ordersPath,
  payOut,
  placeOrder,
  queueOrder,
  removeCatalogLeftovers,
  removeOrderLeftovers,
  scanCard,
  setOrderStatus,
  topUp,
} from '../../support/orders'
import { showAllRows, typeOption } from '../../support/vuetify'

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.orders
const adminLabels = de.pages.ordersAdmin
const counterLabels = adminLabels.counter

// The tests run in parallel with the others in one environment, so each one only removes what carries its own name:
// the attendees, items and payment method are called like this with a suffix, the note of the order with another one,
// and the card is the test's own. None of them depends on an open order staying unlocked: "lock open orders" of
// tests/admin/orders.spec.ts locks every open order there is, and the counter still rejects a locked one.
let base: string
let note: string
let itemName: string
let otherItemName: string
let paymentMethodName: string
let card: string
let contexts: BrowserContext[]

test.beforeEach(() => {
  base = uniqueName('balance')
  note = `${base}-note`
  itemName = `${base}-item`
  otherItemName = `${base}-other-item`
  paymentMethodName = `${base}-balance`
  card = cardUid(base)
  contexts = []
})

test.afterEach(async ({ request }) => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // the orders first, they hold the payment method, and deleting an open one paid from the balance gives the money back
  // (a handed-out one keeps its payment); then the catalog; then what is left on the attendees' balances, without which
  // they can't be deleted; and the users also when a step before failed
  try {
    // the counter's sales have no note
    await removeOrderLeftovers(request, note, [paymentMethodName])
  } finally {
    try {
      await removeCatalogLeftovers(request, [
        itemName,
        otherItemName,
        paymentMethodName,
      ])
    } finally {
      try {
        for (const account of await balanceAccounts(request)) {
          if (account.username.startsWith(base) && account.balance > 0) {
            await payOut(request, account.userId)
          }
        }
      } finally {
        await removeLeftovers<UserEntry>(
          request,
          '/admin/users',
          (user) => user.username.startsWith(base),
          (user) => `/admin/users/${user.id}`,
        )
      }
    }
  }
})

// An attendee on the shop page, which takes changes by the live update from now on
const loginAttendee = async (browser: Browser, request: APIRequestContext) => {
  const login = await loginAsAttendee(
    browser,
    request,
    ordersPath,
    `${base}-attendee`,
  )
  contexts.push(login.context)
  await waitForLiveUpdates(login.attendee)
  return login
}

const userIdOf = async (request: APIRequestContext, username: string) => {
  const account = (await balanceAccounts(request)).find(
    (entry) => entry.username === username,
  )
  if (!account) {
    throw new Error(`There is no user "${username}"`)
  }
  return account.userId
}

// The counter tab, which takes changes by the live update from now on
const openCounter = async (page: Page) => {
  await page.goto(`${ordersAdminPath}?tab=counter`)
  await waitForHydration(page)
  await waitForLiveUpdates(page)
}

// The reader types into whatever has the focus, so a scan that is looked up proves the card field has it
const scanIntoFocus = async (page: Page, uid: string) => {
  await page.keyboard.type(uid)
  await page.keyboard.press('Enter')
}

const amountOf = (page: Page, testId: 'order-balance' | 'counter-account') =>
  page.getByTestId(testId).getByTestId('order-balance-amount')

test('the counter links an unknown card to an attendee and tops it up, the attendee sees the balance live', async ({
  browser,
  page,
  request,
}) => {
  await createPaymentMethod(
    request,
    paymentMethodName,
    PaymentMethodKind.BALANCE,
  )
  const { attendee, username } = await loginAttendee(browser, request)
  // the shop shows the balance while a balance method is on offer
  await expect(amountOf(attendee, 'order-balance')).toHaveText(euros(0))
  await expect(
    attendee.getByTestId('order-balance').getByTestId('order-balance-card'),
  ).toHaveText(labels.balance.noCard)

  await openCounter(page)
  await scanCard(page, card)
  await expect(page.getByTestId('counter-unknown-card')).toContainText(
    counterLabels.unknownCard,
  )
  await page.getByTestId('counter-link').click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByLabel(counterLabels.card, { exact: true }),
  ).toHaveValue(card)
  await typeOption(
    dialog.getByRole('combobox', { name: counterLabels.user }),
    username,
  )
  await dialog
    .getByRole('button', { name: counterLabels.link, exact: true })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.save.success,
  )
  await expect(dialog).toHaveCount(0)
  // the card is looked up again and now pays for the attendee
  const account = page.getByTestId('counter-account')
  await expect(account.getByTestId('widget-header-text')).toHaveText(username)
  await expect(amountOf(page, 'counter-account')).toHaveText(euros(0))

  // the card field has the focus back once the dialog closed, so the next scan lands in it without a click
  const otherCard = cardUid(`${base}-other`)
  await scanIntoFocus(page, otherCard)
  await expect(page.getByTestId('counter-unknown-card')).toBeVisible()
  await expect(account).toHaveCount(0)
  await scanIntoFocus(page, card)
  await expect(account.getByTestId('widget-header-text')).toHaveText(username)

  await page.getByTestId('counter-top-up').click()
  await dialog.getByTestId('balance-booking-preset-2000').click()
  await dialog
    .getByRole('button', { name: counterLabels.topUp, exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
  await expect(amountOf(page, 'counter-account')).toHaveText(euros(2000))

  await expect(amountOf(attendee, 'order-balance')).toHaveText(euros(2000))
  await expect(
    attendee.getByTestId('order-balance').getByTestId('order-balance-card'),
  ).toHaveText(labels.balance.card)
  await expect(
    attendee.getByTestId('order-balance').getByTestId('order-balance-kind'),
  ).toHaveText([labels.balance.kinds.topUp])
})

test('an order paid from the balance takes the money, and the rejection gives it back', async ({
  browser,
  page,
  request,
}) => {
  await createPaymentMethod(
    request,
    paymentMethodName,
    PaymentMethodKind.BALANCE,
  )
  await createOrderItem(request, { name: itemName, price: 600 })
  const { attendee, username } = await loginAttendee(browser, request)
  await topUp(request, await userIdOf(request, username), 2000)
  const balance = amountOf(attendee, 'order-balance')
  await expect(balance).toHaveText(euros(2000))

  await offerCard(attendee, itemName).getByTestId('order-offer-add').click()
  await attendee.getByTestId('order-cart-checkout').click()
  const dialog = attendee.getByRole('dialog')
  await dialog.getByRole('radio', { name: paymentMethodName }).check()
  await expect(dialog.getByTestId('order-checkout-balance')).toHaveText(
    `${labels.balance.title}: ${euros(2000)}`,
  )
  await expect(dialog.getByTestId('order-checkout-not-enough')).toHaveCount(0)
  await dialog.getByLabel(labels.checkout.note, { exact: true }).fill(note)
  await dialog.getByRole('button', { name: labels.checkout.place }).click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.place.success,
  )
  await expect(dialog).toHaveCount(0)

  await expect(balance).toHaveText(euros(1400))
  const ownOrder = orderCard(attendee, note)
  await expect(ownOrder.getByTestId('order-payment-method')).toHaveText(
    paymentMethodName,
  )
  await expect(ownOrder.getByTestId('order-paid')).toHaveText(labels.own.paid)

  await page.goto(ordersAdminPath)
  await waitForHydration(page)
  await queueOrder(page, note)
    .getByRole('button', { name: adminLabels.queue.to.rejected, exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: adminLabels.queue.to.rejected, exact: true })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.status.success,
  )

  await expect(balance).toHaveText(euros(2000))
  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.rejected,
  )
  // a rejected order owes nothing, and its money is back on the balance
  await expect(ownOrder.getByTestId('order-paid')).toHaveCount(0)
  // the newest first: the refund and the payment name the order
  await expect(
    attendee.getByTestId('order-balance').getByTestId('order-balance-kind'),
  ).toHaveText([
    new RegExp(`^${labels.balance.kinds.refund} #\\d+$`),
    new RegExp(`^${labels.balance.kinds.payment} #\\d+$`),
    labels.balance.kinds.topUp,
  ])
})

test('the counter sells to a scanned card from its balance, the attendee sees the sale as picked up', async ({
  browser,
  page,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(
    request,
    paymentMethodName,
    PaymentMethodKind.BALANCE,
  )
  await createOrderItem(request, { name: itemName, price: 250 })
  await createOrderItem(request, { name: otherItemName, price: 150 })
  const { attendee, username } = await loginAttendee(browser, request)
  const userId = await userIdOf(request, username)
  await linkCard(request, userId, card)
  await topUp(request, userId, 2000)
  await expect(amountOf(attendee, 'order-balance')).toHaveText(euros(2000))

  await openCounter(page)
  // the reader may type the uid in lower case, the card is the same
  await scanCard(page, card.toLowerCase())
  const account = page.getByTestId('counter-account')
  await expect(account.getByTestId('widget-header-text')).toHaveText(username)

  const sale = page.getByTestId('counter-sale')
  await offerCard(page, itemName).getByTestId('order-offer-add').click()
  await offerCard(page, otherItemName).getByTestId('order-offer-add').click()
  await expect(sale.getByTestId('order-cart-row')).toHaveCount(2)
  await sale.getByTestId(`counter-sell-${paymentMethodId}`).click()
  // a sale confirms itself in the snackbar that offers to undo it, not in a toast
  await expect(page.getByTestId('counter-sale-sold')).toContainText(euros(400))
  await expect(sale.getByTestId('order-cart')).toHaveCount(0)
  await expect(amountOf(page, 'counter-account')).toHaveText(euros(1600))

  // the sale is over once the offer can be added to again; the card field has the focus back by then, so the next
  // customer's scan lands in it without a click
  await expect(
    offerCard(page, itemName).getByTestId('order-offer-add'),
  ).toBeEnabled()
  await scanIntoFocus(page, cardUid(`${base}-next`))
  await expect(page.getByTestId('counter-unknown-card')).toBeVisible()

  await expect(amountOf(attendee, 'order-balance')).toHaveText(euros(1600))
  // the attendee has no other order
  const ownOrder = attendee.getByTestId('order-card')
  await expect(ownOrder).toHaveCount(1)
  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.done,
  )
  await expect(ownOrder.getByTestId('order-paid')).toHaveText(labels.own.paid)
  await expect(ownOrder.getByTestId('order-line-name')).toHaveText([
    `1× ${itemName}`,
    `1× ${otherItemName}`,
  ])
  await expect(ownOrder.getByTestId('order-total')).toHaveText(euros(400))
  await expect(ownOrder.getByTestId('order-cancel')).toHaveCount(0)
})

test('an attendee with money on the balance can only be deleted after a payout', async ({
  browser,
  page,
  request,
}) => {
  const { username } = await loginAttendee(browser, request)
  const userId = await userIdOf(request, username)
  await topUp(request, userId, 500)

  // the users of the tests running at once come and go, so the table may show its rows page by page; the page
  // doesn't load them again until a user is deleted
  const users = await request.get(apiUrl('/admin/users'))
  expect(users.status()).toBe(200)
  const rowCount = ((await users.json()) as UserEntry[]).length
  await page.goto('/admin/users')
  await waitForHydration(page)
  await showAllRows(page.getByRole('main'), rowCount)
  const row = page.getByRole('row').filter({ hasText: username })
  const deleteUser = async () => {
    await row.getByTestId('button-delete').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: de.form.delete })
      .click()
  }

  await deleteUser()
  await expect(page.getByTestId('toast')).toContainText(
    de.fetch.errors.userHasBalance,
  )
  await expect(row).toBeVisible()

  await payOut(request, userId)
  await deleteUser()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(row).toBeHidden()
})

test('the counter undoes a sale at once: the stock goes back on the shelf and the money on the balance', async ({
  browser,
  page,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(
    request,
    paymentMethodName,
    PaymentMethodKind.BALANCE,
  )
  const itemId = await createOrderItem(request, {
    name: itemName,
    price: 300,
    stock: 5,
  })
  const { attendee, username } = await loginAttendee(browser, request)
  const userId = await userIdOf(request, username)
  await linkCard(request, userId, card)
  await topUp(request, userId, 2000)

  await openCounter(page)
  await scanCard(page, card)
  const account = page.getByTestId('counter-account')
  await expect(account.getByTestId('widget-header-text')).toHaveText(username)
  const add = offerCard(page, itemName).getByTestId('order-offer-add')
  await add.click()
  await add.click()
  await page
    .getByTestId('counter-sale')
    .getByTestId(`counter-sell-${paymentMethodId}`)
    .click()
  const sold = page.getByTestId('counter-sale-sold')
  await expect(sold).toContainText(euros(600))
  await expect(amountOf(page, 'counter-account')).toHaveText(euros(1400))
  expect(await balanceOf(request, userId)).toBe(1400)
  expect((await catalogItem(request, itemId)).stock).toBe(3)

  await sold.getByTestId('counter-sale-undo').click()
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.undoSale.success,
  )
  await expect(sold).toBeHidden()
  await expect(amountOf(page, 'counter-account')).toHaveText(euros(2000))
  // the sale is gone with its payment, and both items are back in stock
  expect(await balanceOf(request, userId)).toBe(2000)
  expect((await catalogItem(request, itemId)).stock).toBe(5)
  // the attendee has no order left
  await expect(amountOf(attendee, 'order-balance')).toHaveText(euros(2000))
  await expect(attendee.getByTestId('order-card')).toHaveCount(0)
})

test('deleting an order handed out keeps its payment from the balance, and the queue says so first', async ({
  browser,
  page,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(
    request,
    paymentMethodName,
    PaymentMethodKind.BALANCE,
  )
  const itemId = await createOrderItem(request, { name: itemName, price: 500 })
  const { attendee, context, username } = await loginAttendee(browser, request)
  const userId = await userIdOf(request, username)
  await topUp(request, userId, 2000)
  const orderId = await placeOrder(context.request, {
    paymentMethodId,
    note,
    lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 1 }],
  })
  await setOrderStatus(request, orderId, OrderStatus.READY)
  await setOrderStatus(request, orderId, OrderStatus.DONE)
  expect(await balanceOf(request, userId)).toBe(1500)

  await page.goto(ordersAdminPath)
  await waitForHydration(page)
  await page.getByTestId('admin-orders-scope-closed').click()
  // the closed orders of every test come in pages, the search finds this one by its note
  await page.getByTestId('admin-orders-search').locator('input').fill(note)
  const order = queueOrder(page, note)
  await expect(order.getByTestId('admin-order-total')).toHaveText(euros(500))
  await order.getByTestId('admin-order-remove').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('admin-order-confirm-notice')).toHaveText(
    adminLabels.queue.removeKeepsPayment.replace('{amount}', euros(500)),
  )
  await dialog.getByRole('button', { name: de.form.delete }).click()
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.remove.success,
  )
  await expect(order).toHaveCount(0)

  // the plain delete gives nothing back, only the counter's undo of a sale does
  expect(await balanceOf(request, userId)).toBe(1500)
  await expect(amountOf(attendee, 'order-balance')).toHaveText(euros(1500))
  await expect(orderCard(attendee, note)).toHaveCount(0)
})
