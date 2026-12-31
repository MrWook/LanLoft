import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import {
  type Discount,
  type DiscountBody,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type {
  AdminOrderCatalogPayload,
  OrderItemEditBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import type { OrderListPayload } from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  OrderLineKind,
  OrderStatus,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { apiUrl, removeLeftovers, runAll, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  createOrderBundle,
  createOrderItem,
  createPaymentMethod,
  euros,
  offerCard,
  orderCard,
  ordersAdminPath,
  ordersPath,
  placeOrder,
  removeCatalogLeftovers,
  removeOrderLeftovers,
  setOrderStatus,
} from '../../support/orders'
import { required } from '../../support/required'
import { selectOption, showAllRows, typeOption } from '../../support/vuetify'

const adminLabels = de.pages.ordersAdmin
const shopLabels = de.pages.orders
const discountsPath = '/admin/orders/discounts'

// The tests run in parallel with the others in one environment, so each one only removes what carries its own name:
// the catalog entries are called like this with a suffix, renamed ones included, and the orders carry the note
let base: string
let note: string
let itemName: string
let otherItemName: string
let bundleName: string
let paymentMethodName: string

test.beforeEach(() => {
  base = uniqueName('catalog')
  note = `${base}-note`
  itemName = `${base}-item`
  otherItemName = `${base}-other`
  bundleName = `${base}-bundle`
  paymentMethodName = `${base}-payment`
})

test.afterEach(async ({ request }) => {
  // the orders first, they hold the payment method and the items of the bundle, and the discounts before their items
  await runAll(
    () => removeOrderLeftovers(request, note),
    () =>
      removeLeftovers<Discount>(
        request,
        discountsPath,
        (discount) => discount.name.startsWith(base),
        (discount) => `${discountsPath}/${String(discount.id)}`,
      ),
    () =>
      removeCatalogLeftovers(
        request,
        [
          bundleName,
          itemName,
          otherItemName,
          `${base}-milk`,
          paymentMethodName,
        ].flatMap((name) => [name, `${name}-edited`]),
      ),
  )
})

const openTab = async (page: Page, tab: string) => {
  await page.goto(`${ordersAdminPath}?tab=${tab}`)
  await waitForHydration(page)
}

// The row of a catalog table by the name in its cell, on whatever page of the table it is
const catalogRow = async (
  page: Page,
  request: APIRequestContext,
  kind: 'bundles' | 'paymentMethods',
  name: string,
) => {
  const response = await request.get(apiUrl('/admin/orders/catalog'))
  expect(response.status()).toBe(200)
  const catalog = (await response.json()) as AdminOrderCatalogPayload
  await showAllRows(page.getByRole('main'), catalog[kind].length)
  return page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name, exact: true }) })
}

test('the report counts a bundle as its items and follows the status and the payment of an order live', async ({
  page,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName, price: 250 })
  const bundleId = await createOrderBundle(request, {
    name: bundleName,
    price: 400,
    contents: [{ itemId, quantity: 3 }],
  })
  const orderId = await placeOrder(request, {
    paymentMethodId,
    note,
    lines: [
      { kind: OrderLineKind.ITEM, id: itemId, quantity: 2 },
      { kind: OrderLineKind.BUNDLE, id: bundleId, quantity: 1 },
    ],
  })

  await openTab(page, 'report')
  await waitForLiveUpdates(page)
  // The cells: name, ordered, ready, done
  const quantities = page
    .getByTestId('report-item')
    .filter({ has: page.getByRole('cell', { name: itemName, exact: true }) })
    .getByRole('cell')
  await expect(quantities).toHaveText([itemName, '5', '0', '0'])
  // the revenue counts only the orders handed out
  const revenueRow = page.getByTestId('report-revenue-row').filter({
    has: page.getByRole('cell', { name: paymentMethodName, exact: true }),
  })
  await expect(revenueRow).toHaveCount(0)

  // the counter gets the order ready, hands it out and takes the money
  await setOrderStatus(request, orderId, OrderStatus.READY)
  await expect(quantities).toHaveText([itemName, '0', '5', '0'])
  await setOrderStatus(request, orderId, OrderStatus.DONE)
  await expect(quantities).toHaveText([itemName, '0', '0', '5'])
  // The cells: payment method, orders, total, unpaid, discount given
  const revenue = revenueRow.getByRole('cell')
  await expect(revenue).toHaveText([
    paymentMethodName,
    '1',
    euros(900),
    euros(900),
    euros(0),
  ])
  const paid = await request.put(apiUrl(`${ordersAdminPath}/${orderId}/paid`), {
    data: { isPaid: true },
  })
  expect(paid.status()).toBe(200)
  await expect(revenue).toHaveText([
    paymentMethodName,
    '1',
    euros(900),
    euros(0),
    euros(0),
  ])
})

