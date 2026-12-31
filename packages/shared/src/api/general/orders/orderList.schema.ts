import { type Static, Type } from '@fastify/type-provider-typebox'
import { orderLineContentTypebox } from './orderCatalog.schema'
import { OrderLineKind, OrderStatus } from './orderTypes'

// A snapshot of what was ordered: the name and the price are the ones of the moment of the order. The ids are null
// once the item was deleted. A line is a bundle when its contents are not null, so the kind survives a deleted bundle.
export const orderLineTypebox = Type.Object({
  id: Type.Integer(),
  kind: Type.Enum(OrderLineKind),
  itemId: Type.Union([Type.Integer(), Type.Null()]),
  itemGroupId: Type.Union([Type.Integer(), Type.Null()]),
  name: Type.String(),
  price: Type.Integer(),
  quantity: Type.Integer(),
  contents: Type.Union([Type.Array(orderLineContentTypebox), Type.Null()]),
})

export const orderEntryTypebox = Type.Object({
  id: Type.Integer(),
  userId: Type.Union([Type.Integer(), Type.Null()]),
  username: Type.Union([Type.String(), Type.Null()]),
  status: Type.Enum(OrderStatus),
  isLocked: Type.Boolean(),
  isPaid: Type.Boolean(),
  note: Type.String(),
  paymentMethodId: Type.Integer(),
  paymentMethodName: Type.String(),
  total: Type.Integer(),
  createdAt: Type.String({ format: 'date-time' }),
  statusChangedAt: Type.String({ format: 'date-time' }),
  lines: Type.Array(orderLineTypebox),
})

export const orderListPayloadSchema = Type.Array(orderEntryTypebox)

export type OrderLine = Static<typeof orderLineTypebox>
export type OrderEntry = Static<typeof orderEntryTypebox>
export type OrderListPayload = Static<typeof orderListPayloadSchema>
