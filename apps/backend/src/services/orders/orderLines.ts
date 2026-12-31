import {
  ORDER_LINE_MAX_QUANTITY,
  OrderLineKind,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import {
  ITEM_TAGS,
  ItemTagKind,
  VEGAN_TAG_ID,
  VEGETARIAN_TAG_ID,
} from '@repo/shared/src/api/general/orders/itemTags'
import type { OrderLineContent } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import type { OrderLine } from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  type ExpectedPrices,
  type RequestedOrderLine,
  expectedPriceKey,
} from '@repo/shared/src/api/general/orders/placeOrder.schema'
import effectivePrice, {
  type ActiveDiscount,
} from '@repo/shared/src/api/general/orders/effectivePrice'
import type { ItemTotal } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import OrderError from './OrderError'

export interface CatalogItemRow {
  id: number
  name: string
  price: number
  // null: unlimited
  stock: number | null
  isActive: boolean
  tagIds: readonly number[]
}

// What decides the price of a line besides the catalog: the moment, the party's zone the daily windows are read in, the
// discounts that may apply and, from a client, the prices it showed
export interface OrderPricing {
  now: Date
  timeZone: string
  discounts: readonly ActiveDiscount[]
  // Left out, the prices are not checked (the seeds and the simulation's own orders)
  expectedPrices?: ExpectedPrices
}

// An item an order or a sale took below its minimum stock, which the staff is told about once
export interface LowStockItem {
  id: number
  name: string
  stock: number
}

export interface CatalogBundleRow {
  id: number
  name: string
  price: number
  isActive: boolean
  contents: { itemId: number; quantity: number }[]
}

// An order line as it is stored: the name and the price are the ones of the day it was placed. A direct line has an
// itemId, a bundle line an itemGroupId and the contents the bundle held.
export interface PricedLine {
  itemId: number | null
  itemGroupId: number | null
  name: string
  // What the line costs per unit, the list price lowered by the discount
  price: number
  // The catalog's price of the moment, so the report knows what the discount gave
  listPrice: number
  discountId: number | null
  quantity: number
  contents: OrderLineContent[] | null
}

// What the stock and the report need of a stored line. The itemId is null for a bundle line and for a line whose item
// was deleted since.
export interface StoredLine {
  itemId: number | null
  name: string
  quantity: number
  contents: OrderLineContent[] | null
}

const addTo = (map: Map<number, number>, itemId: number, quantity: number) => {
  map.set(itemId, (map.get(itemId) ?? 0) + quantity)
}

// The same item or bundle twice in a cart is one line, in the order it was first seen
export const mergeLines = (
  lines: RequestedOrderLine[],
): RequestedOrderLine[] => {
  const merged = new Map<string, RequestedOrderLine>()

  for (const line of lines) {
    const key = `${line.kind}:${line.id}`
    const known = merged.get(key)

    if (known) {
      known.quantity += line.quantity
    } else {
      merged.set(key, { ...line })
    }
  }

  return [...merged.values()]
}