test('the admin edits a bundle: its name, price and contents, and takes it off the offer', async ({
  page,
  request,
}) => {
  const itemId = await createOrderItem(request, { name: itemName })
  await createOrderItem(request, { name: otherItemName })
  await createOrderBundle(request, {
    name: bundleName,
    price: 400,
    contents: [{ itemId, quantity: 1 }],
  })
  const editedName = `${bundleName}-edited`

  await openTab(page, 'bundles')
  const row = await catalogRow(page, request, 'bundles', bundleName)
  await expect(row.getByTestId('bundle-contents')).toHaveText(`1× ${itemName}`)
  await row.getByTestId('button-edit').click()

  const dialog = page.getByRole('dialog')
  const labels = adminLabels.bundles
  await expect(dialog.getByLabel(labels.name, { exact: true })).toHaveValue(
    bundleName,
  )
  await dialog.getByLabel(labels.name, { exact: true }).fill(editedName)
  await dialog.getByLabel(labels.price, { exact: true }).fill('5.50')
  await dialog.getByLabel(labels.quantity, { exact: true }).fill('2')
  await dialog.getByRole('button', { name: labels.addContent }).click()
  // the new row is the last one, the item of the first row stays
  const contents = dialog.locator('fieldset')
  await contents
    .getByRole('combobox', { name: labels.item })
    .last()
    .press('Enter')
  await page
    .getByRole('option')
    .getByText(otherItemName, { exact: true })
    .click()
  await dialog.getByLabel(labels.isActive, { exact: true }).uncheck()
  await dialog.getByRole('button', { name: de.form.edit }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.save.success,
  )

  const edited = await catalogRow(page, request, 'bundles', editedName)
  await expect(edited.getByRole('cell').nth(2)).toHaveText(euros(550))
  await expect(edited.getByTestId('bundle-contents')).toHaveText(
    `2× ${itemName}, 1× ${otherItemName}`,
  )
  await expect(edited.getByTestId('bundle-status')).toHaveText(
    labels.isInactive,
  )
  await expect(
    page.getByRole('row').filter({
      has: page.getByRole('cell', { name: bundleName, exact: true }),
    }),
  ).toHaveCount(0)
})

test('the admin adds a balance payment method in the dialog and edits it into an inactive manual one', async ({
  page,
  request,
}) => {
  const labels = adminLabels.paymentMethods
  const editedName = `${paymentMethodName}-edited`
  await openTab(page, 'paymentMethods')

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(labels.name, { exact: true }).fill(paymentMethodName)
  await selectOption(
    dialog,
    labels.kind,
    labels.kinds[PaymentMethodKind.BALANCE],
  )
  await dialog.getByRole('button', { name: de.form.submit }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId('toast')).toContainText(
    adminLabels.messages.save.success,
  )

  const row = await catalogRow(
    page,
    request,
    'paymentMethods',
    paymentMethodName,
  )
  await expect(row.getByTestId('payment-method-kind')).toHaveText(
    labels.kinds.balance,
  )
  await expect(row.getByTestId('payment-method-status')).toHaveText(
    labels.isActive,
  )

  await row.getByTestId('button-edit').click()
  await expect(dialog.getByLabel(labels.name, { exact: true })).toHaveValue(
    paymentMethodName,
  )
  await dialog.getByLabel(labels.name, { exact: true }).fill(editedName)
  await selectOption(
    dialog,
    labels.kind,
    labels.kinds[PaymentMethodKind.MANUAL],
  )
  await dialog.getByLabel(labels.isActive, { exact: true }).uncheck()
  await dialog.getByRole('button', { name: de.form.edit }).click()
  await expect(dialog).toHaveCount(0)

  const edited = await catalogRow(page, request, 'paymentMethods', editedName)
  await expect(edited.getByTestId('payment-method-kind')).toHaveText(
    labels.kinds.manual,
  )
  await expect(edited.getByTestId('payment-method-status')).toHaveText(
    labels.isInactive,
  )
  await expect(row).toHaveCount(0)
})

