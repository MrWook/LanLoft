import { Type } from '@fastify/type-provider-typebox'

export enum OrderStatus {
  ORDERED = 'ordered',
  READY = 'ready',
  DONE = 'done',
  REJECTED = 'rejected',
  CANCELED = 'canceled',
}

// What an order line stands for: one item or a bundle of items
export enum OrderLineKind {
  ITEM = 'item',
  BUNDLE = 'bundle',
}

// The admin's queue shows the open orders, the history the closed ones
export enum OrderScope {
  OPEN = 'open',
  CLOSED = 'closed',
}

export const OPEN_ORDER_STATUSES = [OrderStatus.ORDERED, OrderStatus.READY]
export const CLOSED_ORDER_STATUSES = [
  OrderStatus.DONE,
  OrderStatus.REJECTED,
  OrderStatus.CANCELED,
]

// Prices are integer cents
export const ORDER_PRICE_MAX = 100_000
// The stock of an item, null stands for unlimited
export const ORDER_STOCK_MAX = 100_000
export const ORDER_MAX_LINES = 30
export const ORDER_LINE_MAX_QUANTITY = 20
export const ORDER_BUNDLE_MAX_CONTENTS = 20
// The length of the varchar(191) column of the note
export const ORDER_NOTE_MAX_LENGTH = 191
// The length of the varchar(191) column of the name of an item, a bundle and a payment method
export const ORDER_NAME_MAX_LENGTH = 191
export const ORDER_DESCRIPTION_MAX_LENGTH = 1000

// An integer or null, where 0 is a stock (sold out) and null is no limit. Fastify coerces the body, and a union of
// the two would turn one of them into the other, so this is one schema with both types (see nullableIntegerTypebox).
export const nullableStockTypebox = Type.Unsafe<number | null>({
  type: ['integer', 'null'],
  minimum: 0,
  maximum: ORDER_STOCK_MAX,
})

// The admin moves an order between its statuses by hand: an open one is ready, done or rejected, a ready one goes back
// to ordered, a done one goes back to ready. A rejected and a canceled one stay as they are. The attendee's cancel
// (ordered -> canceled) is not among the admin's changes.
export const isOrderStatusChangeAllowed = (
  from: OrderStatus,
  to: OrderStatus,
): boolean => {
  switch (from) {
    case OrderStatus.ORDERED:
      return (
        to === OrderStatus.READY ||
        to === OrderStatus.DONE ||
        to === OrderStatus.REJECTED
      )
    case OrderStatus.READY:
      return (
        to === OrderStatus.ORDERED ||
        to === OrderStatus.DONE ||
        to === OrderStatus.REJECTED
      )
    case OrderStatus.DONE:
      return to === OrderStatus.READY
    default:
      return false
  }
}

// No change leaves a rejected or canceled order
export const isOrderFinal = (status: OrderStatus): boolean =>
  status === OrderStatus.REJECTED || status === OrderStatus.CANCELED

// The attendee cancels an order that is still ordered, until the admin locks it
export const isOrderCancelable = (order: {
  status: OrderStatus
  isLocked: boolean
}): boolean => order.status === OrderStatus.ORDERED && !order.isLocked

export const orderTotal = (
  lines: { price: number; quantity: number }[],
): number => lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
