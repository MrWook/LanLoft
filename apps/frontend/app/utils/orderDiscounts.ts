import type { Discount } from '@repo/shared/src/api/admin/orders/discounts.schema'
import effectivePrice, {
  type ActiveDiscount,
} from '@repo/shared/src/api/general/orders/effectivePrice'
import type {
  OfferBundle,
  OfferItem,
  OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'

// What marks a discounted entry: the discount's name and the list price shown struck out next to the price
export interface EntryDiscount {
  name: string
  listPrice: number
}

const toActiveDiscount = (discount: Readonly<Discount>): ActiveDiscount => ({
  ...discount,
  startsAt: new Date(discount.startsAt),
  endsAt: new Date(discount.endsAt),
})

// The offer at the given moment: the server worked the prices out when it answered, and a discount that starts or ends
// while the shop is open changes them without a reload. The same function as the server's, so the price the shop shows
// is the one the order is checked against.
export const withCurrentPrices = (
  catalog: Readonly<OrderCatalogPayload>,
  now: Date,
  timeZone: string,
): OrderCatalogPayload => {
  const discounts = catalog.discounts.map(toActiveDiscount)
  const reprice = <Entry extends OfferItem | OfferBundle>(
    entry: Entry,
    kind: 'item' | 'itemGroup',
  ): Entry => ({
    ...entry,
    ...effectivePrice(
      { kind, id: entry.id, listPrice: entry.listPrice, tagIds: entry.tagIds },
      now,
      discounts,
      timeZone,
    ),
  })
  return {
    ...catalog,
    items: catalog.items.map((item) => reprice(item, 'item')),
    bundles: catalog.bundles.map((bundle) => reprice(bundle, 'itemGroup')),
  }
}

// Null for an entry at its list price. A discount the offer doesn't carry can't lower a price worked out from it.
export const discountOf = (
  catalog: Readonly<OrderCatalogPayload>,
  entry: Readonly<OfferItem | OfferBundle>,
): EntryDiscount | null => {
  const discount = catalog.discounts.find(({ id }) => id === entry.discountId)
  return discount ? { name: discount.name, listPrice: entry.listPrice } : null
}