test('tags an item and filters the shop by it', async ({ page, request }) => {
  const labels = de.pages.orders
  const taggedName = `${base}-milk`
  const milkTagId = 11
  await createOrderItem(request, { name: itemName })
  await createOrderItem(request, { name: taggedName, tagIds: [milkTagId] })

  await openTab(page, 'items')
  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel(adminLabels.items.name, { exact: true })
    .fill(otherItemName)
  await dialog.getByLabel(adminLabels.items.price, { exact: true }).fill('1.50')
  await typeOption(
    dialog.getByRole('combobox', { name: adminLabels.items.tags }),
    labels.tags.vegan,
  )
  await dialog.getByRole('button', { name: de.form.submit }).click()
  await expect(dialog).toHaveCount(0)

  await page.goto(ordersPath)
  await waitForHydration(page)
  const veganItem = offerCard(page, otherItemName)
  const plainItem = offerCard(page, itemName)
  const milkItem = offerCard(page, taggedName)
  await expect(veganItem).toBeVisible()
  await expect(plainItem).toBeVisible()
  await expect(milkItem).toBeVisible()

  const filter = page.getByTestId('order-tag-filter')
  const veganChip = filter
    .getByTestId('order-tag-filter-diets')
    .getByText(labels.tags.vegan, { exact: true })
  await veganChip.click()
  await expect(veganItem).toBeVisible()
  await expect(plainItem).toHaveCount(0)
  await expect(milkItem).toHaveCount(0)

  // a second click takes the chip off again
  await veganChip.click()
  await expect(plainItem).toBeVisible()

  await typeOption(
    filter.getByRole('combobox', { name: labels.filter.without }),
    labels.tags.milk,
  )
  await expect(milkItem).toHaveCount(0)
  await expect(plainItem).toBeVisible()
  await expect(veganItem).toBeVisible()
})

// The one order of the admin that carries the test's note, as the server stored it
const ownOrder = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl(ordersPath))
  expect(response.status()).toBe(200)
  const orders = (await response.json()) as OrderListPayload
  const own = orders.filter((order) => order.note === note)
  expect(own).toHaveLength(1)
  return required(own.at(0), 'the order of the test')
}

// The checkout of the cart with the test's payment method and note, as the shop's page shows it
const fillCheckout = async (page: Page) => {
  await page.getByTestId('order-cart-checkout').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: paymentMethodName }).check()
  await dialog.getByLabel(shopLabels.checkout.note, { exact: true }).fill(note)
  return dialog
}

