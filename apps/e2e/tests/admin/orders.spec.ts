import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import type { AdminOrderListPayload } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import {
  OrderLineKind,
  OrderScope,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  countCatalogItems,
  createOrderBundle,
  createOrderItem,
  createPaymentMethod,
  euros,
  offerCard,
  orderCard,
  ordersAdminPath,
  ordersPath,
  placeOrder,
  queueOrder,
  removeCatalogLeftovers,
  removeOrderLeftovers,
} from '../../support/orders'
import { showAllRows } from '../../support/vuetify'
import { required } from '../../support/required'

interface UserEntry {
  id: number
  username: string
}

// "Lock open orders" locks every open order there is, including the one another test of this file is about to cancel,
// so these tests run one after the other
test.describe.configure({ mode: 'default' })

const labels = de.pages.orders
const adminLabels = de.pages.ordersAdmin

// 1x1 pixel PNG, the catalog takes only png, jpeg and webp images
const itemImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

// The tests run in parallel with the others in one environment, so each one only removes what carries its own name:
// the attendees, items, bundle and payment method are called like this with a suffix, the notes of the orders with
// another one, so that an order found by its note is never one of another test
let base: string
let note: string
let itemName: string
let bundleName: string
let paymentMethodName: string
let contexts: BrowserContext[]

test.beforeEach(() => {
  base = uniqueName('orders')
  note = `${base}-note`
  itemName = `${base}-item`
  bundleName = `${base}-bundle`
  paymentMethodName = `${base}-payment`
  contexts = []
})

test.afterEach(async ({ request }) => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // the orders first, they hold the payment method; the catalog and the users also when a step before failed, a deleted
  // user's orders stay and are found by their note
  try {
    await removeOrderLeftovers(request, note)
  } finally {
    try {
      await removeCatalogLeftovers(request, [
        bundleName,
        itemName,
        paymentMethodName,
      ])
    } finally {
      await removeLeftovers<UserEntry>(
        request,
        '/admin/users',
        (user) => user.username.startsWith(base),
        (user) => `/admin/users/${user.id}`,
      )
    }
  }
})

// An attendee on the shop page, which takes changes by the live update from now on
const loginAttendee = async (
  browser: Browser,
  request: APIRequestContext,
  suffix: string,
) => {
  const login = await loginAsAttendee(
    browser,
    request,
    ordersPath,
    `${base}-${suffix}`,
  )
  contexts.push(login.context)
  await waitForLiveUpdates(login.attendee)
  return login
}

// The checkout of the cart, with the test's payment method picked: the environment may offer others as well
const openCheckout = async (page: Page) => {
  await page.getByTestId('order-cart-checkout').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: paymentMethodName }).check()
  return dialog
}

const openQueue = async (page: Page) => {
  await page.goto(ordersAdminPath)
  await waitForHydration(page)
  await waitForLiveUpdates(page)
}

const stockLeft = (count: number) =>
  labels.stockLeft.replace('{count}', String(count))

test('an attendee orders an item and a bundle, the counter marks the order ready and the attendee sees it live', async ({
  browser,
  page,
  request,
}) => {
  await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName })
  await createOrderBundle(request, {
    name: bundleName,
    contents: [{ itemId, quantity: 2 }],
  })
  const { attendee, username } = await loginAttendee(browser, request, 'a')
  // the counter's queue has been open since before the order was placed
  await openQueue(page)

  await offerCard(attendee, itemName).getByTestId('order-offer-add').click()
  await offerCard(attendee, bundleName).getByTestId('order-offer-add').click()
  await expect(attendee.getByTestId('order-cart-row')).toHaveCount(2)
  const dialog = await openCheckout(attendee)
  await dialog.getByLabel(labels.checkout.note, { exact: true }).fill(note)
  await dialog.getByRole('button', { name: labels.checkout.place }).click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.place.success,
  )
  await expect(dialog).toHaveCount(0)
  await expect(attendee.getByTestId('order-cart')).toHaveCount(0)

  const ownOrder = orderCard(attendee, note)
  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.ordered,
  )
  // in the order of the cart
  await expect(ownOrder.getByTestId('order-line-name')).toHaveText([
    `1× ${itemName}`,
    `1× ${bundleName}`,
  ])
  await expect(ownOrder.getByTestId('order-line-content')).toHaveText(
    `2× ${itemName}`,
  )

  const queued = queueOrder(page, note)
  await expect(queued.getByTestId('order-status')).toHaveText(
    labels.status.ordered,
  )
  await expect(queued.getByTestId('admin-order-user')).toHaveText(username)
  await queued
    .getByRole('button', { name: adminLabels.queue.to.ready, exact: true })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.status.success,
  )
  await expect(queued.getByTestId('order-status')).toHaveText(
    labels.status.ready,
  )

  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.ready,
  )
})

