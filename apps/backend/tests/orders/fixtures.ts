import type { OrderMoney } from '~/src/db/repository/Orders'

// The money of an order as the repository resolves it after a cancel, a rejection or a delete: order 4 of user 9, paid
// with cash and touching no balance, unless the spec says otherwise
export const orderMoney = (
  overrides: Partial<OrderMoney> = {},
): OrderMoney => ({
  orderId: 4,
  userId: 9,
  total: 600,
  paymentMethod: { id: 2, name: 'Cash' },
  refund: { status: 'none' },
  cashToHandBack: 0,
  ...overrides,
})