// Prices the cart from the catalog rows: the price, the name and the contents come from the rows, never from the
// request. `items` holds every item of the bundles too, active or not: a switched-off item does not refuse a bundle
// that holds it, only its stock does. The demand is how many of each item the order takes from the stock. A discount
// lowers the price the same for every payment method, and a price other than the one the client showed refuses the
// order, since nobody agreed to pay it.
export const priceOrder = (
  lines: RequestedOrderLine[],
  items: CatalogItemRow[],
  bundles: CatalogBundleRow[],
  pricing: OrderPricing,
): { lines: PricedLine[]; demand: Map<number, number> } => {
  const discounted = (entry: Parameters<typeof effectivePrice>[0]) =>
    effectivePrice(entry, pricing.now, pricing.discounts, pricing.timeZone)
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const bundlesById = new Map(bundles.map((bundle) => [bundle.id, bundle]))
  const priced: PricedLine[] = []
  const demand = new Map<number, number>()

  const mergedLines = mergeLines(lines)

  for (const line of mergedLines) {
    // The schema caps each requested line, but merging adds up the lines of one item or bundle
    if (line.quantity > ORDER_LINE_MAX_QUANTITY) {
      throw new OrderError(ErrorCodes.orderLineTooLarge)
    }

    if (line.kind === OrderLineKind.ITEM) {
      const item = itemsById.get(line.id)

      if (!item?.isActive) {
        throw new OrderError(ErrorCodes.orderItemUnavailable)
      }

      const { price, discountId } = discounted({
        kind: 'item',
        id: item.id,
        listPrice: item.price,
        tagIds: item.tagIds,
      })

      priced.push({
        itemId: item.id,
        itemGroupId: null,
        name: item.name,
        price,
        listPrice: item.price,
        discountId,
        quantity: line.quantity,
        contents: null,
      })
      addTo(demand, item.id, line.quantity)
    } else {
      const bundle = bundlesById.get(line.id)

      if (!bundle?.isActive) {
        throw new OrderError(ErrorCodes.orderItemUnavailable)
      }

      const contents = bundle.contents.map((content) => {
        const item = itemsById.get(content.itemId)

        if (!item) {
          throw new OrderError(ErrorCodes.orderItemUnavailable)
        }

        addTo(demand, item.id, line.quantity * content.quantity)

        return { itemId: item.id, name: item.name, quantity: content.quantity }
      })

      const { price, discountId } = discounted({
        kind: 'itemGroup',
        id: bundle.id,
        listPrice: bundle.price,
        tagIds: bundleTags(
          bundle.contents.map(
            ({ itemId }) => itemsById.get(itemId)?.tagIds ?? [],
          ),
        ),
      })

      priced.push({
        itemId: null,
        itemGroupId: bundle.id,
        name: bundle.name,
        price,
        listPrice: bundle.price,
        discountId,
        quantity: line.quantity,
        contents,
      })
    }
  }

  // Checked after every line is known, so a line that is not available is refused first; a changed price comes before
  // the stock, since the attendee may not want the order at the new price anyway
  const { expectedPrices } = pricing
  if (expectedPrices) {
    for (const [index, line] of mergedLines.entries()) {
      // A record of the schema claims every key, a missing one reads undefined
      const expected: number | undefined =
        expectedPrices[expectedPriceKey(line.kind, line.id)]

      if (expected !== priced.at(index)?.price) {
        throw new OrderError(ErrorCodes.orderPriceChanged)
      }
    }
  }

  for (const [itemId, quantity] of demand) {
    const stock = itemsById.get(itemId)?.stock

    if (stock !== null && stock !== undefined && quantity > stock) {
      throw new OrderError(ErrorCodes.orderOutOfStock)
    }
  }

  return { lines: priced, demand }
}

// What a canceled order gives back to the stock, per item: the direct lines and the contents of the bundle lines
export const stockToReturn = (lines: StoredLine[]): Map<number, number> => {
  const returned = new Map<number, number>()

  for (const line of lines) {
    if (line.contents) {
      for (const content of line.contents) {
        addTo(returned, content.itemId, content.quantity * line.quantity)
      }
    } else if (line.itemId !== null) {
      addTo(returned, line.itemId, line.quantity)
    }
  }

  return returned
}

// Whether taking the stock down to `left` is a new shortage the staff is told about: the item falls below its minimum
// and was not flagged since it was last restocked, so one shortage alerts once
export const isNewShortage = (
  item: { minStock: number | null; restockAlertedAt: Date | null },
  left: number,
): boolean =>
  item.minStock !== null &&
  left < item.minStock &&
  item.restockAlertedAt === null

// The stored lines of orders grouped by order, each in the order given. A bundle line keeps its contents when the
// bundle is deleted, so they tell its kind.
export const groupLinesByOrder = (
  rows: (Omit<OrderLine, 'kind'> & { orderId: number })[],
): Map<number, OrderLine[]> => {
  const linesByOrder = new Map<number, OrderLine[]>()

  for (const { orderId, ...line } of rows) {
    const orderLines = linesByOrder.get(orderId) ?? []

    orderLines.push({
      ...line,
      kind: line.contents === null ? OrderLineKind.ITEM : OrderLineKind.BUNDLE,
    })
    linesByOrder.set(orderId, orderLines)
  }

  return linesByOrder
}

// The order id a search of the queue names: a number, with or without `#`, which the counter calls out
export const searchedOrderId = (text: string): number | undefined => {
  const id = /^#?(\d{1,9})$/.exec(text)?.[1]

  return id === undefined ? undefined : Number(id)
}

// A deleted item's own lines lost its id (the foreign key sets null), the contents of the bundle lines keep it. So a
// bundle line counts as lines of its items, each with the id only while its item exists: the lines and the contents of
// a deleted item then share one row of the report, under its name.
export const bundleLinesAsItems = (
  lines: (StoredLine & { status: OrderStatus })[],
  existingItemIds: Set<number>,
): (StoredLine & { status: OrderStatus })[] =>
  lines.flatMap((line): (StoredLine & { status: OrderStatus })[] =>
    line.contents
      ? line.contents.map((content) => ({
          status: line.status,
          itemId: existingItemIds.has(content.itemId) ? content.itemId : null,
          name: content.name,
          quantity: content.quantity * line.quantity,
          contents: null,
        }))
      : [line],
  )