test('an attendee cancels their order and the stock is back', async ({
  browser,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName, stock: 3 })
  const { attendee, context } = await loginAttendee(browser, request, 'a')
  const offer = offerCard(attendee, itemName)
  await expect(offer.getByTestId('order-offer-stock')).toHaveText(stockLeft(3))

  await placeOrder(context.request, {
    paymentMethodId,
    note,
    lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 1 }],
  })
  // the order and the stock it took come in by the live update
  const ownOrder = orderCard(attendee, note)
  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.ordered,
  )
  await expect(offer.getByTestId('order-offer-stock')).toHaveText(stockLeft(2))

  await ownOrder.getByTestId('order-cancel').click()
  const confirm = attendee.getByRole('dialog')
  await expect(confirm.getByTestId('dialog-confirm-text')).toHaveText(
    // names the order, whose number the test does not know
    new RegExp(
      `^${labels.own.confirmCancel.replace('#{id}', '#\\d+').replace('?', '\\?')}$`,
    ),
  )
  // the way out reads "Keep", so it is not mistaken for the cancel
  await expect(
    confirm.getByRole('button', { name: labels.own.keep, exact: true }),
  ).toBeVisible()
  await confirm
    .getByRole('button', { name: labels.own.cancel, exact: true })
    .click()
  await expect(attendee.getByTestId('toast')).toContainText(
    labels.messages.cancel.success,
  )

  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.canceled,
  )
  await expect(ownOrder.getByTestId('order-cancel')).toHaveCount(0)
  await expect(offer.getByTestId('order-offer-stock')).toHaveText(stockLeft(3))
})

test('the last item goes to the order that comes first, the other checkout marks the line and refuses to place', async ({
  browser,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName, stock: 1 })
  const first = await loginAttendee(browser, request, 'a')
  const second = await loginAttendee(browser, request, 'b')

  await offerCard(first.attendee, itemName)
    .getByTestId('order-offer-add')
    .click()
  const dialog = await openCheckout(first.attendee)

  // the other attendee takes the last one while the first is still at the checkout
  await placeOrder(second.context.request, {
    paymentMethodId,
    note: `${note}-second`,
    lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 1 }],
  })
  // the live update reaches the open checkout, which marks the line and holds the order back
  await expect(dialog.getByTestId('order-checkout-problem')).toHaveText(
    labels.checkout.problem,
  )
  await expect(
    dialog
      .getByTestId('order-checkout-line')
      .filter({ hasText: itemName })
      .getByTestId('order-checkout-line-problem'),
  ).toHaveText(labels.cart.stock)
  await expect(
    dialog.getByRole('button', { name: labels.checkout.place }),
  ).toBeDisabled()

  // the order stays in the cart, whose line says why
  await dialog.getByRole('button', { name: de.form.cancel }).click()
  await expect(dialog).toHaveCount(0)
  const row = first.attendee
    .getByTestId('order-cart-row')
    .filter({ hasText: itemName })
  await expect(row.getByTestId('order-cart-problem')).toHaveText(
    labels.cart.stock,
  )
  await expect(first.attendee.getByTestId('order-cart-checkout')).toBeDisabled()
  await expect(
    offerCard(first.attendee, itemName).getByTestId('order-offer-stock'),
  ).toHaveText(labels.soldOut)
  await expect(first.attendee.getByTestId('order-card')).toHaveCount(0)
})

