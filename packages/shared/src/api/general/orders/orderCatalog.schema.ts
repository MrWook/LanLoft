import { type Static, Type } from '@fastify/type-provider-typebox'
import { PaymentMethodKind } from './orderTypes'
import { discountTypebox } from '../../admin/orders/discounts.schema'

// What a bundle holds, and what a bundle line of an order held when it was placed
export const orderLineContentTypebox = Type.Object({
  itemId: Type.Integer(),
  name: Type.String(),
  quantity: Type.Integer(),
})

// The price an entry costs now, after the discount that lowers it most, and the list price before it; the same price
// and a discountId of null without a discount
const offerPriceProperties = {
  price: Type.Integer(),
  listPrice: Type.Integer(),
  discountId: Type.Union([Type.Integer(), Type.Null()]),
}

export const offerItemTypebox = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  description: Type.String(),
  ...offerPriceProperties,
  // null: unlimited
  stock: Type.Union([Type.Integer(), Type.Null()]),
  imagePath: Type.Union([Type.String(), Type.Null()]),
  // The ids of the item's tags, ascending
  tagIds: Type.Array(Type.Integer()),
})

export const offerBundleTypebox = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  description: Type.String(),
  ...offerPriceProperties,
  // How many bundles the stock of its items allows, null: unlimited
  available: Type.Union([Type.Integer(), Type.Null()]),
  imagePath: Type.Union([Type.String(), Type.Null()]),
  contents: Type.Array(orderLineContentTypebox),
  // The tags of its items, see bundleTags
  tagIds: Type.Array(Type.Integer()),
})

export const offerPaymentMethodTypebox = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  // manual: paid by hand at the counter, balance: paid from the attendee's balance
  kind: Type.Enum(PaymentMethodKind),
})

// The public offer: the active items, bundles and payment methods, and the switched-on discounts that haven't ended and
// target one of them, running now or later, so the shop can work the prices out again (effectivePrice) when a discount
// starts or ends while it is open
export const orderCatalogPayloadSchema = Type.Object({
  items: Type.Array(offerItemTypebox),
  bundles: Type.Array(offerBundleTypebox),
  paymentMethods: Type.Array(offerPaymentMethodTypebox),
  discounts: Type.Array(discountTypebox),
  // The moment the server priced the offer at. The shop reprices by the server's clock from it, so a device whose clock
  // is off doesn't show a discount the server no longer gives, which would refuse the order with orderPriceChanged.
  serverNow: Type.String({ format: 'date-time' }),
})

export type OrderLineContent = Static<typeof orderLineContentTypebox>
export type OfferItem = Static<typeof offerItemTypebox>
export type OfferBundle = Static<typeof offerBundleTypebox>
export type OfferPaymentMethod = Static<typeof offerPaymentMethodTypebox>
export type OrderCatalogPayload = Static<typeof orderCatalogPayloadSchema>