test('a discount lowers the price the shop shows, and the order charges the lowered one', async ({
  page,
  request,
}) => {
  await createPaymentMethod(request, paymentMethodName)
  const itemId = await createOrderItem(request, { name: itemName, price: 400 })
  const discountName = `${base}-discount`
  const now = Date.now()
  const discount = await request.post(apiUrl(discountsPath), {
    data: {
      name: discountName,
      kind: DiscountKind.PERCENT,
      value: 25,
      startsAt: new Date(now - 60 * 60 * 1000).toISOString(),
      endsAt: new Date(now + 60 * 60 * 1000).toISOString(),
      dailyFrom: null,
      dailyUntil: null,
      isActive: true,
      targets: [{ kind: DiscountTargetKind.ITEM, targetId: itemId }],
    } satisfies DiscountBody,
  })
  expect(discount.status()).toBe(200)

  await page.goto(ordersPath)
  await waitForHydration(page)
  const offer = offerCard(page, itemName)
  await expect(offer.getByTestId('order-offer-price')).toHaveText(euros(300))
  await expect(offer.getByTestId('order-offer-list-price')).toHaveText(
    euros(400),
  )
  await expect(offer.getByTestId('order-offer-discount')).toHaveText(
    discountName,
  )

  await offer.getByTestId('order-offer-add').click()
  await offer.getByTestId('order-offer-add').click()
  const cartRow = page
    .getByTestId('order-cart-row')
    .filter({ hasText: itemName })
  await expect(cartRow.getByTestId('order-cart-discount')).toHaveText(
    discountName,
  )
  await expect(cartRow.getByTestId('order-cart-list-price')).toHaveText(
    euros(800),
  )
  await expect(cartRow.getByTestId('order-cart-price')).toHaveText(euros(600))
  await expect(page.getByTestId('order-cart-total')).toHaveText(euros(600))

  const dialog = await fillCheckout(page)
  await expect(dialog.getByTestId('order-checkout-total')).toHaveText(
    euros(600),
  )
  await dialog.getByRole('button', { name: shopLabels.checkout.place }).click()
  await expect(page.getByTestId('toast')).toContainText(
    shopLabels.messages.place.success,
  )
  await expect(orderCard(page, note).getByTestId('order-total')).toHaveText(
    euros(600),
  )
  // the server priced the order with the discount, not only the page
  const order = await ownOrder(request)
  expect(order.total).toBe(600)
  expect(order.lines).toEqual([
    expect.objectContaining({ itemId, price: 300, quantity: 2 }) as unknown,
  ])
})

test('a price that changes while the order is on its way refuses it, and it goes through at the new price shown', async ({
  page,
  request,
}) => {
  await createPaymentMethod(request, paymentMethodName)
  const item = {
    name: itemName,
    description: 'created by e2e',
    price: 300,
    stock: null,
    minStock: null,
    isActive: true,
    tagIds: [],
  }
  const itemId = await createOrderItem(request, item)

  await page.goto(ordersPath)
  await waitForHydration(page)
  await offerCard(page, itemName).getByTestId('order-offer-add').click()
  const dialog = await fillCheckout(page)
  await expect(dialog.getByTestId('order-checkout-total')).toHaveText(
    euros(300),
  )

  // The counter raises the price after the page sent the prices it showed, so the live update can't reach it before
  const priceChange = { isDone: false }
  await page.route(apiUrl(ordersPath), async (route) => {
    if (route.request().method() !== 'POST' || priceChange.isDone) {
      await route.fallback()
      return
    }
    priceChange.isDone = true
    const edited = await request.put(
      apiUrl(`/admin/orders/catalog/items/${String(itemId)}`),
      {
        data: {
          ...item,
          price: 350,
          loadedStock: null,
        } satisfies OrderItemEditBody,
      },
    )
    expect(edited.status()).toBe(200)
    await route.continue()
  })
  await dialog.getByRole('button', { name: shopLabels.checkout.place }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.fetch.errors.orderPriceChanged,
  )
  // the dialog stays open with the cart and shows the new price, so the attendee orders knowing it
  await expect(dialog.getByTestId('order-checkout-total')).toHaveText(
    euros(350),
  )
  await expect(page.getByTestId('order-cart-row')).toHaveCount(1)
  await expect(orderCard(page, note)).toHaveCount(0)

  // the refusal's toast covers the place button, and the pointer resting on it holds the toast open, so the second try
  // goes through the keyboard, which skips the check for an enabled button that a click makes
  const place = dialog.getByRole('button', {
    name: shopLabels.checkout.place,
  })
  await expect(place).toBeEnabled()
  await place.press('Enter')
  await expect(page.getByTestId('toast')).toContainText(
    shopLabels.messages.place.success,
  )
  await expect(dialog).toHaveCount(0)
  await expect(orderCard(page, note).getByTestId('order-total')).toHaveText(
    euros(350),
  )
  // the refused try left no order behind, and the one placed charges the new price
  const order = await ownOrder(request)
  expect(order.total).toBe(350)
  expect(order.lines).toEqual([
    expect.objectContaining({ itemId, price: 350, quantity: 1 }) as unknown,
  ])
})