test('the admin adds a sold out item with an image, which the shop shows, and deletes it', async ({
  page,
  request,
}) => {
  const imageName = `${uniqueName('item')}.png`
  await page.goto(`${ordersAdminPath}?tab=items`)
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel(adminLabels.items.name, { exact: true })
    .fill(itemName)
  await dialog.getByLabel(adminLabels.items.price, { exact: true }).fill('1.50')
  // 0 is sold out, an empty field would be unlimited
  await dialog.getByLabel(adminLabels.items.stock, { exact: true }).fill('0')
  await dialog
    .getByLabel(adminLabels.items.image, { exact: true })
    .setInputFiles({
      name: imageName,
      mimeType: 'image/png',
      buffer: itemImage,
    })
  await dialog.getByRole('button', { name: de.form.submit }).click()
  // the dialog closes once the item and its image are saved
  await expect(dialog).toHaveCount(0)

  // the new item may be on any page of the table
  const rowCount = await countCatalogItems(request)
  await showAllRows(page.getByRole('main'), rowCount)
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: itemName, exact: true }) })
  await expect(row.getByTestId('item-stock')).toHaveText('0')
  await expect(row.getByTestId('item-image')).toBeVisible()

  await page.goto(ordersPath)
  await waitForHydration(page)
  const offer = offerCard(page, itemName)
  await expect(offer.getByTestId('order-offer-stock')).toHaveText(
    labels.soldOut,
  )
  await expect(offer.getByTestId('order-offer-add')).toBeDisabled()
  // the image loads once it is scrolled into view
  await offer.scrollIntoViewIfNeeded()
  const image = offer.getByTestId('order-offer-image').locator('img')
  // an image is stored under its name with a random suffix
  await expect(image).toHaveAttribute(
    'src',
    new RegExp(`/${imageName.replace(/\.png$/, '')}-[0-9a-f]+\\.png$`),
  )
  const imageUrl = required(await image.getAttribute('src'), 'the image source')
  expect((await request.get(imageUrl)).status()).toBe(200)

  await page.goto(`${ordersAdminPath}?tab=items`)
  await waitForHydration(page)
  await showAllRows(page.getByRole('main'), rowCount)
  await row.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.delete.success,
  )
  await expect(row).toHaveCount(0)
  // the image goes with the item
  expect((await request.get(imageUrl)).status()).toBe(404)
})

test('locking the open orders takes the cancel away from the attendee live', async ({
  browser,
  page,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName })
  const { attendee, context } = await loginAttendee(browser, request, 'a')
  await placeOrder(context.request, {
    paymentMethodId,
    note,
    lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 2 }],
  })
  const ownOrder = orderCard(attendee, note)
  await expect(ownOrder.getByTestId('order-cancel')).toBeVisible()

  await openQueue(page)
  await expect(queueOrder(page, note)).toBeVisible()
  await page
    .getByRole('button', { name: adminLabels.queue.lockOpen, exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: adminLabels.queue.lockOpen, exact: true })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.lockOpen.success,
  )
  await expect(
    queueOrder(page, note).getByTestId('order-status-locked'),
  ).toBeVisible()

  await expect(ownOrder.getByTestId('order-cancel')).toHaveCount(0)
  await expect(ownOrder.getByTestId('order-locked')).toHaveText(
    labels.own.locked,
  )
  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.ordered,
  )
})