// How many bundles the stock of its items allows, null when none of them is limited
export const bundleAvailability = (
  contents: { quantity: number; stock: number | null }[],
): number | null => {
  let available: number | null = null

  for (const { quantity, stock } of contents) {
    if (stock !== null) {
      const bundles = Math.floor(stock / quantity)

      available = available === null ? bundles : Math.min(available, bundles)
    }
  }

  return available
}

// The tags of a bundle, from one tag list per item, in ascending order. A diet holds only if every item has it, an
// allergen or a content as soon as one item has it. A vegan item fits the vegetarian diet too, and a bundle that is
// vegan is listed as vegan alone, since the vegetarian tag would say nothing more.
export const bundleTags = (
  itemTagIds: readonly (readonly number[])[],
): number[] => {
  if (!itemTagIds.length) {
    return []
  }

  const tagIds = new Set<number>()
  for (const { id, kind } of ITEM_TAGS) {
    switch (kind) {
      case ItemTagKind.DIET:
        if (itemTagIds.every((ids) => ids.includes(id))) {
          tagIds.add(id)
        }
        break
      case ItemTagKind.CONTENT:
      case ItemTagKind.ALLERGEN:
        if (itemTagIds.some((ids) => ids.includes(id))) {
          tagIds.add(id)
        }
        break
      default: {
        const unhandled: never = kind
        throw new Error(`Unknown item tag kind ${String(unhandled)}`)
      }
    }
  }

  const isVegetarian = itemTagIds.every(
    (ids) => ids.includes(VEGETARIAN_TAG_ID) || ids.includes(VEGAN_TAG_ID),
  )
  if (isVegetarian && !tagIds.has(VEGAN_TAG_ID)) {
    tagIds.add(VEGETARIAN_TAG_ID)
  }
  if (tagIds.has(VEGAN_TAG_ID)) {
    tagIds.delete(VEGETARIAN_TAG_ID)
  }

  return [...tagIds].sort((a, b) => a - b)
}

// How many of each item the orders hold that are still ordered, ready or done, from the snapshots of the lines. A line
// whose item was deleted since (itemId null) is grouped by its name. Sorted by name, compared as German text so the
// order does not depend on the locale of the server.
export const itemTotals = (
  lines: (StoredLine & { status: OrderStatus })[],
): ItemTotal[] => {
  const totals = new Map<string, ItemTotal>()

  const count = (
    itemId: number | null,
    name: string,
    quantity: number,
    status: OrderStatus.ORDERED | OrderStatus.READY | OrderStatus.DONE,
  ) => {
    const key = itemId === null ? `name:${name}` : `item:${itemId}`
    let total = totals.get(key)

    if (!total) {
      total = { itemId, name, ordered: 0, ready: 0, done: 0 }
      totals.set(key, total)
    }

    total[status] += quantity
  }

  for (const line of lines) {
    if (
      line.status !== OrderStatus.ORDERED &&
      line.status !== OrderStatus.READY &&
      line.status !== OrderStatus.DONE
    ) {
      continue
    }

    if (line.contents) {
      for (const content of line.contents) {
        count(
          content.itemId,
          content.name,
          content.quantity * line.quantity,
          line.status,
        )
      }
    } else {
      count(line.itemId, line.name, line.quantity, line.status)
    }
  }

  return [...totals.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

const MILLISECONDS_PER_HOUR = 3_600_000

// How many of an item to buy: at least what brings the stock back to the minimum. Inside the party window the sales so
// far set a rate per hour, and what that rate sells in the hours left, less the stock, can ask for more. Before the
// start, after the end and without a window there is no rate to project.
export const restockQuantity = (
  item: { stock: number; minStock: number; sold: number },
  window: { start: Date; end: Date } | null,
  now: Date,
): number => {
  const toMinimum = item.minStock - item.stock

  if (!window || now <= window.start || now >= window.end) {
    return toMinimum
  }

  const hoursIn =
    (now.getTime() - window.start.getTime()) / MILLISECONDS_PER_HOUR
  const hoursLeft =
    (window.end.getTime() - now.getTime()) / MILLISECONDS_PER_HOUR
  const projected = Math.ceil((item.sold / hoursIn) * hoursLeft) - item.stock

  return Math.max(toMinimum, projected)
}
