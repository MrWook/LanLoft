import {
  type APIRequestContext,
  type APIResponse,
  expect,
  type Page,
} from '@playwright/test'
import type {
  AdminOrderCatalogPayload,
  OrderBundleBody,
  OrderItemBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  OrderScope,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { PlaceOrderBody } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import { apiUrl, removeLeftovers } from './api'

export const ordersPath = '/general/orders'
export const ordersAdminPath = '/admin/orders'
const catalogPath = '/admin/orders/catalog'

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
    isActive: true,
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

// An active payment method. Needs the admin session.
export const createPaymentMethod = async (
  request: APIRequestContext,
  name: string,
) =>
  await idOf(
    await request.post(apiUrl(`${catalogPath}/payment-methods`), {
      data: { name, isActive: true, kind: PaymentMethodKind.MANUAL },
    }),
  )

// An order of whoever the request is logged in as, e.g. an attendee's `context.request`
export const placeOrder = async (
  request: APIRequestContext,
  body: PlaceOrderBody,
) => await idOf(await request.post(apiUrl(ordersPath), { data: body }))

// Deletes the orders whose note starts with `note`, open and closed ones, even when their user is deleted already.
// Comes before removeCatalogLeftovers: a payment method that orders use can't be deleted. Needs the admin session.
export const removeOrderLeftovers = async (
  request: APIRequestContext,
  note: string,
) => {
  // every note starts with an empty one, so this would delete the orders of every test
  if (!note) {
    throw new Error('removeOrderLeftovers needs the note of the orders')
  }
  for (const scope of [OrderScope.OPEN, OrderScope.CLOSED]) {
    await removeLeftovers<OrderEntry>(
      request,
      `${ordersAdminPath}?scope=${scope}`,
      (order) => order.note.startsWith(note),
      (order) => `${ordersAdminPath}/${order.id}`,
    )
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
