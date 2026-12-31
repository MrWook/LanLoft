import type { Discount } from '@repo/shared/src/api/admin/orders/discounts.schema'
import effectivePrice, {
  type ActiveDiscount,
  type PricedEntry,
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
// is the one the order is checked against. The clock ticks every few seconds, so an entry whose price stays keeps its
// object, and the cards and cart rows that show it don't render again.
export const withCurrentPrices = (
  catalog: Readonly<OrderCatalogPayload>,
  now: Date,
  timeZone: string,
): OrderCatalogPayload => {
  const discounts = catalog.discounts.map(toActiveDiscount)
  const reprice = <Entry extends OfferItem | OfferBundle>(
    entry: Entry,
    pricedEntry: PricedEntry,
  ): Entry => {
    const { price, discountId } = effectivePrice(
      pricedEntry,
      now,
      discounts,
      timeZone,
    )
    return price === entry.price && discountId === entry.discountId
      ? entry
      : { ...entry, price, discountId }
  }
  const items = catalog.items.map((item) =>
    reprice(item, {
      kind: 'item',
      id: item.id,
      listPrice: item.listPrice,
      tagIds: item.tagIds,
    }),
  )
  const bundles = catalog.bundles.map((bundle) =>
    reprice(bundle, {
      kind: 'itemGroup',
      id: bundle.id,
      listPrice: bundle.listPrice,
    }),
  )
  // A tick that changed no price gives the catalog back, so a computed offer doesn't trigger what depends on it
  const isUnchanged =
    items.every((item, index) => item === catalog.items[index]) &&
    bundles.every((bundle, index) => bundle === catalog.bundles[index])
  return isUnchanged ? catalog : { ...catalog, items, bundles }
}

// Null for an entry at its list price. A discount the offer doesn't carry can't lower a price worked out from it.
export const discountOf = (
  catalog: Readonly<OrderCatalogPayload>,
  entry: Readonly<OfferItem | OfferBundle>,
): EntryDiscount | null => {
  const discount = catalog.discounts.find(({ id }) => id === entry.discountId)
  return discount ? { name: discount.name, listPrice: entry.listPrice } : null
}
