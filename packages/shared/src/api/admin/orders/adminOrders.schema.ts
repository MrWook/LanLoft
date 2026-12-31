import { type Static, Type } from '@fastify/type-provider-typebox'
import { OrderScope, OrderStatus } from '../../general/orders/orderTypes'

export const adminOrdersQuerySchema = Type.Object({
  scope: Type.Enum(OrderScope),
})

export const updateOrderStatusBodySchema = Type.Object({
  status: Type.Enum(OrderStatus),
})

export const updateOrderPaidBodySchema = Type.Object({
  isPaid: Type.Boolean(),
})

export const updateOrderLockedBodySchema = Type.Object({
  isLocked: Type.Boolean(),
})

// How many open orders the lock caught
export const lockOpenOrdersPayloadSchema = Type.Object({
  locked: Type.Integer(),
})

export type AdminOrdersQuery = Static<typeof adminOrdersQuerySchema>
export type UpdateOrderStatusBody = Static<typeof updateOrderStatusBodySchema>
export type UpdateOrderPaidBody = Static<typeof updateOrderPaidBodySchema>
export type UpdateOrderLockedBody = Static<typeof updateOrderLockedBodySchema>
export type LockOpenOrdersPayload = Static<typeof lockOpenOrdersPayloadSchema>
