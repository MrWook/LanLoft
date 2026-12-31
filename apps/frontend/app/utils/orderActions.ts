import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  isOrderStatusChangeAllowed,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'

// The statuses the counter has a button for, in the order of the buttons
const adminStatusButtons = [
  OrderStatus.READY,
  OrderStatus.DONE,
  OrderStatus.ORDERED,
  OrderStatus.REJECTED,
]

// The buttons of an order at the counter: the statuses it may move to. Canceling is the attendee's, so it has no button.
export const adminOrderActions = (
  order: Pick<OrderEntry, 'status'>,
): OrderStatus[] =>
  adminStatusButtons.filter((status) =>
    isOrderStatusChangeAllowed(order.status, status),
  )
