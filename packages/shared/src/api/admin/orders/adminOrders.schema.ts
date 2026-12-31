import { type Static, Type } from '@fastify/type-provider-typebox'
import { orderEntryTypebox } from '../../general/orders/orderList.schema'
import { OrderScope, OrderStatus } from '../../general/orders/orderTypes'

// The queue and the history come in pages, so a party with many orders does not send all of them at once
export const ADMIN_ORDERS_PAGE_SIZE = 24

export const adminOrdersQuerySchema = Type.Object({
  scope: Type.Enum(OrderScope),
  // narrows the scope to one of its statuses, without it the scope lists all of them
  status: Type.Optional(Type.Enum(OrderStatus)),
  page: Type.Integer({ minimum: 1, default: 1 }),
  // finds an order by its number (with or without `#`), its user's name or nickname, or its note
  search: Type.Optional(Type.String({ maxLength: 100 })),
})

// The counter sees what an order did with the money and the items, which its warnings before a rejection or a delete
// need: when the order was last handed out, and what it has charged on the balance right now
export const adminOrderEntryTypebox = Type.Object({
  ...orderEntryTypebox.properties,
  // kept when the order goes back to ready, null while it never was done
  handedOutAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  // the cents its payment took from the balance and no refund gave back yet, 0 for an order paid otherwise
  charged: Type.Integer(),
})

export const adminOrderListPayloadSchema = Type.Object({
  orders: Type.Array(adminOrderEntryTypebox),
  // the orders of the scope and the status on every page
  total: Type.Integer(),
  // the ordered and unlocked orders that "lock open orders" catches, on every page and whatever the status asked for
  lockable: Type.Integer(),
})

// A counter sale undone at once gives its items back to the shelf, which a done order the staff deletes otherwise doesn't:
// those items were handed out
export const removeOrderQuerySchema = Type.Object({
  restock: Type.Optional(Type.Boolean()),
})

export const updateOrderStatusBodySchema = Type.Object({
  status: Type.Enum(OrderStatus),
})

// A paid order of a manual method that the counter rejects owes its user the cash they paid: the counter hands back this
// many cents, 0 when there is nothing to hand back
export const updateOrderStatusPayloadSchema = Type.Object({
  cashToHandBack: Type.Integer(),
})

// A delete that takes such an order back owes the same: an open one, a canceled one the counter still owes the cash of,
// or a counter sale undone at once; a done order deleted without its items back keeps its payment
export const removeOrderPayloadSchema = updateOrderStatusPayloadSchema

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

export const SHOP_CLOSED_REASON_MAX_LENGTH = 200

// The counter closes the shop with a reason and the time it expects to reopen, or opens it again; the reason and the
// time only count while closing
export const counterOpenBodySchema = Type.Object({
  isClosed: Type.Boolean(),
  reason: Type.String({ maxLength: SHOP_CLOSED_REASON_MAX_LENGTH }),
  reopensAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
})

// What the shop holds after the change
export const counterOpenPayloadSchema = counterOpenBodySchema

export type CounterOpenBody = Static<typeof counterOpenBodySchema>
export type CounterOpenPayload = Static<typeof counterOpenPayloadSchema>
export type AdminOrdersQuery = Static<typeof adminOrdersQuerySchema>
export type AdminOrderListPayload = Static<typeof adminOrderListPayloadSchema>
export type AdminOrderEntry = Static<typeof adminOrderEntryTypebox>
export type UpdateOrderStatusBody = Static<typeof updateOrderStatusBodySchema>
export type UpdateOrderStatusPayload = Static<
  typeof updateOrderStatusPayloadSchema
>
export type UpdateOrderPaidBody = Static<typeof updateOrderPaidBodySchema>
export type UpdateOrderLockedBody = Static<typeof updateOrderLockedBodySchema>
export type LockOpenOrdersPayload = Static<typeof lockOpenOrdersPayloadSchema>
export type RemoveOrderQuery = Static<typeof removeOrderQuerySchema>
export type RemoveOrderPayload = Static<typeof removeOrderPayloadSchema>
