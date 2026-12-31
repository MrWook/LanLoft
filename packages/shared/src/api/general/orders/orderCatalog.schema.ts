import { type Static, Type } from '@fastify/type-provider-typebox'
import { PaymentMethodKind } from './orderTypes'

// What a bundle holds, and what a bundle line of an order held when it was placed
export const orderLineContentTypebox = Type.Object({
  itemId: Type.Integer(),
  name: Type.String(),
  quantity: Type.Integer(),
})

export const offerItemTypebox = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  description: Type.String(),
  price: Type.Integer(),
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
  price: Type.Integer(),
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

// The public offer: the active items, bundles and payment methods
export const orderCatalogPayloadSchema = Type.Object({
  items: Type.Array(offerItemTypebox),
  bundles: Type.Array(offerBundleTypebox),
  paymentMethods: Type.Array(offerPaymentMethodTypebox),
})

export type OrderLineContent = Static<typeof orderLineContentTypebox>
export type OfferItem = Static<typeof offerItemTypebox>
export type OfferBundle = Static<typeof offerBundleTypebox>
export type OfferPaymentMethod = Static<typeof offerPaymentMethodTypebox>
export type OrderCatalogPayload = Static<typeof orderCatalogPayloadSchema>