test('the counter hands back the cash of a paid order it rejects, and of one the attendee canceled after paying', async ({
  browser,
  page,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName, price: 250 })
  const { attendee, context, username } = await loginAttendee(
    browser,
    request,
    'a',
  )
  const rejectedNote = `${note}-rejected`
  const canceledNote = `${note}-canceled`
  const lines = [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 2 }]
  const rejectedId = await placeOrder(context.request, {
    paymentMethodId,
    note: rejectedNote,
    lines,
  })
  const canceledId = await placeOrder(context.request, {
    paymentMethodId,
    note: canceledNote,
    lines,
  })
  // both were paid at the counter, by hand and not from the balance
  for (const orderId of [rejectedId, canceledId]) {
    const paid = await request.put(
      apiUrl(`${ordersAdminPath}/${String(orderId)}/paid`),
      { data: { isPaid: true } },
    )
    expect(paid.status()).toBe(200)
  }

  // the attendee cancels the one order: the counter still has the money, so the card says where to get it
  const ownOrder = orderCard(attendee, canceledNote)
  await ownOrder.getByTestId('order-cancel').click()
  await attendee
    .getByRole('dialog')
    .getByRole('button', { name: labels.own.cancel, exact: true })
    .click()
  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.canceled,
  )
  await expect(ownOrder.getByTestId('order-cash-owed')).toHaveText(
    labels.own.cashOwed.replace('{amount}', euros(500)),
  )

  // the counter rejects the other one and is told first that it hands the cash back
  await openQueue(page)
  // the open orders of every test come in pages, the search finds this one by its note
  await page
    .getByTestId('admin-orders-search')
    .locator('input')
    .fill(rejectedNote)
  const rejected = queueOrder(page, rejectedNote)
  await rejected.getByTestId('admin-order-status-rejected').click()
  const confirm = page.getByRole('dialog')
  await expect(confirm.getByTestId('admin-order-confirm-notice')).toHaveText(
    adminLabels.queue.handsBackCash.replace('{amount}', euros(500)),
  )
  await confirm
    .getByRole('button', { name: adminLabels.queue.to.rejected, exact: true })
    .click()
  // the message stays until the counter closes it, as the attendee may come by later
  await expect(page.getByTestId('admin-order-hand-back')).toContainText(
    adminLabels.queue.handBack
      .replace('{amount}', euros(500))
      .replace('{name}', username)
      .replace('{id}', String(rejectedId)),
  )

  // the canceled order still shows paid among the closed ones, with what the counter owes
  await page.getByTestId('admin-orders-scope-closed').click()
  await page
    .getByTestId('admin-orders-search')
    .locator('input')
    .fill(canceledNote)
  await expect(
    queueOrder(page, canceledNote).getByTestId('admin-order-cash-owed'),
  ).toHaveText(adminLabels.queue.cashOwed.replace('{amount}', euros(500)))

  // the server cleared the paid mark of the rejected order, whose cash went back, and kept the canceled one's as the
  // mark of the cash the counter still owes
  const closed = await request.get(
    apiUrl(
      `${ordersAdminPath}?scope=${OrderScope.CLOSED}&search=${encodeURIComponent(note)}`,
    ),
  )
  expect(closed.status()).toBe(200)
  const { orders } = (await closed.json()) as AdminOrderListPayload
  const isPaidOf = (orderId: number) =>
    orders.find((order) => order.id === orderId)?.isPaid
  expect(isPaidOf(rejectedId)).toBe(false)
  expect(isPaidOf(canceledId)).toBe(true)
})

test('a canceled free order owes no cash, even when the counter marked it paid', async ({
  browser,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName, price: 0 })
  const { attendee, context } = await loginAttendee(browser, request, 'a')
  const orderId = await placeOrder(context.request, {
    paymentMethodId,
    note,
    lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 1 }],
  })
  // the counter marks it paid, though no cash changed hands
  const paid = await request.put(
    apiUrl(`${ordersAdminPath}/${String(orderId)}/paid`),
    { data: { isPaid: true } },
  )
  expect(paid.status()).toBe(200)

  const ownOrder = orderCard(attendee, note)
  await ownOrder.getByTestId('order-cancel').click()
  await attendee
    .getByRole('dialog')
    .getByRole('button', { name: labels.own.cancel, exact: true })
    .click()
  await expect(ownOrder.getByTestId('order-status')).toHaveText(
    labels.status.canceled,
  )
  await expect(ownOrder.getByTestId('order-cash-owed')).toHaveCount(0)
})
