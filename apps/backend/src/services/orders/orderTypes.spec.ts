import { describe, expect, it } from 'vitest'
import {
  OrderStatus,
  isOrderCancelable,
  isOrderFinal,
  isOrderStatusChangeAllowed,
  orderTotal,
} from '@repo/shared/src/api/general/orders/orderTypes'

describe('isOrderStatusChangeAllowed', () => {
  it.each([
    [OrderStatus.ORDERED, OrderStatus.READY, true],
    [OrderStatus.ORDERED, OrderStatus.DONE, true],
    [OrderStatus.ORDERED, OrderStatus.REJECTED, true],
    [OrderStatus.READY, OrderStatus.ORDERED, true],
    [OrderStatus.READY, OrderStatus.DONE, true],
    [OrderStatus.READY, OrderStatus.REJECTED, true],
    [OrderStatus.DONE, OrderStatus.READY, true],
    // The attendee cancels, not the admin
    [OrderStatus.ORDERED, OrderStatus.CANCELED, false],
    [OrderStatus.ORDERED, OrderStatus.ORDERED, false],
    [OrderStatus.DONE, OrderStatus.ORDERED, false],
    [OrderStatus.DONE, OrderStatus.REJECTED, false],
    [OrderStatus.REJECTED, OrderStatus.ORDERED, false],
    [OrderStatus.CANCELED, OrderStatus.ORDERED, false],
    [OrderStatus.CANCELED, OrderStatus.REJECTED, false],
  ])('%s -> %s is %s', (from, to, allowed) => {
    expect(isOrderStatusChangeAllowed(from, to)).toBe(allowed)
  })
})

describe('isOrderCancelable', () => {
  it.each([
    [OrderStatus.ORDERED, false, true],
    [OrderStatus.ORDERED, true, false],
    [OrderStatus.READY, false, false],
    [OrderStatus.CANCELED, false, false],
  ])('%s, locked %s is %s', (status, isLocked, cancelable) => {
    expect(isOrderCancelable({ status, isLocked })).toBe(cancelable)
  })
})

describe('isOrderFinal', () => {
  it.each([
    [OrderStatus.ORDERED, false],
    [OrderStatus.READY, false],
    [OrderStatus.DONE, false],
    [OrderStatus.REJECTED, true],
    [OrderStatus.CANCELED, true],
  ])('%s is %s', (status, final) => {
    expect(isOrderFinal(status)).toBe(final)
  })
})

describe('orderTotal', () => {
  it('adds up price times quantity of every line', () => {
    expect(
      orderTotal([
        { price: 250, quantity: 2 },
        { price: 1099, quantity: 1 },
      ]),
    ).toBe(1599)
  })

  it('is 0 for no lines', () => {
    expect(orderTotal([])).toBe(0)
  })
})
