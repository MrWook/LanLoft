import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  ORDER_LINE_MAX_QUANTITY,
  ORDER_MAX_LINES,
  ORDER_NOTE_MAX_LENGTH,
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

export const placeOrderBodySchema = Type.Object({
  paymentMethodId: Type.Integer({ minimum: 1 }),
  note: Type.String({ maxLength: ORDER_NOTE_MAX_LENGTH }),
  lines: Type.Array(requestedOrderLineTypebox, {
    minItems: 1,
    maxItems: ORDER_MAX_LINES,
  }),
})

export const orderIdPayloadSchema = Type.Object({
  id: Type.Integer(),
})

export const orderParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

export type RequestedOrderLine = Static<typeof requestedOrderLineTypebox>
export type PlaceOrderBody = Static<typeof placeOrderBodySchema>
export type OrderParams = Static<typeof orderParamsSchema>
