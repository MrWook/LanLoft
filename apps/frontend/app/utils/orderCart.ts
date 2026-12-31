import {
  ORDER_LINE_MAX_QUANTITY,
  OrderLineKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type {
  OfferBundle,
  OfferItem,
  OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  type ExpectedPrices,
  expectedPriceKey,
  type RequestedOrderLine,
} from '@repo/shared/src/api/general/orders/placeOrder.schema'
import { discountOf, type EntryDiscount } from '~/utils/orderDiscounts'

// A line of the cart: what the attendee put in it, with the name and the price of the moment
export interface CartLine {
  kind: OrderLineKind
  id: number
  name: string
  price: number
  quantity: number
}

// A line as the catalog has it now: unavailable when the catalog no longer lists the entry, stock when the quantity
// passes how many of it there are next to the other lines; the discount that lowers its price, if any
export interface CartRow extends CartLine {
  available: number | null
  problem: 'unavailable' | 'stock' | null
  discount: EntryDiscount | null
}

const isLine = (line: CartLine, kind: OrderLineKind, id: number) =>
  line.kind === kind && line.id === id

// A line holds up to 20 and no more than there are
export const maxCartQuantity = (available: number | null): number =>
  Math.min(ORDER_LINE_MAX_QUANTITY, available ?? ORDER_LINE_MAX_QUANTITY)

// How many of each item the lines need, a bundle's contents times its quantity. A bundle the catalog no longer lists
// needs nothing here, as the cart marks it unavailable anyway.
const itemDemandOf = (
  lines: readonly CartLine[],
  catalog: OrderCatalogPayload,
): Map<number, number> => {
  const demand = new Map<number, number>()
  const add = (itemId: number, quantity: number) => {
    demand.set(itemId, (demand.get(itemId) ?? 0) + quantity)
  }
  for (const line of lines) {
    if (line.kind === OrderLineKind.ITEM) {
      add(line.id, line.quantity)
      continue
    }
    const bundle = catalog.bundles.find((current) => current.id === line.id)
    for (const content of bundle?.contents ?? []) {
      add(content.itemId, content.quantity * line.quantity)
    }
  }
  return demand
}

// How many of an entry its stock allows next to the other lines of the cart, null: unlimited. An item and a bundle
// holding it, or two bundles sharing an item, draw on the same stock, which the server checks summed up.
const availableNextTo = (
  cart: readonly CartLine[],
  kind: OrderLineKind,
  entry: OfferItem | OfferBundle,
  catalog: OrderCatalogPayload,
): number | null => {
  const demand = itemDemandOf(
    cart.filter((line) => !isLine(line, kind, entry.id)),
    catalog,
  )
  const stockLeft = (itemId: number, stock: number) =>
    Math.max(0, stock - (demand.get(itemId) ?? 0))

  if ('stock' in entry) {
    return entry.stock === null ? null : stockLeft(entry.id, entry.stock)
  }
  // The server's count covers an item the catalog does not list, the contents add what the other lines take
  return entry.contents.reduce<number | null>((available, content) => {
    const stock = catalog.items.find(
      (item) => item.id === content.itemId,
    )?.stock
    if (stock === undefined || stock === null) {
      return available
    }
    const bundles = Math.floor(
      stockLeft(content.itemId, stock) / content.quantity,
    )
    return available === null ? bundles : Math.min(available, bundles)
  }, entry.available)
}

// One more of the entry, up to what a line may hold and what the stock allows next to the other lines. A line that is
// at its limit or beyond stays as it is.
export const addToCart = (
  cart: CartLine[],
  kind: OrderLineKind,
  entry: OfferItem | OfferBundle,
  catalog: OrderCatalogPayload,
): CartLine[] => {
  const max = maxCartQuantity(availableNextTo(cart, kind, entry, catalog))
  const line = cart.find((current) => isLine(current, kind, entry.id))

  if (!line) {
    // nothing of a sold out entry goes in
    if (max < 1) {
      return cart
    }
    return [
      ...cart,
      {
        kind,
        id: entry.id,
        name: entry.name,
        price: entry.price,
        quantity: 1,
      },
    ]
  }
  if (line.quantity >= max) {
    return cart
  }
  return cart.map((current) =>
    current === line ? { ...current, quantity: current.quantity + 1 } : current,
  )
}

// The quantity of a line, 0 removes it. The stock is not known here, cartRows marks a line beyond it.
export const setCartQuantity = (
  cart: CartLine[],
  kind: OrderLineKind,
  id: number,
  quantity: number,
): CartLine[] => {
  if (quantity <= 0) {
    return cart.filter((line) => !isLine(line, kind, id))
  }
  return cart.map((line) =>
    isLine(line, kind, id)
      ? { ...line, quantity: Math.min(quantity, ORDER_LINE_MAX_QUANTITY) }
      : line,
  )
}

// The cart as the catalog has it now: its name, its price and how many there are next to the other lines. A line the
// catalog no longer lists keeps what the cart knew.
export const cartRows = (
  cart: CartLine[],
  catalog: OrderCatalogPayload,
): CartRow[] =>
  cart.map((line) => {
    const entries: (OfferItem | OfferBundle)[] =
      line.kind === OrderLineKind.ITEM ? catalog.items : catalog.bundles
    const entry = entries.find((current) => current.id === line.id)

    if (!entry) {
      return {
        ...line,
        available: null,
        problem: 'unavailable',
        discount: null,
      }
    }
    const available = availableNextTo(cart, line.kind, entry, catalog)
    return {
      ...line,
      name: entry.name,
      price: entry.price,
      available,
      problem: available !== null && line.quantity > available ? 'stock' : null,
      discount: discountOf(catalog, entry),
    }
  })

// In cents
export const cartTotal = (rows: readonly CartRow[]): number =>
  rows.reduce((sum, row) => sum + row.price * row.quantity, 0)

// What the order route takes: the server works out names and prices itself
export const toRequestLines = (
  cart: readonly CartLine[],
): RequestedOrderLine[] =>
  cart.map(({ kind, id, quantity }) => ({ kind, id, quantity }))

// The unit prices the cart shows, which the server compares with its own: a discount that started or ended meanwhile
// refuses the order instead of charging a price nobody saw
export const toExpectedPrices = (rows: readonly CartRow[]): ExpectedPrices =>
  Object.fromEntries(
    rows.map(({ kind, id, price }) => [expectedPriceKey(kind, id), price]),
  )
