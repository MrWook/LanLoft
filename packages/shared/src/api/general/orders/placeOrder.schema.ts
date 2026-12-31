import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  ORDER_LINE_MAX_QUANTITY,
  ORDER_MAX_LINES,
  ORDER_NOTE_MAX_LENGTH,
  ORDER_PRICE_MAX,
  OrderLineKind,
} from './orderTypes'

// Fastify's AJV removes extra properties only from an object that forbids them, so a price sent along with a line
// never reaches the repository, which takes the price from the item
export const requestedOrderLineTypebox = Type.Object(
  {
    kind: Type.Enum(OrderLineKind),
    id: Type.Integer({ minimum: 1 }),
    quantity: Type.Integer({ minimum: 1, maximum: ORDER_LINE_MAX_QUANTITY }),
  },
  { additionalProperties: false },
)

// The unit price in cents the client showed for each item and bundle of the order, keyed by expectedPriceKey. A
// discount may start or end while the cart is open, so the server refuses an order whose price it works out differently
// (`orderPriceChanged`) rather than charge what nobody saw. A key for an entry the order doesn't hold is ignored.
export const expectedPricesTypebox = Type.Record(
  Type.String(),
  Type.Integer({ minimum: 0, maximum: ORDER_PRICE_MAX }),
  { maxProperties: ORDER_MAX_LINES },
)

// `item:<id>` for an item, `itemGroup:<id>` for a bundle
export const expectedPriceKey = (
  kind: OrderLineKind,
  id: number,
): `${'item' | 'itemGroup'}:${number}` => {
  switch (kind) {
    case OrderLineKind.ITEM:
      return `item:${id}`
    case OrderLineKind.BUNDLE:
      return `itemGroup:${id}`
    default: {
      const unknownKind: never = kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}

export const placeOrderBodySchema = Type.Object({
  paymentMethodId: Type.Integer({ minimum: 1 }),
  note: Type.String({ maxLength: ORDER_NOTE_MAX_LENGTH }),
  lines: Type.Array(requestedOrderLineTypebox, {
    minItems: 1,
    maxItems: ORDER_MAX_LINES,
  }),
  expectedPrices: expectedPricesTypebox,
})

export const orderIdPayloadSchema = Type.Object({
  id: Type.Integer(),
})

export const orderParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

export type RequestedOrderLine = Static<typeof requestedOrderLineTypebox>
export type ExpectedPrices = Static<typeof expectedPricesTypebox>
export type PlaceOrderBody = Static<typeof placeOrderBodySchema>
export type OrderParams = Static<typeof orderParamsSchema>
