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
// passes how many of it there are; the discount that lowers its price, if any
export interface CartRow extends CartLine {
  available: number | null
  problem: 'unavailable' | 'stock' | null
  discount: EntryDiscount | null
}

const isLine = (line: CartLine, kind: OrderLineKind, id: number) =>
  line.kind === kind && line.id === id

// How many of an entry the shop has, null: unlimited
const availableOf = (entry: OfferItem | OfferBundle) =>
  'stock' in entry ? entry.stock : entry.available

// A line holds up to 20 and no more than there are
export const maxCartQuantity = (available: number | null): number =>
  Math.min(ORDER_LINE_MAX_QUANTITY, available ?? ORDER_LINE_MAX_QUANTITY)

// One more of the entry, up to what a line may hold. A line that is at its limit or beyond stays as it is.
export const addToCart = (
  cart: CartLine[],
  kind: OrderLineKind,
  entry: OfferItem | OfferBundle,
): CartLine[] => {
  const max = maxCartQuantity(availableOf(entry))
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

// The cart as the catalog has it now: its name, its price and how many there are. A line the catalog no longer lists
// keeps what the cart knew.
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
    const available = availableOf(entry)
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
