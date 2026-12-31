import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  OrderLineKind,
  OrderStatus,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { apiUrl, runAll, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  createOrderBundle,
  createOrderItem,
  createPaymentMethod,
  euros,
  offerCard,
  ordersAdminPath,
  ordersPath,
  placeOrder,
  removeCatalogLeftovers,
  removeOrderLeftovers,
} from '../../support/orders'
import { selectOption, showAllRows, typeOption } from '../../support/vuetify'

const adminLabels = de.pages.ordersAdmin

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
  // the orders first, they hold the payment method and the items of the bundle
  await runAll(
    () => removeOrderLeftovers(request, note),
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

const setStatus = async (
  request: APIRequestContext,
  orderId: number,
  status: OrderStatus,
) => {
  const response = await request.put(
    apiUrl(`${ordersAdminPath}/${orderId}/status`),
    { data: { status } },
  )
  expect(response.status()).toBe(200)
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
  await setStatus(request, orderId, OrderStatus.READY)
  await expect(quantities).toHaveText([itemName, '0', '5', '0'])
  await setStatus(request, orderId, OrderStatus.DONE)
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
