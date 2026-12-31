import { createHash } from 'node:crypto'
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  type Page,
} from '@playwright/test'
import type {
  BalanceAccount,
  BalanceAccountDetails,
  BookBalanceBody,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import {
  ADMIN_ORDERS_PAGE_SIZE,
  type AdminOrderListPayload,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import type {
  AdminOrderCatalogPayload,
  OrderBundleBody,
  OrderItemBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  BALANCE_AMOUNT_MAX,
  OrderLineKind,
  OrderScope,
  type OrderStatus,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import {
  type PlaceOrderBody,
  expectedPriceKey,
} from '@repo/shared/src/api/general/orders/placeOrder.schema'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import { apiUrl, removeLeftovers } from './api'

export const ordersPath = '/general/orders'
export const ordersAdminPath = '/admin/orders'
const catalogPath = '/admin/orders/catalog'
const balancePath = '/admin/orders/balance'

interface CatalogEntry {
  id: number
  name: string
}

// The id a create route answers with
const idOf = async (response: APIResponse) => {
  expect(response.status()).toBe(200)
  return ((await response.json()) as { id: number }).id
}

// An item on offer with no limit on its stock. `fields` replaces what the test needs differently; the name, which a test
// takes from uniqueName(), is what its cleanup finds it by. Needs the admin session.
export const createOrderItem = async (
  request: APIRequestContext,
  fields: Partial<OrderItemBody> & { name: string },
) => {
  const body: OrderItemBody = {
    description: 'created by e2e',
    price: 250,
    stock: null,
    minStock: null,
    isActive: true,
    tagIds: [],
    ...fields,
  }
  return await idOf(
    await request.post(apiUrl(`${catalogPath}/items`), { data: body }),
  )
}

// A bundle on offer of the given items. Needs the admin session.
export const createOrderBundle = async (
  request: APIRequestContext,
  fields: Partial<OrderBundleBody> & Pick<OrderBundleBody, 'name' | 'contents'>,
) => {
  const body: OrderBundleBody = {
    description: 'created by e2e',
    price: 400,
    isActive: true,
    ...fields,
  }
  return await idOf(
    await request.post(apiUrl(`${catalogPath}/bundles`), { data: body }),
  )
}

// An active payment method, paid by hand at the counter, or from the balance with `PaymentMethodKind.BALANCE`. Needs
// the admin session.
export const createPaymentMethod = async (
  request: APIRequestContext,
  name: string,
  kind = PaymentMethodKind.MANUAL,
) =>
  await idOf(
    await request.post(apiUrl(`${catalogPath}/payment-methods`), {
      data: { name, isActive: true, kind },
    }),
  )

// An order of whoever the request is logged in as, e.g. an attendee's `context.request`. The prices it expects are the
// ones the offer shows at this moment, as the shop sends them.
export const placeOrder = async (
  request: APIRequestContext,
  body: Omit<PlaceOrderBody, 'expectedPrices'>,
) => {
  const offerResponse = await request.get(apiUrl(`${ordersPath}/catalog`))
  expect(offerResponse.status()).toBe(200)
  const offer = (await offerResponse.json()) as OrderCatalogPayload
  const expectedPrices = Object.fromEntries(
    body.lines.map(({ kind, id }) => {
      const entries = kind === OrderLineKind.ITEM ? offer.items : offer.bundles
      const price = entries.find((entry) => entry.id === id)?.price ?? 0
      return [expectedPriceKey(kind, id), price]
    }),
  )
  return await idOf(
    await request.post(apiUrl(ordersPath), {
      data: { ...body, expectedPrices },
    }),
  )
}

// Moves an order to the status, as the queue's buttons do. Needs the admin session.
export const setOrderStatus = async (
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

// Deletes the orders whose note starts with `note`, open and closed ones, even when their user is deleted already, and
// the ones paid with a payment method of `paymentMethodNames`: the counter's sales have no note. Deleting an open
// order paid from the balance gives the money back, while a handed-out one keeps its payment, so what is left on a
// balance is paid out afterwards. Comes before removeCatalogLeftovers: a payment method that orders use can't be
// deleted. Needs the admin session.
export const removeOrderLeftovers = async (
  request: APIRequestContext,
  note: string,
  paymentMethodNames: string[] = [],
) => {
  // every note starts with an empty one, so this would delete the orders of every test
  if (!note) {
    throw new Error('removeOrderLeftovers needs the note of the orders')
  }
  // the list comes in pages, so every page is read before anything is deleted, which would move the pages after it
  const leftovers: OrderEntry[] = []
  for (const scope of [OrderScope.OPEN, OrderScope.CLOSED]) {
    for (let page = 1; ; page++) {
      const response = await request.get(
        apiUrl(`${ordersAdminPath}?scope=${scope}&page=${page}`),
      )
      expect(response.status()).toBe(200)
      const { orders, total } = (await response.json()) as AdminOrderListPayload
      leftovers.push(
        ...orders.filter(
          (order) =>
            order.note.startsWith(note) ||
            paymentMethodNames.includes(order.paymentMethodName),
        ),
      )
      if (page * ADMIN_ORDERS_PAGE_SIZE >= total) {
        break
      }
    }
  }
  for (const order of leftovers) {
    await request.delete(apiUrl(`${ordersAdminPath}/${order.id}`))
  }
}

// As many as the admin's items table has rows: the items of the catalog, active or not. Needs the admin session.
export const countCatalogItems = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl(catalogPath))
  expect(response.status()).toBe(200)
  return ((await response.json()) as AdminOrderCatalogPayload).items.length
}

// Deletes the bundles, items and payment methods of these names, in that order: an item in a bundle can't be deleted,
// nor a payment method in use, so this comes after removeOrderLeftovers. Needs the admin session.
export const removeCatalogLeftovers = async (
  request: APIRequestContext,
  names: string[],
) => {
  const kinds: {
    path: string
    entriesOf: (catalog: AdminOrderCatalogPayload) => CatalogEntry[]
  }[] = [
    { path: 'bundles', entriesOf: (catalog) => catalog.bundles },
    { path: 'items', entriesOf: (catalog) => catalog.items },
    { path: 'payment-methods', entriesOf: (catalog) => catalog.paymentMethods },
  ]

  for (const { path, entriesOf } of kinds) {
    await removeLeftovers<CatalogEntry>(
      request,
      catalogPath,
      (entry) => names.includes(entry.name),
      (entry) => `${catalogPath}/${path}/${entry.id}`,
      (body) => entriesOf(body as AdminOrderCatalogPayload),
    )
  }
}

// A card of the test's own, as a reader types its uid: hex from a name the test took from uniqueName(), so tests running
// at once never share a card
export const cardUid = (name: string) =>
  createHash('sha1').update(name).digest('hex').slice(0, 14).toUpperCase()

// An amount in cents as the frontend shows it, `$n(cents / 100, 'currency')` in the de locale
export const euros = (cents: number) =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(
    cents / 100,
  )

// Every user with their card and balance, e.g. to find a user's id by their username. Needs the admin session.
export const balanceAccounts = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl(balancePath))
  expect(response.status()).toBe(200)
  return (await response.json()) as BalanceAccount[]
}

// The money on the user's balance. Needs the admin session.
export const balanceOf = async (request: APIRequestContext, userId: number) => {
  const response = await request.get(apiUrl(`${balancePath}/${userId}`))
  expect(response.status()).toBe(200)
  return ((await response.json()) as BalanceAccountDetails).balance
}

// An item of the catalog as the admin sees it, with its stock. Needs the admin session.
export const catalogItem = async (request: APIRequestContext, id: number) => {
  const response = await request.get(apiUrl(catalogPath))
  expect(response.status()).toBe(200)
  const { items } = (await response.json()) as AdminOrderCatalogPayload
  const item = items.find((entry) => entry.id === id)
  if (!item) {
    throw new Error(`There is no item ${String(id)}`)
  }
  return item
}

// Gives the user the card in place of the one they had. Needs the admin session.
export const linkCard = async (
  request: APIRequestContext,
  userId: number,
  uid: string,
) => {
  const response = await request.put(apiUrl(`${balancePath}/${userId}/card`), {
    data: { uid },
  })
  expect(response.status()).toBe(200)
}

// A top-up or a payout at the counter, resolves the balance after it
const book = async (
  request: APIRequestContext,
  userId: number,
  body: BookBalanceBody,
) => {
  const response = await request.post(
    apiUrl(`${balancePath}/${userId}/transactions`),
    { data: body },
  )
  expect(response.status()).toBe(200)
  return ((await response.json()) as { balance: number }).balance
}

// Puts `amount` cents on the user's balance. Needs the admin session.
export const topUp = async (
  request: APIRequestContext,
  userId: number,
  amount: number,
) => {
  await book(request, userId, { kind: 'topUp', amount })
}

// Pays out what is left on the user's balance: a user with money on it can't be deleted. Comes after
// removeOrderLeftovers, since deleting an open order paid from the balance gives the money back. Needs the admin session.
export const payOut = async (request: APIRequestContext, userId: number) => {
  const response = await request.get(apiUrl(`${balancePath}/${userId}`))
  expect(response.status()).toBe(200)
  let { balance } = (await response.json()) as BalanceAccountDetails
  // one payout hands back at most BALANCE_AMOUNT_MAX
  while (balance > 0) {
    balance = await book(request, userId, {
      kind: 'payout',
      amount: Math.min(balance, BALANCE_AMOUNT_MAX),
    })
  }
}

// The reader at the counter types the card's uid and Enter into the card field
export const scanCard = async (page: Page, uid: string) => {
  // the test id is on the field's root, the reader types into its input
  const field = page.getByTestId('counter-card').locator('input')
  await field.fill(uid)
  await field.press('Enter')
}

// An item or a bundle of the shop by its name
export const offerCard = (page: Page, name: string) =>
  page.getByTestId('order-offer-card').filter({
    has: page
      .getByTestId('widget-header-text')
      .getByText(name, { exact: true }),
  })

// One of the viewer's own orders on the shop page by its note, which a test takes from uniqueName()
export const orderCard = (page: Page, note: string) =>
  page.getByTestId('order-card').filter({
    has: page.getByTestId('order-note').getByText(note, { exact: true }),
  })

// An order of the admin's queue by its note
export const queueOrder = (page: Page, note: string) =>
  page.getByTestId('admin-order').filter({
    has: page.getByTestId('admin-order-note').getByText(note, { exact: true }),
  })
